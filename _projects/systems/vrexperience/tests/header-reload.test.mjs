// The site's header above the hub keeps the name it had when the page loaded, so the page is loaded again when that is wrong.
import assert from 'node:assert/strict';
import test from 'node:test';
import { document, rest, window } from './helpers.mjs';
import {
  comesBack, kept, logins, open, press, refused, reloads, root, signsOut, standInSource, status, stored, STUDENT, TEACHER, text, visit, words, work,
} from './stand-ins.mjs';

const account = () => root.querySelector('.vr-hub__account').textContent;

/** Loads the page again after `change`, and says what was on it then. */
const loadsAgain = async (change) => { const before = reloads.length; await change(); assert.equal(reloads.length, before + 1); return reloads.at(-1); };

test('when the person changes or signs out, the page is emptied and loaded again once, so the header is right too', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  const bo = async () => { source.person = { ...STUDENT, uid: 'bo', name: 'Bo Other' }; await comesBack(); };
  assert.doesNotMatch(await loadsAgain(bo), /Sample|Period|Bo/);
  assert.equal(account(), 'Signed in as Bo Other');
  assert.match(work().textContent, /StudentToday/);
  assert.doesNotMatch(await loadsAgain(() => signsOut(source)), /Bo/);
  assert.equal(status(), text.signed_out);
  assert.deepEqual(logins(), ['/preview/login']);
  await loadsAgain(bo);
  await loadsAgain(() => { source.me = async () => { throw refused(403, 'Switched off.'); }; return comesBack(); });
  assert.match(work().textContent, /Switched off/);
  await comesBack();
  assert.equal(reloads.length, 4);
  assert.equal(kept.size, 0, 'and nothing about anybody stays behind');
});

test('the page is not loaded again for a role, a failed answer, somebody it opened for, or in the samples', async () => {
  const source = standInSource(TEACHER);
  await open(source);
  source.person = { ...TEACHER, role: 'User', is_teacher: false };
  await comesBack();
  for (const status of [0, 500, 503]) {
    source.me = async () => { throw refused(status); };
    await comesBack();
  }
  root.replaceChildren();
  await open(standInSource(null, { me: async () => { throw refused(503); } }));
  await comesBack();
  root.replaceChildren();
  const sample = { ...standInSource(TEACHER), kind: 'sample' };
  await open(sample, { sample: 'teacher' });
  sample.person = STUDENT;
  await visit('#calendar');
  assert.equal(reloads.length, 0);
});

test('a server that keeps changing its mind, or a browser that keeps nothing, never makes the page load in a loop', async () => {
  const source = standInSource(TEACHER);
  await open(source);
  const tom = { ...TEACHER, uid: 'tom', name: 'Tom Other' };
  let asks = 0;
  source.me = async () => { asks += 1; return asks % 2 ? tom : TEACHER; }; // Tess again as soon as the page has loaded
  for (let count = 0; count < 5; count += 1) await comesBack();
  assert.equal(reloads.length, 1);
  root.replaceChildren();
  window.listeners = [];
  document.listeners = [];
  window.sessionStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const other = standInSource(TEACHER);
  await open(other, { hash: '#classes/3/ana' });
  other.person = tom;
  await comesBack();
  assert.equal(reloads.length, 1);
  assert.equal(account(), 'Signed in as Tom Other', 'the hub itself is right all the same');
});

// --- the note in this tab -------------------------------------------------------------------------------------------------

const TOM = { ...TEACHER, uid: 'tom', name: 'Tom Other' };

test('the note about whom the page was loaded for goes with the first answer, also when that names somebody else', async (t) => {
  let now = 1_000_000;
  t.mock.method(Date, 'now', () => now);
  const source = standInSource(TEACHER);
  await open(source);
  const { me } = source;
  source.me = async () => { source.me = me; return TOM; }; // he was here for one answer, and she is back when the page has loaded
  await comesBack();
  assert.equal(reloads.length, 1);
  assert.equal(account(), 'Signed in as Tess Sample');
  assert.equal(kept.size, 0);
  now += 60_000;
  source.person = TOM;
  await loadsAgain(comesBack);
  assert.equal(account(), 'Signed in as Tom Other');
});

test('a server that says one name to the question and another to the work does not load the page in a loop', async () => {
  let asks = 0;
  let refusals = 0;
  const source = standInSource(null, {
    me: async () => { asks += 1; return { ...(asks % 2 ? TEACHER : TOM) }; },
    classes: async () => {
      refusals += 1;
      if (refusals > 6) return { classes: [] };
      throw Object.assign(refused(409), { isSomebodyElse: true });
    },
  });
  await open(source);
  await rest(100);
  assert.equal(reloads.length, 1);
});

// --- the server was away when the page opened -----------------------------------------------------------------------------

test('when nobody could say who is here as the page opened, it is loaded again once somebody can, and only once', async () => {
  for (const [person, seen] of [[STUDENT, /StudentToday for Ana Sample/], [null, /Log in to OCS/]]) {
    const tryAgain = async () => { await press(words.status.try_again); await rest(16); };
    root.replaceChildren();
    window.listeners = [];
    document.listeners = [];
    const source = standInSource(person);
    const { me } = source;
    source.me = async () => { throw refused(503); };
    await open(source, { hash: '#today' });
    const before = reloads.length;
    source.me = async () => { source.me = async () => { throw refused(503); }; return me(); }; // and away again as it loads
    await tryAgain();
    assert.equal(reloads.length, before + 1);
    source.me = me;
    await tryAgain();
    assert.equal(reloads.length, before + 1, 'this page was loaded for that already');
    assert.match(work().textContent, seen);
    assert.equal(status(), '', 'nobody signed out');
    assert.equal(kept.size, 0);
  }
});

test('the mark for the next visit is right when the page loads again: there for somebody else, gone for nobody', async () => {
  const marks = [];
  const { reload } = window.location;
  window.location.reload = () => { marks.push(stored.has('vr-hub-signed-in')); reload(); };
  const source = standInSource(TEACHER);
  await open(source);
  source.person = STUDENT;
  await comesBack();
  await signsOut(source);
  assert.deepEqual(marks, [true, false]);
});
