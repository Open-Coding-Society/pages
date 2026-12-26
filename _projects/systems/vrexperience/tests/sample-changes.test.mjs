// Changing things in sample mode: it works like the real page, sends nothing, stores nothing and is gone after a reload.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSampleSource } from '../js/sample-source.js';
import { MAP, openSample, words } from './class-page.mjs';
import { window } from './helpers.mjs';
import { root, stored } from './stand-ins.mjs';

test('sample mode assigns and edits classes without one request or anything stored, and a reload brings it back', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('sample mode sent a request'); });
  const kept = Object.getOwnPropertyDescriptor(window, 'localStorage');
  Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('sample mode used storage'); } });
  try {
    const page = await openSample({ hash: '#adventures' });
    const banner = root.querySelector('.vr-hub__sample').textContent;
    assert.match(banner, /made-up people.*a reload undoes every change/);
    assert.ok(words.shell.sample_teacher.length < 100, 'one line in the banner on a laptop');
    await page.press('Assign a mission from Build a Network');
    assert.ok(page.dialog().querySelector('.ocs__modal-header').textContent.includes(words.shell.sample_dialog), 'a dialog lies over the banner, so it says so itself');
    await page.submit();
    assert.equal(page.alert(), '');
    assert.match(page.menu()[0], /9 assignments/);
    await page.press(words.classes.new);
    page.field('name').value = 'x';
    await page.submit();
    assert.match(page.dialog().textContent, /2 to 80 characters/, 'refused as the server would');
    page.field('name').value = 'Tried out';
    await page.submit();
    assert.match(page.menu()[3], /^Tried out/);

    const again = await openSample({ hash: '#adventures' });
    assert.equal(again.menu().length, 3);
    assert.match(again.menu()[0], /8 assignments/);
  } finally {
    Object.defineProperty(window, 'localStorage', kept);
  }
  assert.equal(globalThis.fetch.mock.callCount(), 0);
  assert.equal(stored.size, 0);
});

test('the sample asks the same questions and says the same as the real page', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('sample mode sent a request'); });
  const page = await openSample({ hash: '#classes/1' });
  await page.press(words.classes.remove);
  page.choose('sample-ben');
  await page.submit();
  assert.match(page.dialog().textContent, /Remove Ben Pretend from Sample Period 1\?/);
  await page.press(words.classes.remove_save, { within: page.dialog() });
  assert.equal(page.toast(), '1 student is no longer in Sample Period 1.');
  await page.press('Edit Install the RAM');
  await page.submit();
  assert.equal(page.toast(), 'Install the RAM is as it was. You changed nothing.');
  await page.press(words.assign.button);
  page.field('note').value = 'Half a note';
  await page.press(words.editing.cancel, { within: page.dialog() });
  assert.ok(page.dialog().textContent.includes(words.editing.unsaved));
  assert.equal(globalThis.fetch.mock.callCount(), 0);
});

test('the sample refuses a student every change, and answers changes in the shapes of the server', async () => {
  const student = createSampleSource({ role: 'student', map: MAP });
  for (const change of [student.addClass('Mine'), student.renameClass(1, 'Mine'), student.deleteClass(1), student.addLearners(1, ['sample-ada']),
    student.removeLearner(1, 'sample-ben'), student.addAssignment(1, { mission_id: 'setup_pc.unbox' }), student.editAssignment(1, {}), student.deleteAssignment(1)]) {
    await assert.rejects(change, { status: 403 });
  }
  assert.deepEqual((await student.accounts()).accounts.map(({ uid }) => uid), ['sample-ada']);

  const teacher = createSampleSource({ role: 'teacher', map: MAP });
  assert.deepEqual(await teacher.addLearners(2, ['sample-ben', 'sample-gus', 'sample-fay', 'sample-teacher', 'zed']), {
    added: ['sample-ben'], already: ['sample-gus'],
    refused: [
      { uid: 'sample-fay', reason: 'This account is not active.' }, { uid: 'sample-teacher', reason: 'This is a teacher or admin account.' },
      { uid: 'zed', reason: 'No account has this user id.' },
    ],
  });
  const { class: made } = await teacher.addClass('Two  words');
  assert.deepEqual(Object.keys(made).sort(), ['assignments', 'id', 'learners', 'name', 'owner']); // VRClass.read
  assert.equal(made.name, 'Two words');
  const { assignment } = await teacher.addAssignment(1, { mission_id: 'setup_pc.unbox', due_at: '2099-01-04T17:30:00Z', learners: ['sample-ben'] });
  assert.deepEqual(Object.keys(assignment).sort(), Object.keys((await teacher.classResults(1)).assignments[0]).sort());
  assert.deepEqual([assignment.due_at, assignment.whole_class, assignment.learners], ['2099-01-04T17:30:00Z', false, ['sample-ben']]);
  for (const [change, status] of [
    [teacher.addAssignment(1, { mission_id: 'no.such' }), 400], [teacher.addAssignment(1, { mission_id: 'setup_pc.unbox', learners: ['sample-kit'] }), 400],
    [teacher.editAssignment(assignment.id, { min_score: 101 }), 400], [teacher.editAssignment(99, {}), 404], [teacher.deleteAssignment(99), 404],
    [teacher.renameClass(99, 'No'), 404], [teacher.removeLearner(1, 'sample-kit'), 404],
  ]) await assert.rejects(change, { status });
});
