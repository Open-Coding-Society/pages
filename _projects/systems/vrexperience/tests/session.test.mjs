// Who is signed in changes on OCS's own pages: what the page does when they leave, when somebody else comes and before it
// knows. And sample mode.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addLoginReturn, loginReturnPath } from '../../../../assets/js/api/login-return.js';
import { CalendarView } from '../js/calendar-view.js';
import { readHubData } from '../js/page-data.js';
import { createSampleSource } from '../js/sample-source.js';
import { StudentToday } from '../js/student-view.js';
import { StudentsView } from '../js/students-view.js';
import { TeacherToday } from '../js/teacher-today.js';
import { document, rest, same, window } from './helpers.mjs';
import {
  comesBack, current, fires, log, minutes, nothingLeft, open, refused, root, signsOut, standInSource, status, stored, STUDENT, tabs, TEACHER,
  text, visit, words, work,
} from './stand-ins.mjs';

const asked = (source) => source.calls.filter((call) => call === 'me').length;
const account = () => root.querySelector('.vr-hub__account').textContent;

// --- they signed out on another page --------------------------------------------------------------------------------------

test('signing out of OCS in another tab takes every name, class and address off this page', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  assert.match(root.textContent, /Ana Sample/);
  await signsOut(source);
  nothingLeft();
  assert.deepEqual(log.cleared, ['StudentsView']);
  assert.equal(status(), text.signed_out);
});

test('a 401 in the middle does the same', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  source.classResults = async () => { source.person = null; throw refused(401); };
  await log.views.StudentsView.options.data.results(4).catch(() => {});
  await rest(16);
  nothingLeft();
});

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

test('it asks when the page or its window is used again, and once a minute while it is in sight', async () => {
  const ways = {
    'the tab is in sight again': comesBack,
    'the window is used again': () => fires(window, 'focus'),
    'a minute passed': async () => { minutes.at(-1)(); await rest(); },
  };
  for (const [name, happens] of Object.entries(ways)) {
    root.replaceChildren();
    window.listeners = [];
    const source = standInSource(TEACHER);
    await open(source, { hash: '#classes/3/ana' });
    assert.match(root.textContent, /Ana Sample/, name);
    source.person = null;
    await happens();
    nothingLeft();
  }
});

test('a page that is out of sight asks nothing', async () => {
  const source = standInSource(TEACHER);
  await open(source);
  document.visibilityState = 'hidden';
  await comesBack();
  minutes.at(-1)();
  await rest();
  document.visibilityState = 'visible';
  assert.equal(asked(source), 1);
});

test('the Back button, after signing out in this tab: the last person is gone before the server is asked', async () => {
  for (const [answer, later] of [[401, nothingLeft], [0, () => {}], [503, () => {}]]) {
    root.replaceChildren();
    window.listeners = [];
    const source = standInSource(TEACHER);
    await open(source, { hash: '#classes/3/ana' });
    let say;
    source.me = () => new Promise((_resolve, reject) => { say = () => reject(refused(answer)); });
    window.dispatchEvent({ type: 'pageshow', persisted: true });
    assert.doesNotMatch(root.textContent, /Sample|Period/);
    if (answer === 401) source.me = async () => { throw refused(401); }; // for the page that is loaded again
    say();
    await rest(16);
    assert.doesNotMatch(root.textContent, /Sample|Period/);
    assert.equal(window.location.hash, '#today', 'and no student is in the address');
    later();
  }
});

test('the Back button for the same person opens the same place again, and an ordinary page load asks nothing more', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  await fires(window, 'pageshow', { persisted: false });
  assert.equal(asked(source), 1);
  await fires(window, 'pageshow', { persisted: true });
  assert.equal(window.location.hash, '#classes/3/ana');
  assert.match(root.textContent, /Ana Sample/);
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 1);
});

// --- somebody else signed in ----------------------------------------------------------------------------------------------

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

test('the Back button to somebody else: they get their own hub, and the last one\'s student is not in the address', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  source.person = { ...TEACHER, uid: 'tom', name: 'Tom Other' };
  await fires(window, 'pageshow', { persisted: true });
  assert.equal(window.location.hash, '#today');
  assert.equal(account(), 'Signed in as Tom Other');
  assert.doesNotMatch(root.textContent, /Ana Sample|as Tess/);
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

test('somebody who signs in in another tab gets their hub here when they come back', async () => {
  const source = standInSource(TEACHER);
  await open(source);
  await signsOut(source);
  source.person = STUDENT;
  await comesBack();
  assert.match(work().textContent, /StudentToday for Ana Sample/);
  assert.equal(account(), 'Signed in as Ana Sample');

  root.replaceChildren();
  window.listeners = [];
  const reading = standInSource(null);
  await open(reading);
  reading.person = STUDENT;
  await comesBack();
  assert.match(work().textContent, /Build a network/, 'adventures that are being read stay');
  assert.deepEqual(tabs(), ['Today', 'Calendar', 'Adventures']);
});

// --- nothing changed ------------------------------------------------------------------------------------------------------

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

test('the same person keeps what is open and half typed', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  const field = document.createElement('input');
  field.value = 'half';
  log.views.StudentsView.element.append(field);
  field.focus();
  const drawn = log.shown.length;
  await comesBack();
  await fires(window, 'focus');
  assert.equal(asked(source), 3);
  assert.ok(field.isConnected);
  same(document.activeElement, field);
  assert.equal(log.shown.length, drawn);
});

test('one question at a time, and coming back meanwhile is asked about after it, once', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  const waiting = [];
  source.me = () => new Promise((resolve, reject) => { waiting.push({ resolve, reject }); });
  minutes.at(-1)();
  await comesBack();
  await fires(window, 'focus');
  assert.equal(waiting.length, 1);
  waiting[0].resolve({ ...TEACHER }); // from before they signed out
  await rest();
  assert.equal(waiting.length, 2);
  source.me = async () => { waiting.push(null); throw refused(401); };
  waiting[1].reject(refused(401));
  await rest(16);
  nothingLeft();
  assert.equal(waiting.length, 3, 'the page that is loaded again asks once, and it ends there');
});

test('news from another tab of the site is asked about at once: the mark went, or the header knows another person', async () => {
  for (const [key, asks] of [['vr-hub-signed-in', true], ['sitePreferencesOwner', true], [null, true], ['a-draft', false]]) {
    root.replaceChildren();
    window.listeners = [];
    const source = standInSource(TEACHER);
    await open(source);
    await fires(window, 'storage', { key });
    assert.equal(asked(source), asks ? 2 : 1, String(key));
  }
});

test('nobody signed in: a minute asks nothing, and coming back does', async () => {
  const source = standInSource(null);
  await open(source);
  minutes.at(-1)();
  await rest();
  assert.equal(asked(source), 1);
  await comesBack();
  assert.equal(asked(source), 2);
});

// --- the server is down for long ------------------------------------------------------------------------------------------

test('after five minutes without an answer the names are covered, and nothing typed is lost', async (t) => {
  let now = 1_000_000;
  t.mock.method(Date, 'now', () => now);
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  const dialog = document.createElement('dialog');
  const field = document.createElement('input');
  field.value = 'half';
  dialog.append(field);
  dialog.open = true;
  const resting = document.createElement('p');
  resting.hidden = true; // the page had it out of sight itself
  root.append(dialog, resting);
  field.focus();
  const isSeen = (element) => { for (let at = element; at; at = at.parentNode) if (at.hidden) return false; return true; };
  const covers = () => root.querySelectorAll('.ocs__banner--bad').filter((one) => one.textContent.startsWith(words.sign_in.covered));
  const minute = async () => { now += 60_000; minutes.at(-1)(); await rest(); };
  source.me = async () => { throw refused(503); };
  for (let count = 0; count < 5; count += 1) await minute();
  assert.equal(covers().length, 0, 'a short failure changes nothing');
  await minute();
  assert.deepEqual([root.querySelector('.vr-hub__account'), work(), field].map(isSeen), [false, false, false]);
  assert.equal(covers().length, 1, 'said once, in the dialog, which lies over the page');
  assert.ok(covers().every(isSeen) && isSeen(dialog));
  await minute();
  assert.equal(covers().length, 1);
  same(document.activeElement, dialog.querySelector('button'));

  source.me = async () => ({ ...TEACHER });
  const asks = source.calls.filter((call) => call === 'classes').length;
  dialog.querySelector('button').click();
  await rest();
  assert.equal(source.calls.filter((call) => call === 'classes').length, asks + 1, 'what it shows is minutes old');
  assert.ok(!isSeen(resting));
  assert.equal(covers().length, 0);
  assert.ok(isSeen(field) && isSeen(work()));
  assert.equal(field.value, 'half');
  same(document.activeElement, field);

  source.me = async () => { throw refused(503); };
  for (let count = 0; count < 6; count += 1) await minute();
  dialog.remove(); // such as with Escape
  dialog.dispatchEvent({ type: 'close' });
  assert.equal(covers().length, 1, 'the page under it says it now');
  assert.ok(covers().every(isSeen) && !isSeen(work()));
  source.me = async () => { throw refused(401); };
  await comesBack();
  nothingLeft();
  assert.ok(isSeen(work()));
});

test('the sample asks about nobody', async () => {
  const sample = { ...standInSource(TEACHER), kind: 'sample' };
  await open(sample, { sample: 'teacher' });
  await visit('#calendar');
  await comesBack();
  await fires(window, 'focus');
  assert.equal(asked(sample), 1);
  assert.equal(minutes.length, 0);
});

// --- before we know who it is --------------------------------------------------------------------------------------------

/** The hub while the server has not answered yet. */
async function waitingHub({ marked = false, ...options } = {}) {
  if (marked) stored.set('vr-hub-signed-in', '1');
  let answer;
  const source = standInSource(TEACHER, { me: () => new Promise((resolve, reject) => { answer = { resolve, reject }; }) });
  const opening = open(source, options);
  await rest();
  return { source, answer: async (how, value) => { answer[how](value); await opening; await rest(); } };
}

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

test('somebody who was signed in last time waits for Today and never sees the adventures first', async () => {
  const hub = await waitingHub({ marked: true });
  assert.match(work().textContent, new RegExp(text.checking.slice(0, 20)));
  assert.doesNotMatch(work().textContent, /Build a network/);
  await hub.answer('resolve', TEACHER);
  assert.equal(current(), 'Today');
});

test('anybody else, and whoever asked for them, sees the adventures at once', async () => {
  await waitingHub();
  assert.match(work().textContent, /Build a network/);
  root.replaceChildren();
  await waitingHub({ marked: true, hash: '#adventures' });
  assert.match(work().textContent, /Build a network/);
});

test('an address with a tab says that the sign-in is being checked, and so does a first visit over the adventures', async () => {
  await waitingHub({ hash: '#calendar' });
  assert.equal(work().textContent, text.checking);
  root.replaceChildren();
  const hub = await waitingHub();
  assert.equal(status(), text.checking);
  await hub.answer('reject', refused(401));
  assert.equal(status(), '');
});

test('somebody who is found while the page still starts gets one hub', async () => {
  const hub = await waitingHub();
  const first = hub.answer;
  hub.source.me = async () => ({ ...TEACHER });
  await comesBack();
  await first('resolve', { ...TEACHER });
  assert.equal(log.shown.length, 1);
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 1);
});

test('the sample goes straight to Today', async () => {
  await waitingHub({ sample: 'teacher' });
  assert.doesNotMatch(work().textContent, /Build a network/);
});

test('the browser remembers only that somebody was signed in, and forgets it when nobody is', async () => {
  await open(standInSource(STUDENT));
  assert.deepEqual([...stored], [['vr-hub-signed-in', '1']]);
  await open(standInSource(null));
  assert.equal(stored.size, 0);
});

test('the hub works in a browser that blocks site data', async () => {
  Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
  try {
    const source = standInSource(STUDENT);
    await open(source);
    assert.equal(log.shown[0][0], 'StudentToday');
    await signsOut(source);
    nothingLeft();
  } finally {
    Object.defineProperty(window, 'localStorage', { configurable: true, writable: true, value: undefined });
  }
});

// --- sample mode -------------------------------------------------------------------------------------------------------

test('a sample says so on every tab, links to the other one and the real page, and touches no storage', async () => {
  stored.set('vr-hub-signed-in', '1'); // from the real page: the sample leaves it alone
  await open({ ...standInSource(TEACHER), kind: 'sample' }, { sample: 'teacher' });
  for (const address of ['#today', '#students', '#calendar', '#adventures']) {
    await visit(address);
    const banner = root.querySelector('.ocs__banner--warn');
    assert.match(banner.textContent, new RegExp(text.sample_teacher));
    assert.deepEqual(banner.querySelectorAll('a').map((link) => link.href), ['/preview/vrexperience/?sample=student', '/preview/vrexperience/']);
  }
  assert.deepEqual([...stored], [['vr-hub-signed-in', '1']]);
});

test('Login in the header of a sample leads back to the real page, not to the sample', async () => {
  const origin = 'https://pages.example';
  await open(standInSource(TEACHER), { sample: 'student' });
  Object.assign(window.location, { href: `${origin}/preview/vrexperience/?sample=student#today` });
  const press = (href) => {
    const link = { href };
    window.dispatchEvent({ type: 'click', target: { closest: () => link } });
    addLoginReturn(link, window.location.href, '/preview'); // the header's own turn comes after it
    return link.href;
  };
  assert.equal(loginReturnPath(press(`${origin}/preview/login`), '', '/preview'), '/preview/vrexperience/');
  assert.equal(press(`${origin}/preview/profile`), `${origin}/preview/profile`);
});

test('the real page has no sample banner', async () => {
  await open(standInSource(STUDENT));
  assert.equal(root.querySelectorAll('.ocs__banner--warn').length, 0);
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
    await open(source, { sample, views: { StudentToday, TeacherToday, StudentsView, CalendarView } });
    for (const address of addresses) {
      await visit(address);
      assert.deepEqual(work().querySelectorAll('.ocs__banner--bad').map((bad) => bad.textContent), [], `${sample} ${address}`);
      assert.ok(work().textContent.length > 10, `${sample} ${address} shows something`);
    }
  }
  assert.equal(globalThis.fetch.mock.callCount(), 0);
  assert.equal(stored.size, 0);
});
