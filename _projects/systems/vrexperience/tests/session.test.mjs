// Signing in and out of the page, the mark for the OCS calendar, and sample mode.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CalendarView } from '../js/calendar-view.js';
import { make } from '../js/dom.js';
import { readHubData } from '../js/page-data.js';
import { createSampleSource } from '../js/sample-source.js';
import { StudentToday } from '../js/student-view.js';
import { StudentsView } from '../js/students-view.js';
import { TeacherToday } from '../js/teacher-today.js';
import { document, named, rest, same, window } from './helpers.mjs';
import {
  current, log, open, press, refused, root, standInSource, status, stored, STUDENT, tabs, TEACHER, text, visit, words, work,
} from './stand-ins.mjs';

// --- signing in and out ------------------------------------------------------------------------------------------------

async function signIn(uid) {
  const [name, password] = work().querySelectorAll('input');
  name.value = uid;
  password.value = 'not a real one';
  work().querySelector('form').dispatchEvent({ type: 'submit', preventDefault() {} });
  await rest();
}

test('after signing in, the hub shows the tab that was asked for and focus is in it', async () => {
  await open(standInSource(null), { hash: '#calendar' });
  await signIn('ana');
  assert.deepEqual(log.shown.map(([kind]) => kind), ['CalendarView']);
  assert.equal(current(), 'Calendar');
  same(document.activeElement, work());
  assert.equal(work().querySelectorAll('form').length, 0);
});

test('a sign-in the browser did not keep leaves the form there to say so', async () => {
  await open(standInSource(null, { signIn: async () => ({}) }), { hash: '#today' });
  await signIn('ana');
  assert.match(work().textContent, new RegExp(words.sign_in.not_kept.slice(0, 40)));
  assert.deepEqual(tabs(), ['Adventures', 'Sign in']);
});

const nothingLeft = () => {
  assert.doesNotMatch(root.textContent, /Sample|Period/);
  assert.equal(window.location.hash, '#today');
  assert.equal(work().querySelectorAll('form').length, 1);
  assert.equal(stored.size, 0);
};

test('signing out takes every name, class and address off the page and shows the sign-in', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  assert.match(root.textContent, /Ana Sample/);
  await press(text.not_you);
  nothingLeft();
  assert.deepEqual(source.calls.filter((call) => call === 'signOut'), ['signOut']);
  assert.deepEqual(log.cleared, ['StudentsView']);
  assert.equal(status(), text.signed_out);
});

test('a 401 in the middle does the same', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  source.classResults = async () => { throw refused(401); };
  await log.views.StudentsView.options.data.results(4).catch(() => {});
  await rest();
  nothingLeft();
});

test('the next person sees only their own hub', async () => {
  await open(standInSource(TEACHER), { hash: '#classes/3/ana' });
  await press(text.not_you);
  await signIn('ana');
  assert.deepEqual(log.shown.at(-1), ['StudentToday', { tab: 'today', classId: null, uid: null }]);
  assert.doesNotMatch(root.textContent, /Tess|Period/);
});

test('a sign-out the server did not answer empties the page and warns until it works', async () => {
  const source = standInSource(STUDENT, { signOut: async () => { throw refused(0, 'No answer.'); } });
  await open(source);
  await press(text.not_you);
  assert.doesNotMatch(root.textContent, /Ana Sample/);
  assert.match(work().textContent, /may still be signed in/);
  source.signOut = async () => {};
  await press('Try again');
  nothingLeft();
});

test('a learner id in the address is dropped when nobody is signed in', async () => {
  await open(standInSource(null), { hash: '#classes/3/ana' });
  assert.equal(window.location.hash, '#classes/3');
});

// --- the mark for the OCS calendar -------------------------------------------------------------------------------------

test('the mark says only that somebody is signed in, and goes when nobody is', async () => {
  await open(standInSource(STUDENT));
  assert.deepEqual([...stored], [['vr-hub-signed-in', '1']]);
  await open(standInSource(null));
  assert.equal(stored.size, 0);
});

test('a server that does not answer leaves the mark as it was', async () => {
  stored.set('vr-hub-signed-in', '1');
  await open(standInSource(null, { me: async () => { throw refused(0); } }));
  assert.equal(stored.get('vr-hub-signed-in'), '1');
});

test('the hub works in a browser that blocks site data', async () => {
  Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
  try {
    await open(standInSource(STUDENT));
    assert.equal(log.shown[0][0], 'StudentToday');
    await press(text.not_you);
    assert.equal(work().querySelectorAll('form').length, 1);
  } finally {
    Object.defineProperty(window, 'localStorage', { configurable: true, writable: true, value: undefined });
  }
});

// --- the sign-in ended or changed somewhere else -------------------------------------------------------------------------

const asked = (source) => source.calls.filter((call) => call === 'me').length;
const fires = async (target, type, more = {}) => { target.dispatchEvent({ type, ...more }); await rest(); };
/** The mark for the OCS calendar goes away in another tab, which only tells this one. */
const outElsewhere = () => fires(window, 'storage', { key: 'vr-hub-signed-in', newValue: null });

test('when the sign-in has ended, every move empties the page, though nothing it draws needs a request', async () => {
  const moves = {
    'another tab': () => visit('#calendar'),
    'another class': async () => { root.querySelectorAll('.ocs__hub-card')[1].click(); await rest(); },
    'another student': async () => { log.views.StudentsView.options.go('#classes/3/ben'); await rest(); },
  };
  for (const [name, move] of Object.entries(moves)) {
    root.replaceChildren();
    const source = standInSource(TEACHER);
    await open(source, { hash: '#classes/3/ana' });
    assert.match(root.textContent, /Ana Sample/, name);
    source.person = null; // the cookie is gone
    await move();
    nothingLeft();
  }
});

test('coming back to the page asks again: from another window, and out of the back and forward cache', async () => {
  for (const [target, type, more, asks] of [
    [document, 'visibilitychange', {}, true], [window, 'pageshow', { persisted: true }, true], [window, 'pageshow', { persisted: false }, false],
  ]) {
    root.replaceChildren();
    const source = standInSource(TEACHER);
    await open(source, { hash: '#classes/3/ana' });
    source.person = null;
    await fires(target, type, more);
    if (asks) nothingLeft();
    else assert.match(root.textContent, /Ana Sample/);
  }
  const hidden = standInSource(TEACHER);
  await open(hidden);
  document.visibilityState = 'hidden';
  await fires(document, 'visibilitychange');
  document.visibilityState = 'visible';
  assert.equal(asked(hidden), 1, 'a page that goes out of sight asks nothing');
});

test('signing out in another tab empties this one at once', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  await fires(window, 'storage', { key: 'something-else', newValue: null });
  await fires(window, 'storage', { key: 'vr-hub-signed-in', newValue: '1' });
  assert.equal(asked(source), 1);
  source.person = null;
  await outElsewhere();
  nothingLeft();
});

test('signing out in another tab empties this one after three seconds when the server hangs', async (t) => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  const timers = [];
  t.mock.method(globalThis, 'setTimeout', (run, after) => { timers.push([run, after]); return timers.length; });
  source.me = () => new Promise(() => {});
  document.dispatchEvent({ type: 'visibilitychange' }); // a question that is on its way already
  window.dispatchEvent({ type: 'storage', key: 'vr-hub-signed-in', newValue: null });
  t.mock.restoreAll();
  const [run, after] = timers.at(-1) ?? [() => {}];
  assert.equal(after, 3000);
  assert.match(root.textContent, /Ana Sample/);
  run();
  await rest();
  assert.doesNotMatch(root.textContent, /Sample|Period/);
});

/** The three-second timer after such news, for the test to run, and whether it was stopped. */
function newsTimer(t) {
  const timer = { run: null, isStopped: false };
  const { setTimeout: wait, clearTimeout: stop } = globalThis;
  t.mock.method(globalThis, 'setTimeout', (run, after, ...more) => (after === 3000 ? Object.assign(timer, { run, isStopped: false }) : wait(run, after, ...more)));
  t.mock.method(globalThis, 'clearTimeout', (id) => { if (id === timer) timer.isStopped = true; else stop(id); });
  return timer;
}

test('when the server says at once that they are still signed in, that timer stops and nothing is lost', async (t) => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  const timer = newsTimer(t);
  await outElsewhere();
  assert.ok(timer.run && timer.isStopped);
  assert.match(root.textContent, /Ana Sample/);
});

test('when the server says so only after those three seconds, their hub comes back, and the mark is never touched', async (t) => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  const timer = newsTimer(t);
  const waiting = [];
  source.me = () => new Promise((resolve) => { waiting.push(resolve); });
  await outElsewhere();
  timer.run();
  await rest();
  assert.doesNotMatch(root.textContent, /Sample|Period/);
  assert.equal(stored.get('vr-hub-signed-in'), '1', 'somebody may have signed in again in the other tab');
  waiting.forEach((resolve) => resolve({ ...TEACHER })); // each answer is its own, as from a server
  await rest();
  assert.match(root.querySelector('.vr-hub__account').textContent, /Tess Sample/);
  assert.equal(window.location.hash, '#today', 'but no student is open');
});

test('when Try again finds somebody else signed in, it is their hub that opens', async () => {
  const source = standInSource(TEACHER, { classes: async () => { throw refused(0); } }); // so Today still has to ask
  await open(source, { hash: '#adventures' });
  source.me = async () => { throw refused(0); };
  await visit('#today');
  await press('Try again');
  source.me = async () => ({ ...STUDENT });
  await press('Try again');
  assert.match(root.querySelector('.vr-hub__account').textContent, /Ana Sample/);
  assert.deepEqual(tabs(), ['Today', 'Calendar', 'Adventures']);
  assert.equal(stored.get('vr-hub-signed-in'), '1');
  assert.doesNotMatch(root.textContent, /Tess|Period/);
});

test('a sign-in in another tab is not missed while this page asks, and nobody is called signed out before it is known', async (t) => {
  const source = standInSource(TEACHER);
  await open(source);
  const timer = newsTimer(t);
  const waiting = [];
  source.me = () => new Promise((resolve, reject) => { waiting.push({ resolve, reject }); });
  await outElsewhere();
  timer.run();
  await rest();
  assert.equal(status(), '');
  await fires(window, 'storage', { key: 'vr-hub-signed-in', newValue: '1' });
  source.me = async () => ({ ...STUDENT });
  waiting.forEach(({ reject }) => reject(refused(401))); // asked before that sign-in
  await rest();
  assert.match(root.querySelector('.vr-hub__account').textContent, /Ana Sample/);
});

test('the mark goes only when the server has taken the sign-in away, so another tab that asks then gets the truth', async () => {
  let answer;
  const source = standInSource(TEACHER, { signOut: () => new Promise((resolve) => { answer = resolve; }) });
  await open(source);
  await press(text.not_you);
  assert.doesNotMatch(root.textContent, /Sample|Period/, 'the page is empty at once');
  assert.equal(stored.size, 1);
  answer();
  await rest();
  assert.equal(stored.size, 0);
});

test('somebody else has signed in: the first person is gone, and the new one gets their own hub', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  source.person = { ...STUDENT, uid: 'bo', name: 'Bo Other' };
  await visit('#adventures');
  assert.deepEqual(log.cleared, ['StudentsView']);
  assert.doesNotMatch(root.textContent, /Tess|Ana Sample|Period/);
  assert.match(root.querySelector('.vr-hub__account').textContent, /Bo Other/);
  assert.deepEqual(tabs(), ['Today', 'Calendar', 'Adventures']);
  assert.deepEqual(log.shown.at(-1), ['StudentToday', { tab: 'today', classId: null, uid: null }]);
});

test('a server that is slow or down changes nothing and says nothing, and the page does not wait for it', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  source.me = async () => { throw refused(0); };
  await visit('#calendar');
  await fires(document, 'visibilitychange');
  assert.equal(current(), 'Calendar');
  assert.match(work().textContent, /CalendarView for Tess Sample/);
  assert.equal(root.querySelectorAll('.ocs__banner--bad').length + status().length, 0);
  source.me = () => new Promise(() => {});
  await visit('#today');
  assert.match(work().textContent, /TeacherToday for Tess Sample/);
});

test('signing out in another tab empties this one also when the server cannot be asked', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  source.me = async () => { throw refused(0); };
  stored.clear(); // by the other tab
  await outElsewhere();
  assert.doesNotMatch(root.textContent, /Sample|Period/);
  assert.match(work().textContent, new RegExp(words.errors.offline));
  assert.deepEqual([window.location.hash, status(), stored.size], ['#today', '', 0]);
  source.me = async () => { throw refused(401); };
  await press('Try again');
  nothingLeft();
});

test('a teacher whose role was taken away loses the class at once, and gets the hub of a student', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  source.person = { ...TEACHER, role: 'User', is_teacher: false };
  await visit('#calendar');
  assert.ok(log.cleared.includes('StudentsView'));
  assert.deepEqual(tabs(), ['Today', 'Calendar', 'Adventures']);
  assert.doesNotMatch(root.textContent, /Ana Sample|Period/);
});

test('the same person keeps what is open and half typed', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  const field = document.createElement('input');
  field.value = 'half';
  log.views.StudentsView.element.append(field);
  field.focus();
  const drawn = log.shown.length;
  await fires(document, 'visibilitychange');
  await outElsewhere();
  assert.equal(asked(source), 3);
  assert.ok(field.isConnected);
  same(document.activeElement, field);
  assert.equal(log.shown.length, drawn);
});

test('one question at a time, and news that comes meanwhile is asked about after it, once', async () => {
  const source = standInSource(TEACHER);
  await open(source);
  const waiting = [];
  source.me = () => new Promise((resolve) => { waiting.push(resolve); });
  await visit('#calendar');
  await visit('#students');
  await fires(document, 'visibilitychange');
  assert.equal(waiting.length, 1);
  await outElsewhere();
  await outElsewhere();
  assert.equal(waiting.length, 1);
  waiting[0](TEACHER);
  await rest();
  assert.equal(waiting.length, 2);
  waiting[1](TEACHER);
  await rest();
  assert.equal(waiting.length, 2, 'and it ends there');
});

test('signed out, or in the sample, nobody is asked about', async () => {
  const out = standInSource(null);
  await open(out);
  await visit('#today');
  await outElsewhere();
  assert.equal(asked(out), 1);
  window.listeners = [];
  root.replaceChildren();
  const sample = { ...standInSource(TEACHER), kind: 'sample' };
  await open(sample, { sample: 'teacher', SignIn: undefined });
  await visit('#calendar');
  await fires(document, 'visibilitychange');
  await outElsewhere();
  assert.equal(asked(sample), 1);
});

// --- before we know who it is --------------------------------------------------------------------------------------------

/** The hub while the server has not answered yet. */
async function waitingHub({ marked = false, answers = {}, ...options } = {}) {
  if (marked) stored.set('vr-hub-signed-in', '1');
  let answer;
  const source = standInSource(TEACHER, { me: () => new Promise((resolve, reject) => { answer = { resolve, reject }; }), ...answers });
  const opening = open(source, options);
  await rest();
  return { source, answer: async (how, value) => { answer[how](value); await opening; await rest(); } };
}

test('a visitor who reads the adventures while the server is down can try again from there', async () => {
  const button = make('button', { type: 'button' }, words.status.try_again); // as pages/hub.md has it in the line about signing in
  const source = standInSource(null, { me: async () => { throw refused(0); } });
  await open(source, { catalog: make('div', {}, make('p', { className: 'vr-hub__invite-down' }, button)) });
  assert.equal(root.dataset.down, 'true');
  source.me = async () => { throw refused(401); };
  button.click();
  await rest();
  assert.equal(root.dataset.down, undefined);
  assert.equal(current(), 'Adventures');
});

test('pressed twice, that button starts the hub once, and says meanwhile that it is asking', async () => {
  const button = make('button', { type: 'button' }, words.status.try_again);
  const source = standInSource(null, { me: async () => { throw refused(0); } });
  await open(source, { catalog: make('div', {}, make('p', { className: 'vr-hub__invite-down' }, button)) });
  const waiting = [];
  source.me = () => new Promise((resolve) => { waiting.push(resolve); });
  button.click();
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  assert.equal(button.textContent, words.status.loading);
  button.click();
  await rest();
  assert.equal(waiting.length, 1);
  waiting[0]({ ...TEACHER });
  await rest();
  assert.equal(log.shown.filter(([kind]) => kind === 'TeacherToday').length, 1);
  assert.equal(button.getAttribute('aria-disabled'), null);
  assert.equal(button.textContent, words.status.try_again);
});

test('starting again while the hub is starting leaves the first start behind', async () => {
  const source = standInSource(null);
  const hub = await open(source);
  source.me = async () => ({ ...TEACHER });
  const drawn = log.shown.length;
  await Promise.all([hub.enter(), hub.enter()]);
  await rest();
  assert.equal(log.shown.length, drawn + 1);
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 1, 'one hub, with one message area');
});

test('a press while the classes still load does not start the hub again', async () => {
  const button = make('button', { type: 'button' }, words.status.try_again);
  const source = standInSource(null, { me: async () => { throw refused(0); } });
  await open(source, { catalog: make('div', {}, make('p', { className: 'vr-hub__invite-down' }, button)) });
  const { classes } = source;
  let load;
  source.me = async () => ({ ...TEACHER });
  source.classes = () => new Promise((resolve) => { load = () => resolve(classes()); });
  button.click();
  await rest();
  assert.equal(typeof load, 'function', 'the server has said who it is, and the classes are on their way');
  button.click();
  await rest();
  load();
  await rest();
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 1);
  assert.equal(button.getAttribute('aria-disabled'), null);
});

test('with the mark, an address without a tab waits for Today and never shows the adventures first', async () => {
  const hub = await waitingHub({ marked: true });
  assert.match(work().textContent, new RegExp(text.checking.slice(0, 20)));
  assert.doesNotMatch(work().textContent, /Build a network/);
  await hub.answer('resolve', TEACHER);
  assert.equal(current(), 'Today');
});

test('without the mark, or when they were asked for, the adventures show at once', async () => {
  await waitingHub();
  assert.match(work().textContent, /Build a network/);
  root.replaceChildren();
  await waitingHub({ marked: true, hash: '#adventures' });
  assert.match(work().textContent, /Build a network/);
});

test('the sample goes straight to Today', async () => {
  await waitingHub({ sample: 'teacher', SignIn: undefined });
  assert.doesNotMatch(work().textContent, /Build a network/);
});

test('when the server is down, somebody who was signed in reads why under the tab they came for, and can try again', async () => {
  const hub = await waitingHub({ marked: true });
  await hub.answer('reject', refused(0));
  assert.deepEqual([current(), tabs()], ['Today', ['Today', 'Calendar', 'Adventures']]);
  assert.match(work().textContent, new RegExp(words.errors.offline));
  assert.deepEqual(work().querySelectorAll('a').map(({ href }) => href), ['#adventures']);
  await visit('#adventures');
  assert.match(work().textContent, new RegExp(`${words.errors.offline}.*Build a network`));
  assert.equal(stored.get('vr-hub-signed-in'), '1');
  hub.source.me = async () => TEACHER;
  await press('Try again');
  assert.equal(current(), 'Adventures');
  assert.match(root.querySelector('.vr-hub__account').textContent, /Tess Sample/);
  assert.doesNotMatch(work().textContent, new RegExp(words.errors.offline));

  root.replaceChildren();
  stored.clear();
  const stranger = await waitingHub();
  await stranger.answer('reject', refused(0));
  assert.doesNotMatch(work().textContent, new RegExp(words.errors.offline), 'a visitor who never signed in only came to read');
  assert.equal(root.dataset.down, 'true', 'but nobody is asked to sign in');
  stranger.source.me = async () => TEACHER;
  await visit('#today');
  await press('Try again');
  assert.equal(root.dataset.down, undefined);
});

test('with the server down, a teacher keeps the Students tab, and focus goes to the message and not to the whole pane', async () => {
  const hub = await waitingHub({ marked: true, hash: '#classes/3/ana' });
  await hub.answer('reject', refused(0));
  assert.deepEqual([current(), tabs(), window.location.hash], ['Students', ['Today', 'Students', 'Calendar', 'Adventures'], '#classes/3']);
  hub.source.me = async () => { throw refused(0); };
  await press('Try again');
  same(document.activeElement, work().querySelector('.ocs__banner--bad'));
  await visit('#adventures');
  document.activeElement = document.body;
  await visit('#adventures');
  same(document.activeElement, work().querySelector('.ocs__banner--bad'));
});

// --- sample mode -------------------------------------------------------------------------------------------------------

test('a sample says so on every tab, links to the other one and the real page, and touches no storage', async () => {
  stored.set('vr-hub-signed-in', '1'); // from the real page: the sample leaves it alone
  await open({ ...standInSource(TEACHER), kind: 'sample', signOut: undefined, signIn: undefined }, { sample: 'teacher', SignIn: undefined });
  for (const address of ['#today', '#students', '#calendar', '#adventures']) {
    await visit(address);
    const banner = root.querySelector('.vr-hub__sample');
    assert.match(banner.textContent, new RegExp(text.sample_teacher));
    assert.deepEqual(banner.querySelectorAll('a').map((link) => link.href), ['/preview/vrexperience/?sample=student', '/preview/vrexperience/']);
  }
  assert.equal(named(root, 'button', text.not_you).length, 0);
  assert.deepEqual([...stored], [['vr-hub-signed-in', '1']]);
});

test('the real page has no sample banner', async () => {
  await open(standInSource(STUDENT));
  assert.equal(root.querySelectorAll('.vr-hub__sample').length, 0);
});

test('the page data is read from its three scripts', () => {
  const page = { getElementById: (id) => ({ textContent: { 'vr-hub-words': '{"a":1}', 'vr-hub-map': 'null', 'vr-hub-adventures': '[]' }[id] }) };
  assert.deepEqual(readHubData(page), { words: { a: 1 }, map: null, adventures: [] });
});

test('both samples show every tab with the real views, without one request', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('sample mode sent a request'); });
  t.mock.method(console, 'error', (...said) => { throw new Error(said.join(' ')); });
  for (const [sample, addresses] of [
    ['teacher', ['#today', '#students', '#calendar', '#adventures']], ['student', ['#today', '#calendar', '#adventures']],
  ]) {
    const source = createSampleSource({ role: sample, map: null, now: new Date('2026-12-16T20:00:00Z') });
    await open(source, { sample, SignIn: undefined, views: { StudentToday, TeacherToday, StudentsView, CalendarView } });
    for (const address of addresses) {
      await visit(address);
      assert.deepEqual(work().querySelectorAll('.ocs__banner--bad').map((bad) => bad.textContent), [], `${sample} ${address}`);
      assert.ok(work().textContent.length > 10, `${sample} ${address} shows something`);
    }
  }
  assert.equal(globalThis.fetch.mock.callCount(), 0);
  assert.equal(stored.size, 0);
});
