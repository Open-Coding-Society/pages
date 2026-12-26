// The site's header above the hub keeps the name it had when the page loaded, so the page is loaded again when that is wrong.
import assert from 'node:assert/strict';
import test from 'node:test';
import { document, window } from './helpers.mjs';
import {
  comesBack, kept, logins, open, refused, reloads, root, signsOut, standInSource, status, STUDENT, TEACHER, text, visit, work,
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
