// Signing in and out of the page, the mark for the OCS calendar, and sample mode.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CalendarView } from '../js/calendar-view.js';
import { readHubData } from '../js/hub-page.js';
import { createSampleSource } from '../js/sample-source.js';
import { StudentToday } from '../js/student-view.js';
import { StudentsView } from '../js/students-view.js';
import { TeacherToday } from '../js/teacher-today.js';
import { document, named, rest, window } from './helpers.mjs';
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
  assert.equal(document.activeElement, work());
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
