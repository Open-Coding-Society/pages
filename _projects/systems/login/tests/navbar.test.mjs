import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inspect } from 'node:util';
import vm from 'node:vm';
import { FlaskSession, SpringSession } from '../js/session.js';
import { fakeBackend, refuse, unreachable } from './fake-backend.mjs';

// The header passes the two classes that keep a student's theme and runner work in the browser. The
// preferences module reads window as it loads.
globalThis.window ??= {};
const { FormatConverter, PreferencesStore } = await import('../../../../assets/js/pages/dashboard/preferences.js');
const { StorageManager } = await import('../../../../assets/js/pages/runners/core/StorageManager.js');

// navbar-login.js imports nothing, so it runs in a vm whose globals are a fake page. A module is
// strict, so the vm runs it in strict mode too: a write to an undeclared variable throws, as in the
// browser (Node's vm still lets one through when the value is a function).
const source = `'use strict';\n${readFileSync(new URL('../js/navbar-login.js', import.meta.url), 'utf8').replace(/^export /gm, '')}`;
const ada = { uid: 'adalovelace', name: 'Ada Lovelace', roles: [{ name: 'Student' }] };

// The parts of the site header the navbar touches: #loginArea (whose account menu button shows
// the name, as the browser would parse it), the .trigger nav and its course link.
// `runners` are the datasets of the page's runners.
function fakePage(runners = []) {
  const listeners = {};
  const button = { textContent: '', title: '', addEventListener() {}, contains: () => false };
  const menu = { added: [], prepend(link) { this.added.push(link); }, classList: { toggle() {}, add() {} }, contains: () => false };
  let html = '';
  const loginArea = {
    style: {},
    get innerHTML() { return html; },
    set innerHTML(value) {
      html = value;
      button.textContent = (value.match(/<button[^>]*>([^<]*)<\/button>/) || [])[1] ?? '';
    },
    querySelector: (selector) => (html.includes('dropdown') ? { '.dropbtn': button, '.dropdown-content': menu }[selector] : null) ?? null,
  };
  const courseLink = { dataset: { defaultCourse: 'csse' }, href: '', textContent: '' };
  const document = {
    addEventListener: (type, listener) => { (listeners[type] ||= []).push(listener); },
    querySelector: (selector) => ({ '#loginArea': loginArea, '.trigger': { querySelectorAll: () => [courseLink] } })[selector] ?? null,
    querySelectorAll: (selector) => (selector === '[data-storage-key]' ? runners.map((dataset) => ({ dataset })) : [courseLink]),
    createElement: () => ({ href: '', textContent: '' }),
  };
  return { document, listeners, loginArea, button, menu };
}

// Starts the navbar the way the site header does, loads the page, and waits for it to settle.
// `preferences` is Spring's answer to the theme request (without it, a 404), `saved` is what this
// browser's localStorage already holds, and `classes` is Flask's list of the student's classes.
// Everything printed to the console while the navbar starts is kept in `printed`: the navbar's
// own logs, and those of the session it was given, which runs outside the vm.
async function startNavbar({ session, spring = null, preferences, saved = {}, classes = [], courseEnabled = true, profileEnabled = true, runners }) {
  const page = fakePage(runners);
  const theme = { applied: [], resets: 0, applyPreferences(prefs) { this.applied.push(prefs); }, resetPreferences() { this.resets += 1; } };
  let reloads = 0;
  const window = { location: { href: 'https://site.test/preview/', reload: () => { reloads += 1; } }, SitePreferences: theme };
  const fetched = [];
  const storage = new Map(Object.entries(saved));
  const methods = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key) };
  const localStorage = new Proxy({}, { // like a browser's, its keys are properties too
    get: (_, key) => methods[key] ?? storage.get(key), set: (_, key, value) => storage.set(key, value),
    ownKeys: () => [...storage.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  });
  const returns = [];
  const printed = [];
  const print = (...args) => printed.push(args.map((arg) => (typeof arg === 'string' ? arg : inspect(arg, { depth: null }))).join(' '));
  const fetch = async (url, options) => {
    fetched.push({ url, options });
    if (url.endsWith('/api/user/class')) return { ok: true, json: async () => ({ class: classes }) };
    if (url.endsWith('/api/user/preferences') && preferences) return { ok: true, json: async () => preferences };
    return { ok: false, status: 404 };
  };
  // The navbar itself gets no localStorage: only the two classes may use it.
  const context = vm.createContext({
    document: page.document, window, console: { log: print, info: print, debug: print, warn: print, error: print }, setTimeout, fetch,
  });
  Object.assign(globalThis, { window, fetch });
  Object.defineProperty(globalThis, 'localStorage', { value: localStorage, configurable: true });
  const realConsole = { log: console.log, info: console.info, debug: console.debug, warn: console.warn, error: console.error };
  Object.assign(console, { log: print, info: print, debug: print, warn: print, error: print });
  try {
    vm.runInContext(source, context);
    context.startNavbarLogin({
      session, spring, baseurl: '/preview', pythonURI: 'http://flask.test', fetchOptions: {},
      addLoginReturn: (...args) => returns.push(args), StorageManager, PreferencesStore,
      courseEntry: courseEnabled ? { savedCourse: () => null, selectEntryCourse: (classes, saved, fallback) => fallback, courseEntryUrl: (base, course) => `${base}/navigation/courses/${course}/` } : null,
      profileEnabled,
    });
    for (const listener of page.listeners.DOMContentLoaded) listener();
    await new Promise((resolve) => setTimeout(resolve));
  } finally {
    Object.assign(console, realConsole);
  }
  return { ...page, window, fetched, storage, returns, printed, reloads };
}

const springBackend = { baseUrl: 'http://spring.test', fetchOptions: { credentials: 'include' } };

test('a Flask-only navbar shows the account menu and never asks Spring', async () => {
  const flask = fakeBackend({ 'GET /api/id': ada });
  const { loginArea, button, menu, window, fetched } = await startNavbar({ session: new FlaskSession({ flask }) });
  assert.equal(window.user, ada);
  assert.equal(button.textContent, 'Ada Lovelace');
  assert.match(loginArea.innerHTML, /Roles: Student/);
  assert.match(loginArea.innerHTML, /href="\/preview\/profile">Profile</);
  assert.match(loginArea.innerHTML, /href="\/preview\/logout">Logout</);
  assert.equal(loginArea.style.opacity, '1');
  assert.deepEqual(menu.added, []);
  assert.deepEqual(flask.calls, ['GET /api/id']);
  assert.deepEqual(fetched.map(({ url }) => url), ['http://flask.test/api/user/class']);
});

test('a site without Courses or Profile avoids their navigation and enrollment request', async () => {
  const flask = fakeBackend({ 'GET /api/id': ada });
  const { loginArea, fetched } = await startNavbar({ session: new FlaskSession({ flask }), courseEnabled: false, profileEnabled: false });
  assert.doesNotMatch(loginArea.innerHTML, /\/profile/);
  assert.match(loginArea.innerHTML, /\/logout/);
  assert.deepEqual(fetched, []);
});

// The navbar runs on every page, so anything it prints shows in the console of every page a student
// opens while signed in.
test("the navbar never prints the student's account or classes to the console", async () => {
  const account = { ...ada, email: 'ada@school.test', sid: '9100100' };
  const flask = () => fakeBackend({ 'GET /api/id': account });
  const sites = [
    { session: new FlaskSession({ flask: flask() }), spring: null },
    { session: new SpringSession({ flask: flask(), spring: fakeBackend({ 'GET /api/person/get': { id: 42, email: 'ada@school.test' } }) }), spring: springBackend },
  ];
  for (const { session, spring } of sites) {
    const { printed, window } = await startNavbar({ session, spring, classes: ['csa-period-3'] });
    assert.equal(window.user?.uid, 'adalovelace', 'the navbar should have signed in, or this test proves nothing');
    for (const detail of ['adalovelace', 'Ada Lovelace', 'ada@school.test', '9100100', 'csa-period-3']) {
      assert.equal(printed.some((line) => line.includes(detail)), false, `the console shows ${detail}:\n${printed.join('\n')}`);
    }
  }
});

test('the navbar warns in the account menu when Spring has not signed this browser in', async () => {
  const flask = fakeBackend({ 'GET /api/id': ada });
  const spring = fakeBackend({ 'GET /api/person/get': refuse(401, null, 'GET', '/api/person/get') });
  const { button, menu } = await startNavbar({ session: new SpringSession({ flask, spring }), spring: springBackend });
  assert.equal(button.textContent, '⚠️ Ada Lovelace');
  assert.equal(button.title, 'Not signed in to Spring: DMs, calendar and announcements will not load');
  assert.deepEqual(menu.added, [{ href: '/preview/login', textContent: '⚠️ Spring sign-in failed. Log in again' }]);
});

test('the navbar adds no warning when Spring has signed this browser in', async () => {
  const flask = fakeBackend({ 'GET /api/id': ada });
  const spring = fakeBackend({ 'GET /api/person/get': { id: 42 } });
  const { button, menu } = await startNavbar({ session: new SpringSession({ flask, spring }), spring: springBackend });
  assert.equal(button.textContent, 'Ada Lovelace');
  assert.deepEqual(menu.added, []);
  // Signed in to Spring, so it also asks about new failed sign-ins (none here).
  assert.deepEqual(spring.calls, ['GET /api/person/get', 'GET /api/login-activity']);
});

test('the navbar adds no warning when Spring cannot be reached, since nothing is known', async () => {
  const flask = fakeBackend({ 'GET /api/id': ada });
  const spring = fakeBackend({ 'GET /api/person/get': unreachable() });
  const { button, menu } = await startNavbar({ session: new SpringSession({ flask, spring }), spring: springBackend });
  assert.equal(button.textContent, 'Ada Lovelace');
  assert.deepEqual(menu.added, []);
});

test("the navbar loads the student's theme from Spring when this browser held someone else's", async () => {
  const session = () => new SpringSession({ flask: fakeBackend({ 'GET /api/id': ada }), spring: fakeBackend({ 'GET /api/person/get': { id: 42 } }) });
  const saved = { id: 7, backgroundColor: '#111111', textColor: '#eeeeee' };
  const theme = FormatConverter.toFrontend(saved);
  const { fetched, storage, window } = await startNavbar({ session: session(), spring: springBackend, preferences: saved, saved: { sitePreferencesOwner: 'grace' } });
  const request = fetched.find(({ url }) => url === 'http://spring.test/api/user/preferences');
  assert.equal(request.options, springBackend.fetchOptions);
  assert.equal(storage.get('sitePreferencesOwner'), 'adalovelace');
  assert.equal(storage.get('sitePreferences'), JSON.stringify(theme));
  assert.deepEqual(window.SitePreferences.applied, [theme]);
  // A browser that already holds this student's theme doesn't ask again.
  const again = await startNavbar({ session: session(), spring: springBackend, preferences: saved, saved: { sitePreferencesOwner: 'adalovelace' } });
  assert.equal(again.fetched.some(({ url }) => url.endsWith('/api/user/preferences')), false);
});

test("the navbar drops the previous student's theme when the new one has none saved", async () => {
  const session = new SpringSession({ flask: fakeBackend({ 'GET /api/id': ada }), spring: fakeBackend({ 'GET /api/person/get': { id: 42 } }) });
  const before = { sitePreferencesOwner: 'grace', sitePreferences: '{"bg":"#000000"}', siteThemeDecor: 'snow' };
  const { storage, window } = await startNavbar({ session, spring: springBackend, preferences: { id: 7 }, saved: before });
  assert.equal(storage.get('sitePreferencesOwner'), 'adalovelace');
  assert.equal(storage.has('sitePreferences'), false);
  assert.equal(storage.has('siteThemeDecor'), false);
  assert.equal(window.SitePreferences.resets, 1);
});

test("the navbar keeps a theme this browser had before anyone's sign-in was synced", async () => {
  const session = new SpringSession({ flask: fakeBackend({ 'GET /api/id': ada }), spring: fakeBackend({ 'GET /api/person/get': { id: 42 } }) });
  const { storage, window } = await startNavbar({ session, spring: springBackend, preferences: { id: 7 }, saved: { sitePreferences: '{"bg":"#000000"}' } });
  assert.equal(storage.get('sitePreferencesOwner'), 'adalovelace');
  assert.equal(storage.get('sitePreferences'), '{"bg":"#000000"}');
  assert.equal(window.SitePreferences.resets, 0);
});

// A visit to a lesson: the key its runner saves under, and how often the page starts again.
async function lesson(user, saved) {
  const runners = [{ storageKey: '_lesson_questions' }];
  const { storage, reloads } = await startNavbar({ session: new FlaskSession({ flask: fakeBackend({ 'GET /api/id': user }) }), saved: Object.fromEntries(saved), runners });
  return { key: runners[0].storageKey, storage, reloads };
}
const grace = { uid: 'grace', name: 'Grace Hopper' };
const NOBODY = refuse(401, null, 'GET', '/api/id');

test('each student saves under their own user ID, and a page that shows somebody else starts again once', async () => {
  const before = new Map([['runnersSaveAs', 'adalovelace'], ['adalovelace:_lesson_questions', 'A'], ['_lesson_questions', 'from before']]);
  for (const reply of [ada, NOBODY, unreachable()]) { // a login that ran out, or Flask away, keeps her work on the page
    const { key, reloads } = await lesson(reply, before);
    assert.deepEqual([key, reloads], ['adalovelace:_lesson_questions', 0]);
  }
  const first = await lesson(grace, before);
  assert.equal(first.reloads, 1);
  const second = await lesson(grace, first.storage);
  assert.deepEqual([second.key, second.reloads, second.storage.get(second.key)], ['grace:_lesson_questions', 0, undefined], 'nothing of Ada, or of nobody knows whom');
  assert.equal(second.storage.get('adalovelace:_lesson_questions'), 'A');
});

test('a page that opened as a guest starts again, also when another tab was first to note who signed in', async () => {
  await lesson(NOBODY, new Map());
  localStorage.setItem('runnersSaveAs', 'adalovelace');
  assert.equal(StorageManager.signIn('adalovelace'), true);
});

test('what a student did before signing in becomes theirs, but never replaces what they have', async () => {
  const guest = await lesson(NOBODY, new Map([['grace:_lesson_code', 'hers'], ['guest:_lesson_code', 'new']]));
  assert.deepEqual([guest.key, guest.reloads], ['guest:_lesson_questions', 0]);
  const { storage } = await lesson(grace, (await lesson(grace, guest.storage.set(guest.key, 'B'))).storage);
  assert.deepEqual([storage.get('grace:_lesson_questions'), storage.get('grace:_lesson_code')], ['B', 'hers']);
  assert.deepEqual([...storage.keys()].filter((key) => key.startsWith('guest:')), []);
});

test('a strange answer about who is signed in changes nothing, and a logout ends with no ID', async () => {
  const { storage, reloads } = await lesson({ message: 'odd' }, new Map());
  assert.deepEqual([storage.size, reloads], [0, 0]);
  const signedIn = await lesson(ada, new Map());
  StorageManager.signOut();
  assert.equal((await lesson(NOBODY, signedIn.storage)).key, 'guest:_lesson_questions');
  for (const page of ['../pages/logout.md', '../../microblog/pages/review.md']) {
    const text = readFileSync(new URL(page, import.meta.url), 'utf8');
    assert.match(text, /import \{ StorageManager \}[^]*StorageManager\.signOut\(\)/, page);
    assert.doesNotMatch(text, /localStorage/, page);
  }
});

test('the navbar adds the return path to a login link when it is clicked', async () => {
  const { listeners, returns, window } = await startNavbar({ session: new FlaskSession({ flask: fakeBackend({ 'GET /api/id': ada }) }) });
  const link = { href: '/preview/login' };
  listeners.click[0]({ target: { closest: (selector) => (selector === 'a[href]' ? link : null) } });
  listeners.click[0]({ target: { closest: () => null } });
  assert.deepEqual(returns, [[link, window.location.href, '/preview']]);
});

test('a guest has no Spring account, so the navbar never checks Spring for one', async () => {
  const flask = fakeBackend({ 'GET /api/id': { ...ada, limited: true } });
  const spring = fakeBackend();
  const { button } = await startNavbar({ session: new SpringSession({ flask, spring }), spring: { baseUrl: 'http://spring.test', fetchOptions: {} } });
  assert.equal(button.textContent, 'Ada Lovelace');
  assert.deepEqual(spring.calls, []);
});

test('a signed-out navbar shows the Login link', async () => {
  const flask = fakeBackend({ 'GET /api/id': refuse(401, null, 'GET', '/api/id') });
  const { loginArea, window } = await startNavbar({ session: new FlaskSession({ flask }) });
  assert.equal(window.user, null);
  assert.equal(loginArea.innerHTML, '<a href="/preview/login">Login</a>');
});

test('new failed sign-ins put a warning in the account menu that opens the Security card', async () => {
  const flask = fakeBackend({ 'GET /api/id': ada });
  const spring = fakeBackend({ 'GET /api/person/get': { id: 42 }, 'GET /api/login-activity': { events: [], unseenFailures: 3 } });
  const { button, menu, printed } = await startNavbar({ session: new SpringSession({ flask, spring }), spring: springBackend });
  assert.equal(button.textContent, '⚠️ Ada Lovelace');
  assert.match(button.title, /^3 failed sign-ins on your account\./);
  assert.deepEqual(menu.added, [{ href: '/preview/profile#security', textContent: '⚠️ 3 failed sign-ins on your account: check Security' }]);
  assert.ok(spring.calls.includes('GET /api/login-activity'));
  assert.ok(!printed.some((line) => line.includes('Sign-in activity')), printed.join('\n'));
});

test('no new failed sign-ins, or a Spring without the route, leaves the menu alone', async () => {
  for (const answer of [{ events: [], unseenFailures: 0 }, refuse(404, null, 'GET', '/api/login-activity')]) {
    const flask = fakeBackend({ 'GET /api/id': ada });
    const spring = fakeBackend({ 'GET /api/person/get': { id: 42 }, 'GET /api/login-activity': answer });
    const { button, menu, printed } = await startNavbar({ session: new SpringSession({ flask, spring }), spring: springBackend });
    assert.equal(button.textContent, 'Ada Lovelace');
    assert.deepEqual(menu.added, []);
    assert.ok(!printed.some((line) => line.includes('Sign-in activity')), printed.join('\n'));
  }
});

test('a site without Profile does not check sign-ins, since there is no Security card to open', async () => {
  const flask = fakeBackend({ 'GET /api/id': ada });
  const spring = fakeBackend({ 'GET /api/person/get': { id: 42 }, 'GET /api/login-activity': { unseenFailures: 2 } });
  const { menu } = await startNavbar({ session: new SpringSession({ flask, spring }), spring: springBackend, profileEnabled: false });
  assert.deepEqual(menu.added, []);
  assert.ok(!spring.calls.includes('GET /api/login-activity'));
});
