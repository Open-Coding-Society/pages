// Somebody else changes a class while a teacher works in it: in another tab, or an Admin. What is on the page has to follow,
// and what they saved has to stay.
process.env.TZ = 'America/Los_Angeles'; // read when the first date is shown
import assert from 'node:assert/strict';
import test from 'node:test';
import { cancel, comesBack } from './change-helpers.mjs';
import { openHub, rememberingBackend, rest, words } from './class-page.mjs';
import { document } from './helpers.mjs';
import { root } from './stand-ins.mjs';

test('S5: what came in behind a dialog is drawn after Cancel, and the next edit starts from it', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1', answer: works });
  await page.press(words.classes.rename);
  await works('PUT', '/api/vr/assignments/8', { note: 'Bring headphones', min_score: 80 });
  await comesBack();
  assert.doesNotMatch(page.work(), /Bring headphones/, 'never drawn over an open dialog');
  await page.press(cancel, { within: page.dialog() });
  await rest(12);
  assert.match(page.work(), /Bring headphones/);
  assert.equal(document.activeElement.textContent, words.classes.rename, 'and the focus stays');
  await page.press('Edit Follow a packet');
  assert.equal(page.field('note').value, 'Bring headphones');
  page.field('due').value = '2099-01-04T09:30';
  await page.submit();
  const { assignments } = await works('GET', '/api/vr/classes/1/results');
  const { note, min_score: needed } = assignments.find(({ id }) => id === 8);
  assert.deepEqual([note, needed], ['Bring headphones', 80]);
});

test('S5: closing a dialog with nothing waiting draws nothing and asks nothing', async () => {
  const page = await openHub({ hash: '#classes/1' });
  const table = root.querySelector('table').querySelector('tbody').firstChild;
  const before = page.calls.length;
  await page.press(words.classes.rename);
  await page.press(cancel, { within: page.dialog() });
  assert.equal(page.calls.length, before);
  assert.ok(table.isConnected);
});

test('a slow answer from before a delete does not put the assignment back', async () => {
  const works = rememberingBackend();
  let slow = false;
  let old = null;
  const page = await openHub({ hash: '#classes/1', answer: async (method, path, body) => {
    const answer = await works(method, path, body);
    if (!slow || !path.endsWith('/results')) return answer;
    slow = false;
    return new Promise((resolve) => { old = () => resolve(answer); });
  } });
  await works('PUT', '/api/vr/assignments/8', { note: 'From another tab' }); // so that the answer is news
  slow = true;
  await comesBack();
  assert.ok(old, 'the refresh is on its way');
  await page.press('Delete Install the RAM');
  assert.doesNotMatch(page.work(), /Install the RAM/);
  old();
  await rest(12);
  assert.doesNotMatch(page.work(), /Install the RAM/);
});

test('a class that was deleted somewhere else is said on every tab, and not after your own delete', async () => {
  for (const hash of ['#today', '#calendar', '#adventures', '#classes/2']) {
    const works = rememberingBackend();
    const page = await openHub({ hash, answer: works });
    await page.pickClass('Sample Period 4');
    if (hash === '#today') await page.press('Swap in an SSD'); // details that are open close without taking the word away
    await works('DELETE', '/api/vr/classes/2');
    await comesBack();
    assert.match(page.text(), /Sample Period 1/);
    assert.equal(root.querySelector('.vr-hub__status').textContent, words.shell.unknown_class, hash);
    await page.press(words.classes.delete);
    assert.equal(root.querySelector('.vr-hub__status').textContent, '', hash);
  }
});

test('what is typed in the search of Students stays when somebody else changes an assignment', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/2', answer: works });
  const type = (text) => { const search = page.search('students'); search.value = text; search.oninput(); };
  type('gus');
  await works('PUT', '/api/vr/assignments/9', { min_score: 90 });
  await comesBack();
  assert.match(page.work(), /90/);
  assert.equal(page.search('students').value, 'gus');
  assert.match(page.work(), /Showing 1 of 4/);
  await page.go('#classes/1');
  assert.equal(page.search('students').value, '');
});
