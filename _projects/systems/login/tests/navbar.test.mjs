import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inspect } from 'node:util';
import vm from 'node:vm';
import { FlaskSession, SpringSession } from '../js/session.js';
import { fakeBackend, refuse, unreachable } from './fake-backend.mjs';

// The header passes the dashboard's FormatConverter, which turns Spring's saved preferences into the
// theme engine's shape (null when no colors are saved). Its module reads window as it loads.
globalThis.window ??= {};
const { FormatConverter } = await import('../../../../assets/js/pages/dashboard/preferences.js');

// navbar-login.js imports nothing, so it runs in a vm whose globals are a fake page. A module is
// strict, so the vm runs it in strict mode too: a write to an undeclared variable throws, as in the
// browser (Node's vm still lets one through when the value is a function).
const source = `'use strict';\n${readFileSync(new URL('../js/navbar-login.js', import.meta.url), 'utf8').replace(/^export /gm, '')}`;
const ada = { id: 5, uid: 'adalovelace', name: 'Ada Lovelace', roles: [{ name: 'Student' }] };

// The parts of the site header the navbar touches: #loginArea (whose account menu button shows
// the name, as the browser would parse it), the .trigger nav and its course link.
// `runners` are the data-storage-key values of the page's runners, or their whole dataset.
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
    querySelectorAll: (selector) => (selector === '[data-storage-key]' ? runners.map((runner) => ({ dataset: runner.storageKey ? runner : { storageKey: runner } })) : [courseLink]),
    createElement: () => ({ href: '', textContent: '' }),
  };
  return { document, listeners, loginArea, button, menu };
}

// Starts the navbar the way the site header does, loads the page, and waits for it to settle.
// `preferences` is Spring's answer to the theme request (without it, a 404), `saved` is what this
// browser's localStorage already holds, and `classes` is Flask's list of the student's classes.
// Everything printed to the console while the navbar starts is kept in `printed`: the navbar's
// own logs, and those of the session it was given, which runs outside the vm.
async function startNavbar({ session, spring = null, preferences, saved = {}, classes = [], courseEnabled = true, profileEnabled = true, runners, room = Infinity }) {
  const page = fakePage(runners);
  const theme = { applied: [], resets: 0, applyPreferences(prefs) { this.applied.push(prefs); }, resetPreferences() { this.resets += 1; } };
  const windowListeners = {};
  let reloads = 0;
  const window = {
    location: { href: 'https://site.test/preview/', reload: () => { reloads += 1; } }, SitePreferences: theme,
    addEventListener: (type, listener) => { (windowListeners[type] ||= []).push(listener); },
  };
  const fetched = [];
  const storage = new Map(Object.entries(saved));
  // Like a browser's, storage is full when keys and values together pass its size.
  const setItem = (key, value) => {
    const used = [...storage].reduce((sum, [k, v]) => sum + (k === key ? 0 : k.length + v.length), 0);
    if (used + key.length + String(value).length > room) throw new Error('QuotaExceededError');
    storage.set(key, String(value));
  };
  const returns = [];
  const printed = [];
  const print = (...args) => printed.push(args.map((arg) => (typeof arg === 'string' ? arg : inspect(arg, { depth: null }))).join(' '));
  const context = vm.createContext({
    document: page.document, window, console: { log: print, info: print, debug: print, warn: print, error: print }, setTimeout,
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem, removeItem: (key) => storage.delete(key), key: (i) => [...storage.keys()][i] ?? null, get length() { return storage.size; } },
    fetch: async (url, options) => {
      fetched.push({ url, options });
      if (url.endsWith('/api/user/class')) return { ok: true, json: async () => ({ class: classes }) };
      if (url.endsWith('/api/user/preferences') && preferences) return { ok: true, json: async () => preferences };
      return { ok: false, status: 404 };
    },
  });
  const realConsole = { log: console.log, info: console.info, debug: console.debug, warn: console.warn, error: console.error };
  Object.assign(console, { log: print, info: print, debug: print, warn: print, error: print });
  try {
    vm.runInContext(source, context);
    context.startNavbarLogin({
      session, spring, baseurl: '/preview', pythonURI: 'http://flask.test', fetchOptions: {},
      addLoginReturn: (...args) => returns.push(args), FormatConverter,
      courseEntry: courseEnabled ? { savedCourse: () => null, selectEntryCourse: (classes, saved, fallback) => fallback, courseEntryUrl: (base, course) => `${base}/navigation/courses/${course}/` } : null,
      profileEnabled,
    });
    for (const listener of page.listeners.DOMContentLoaded) listener();
    await new Promise((resolve) => setTimeout(resolve));
  } finally {
    Object.assign(console, realConsole);
  }
  return { ...page, window, windowListeners, fetched, storage, returns, printed, reloads: () => reloads };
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

// What each runner saves: the answers, an MCQ's picks, the choice to submit, a reflection's draft, and an API runner's requests.
const MCQ = '_csp_unit-4_questions';
const work = (name) => ({
  [MCQ]: `${name}'s answers`, [`${MCQ}_picks`]: `[${name.length}]`, [`${MCQ}__submit`]: 'true',
  _csp_why: `${name}'s reflection`, _csp_why_draft: `${name}'s draft`,
  '/csp/api:api-runner-one': `${name}'s bundle`, '/csp/api:api-runner-one:jokes': `${name}'s request`, '/csp/api:api-runner-one:jokes__runs': '[]', _csp_why_library_317_language: 'java',
});
const RUNNERS = [{ storageKey: MCQ, runnerKind: 'mcq' }, { storageKey: '_csp_why', runnerKind: 'reflection' }, '/csp/api:api-runner-one'];
const grace = { id: 6, uid: 'grace', name: 'Grace Hopper' };
const SIGNED_OUT = refuse(401, null, 'GET', '/api/id');
const visit = (user, saved = new Map(), { runners = RUNNERS, ...more } = {}) => startNavbar({ session: new FlaskSession({ flask: fakeBackend({ 'GET /api/id': user }) }), saved: Object.fromEntries(saved), runners, ...more });
const does = (name, { storage }) => new Map([...storage, ...Object.entries(work(name))]);
const live = ({ storage }) => Object.fromEntries(Object.keys(work('x')).filter((key) => storage.has(key)).map((key) => [key, storage.get(key)]));

test("another student on the same computer doesn't get the last one's saved work, and each gets their own back", async () => {
  const first = await visit(ada);
  assert.equal(first.reloads(), 0);
  const second = await visit(grace, does('Ada', first));
  assert.deepEqual(live(second), {}, 'nothing of Ada is left where a runner or Submit Code reads');
  assert.equal(second.reloads(), 1, 'the runners have already shown it, so the page starts again');
  const stays = await visit(grace, second.storage);
  assert.equal(stays.reloads(), 0, 'and only once');
  const back = await visit(ada, does('Grace', stays));
  assert.deepEqual(live(back), work('Ada'));
  assert.equal(back.reloads(), 1);
  assert.deepEqual(live(await visit(grace, back.storage)), work('Grace'));
  // Ada cleared hers meanwhile: only the bringing back moves something, and that needs the new start too.
  const cleared = new Map([...back.storage].filter(([key]) => !(key in work('x'))));
  assert.equal((await visit(grace, cleared)).reloads(), 1);
});

test('a runner whose name starts like another one keeps its own work', async () => {
  const before = new Map([['_page_hack-1', 'one'], ['_page_hack-10', 'ten'], ['_page_hack-1__owner', 'id:6'], ['_page_hack-10__owner', 'id:5'], ['other', 'x']]);
  const { storage } = await visit(ada, before, { runners: ['_page_hack-1', '_page_hack-10'] });
  assert.equal(storage.has('_page_hack-1'), false);
  assert.equal(storage.get('_page_hack-10'), 'ten');
  assert.equal(storage.get('other'), 'x');
});

test('work somebody starts while signed out is theirs when they sign in', async () => {
  const last = await visit(ada); // Ada opened the page, and did nothing on it
  const typed = does('Grace', await visit(SIGNED_OUT, last.storage));
  const { storage } = await visit(SIGNED_OUT, typed);
  const signedIn = await visit(grace, storage);
  assert.deepEqual(live(signedIn), work('Grace'));
  assert.equal(signedIn.reloads(), 0);
});

// A lesson's game box reads the results again on every visit, sometimes before the navbar knows who is signed in.
test("game results are never put aside, and each student's choice to submit them comes back", async () => {
  const GAME = '_csp_unit-4_game-levels';
  const runners = [{ storageKey: GAME, runnerKind: 'activity' }];
  const open = (user, { storage }, results) => visit(user, new Map([...[...storage].filter(([key]) => key !== GAME), ...(results ? [[GAME, results]] : [])]), { runners });
  const added = ({ storage }) => ({ storage: new Map([...storage, [`${GAME}__submit`, 'true']]) });
  const fastGrace = await open(grace, await open(ada, { storage: new Map() }, "Ada's results"), "Grace's results");
  assert.deepEqual([fastGrace.storage.has(GAME), fastGrace.reloads()], [false, 1], 'whoever they belong to, they are read again');
  for (const fast of [true, false]) { // did Flask answer about the results first?
    const ada1 = added(await open(ada, { storage: new Map() }, "Ada's results"));
    const grace1 = await open(grace, ada1, fast && "Grace's results");
    assert.equal(grace1.storage.has(`${GAME}__submit`), false, 'Grace has not added hers');
    assert.equal(grace1.reloads(), 1);
    const grace2 = await open(grace, grace1, "Grace's results");
    assert.deepEqual([grace2.storage.get(GAME), grace2.reloads()], ["Grace's results", 0]);
    const ada2 = await open(ada, grace2, fast && "Ada's results");
    assert.equal(ada2.storage.get(`${GAME}__submit`), 'true', 'Ada has');
    assert.equal(ada2.reloads(), 1);
    assert.equal([...ada2.storage.values()].some((value) => /results/.test(value)), false, 'no copy of any results is left');
    const nobody = await open(SIGNED_OUT, added(ada2));
    assert.equal((await open(grace, nobody)).storage.has(`${GAME}__submit`), false, "a visit while signed out doesn't give Ada's choice away");
  }
});

test("a student's choice to submit stays theirs, whoever opens the lesson in between", async () => {
  const GAME = '_csp_unit-4_game-levels';
  const runners = [{ storageKey: GAME, runnerKind: 'activity' }, { storageKey: MCQ, runnerKind: 'mcq' }];
  // The game box has read its results before the navbar knows who is signed in.
  const open = (user, storage) => visit(user, new Map([...[...storage].filter(([key]) => key !== GAME), ...(user.uid ? [[GAME, `${user.uid}'s results`]] : [])]), { runners });
  const chosen = ({ storage }) => [GAME, MCQ].map((key) => storage.has(`${key}__submit`));
  const choose = ({ storage }, more = []) => new Map([...storage, [`${GAME}__submit`, 'true'], [`${MCQ}__submit`, 'true'], ...more]);
  for (const answers of [[], [[MCQ, "Ada's answers"]]]) {
    const added = choose(await open(ada, new Map()), answers);
    const graceAfterNobody = await open(grace, (await open(SIGNED_OUT, added)).storage);
    assert.deepEqual(chosen(graceAfterNobody), [false, false], 'not for the next student');
    const nobody = await open(SIGNED_OUT, (await open(grace, added)).storage);
    assert.deepEqual(chosen(await open(ada, nobody.storage)), [true, true], 'Grace added nothing, and then nobody was signed in');
  }
  const unanswered = await open(SIGNED_OUT, choose(await open(ada, new Map())));
  const answered = await open(ada, new Map([...unanswered.storage, [MCQ, 'answered signed out']]));
  assert.deepEqual([chosen(answered), answered.storage.get(MCQ)], [[true, true], 'answered signed out']);
  // Ada's page stays open, and she signs out and in again on other pages.
  const page = await open(ada, choose(await open(ada, new Map()), [[MCQ, "Ada's answers"]]));
  const nobody = await open(SIGNED_OUT, page.storage);
  page.storage.clear();
  nobody.storage.forEach((value, key) => page.storage.set(key, value));
  assert.deepEqual(chosen(page), [false, true]);
  page.windowListeners.storage.forEach((listener) => listener({ key: 'savedWorkStudent', newValue: 'id:5' }));
  assert.deepEqual([chosen(page), page.reloads()], [[true, true], 0]);
});

test('signed out, or with Flask away, saved work stays as it is', async () => {
  for (const reply of [SIGNED_OUT, unreachable()]) {
    const before = does('Ada', await visit(ada));
    const { storage, reloads } = await visit(reply, before);
    const marked = new Map([...before, ['savedWorkStudent', reply === SIGNED_OUT ? '' : 'id:5']]);
    assert.deepEqual(storage, marked, 'only a real sign-out is noted, and nothing else changes');
    assert.equal(reloads(), 0);
    assert.deepEqual(live(await visit(ada, storage)), work('Ada'));
  }
});

test('Flask failing for a moment does not make a signed-in student\'s work somebody else\'s', async () => {
  for (const reply of [unreachable(), refuse(500, null, 'GET', '/api/id')]) {
    const away = await visit(reply, (await visit(ada)).storage);
    assert.deepEqual(live(await visit(grace, does('Ada', away))), {});
  }
});

test('an older copy is never written over', async () => {
  const finished = does('Grace', await visit(grace)); // then Ada comes, and does nothing here
  const signedOut = await visit(SIGNED_OUT, (await visit(ada, finished)).storage);
  const ticked = await visit(grace, new Map([...signedOut.storage, [`${MCQ}__submit`, 'true']]));
  assert.equal(live(ticked)[MCQ], "Grace's answers", 'a tick alone does not hide what she finished');
  const again = await visit(grace, does('Hers', signedOut));
  assert.deepEqual(live(again), work('Hers'), 'what she just did signed out is what she sees');
  const { storage } = await visit(ada, again.storage);
  for (const value of [...Object.values(work('Grace')), ...Object.values(work('Hers'))]) assert.ok([...storage.values()].includes(value), value);
  const back = await visit(grace, storage);
  assert.deepEqual(live(back), work('Hers'));
  const cleared = new Map([...back.storage].filter(([key]) => !(key in work('x'))));
  assert.deepEqual(live(await visit(grace, cleared)), work('Grace'));
});

test("work from before this belongs to the last student whose theme the browser held, whatever page the next one opens first", async () => {
  const old = new Map([...Object.entries(work('Ada')), ['sitePreferencesOwner', 'adalovelace']]);
  const profile = await visit(grace, old, { runners: [] });
  const lesson = await visit(grace, new Map([...profile.storage, ['sitePreferencesOwner', 'grace']]));
  assert.deepEqual(live(lesson), {});
  assert.deepEqual(live(await visit(ada, lesson.storage)), work('Ada'));
  assert.deepEqual(live(await visit(ada, new Map(Object.entries(work('Ada'))))), work('Ada'), 'with no theme it is the first student who signs in');
});

test('a student who changes their user ID keeps their work', async () => {
  const renamed = await visit({ ...ada, uid: 'ada2' }, does('Ada', await visit(ada)));
  assert.deepEqual(live(renamed), work('Ada'));
  assert.equal(renamed.reloads(), 0);
  // Also on a page she hasn't opened since before owners were noted.
  const profile = await visit(ada, new Map([...Object.entries(work('Ada')), ['sitePreferencesOwner', 'adalovelace']]), { runners: [] });
  assert.deepEqual(live(await visit({ ...ada, uid: 'ada2' }, profile.storage)), work('Ada'));
});

test('full storage loses nothing', async () => {
  const size = (storage) => [...storage].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  const before = does('Ada'.repeat(300), await visit(ada));
  for (const room of [size(before), size(before) + 20, size(before) + 60, size(before) + 400]) {
    const { storage, reloads } = await visit(grace, before, { room });
    const kept = [...storage.values()];
    for (const value of Object.values(work('Ada'.repeat(300)))) assert.ok(kept.includes(value), `${room - size(before)} left`);
    const again = await visit(ada, storage);
    assert.deepEqual(live(again), work('Ada'.repeat(300)), `Ada has everything again after ${room - size(before)} left`);
    assert.ok(reloads() <= 1);
  }
});

test('a browser without any room left still shows who is signed in', async () => {
  const { button } = await visit(ada, new Map(), { room: 0 });
  assert.equal(button.textContent, 'Ada Lovelace');
});

test('a page that is still open, or comes back, for one student starts again when another one has signed in', async () => {
  const { windowListeners, reloads, storage } = await visit(ada);
  const tell = (key, newValue) => windowListeners.storage.forEach((listener) => listener({ key, newValue }));
  const comeBack = (persisted) => windowListeners.pageshow.forEach((listener) => listener({ persisted }));
  tell('savedWorkStudent', 'id:5');
  tell('sitePreferences', '{}');
  tell('savedWorkStudent', null);
  comeBack(true);
  assert.equal(reloads(), 0);
  tell('savedWorkStudent', 'id:6');
  assert.equal(reloads(), 1);
  storage.set('savedWorkStudent', 'id:6');
  comeBack(false);
  assert.equal(reloads(), 1);
  comeBack(true);
  assert.equal(reloads(), 2);
  storage.set('savedWorkStudent', 'id:5');
  comeBack(true);
  assert.equal(reloads(), 2, 'Ada again, and her work is still here');
  storage.set(`${MCQ}__owner`, 'id:6');
  comeBack(true);
  assert.equal(reloads(), 3, 'Ada again, but Grace worked here in between');
  const signedOut = await visit(SIGNED_OUT, does('Ada', await visit(ada)));
  signedOut.windowListeners.pageshow.forEach((listener) => listener({ persisted: true }));
  assert.equal(signedOut.reloads(), 0);
  signedOut.windowListeners.storage.forEach((listener) => listener({ key: 'savedWorkStudent', newValue: 'id:6' }));
  assert.equal(signedOut.reloads(), 1, 'also a page that was opened signed out');
  assert.equal(signedOut.storage.get('savedWorkStudent'), '', 'or the browser would not tell it that the same student signed in again');
  assert.deepEqual((await visit(ada, new Map(), { runners: [] })).windowListeners, {}, 'a page without runners never starts again by itself');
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
