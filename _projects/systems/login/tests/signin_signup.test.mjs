import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { FlaskSession, SpringSession } from '../js/session.js';
import { SPRING_PASSWORD_RULES, meetsSpringPasswordRules } from '../js/password-rules.js';
import { reverifyNeeded, staffMustVerify } from '../js/reverify.js';
import { loginReturnPath } from '../../../../assets/js/api/login-return.js';
import { AccountTypes } from '../js/account-types.js';
import { BUILT_IN_TYPES } from './built-in-types.mjs';
import { fakeBackend, refuse, unreachable } from './fake-backend.mjs';

// /login as a visitor uses it: login-page.js imports nothing, so it runs in a vm whose globals are
// a fake page, and the real session classes talk to fake backends. A module is strict, so the vm
// runs it in strict mode too (Node's vm still lets an undeclared write through when the value is a
// function).
const source = `'use strict';\n${readFileSync(new URL('../js/login-page.js', import.meta.url), 'utf8').replace(/^export /gm, '')}`;
const quiet = { log() {}, warn() {}, error() {} };
const LOGIN_URL = 'https://site.test/preview/login';

// An element with what the page reads and writes. Text set through textContent or innerHTML
// replaces appended children, as in the browser.
function fakeElement() {
  let text = '';
  const classes = new Set();
  const listeners = {};
  const parts = {};
  return {
    value: '', hidden: false, dataset: {}, disabled: false, required: false, placeholder: '', className: '', style: {}, children: [],
    get textContent() { return this.children.length ? this.children.map((node) => (typeof node === 'string' ? node : node.textContent)).join('') : text; },
    set textContent(value) { text = value; this.children = []; },
    get innerHTML() { return text; },
    set innerHTML(value) { text = value; this.children = []; },
    classList: { add: (...names) => names.forEach((name) => classes.add(name)), remove: (...names) => names.forEach((name) => classes.delete(name)), contains: (name) => classes.has(name) },
    addEventListener: (type, listener) => { (listeners[type] ||= []).push(listener); },
    dispatch(type) { for (const listener of listeners[type] || []) listener.call(this, {}); },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { text = ''; this.children = nodes; },
    querySelector(selector) { return (parts[selector] ||= fakeElement()); },
    group: { style: {} },
    closest() { return this.group; },
    focus() {}, checkValidity: () => true, reportValidity() {},
  };
}

// `missing` lists the ids the site's markup leaves out: the browser gives null for them. `answers` is what
// Flask says to the form's own questions, by path; a path that isn't there answers 404.
function startPage({ session, referrer = '', profileEnabled = true, missing = [], answers = {}, ...features }) {
  const elements = new Map();
  const ticks = [];
  const clock = { now: 0 };
  const fetched = [];
  const element = (id) => elements.get(id) ?? elements.set(id, fakeElement()).get(id);
  const link = () => ({ href: '', textContent: '', listeners: {}, addEventListener(type, listener) { this.listeners[type] = listener; } });
  // The page gets a window object of its own, apart from the vm's global, and the tests call the
  // functions the markup calls on it: a page that dropped `window.` from one would fail here.
  const window = { location: { href: LOGIN_URL }, addEventListener() {} };
  const context = vm.createContext({
    // The Login form's button and the sign-up card's button are separate, so a test can watch each.
    document: { referrer, getElementById: (id) => (missing.includes(id) ? null : element(id)), querySelector: (selector) => element(selector === '#pythonForm button[type="submit"]' ? 'login-button' : 'signup-button'), createElement: (tag) => (tag === 'a' ? link() : fakeElement()) },
    window, console: quiet, atob,
    alert: (text) => { throw new Error(`The page alerted: ${text}`); },
    setTimeout: (callback) => { callback(); return 0; }, clearTimeout() {},
    // The lock countdown ticks by hand: page.tick() runs the interval's callback once.
    setInterval: (callback) => { ticks.push(callback); return ticks.length; }, clearInterval(id) { if (id) ticks[id - 1] = null; },
    Date: class extends Date { static now() { return clock.now; } },
    fetch: async (url) => {
      fetched.push(url);
      const answer = answers[url.replace('http://flask.test', '')];
      if (answer instanceof Error) throw answer;
      return { ok: answer !== undefined, status: answer === undefined ? 404 : 200, json: async () => answer };
    },
  });
  vm.runInContext(source, context);
  context.startLoginPage({
    session, pythonURI: 'http://flask.test', javaURI: 'http://spring.test', fetchOptions: {}, GOOGLE_CLIENT_ID: 'client-id',
    loginReturnPath, reverifyNeeded, staffMustVerify, reverify: async () => ({ ok: true, message: '' }),
    SPRING_PASSWORD_RULES, meetsSpringPasswordRules, attachPasswordChecklist() {},
    AccountTypes, builtInTypes: BUILT_IN_TYPES,
    baseurl: '/preview', profileEnabled, ...features,
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const choose = (type) => { element('signupRole').value = type; element('signupRole').dispatch('change'); };
  return {
    element, window, settle, fetched, choose,
    // The account types on offer, as the visitor reads them, and whether a field is asked for.
    offered: () => element('signupRole').children.map((option) => option.textContent),
    asks: (id) => element(id).group.style.display !== 'none' && element(id).required,
    signupShown: () => element('signupCard').style.display !== 'none',
    // Moves the page's clock on and runs each live interval once.
    tick(seconds) { clock.now += seconds * 1000; for (const callback of ticks) callback?.(); },
    async signIn() {
      element('uid').value = 'adalovelace';
      element('password').value = 'secret-Password-1';
      window.loginBoth();
      await settle();
    },
    async signUp(role) {
      const fields = { name: 'Ada Lovelace', signupUid: 'adalovelace', signupSid: '1234567', signupSchool: 'Del Norte', signupEmail: 'ada@example.com', signupPassword: 'Secret-Password-1!', confirmPassword: 'Secret-Password-1!', signupRole: role };
      for (const [id, value] of Object.entries(fields)) element(id).value = value;
      choose(role);
      window.handleSignupSubmit({ preventDefault() {} });
      await settle();
    },
  };
}

const signedIn = (answer = { message: 'signed in' }) => fakeBackend({ 'POST /api/authenticate': answer });
const springAccepts = () => fakeBackend({ 'POST /authenticate': 'Authenticated', 'GET /api/person/get': { id: 42 }, 'POST /api/person/create': { id: 42 } });

test('a Flask-only site hides the Spring status and signs in to /profile', async () => {
  const page = startPage({ session: new FlaskSession({ flask: signedIn() }) });
  assert.equal(page.element('springStatus').style.display, 'none');
  await page.signIn();
  assert.equal(page.window.location.href, '/preview/profile');
});

test('a site without Profile returns to its home after direct login', async () => {
  const page = startPage({ session: new FlaskSession({ flask: signedIn() }), profileEnabled: false });
  await page.signIn();
  assert.equal(page.window.location.href, '/preview/');
});

test('signing in returns to the page the visitor came from, if it is on this site', async () => {
  const page = startPage({ session: new SpringSession({ flask: signedIn(), spring: springAccepts() }), referrer: 'https://site.test/preview/topics/' });
  assert.notEqual(page.element('springStatus').style.display, 'none');
  await page.signIn();
  assert.equal(page.window.location.href, '/preview/topics/');
  // A page outside the site's baseurl is no return path, so the visitor goes to /profile.
  const elsewhere = startPage({ session: new FlaskSession({ flask: signedIn() }), referrer: 'https://site.test/other/' });
  await elsewhere.signIn();
  assert.equal(elsewhere.window.location.href, '/preview/profile');
});

test('a guest goes to the home page, since guests have no profile', async () => {
  const page = startPage({ session: new FlaskSession({ flask: signedIn({ user: { limited: true } }) }) });
  await page.signIn();
  assert.equal(page.window.location.href, '/preview/');
});

test('when only Spring refuses, the page stays and says what will not work', async () => {
  const spring = fakeBackend({ 'POST /authenticate': refuse(401) });
  const page = startPage({ session: new SpringSession({ flask: signedIn(), spring }) });
  await page.signIn();
  assert.equal(page.window.location.href, LOGIN_URL);
  const message = page.element('message');
  assert.match(message.textContent, /^Signed in to Flask, but the Spring server rejected this login, so DMs, calendar and announcements will not work\./);
  const links = message.children.filter((node) => typeof node !== 'string').map(({ href, textContent }) => [textContent, href]);
  assert.deepEqual(links, [['Reset your Spring password', 'http://spring.test/mvc/person/reset'], ['Continue anyway', '/preview/profile']]);
});

test("when Spring has locked the account, the page says so and counts the lock down on the button", async () => {
  const spring = fakeBackend({ 'POST /authenticate': refuse(429, { message: 'Too many failed logins', retryAfterSeconds: 75 }) });
  const page = startPage({ session: new SpringSession({ flask: signedIn(), spring }) });
  page.element('login-button').textContent = 'Login';
  await page.signIn();
  assert.equal(page.window.location.href, LOGIN_URL);
  const message = page.element('message');
  assert.match(message.textContent, /^Signed in to Flask, but DMs, calendar and announcements will not work yet\. Too many wrong passwords: Spring has locked sign-ins to this account on this computer for 1:15\./);
  assert.doesNotMatch(message.textContent, /password may differ/);
  const button = page.element('login-button');
  assert.equal(button.disabled, true);
  assert.equal(button.textContent, 'Try again in 1:15');
  page.tick(70);
  assert.equal(button.textContent, 'Try again in 0:05');
  page.tick(5);
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, 'Login');
  assert.match(message.textContent, /for 0:00\./);
});

test("a wrong password while Spring is locked shows Flask's error and the lock", async () => {
  const spring = fakeBackend({ 'POST /authenticate': refuse(429, { retryAfterSeconds: 600 }) });
  const page = startPage({ session: new SpringSession({ flask: signedIn(refuse(401)), spring }) });
  await page.signIn();
  assert.match(page.element('message').textContent, /^Login error: 401 Too many wrong passwords: .* for 10:00\. Wait for the lock to end, then log in again\. Forgot your password\?/);
  assert.equal(page.element('login-button').disabled, true);
});

test("a wrong password says how many tries are left before the lock", async () => {
  const spring = fakeBackend({ 'POST /authenticate': refuse(401, { message: 'Authentication failed: INVALID_CREDENTIALS', triesLeft: 1, lockMinutes: 5 }) });
  const page = startPage({ session: new SpringSession({ flask: signedIn(refuse(401)), spring }) });
  await page.signIn();
  assert.match(page.element('message').textContent, /^Login error: 401 1 try left before sign-ins to this account lock on this computer for 5 minutes\. Forgot your password\?$/);
  assert.equal(page.element('login-button').disabled, false);
});

test("an older Spring's lock has no time, so the button stays usable", async () => {
  const spring = fakeBackend({ 'POST /authenticate': refuse(429, 'Too many failed logins for this account.') });
  const page = startPage({ session: new SpringSession({ flask: signedIn(), spring }) });
  await page.signIn();
  assert.match(page.element('message').textContent, /locked sign-ins to this account on this computer\. Wait/);
  assert.equal(page.element('login-button').disabled, false);
});

test('a refused or failed sign-in shows the same words as before', async () => {
  const cases = [
    [refuse(401), 'Login error: 401'],
    [refuse(403, { message: 'The Guest Window is closed' }), 'Login error: 403 - The Guest Window is closed'],
    [unreachable(), 'Possible CORS or service down error: TypeError: Failed to fetch'],
  ];
  for (const [answer, words] of cases) {
    const page = startPage({ session: new FlaskSession({ flask: signedIn(answer) }) });
    await page.signIn();
    assert.equal(page.element('message').textContent, words);
    assert.equal(page.window.location.href, LOGIN_URL);
  }
});

test('the Login button is off while signing in, and stays off when the page moves on', async () => {
  // Flask hasn't answered yet: a second click now would send another login to Flask and Spring.
  const waiting = startPage({ session: new FlaskSession({ flask: { request: () => new Promise(() => {}) } }) });
  await waiting.signIn();
  assert.equal(waiting.element('login-button').disabled, true);
  const page = startPage({ session: new SpringSession({ flask: signedIn(), spring: springAccepts() }) });
  await page.signIn();
  assert.equal(page.window.location.href, '/preview/profile');
  assert.equal(page.element('login-button').disabled, true);
});

test('the Login button comes back whenever the page stays put', async () => {
  const stays = {
    'Flask refused': new FlaskSession({ flask: signedIn(refuse(401)) }),
    'Flask unreachable': new FlaskSession({ flask: signedIn(unreachable()) }),
    'only Spring refused': new SpringSession({ flask: signedIn(), spring: fakeBackend({ 'POST /authenticate': refuse(401) }) }),
    'a student must verify with Google again': new FlaskSession({ flask: signedIn({ user: { verification_required: true, verified_by_google: true } }) }),
    'a mentor must ask staff': new FlaskSession({ flask: signedIn({ user: { verification_required: true, verified_by_google: false } }) }),
  };
  for (const [why, session] of Object.entries(stays)) {
    const page = startPage({ session });
    await page.signIn();
    assert.equal(page.window.location.href, LOGIN_URL, why);
    assert.equal(page.element('login-button').disabled, false, why);
  }
});

test('a student whose verification lapsed verifies with Google before going on', async () => {
  const page = startPage({ session: new FlaskSession({ flask: signedIn({ user: { verification_required: true, verified_by_google: true } }) }) });
  await page.signIn();
  assert.equal(page.element('reverify').style.display, 'block');
  assert.equal(page.window.location.href, LOGIN_URL);
  page.window.handleGoogleSignIn({ credential: 'google-id-token' });
  await page.settle();
  assert.equal(page.window.location.href, '/preview/profile');
});

test("a mentor whose verification lapsed is told to ask staff, and can continue", async () => {
  const page = startPage({ session: new FlaskSession({ flask: signedIn({ user: { verification_required: true, verified_by_google: false } }) }) });
  await page.signIn();
  const message = page.element('message');
  assert.equal(message.textContent, 'Your verification has lapsed. Ask your Teacher or Admin to verify your account. Continue');
  message.children[1].listeners.click({ preventDefault() {} });
  assert.equal(page.window.location.href, '/preview/profile');
});

test('sign-up on a Flask-only site shows Flask\'s result alone', async () => {
  const flask = fakeBackend({ 'POST /api/user': { uid: 'adalovelace' } });
  const page = startPage({ session: new FlaskSession({ flask }) });
  await page.signUp('mentor');
  assert.equal(page.element('overallStatus').textContent, '🎉 Account created! You can now login.');
  assert.ok(page.element('flaskStatus').classList.contains('success'));
  // A mentor has no student ID or school, so what was typed there is not sent.
  // The page builds this object inside the vm, so it is copied out before the comparison.
  assert.deepEqual({ ...flask.bodies['POST /api/user'] }, { name: 'Ada Lovelace', uid: 'adalovelace', sid: '', school: '', email: 'ada@example.com', password: 'Secret-Password-1!', accountType: 'mentor' });
});

test('sign-up with Spring shows both results, or why Spring failed', async () => {
  const both = startPage({ session: new SpringSession({ flask: fakeBackend({ 'POST /api/user': { uid: 'adalovelace' } }), spring: springAccepts() }) });
  await both.signUp('mentor');
  assert.equal(both.element('overallStatus').textContent, '🎉 Account created on both backends! You can now login.');
  const spring = fakeBackend({ 'POST /api/person/create': refuse(409, { error: 'uid taken' }) });
  const partial = startPage({ session: new SpringSession({ flask: fakeBackend({ 'POST /api/user': { uid: 'adalovelace' } }), spring }) });
  await partial.signUp('mentor');
  assert.equal(partial.element('overallStatus').textContent, '⚠️ Flask account created, but Spring signup failed: uid taken DMs, calendar and announcements need a working Spring account. Ask your teacher to fix it before logging in.');
  assert.ok(partial.element('springStatus').classList.contains('error'));
});

test('a refused or failed sign-up says why, and never asks Spring', async () => {
  const cases = [
    [refuse(400, { message: 'User adalovelace already exists' }), '❌ Signup failed: User adalovelace already exists Please check your details and try again.'],
    [unreachable(), '❌ Signup failed: Could not reach the server. Check your connection and try again. Please check your details and try again.'],
  ];
  for (const [answer, words] of cases) {
    const spring = springAccepts();
    const page = startPage({ session: new SpringSession({ flask: fakeBackend({ 'POST /api/user': answer }), spring }) });
    await page.signUp('mentor');
    assert.equal(page.element('overallStatus').textContent, words);
    assert.deepEqual(spring.calls, []);
  }
});

const googleToken = (email) => `header.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.signature`;

test('a student signs up only after Google confirms a school email', async () => {
  const flask = fakeBackend({ 'POST /api/user': { uid: 'adalovelace' } });
  const page = startPage({ session: new FlaskSession({ flask }) });
  await page.signUp('student');
  assert.equal(page.element('oauth-verification').style.display, 'block');
  page.window.handleGoogleSignIn({ credential: googleToken('ada@gmail.com') });
  await page.settle();
  assert.equal(page.element('google-prompt').textContent, "Please sign in with your school Google account to verify you're a Poway USD student or teacher."
    + 'You must use an email ending in @stu.powayusd.com or @powayusd.com');
  assert.equal(page.element('oauth-status').textContent, '❌ You must use your school email address ending with @stu.powayusd.com or @powayusd.com');
  assert.equal(page.element('oauth-status').children[0].className, 'oauth-error');
  assert.deepEqual(flask.calls, []);
  const token = googleToken('ada@stu.powayusd.com');
  page.window.handleGoogleSignIn({ credential: token });
  await page.settle();
  assert.equal(page.element('overallStatus').textContent, '🎉 Account created! You can now login.');
  assert.deepEqual({ ...flask.bodies['POST /api/user'] }, { name: 'Ada Lovelace', uid: 'adalovelace', sid: '1234567', school: 'Del Norte', email: 'ada@example.com', password: 'Secret-Password-1!', accountType: 'student', idToken: token });
});

test('a guest sign-up on a Spring site creates only the Flask account', async () => {
  const spring = springAccepts();
  const answers = { '/api/guest/window': { open: true, closes_at: '2026-12-30T23:45:00' } };
  const page = startPage({ session: new SpringSession({ flask: fakeBackend({ 'POST /api/user': { uid: 'guest1' } }), spring }), answers });
  await page.settle();
  await page.signUp('guest');
  assert.equal(page.element('springStatus').style.display, 'none');
  assert.equal(page.element('overallStatus').textContent, '🎉 Account created! You can now login.');
  assert.deepEqual(spring.calls, []);
});

// An OCS kit: no Google check, and no student ID or high school without courses.
const GOOGLE_IDS = ['reverify', 'reverify-status', 'oauth-verification', 'google-prompt', 'oauth-status'];
const SCHOOL_IDS = ['signupSid', 'signupSchool'];
const kit = { schoolVerification: false, coursesEnabled: false, missing: [...GOOGLE_IDS, ...SCHOOL_IDS] };

test('on a kit, a student signs up without Google, a student ID or a high school', async () => {
  const flask = fakeBackend({ 'POST /api/user': { uid: 'adalovelace', active: true } });
  const page = startPage({ session: new FlaskSession({ flask }), ...kit });
  await page.signUp('student');
  assert.equal(page.element('overallStatus').textContent, '🎉 Account created! You can now login.');
  assert.deepEqual({ ...flask.bodies['POST /api/user'] }, { name: 'Ada Lovelace', uid: 'adalovelace', sid: '', school: '', email: 'ada@example.com', password: 'Secret-Password-1!', accountType: 'student' });
});

test('a kit with courses still asks for the student ID and high school, but not for Google', async () => {
  const flask = fakeBackend({ 'POST /api/user': { uid: 'adalovelace' } });
  const page = startPage({ session: new SpringSession({ flask, spring: springAccepts() }), schoolVerification: false, missing: GOOGLE_IDS });
  await page.signUp('student');
  assert.equal(flask.bodies['POST /api/user'].sid, '1234567');
  assert.equal(flask.bodies['POST /api/user'].school, 'Del Norte');
  assert.ok(page.fetched.includes('http://flask.test/api/signup-options'));
});

// What Flask sends (GET /api/signup-options) for our own site on Dec 30, 2026.
const type = (id, label, rules = {}) => ({ id, label, asks_school: true, email_required: true, spring_account: true, google_step: false, google_domains: [], google_prompt: null, requires_open_window: false, note: null, ...rules });
const STUDENT = type('student', 'I am a Student', { google_step: true, google_domains: ['stu.powayusd.com', 'powayusd.com'], google_prompt: "Please sign in with your school Google account to verify you're a Poway USD student or teacher." });
const MENTOR = type('mentor', 'I am a Mentor', { asks_school: false });
const GUEST = type('guest', 'I am a guest', { asks_school: false, email_required: false, spring_account: false, requires_open_window: true, note: 'A guest can look around.' });
const flaskSends = (account_types, { open = false, closes_at = '2026-12-30T23:45:00', ...options } = {}) => ({
  '/api/signup-options': { schools: [{ name: 'Del Norte High School', label: 'Del Norte' }], account_types, default_account_type: account_types[0]?.id, ...options },
  '/api/guest/window': { open, closes_at: open ? closes_at : null },
});
const formOf = async (answers, settings = {}) => {
  const page = startPage({ session: new SpringSession({ flask: signedIn(), spring: springAccepts() }), answers, ...settings });
  await page.settle();
  return page;
};

test("the form offers Flask's account types under Flask's names, and a guest only while the window is open", async () => {
  const closed = await formOf(flaskSends([STUDENT, MENTOR, GUEST]));
  assert.deepEqual(closed.offered(), ['I am a Student', 'I am a Mentor']);
  assert.equal(closed.element('signupRole').value, 'student');
  const open = await formOf(flaskSends([STUDENT, MENTOR, GUEST], { open: true }));
  assert.deepEqual(open.offered(), ['I am a Student', 'I am a Mentor', 'I am a guest']);
  assert.equal(open.element('signup-note').hidden, true);
  open.choose('guest');
  assert.equal(open.element('signup-note').hidden, false);
  assert.equal(open.element('signup-note').textContent, 'A guest can look around.');
  assert.equal(open.element('signup-window').hidden, false);
  assert.equal(open.element('signup-closes').textContent, new Date('2026-12-30T23:45:00Z').toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  open.choose('mentor');
  assert.equal(open.element('signup-note').hidden, true);
  assert.equal(open.element('signup-window').hidden, true);
});

test('each type asks only for what it needs', async () => {
  const page = await formOf(flaskSends([STUDENT, MENTOR, GUEST], { open: true }));
  const asks = (id) => { page.choose(id); return { sid: page.asks('signupSid'), school: page.asks('signupSchool'), email: page.element('signupEmail').required, spring: page.element('springStatus').style.display !== 'none' }; };
  assert.deepEqual(asks('student'), { sid: true, school: true, email: true, spring: true });
  assert.deepEqual(asks('mentor'), { sid: false, school: false, email: true, spring: true });
  assert.deepEqual(asks('guest'), { sid: false, school: false, email: false, spring: false });
  assert.match(page.element('signupEmail').placeholder, /optional/);
  assert.deepEqual(asks('student'), { sid: true, school: true, email: true, spring: true });
  assert.doesNotMatch(page.element('signupEmail').placeholder, /optional/);
});

test("a Business site's names and a type Flask adds need no change to the page", async () => {
  const flask = fakeBackend({ 'POST /api/user': { uid: 'adalovelace', active: false } });
  const spring = springAccepts();
  const names = [type('member', 'I am a User', { asks_school: false }), type('advisor', 'I am an Advisor', { asks_school: false, note: 'Advisors help a team.' })];
  const page = startPage({ session: new SpringSession({ flask, spring }), answers: flaskSends(names), schoolVerification: false, missing: GOOGLE_IDS });
  await page.settle();
  assert.deepEqual(page.offered(), ['I am a User', 'I am an Advisor']);
  assert.equal(page.element('signupRole').value, 'member', "Flask's default, since the page's own first type is gone");
  await page.signUp('advisor');
  assert.equal(flask.bodies['POST /api/user'].accountType, 'advisor');
  assert.equal(flask.bodies['POST /api/user'].sid, '');
  assert.deepEqual(spring.calls, ['POST /api/person/create']);
  assert.match(page.element('overallStatus').textContent, /has to approve it/);
});

test("another school's Education site uses that school's email domains and words", async () => {
  const flask = fakeBackend({ 'POST /api/user': { uid: 'adalovelace' } });
  const student = type('student', 'I am a Student', { google_step: true, google_domains: ['students.example.org'], google_prompt: 'Use your Example High account.' });
  const page = startPage({ session: new FlaskSession({ flask }), answers: flaskSends([student]) });
  await page.settle();
  await page.signUp('student');
  assert.equal(page.element('google-prompt').textContent, 'Use your Example High account.You must use an email ending in @students.example.org');
  for (const email of ['ada@stu.powayusd.com', 'ada@notstudents.example.org']) {
    page.window.handleGoogleSignIn({ credential: googleToken(email) });
    await page.settle();
    assert.equal(page.element('oauth-status').textContent, '❌ You must use your school email address ending with @students.example.org', email);
  }
  assert.deepEqual(flask.calls, []);
  page.window.handleGoogleSignIn({ credential: googleToken('ada@students.example.org') });
  await page.settle();
  assert.equal(page.element('overallStatus').textContent, '🎉 Account created! You can now login.');
});

test('a site that only has guests hides Sign Up until the window is open', async () => {
  const shown = async (settings) => (await formOf(flaskSends([GUEST], settings), kit)).signupShown();
  assert.equal(await shown({ open: false }), false);
  assert.equal(await shown({ open: true }), true);
  const page = await formOf(flaskSends([GUEST], { open: true }), kit);
  assert.deepEqual(page.offered(), ['I am a guest']);
  assert.equal(page.element('signup-note').hidden, false, 'the only type is already chosen');
});

test("without a usable answer from Flask, the page's own types still work", async () => {
  const unusable = [
    {}, { '/api/signup-options': new TypeError('Failed to fetch'), '/api/guest/window': new TypeError('Failed to fetch') },
    { '/api/signup-options': null }, { '/api/signup-options': '<html>' }, { '/api/signup-options': { schools: [] } },
    { '/api/signup-options': { account_types: [] } }, { '/api/signup-options': { account_types: [{ id: 'x' }, null] } },
  ];
  for (const answers of unusable) {
    const page = await formOf(answers);
    assert.deepEqual(page.offered(), ['I am a Student', 'I am a Mentor'], JSON.stringify(answers));
    assert.equal(page.signupShown(), true);
  }
  // A Flask that has the Guest Window but not this list yet.
  const older = await formOf({ '/api/guest/window': { open: true, closes_at: 'soon' } });
  assert.deepEqual(older.offered(), ['I am a Student', 'I am a Mentor', 'I am a guest']);
  older.choose('guest');
  assert.equal(older.element('signup-window').hidden, true, 'no closing time to show');
});

test('a type picked before Flask answers stays picked, and a sign-up under way keeps its type', async () => {
  const page = startPage({ session: new FlaskSession({ flask: signedIn() }), answers: flaskSends([STUDENT, MENTOR]) });
  page.choose('mentor');
  await page.settle();
  assert.equal(page.element('signupRole').value, 'mentor');
  assert.equal(page.asks('signupSid'), false);
  // The visitor sends the form at once, and Flask's list then has no such type.
  const spring = springAccepts();
  const early = startPage({ session: new SpringSession({ flask: fakeBackend({ 'POST /api/user': { uid: 'guest1' } }), spring }), answers: flaskSends([STUDENT, MENTOR]) });
  await early.signUp('guest');
  assert.deepEqual(spring.calls, []);
  assert.equal(early.element('overallStatus').textContent, '🎉 Account created! You can now login.');
});

test("the words Flask sends are shown as text", async () => {
  const page = await formOf(flaskSends([type('x', '<img src=x onerror=alert(1)>', { note: '<b>hi</b>' })]));
  assert.deepEqual(page.offered(), ['<img src=x onerror=alert(1)>']);
  assert.equal(page.element('signup-note').textContent, '<b>hi</b>');
  const google = startPage({ session: new FlaskSession({ flask: signedIn() }), answers: flaskSends([type('x', 'X', { google_step: true, google_domains: ['<i>.example'], google_prompt: '<b>hi</b>' })]) });
  await google.settle();
  await google.signUp('x');
  google.window.handleGoogleSignIn({ credential: googleToken('<u>@gmail.com') });
  assert.match(google.element('google-prompt').textContent, /^<b>hi<\/b>.*@<i>\.example$/);
  assert.match(google.element('oauth-status').textContent, /@<i>\.example$/);
  for (const id of ['google-prompt', 'oauth-status']) assert.equal(google.element(id).innerHTML, '', `${id} got markup`);
});

test('sign-up says when an admin has to approve the account first', async () => {
  const waiting = () => fakeBackend({ 'POST /api/user': { uid: 'adalovelace', active: false } });
  const flaskOnly = startPage({ session: new FlaskSession({ flask: waiting() }), ...kit });
  await flaskOnly.signUp('student');
  assert.equal(flaskOnly.element('overallStatus').textContent, '🎉 Account created! An admin of this site has to approve it before you can use it.');
  const both = startPage({ session: new SpringSession({ flask: waiting(), spring: springAccepts() }) });
  await both.signUp('mentor');
  assert.equal(both.element('overallStatus').textContent, '🎉 Account created on both backends! An admin of this site has to approve it before you can use it.');
});

test("someone who logs in before their account is approved is told so, and can continue", async () => {
  for (const settings of [{}, kit]) {
    const page = startPage({ session: new FlaskSession({ flask: signedIn({ user: { active: false, verification_required: false } }) }), ...settings });
    await page.signIn();
    const message = page.element('message');
    assert.equal(message.textContent, "Your account isn't approved yet. An admin of this site has to approve it before you can use it. Continue");
    assert.equal(page.window.location.href, LOGIN_URL);
    message.children[1].listeners.click({ preventDefault() {} });
    assert.equal(page.window.location.href, '/preview/profile');
  }
});

test('on a kit, a lapsed verification is for staff, since there is no Google button', async () => {
  const page = startPage({ session: new FlaskSession({ flask: signedIn({ user: { verification_required: true, verified_by_google: true } }) }), ...kit });
  await page.signIn();
  const message = page.element('message');
  assert.equal(message.textContent, 'Your verification has lapsed. Ask your Teacher or Admin to verify your account. Continue');
  message.children[1].listeners.click({ preventDefault() {} });
  assert.equal(page.window.location.href, '/preview/profile');
});

test('a new account is announced once Flask has created it, and a guest or a refused sign-up is not', async () => {
  const signUp = async (role, answer) => {
    const announced = [];
    const page = startPage({
      session: new FlaskSession({ flask: fakeBackend({ 'POST /api/user': answer }) }),
      schoolVerification: false, onSignedUp: (uid) => announced.push(uid),
    });
    await page.signUp(role);
    return announced;
  };
  assert.deepEqual(await signUp('student', { message: 'created' }), ['adalovelace']);
  assert.deepEqual(await signUp('mentor', { message: 'created' }), ['adalovelace']);
  assert.deepEqual(await signUp('guest', { message: 'created' }), []);
  assert.deepEqual(await signUp('student', refuse(409)), []);
});
