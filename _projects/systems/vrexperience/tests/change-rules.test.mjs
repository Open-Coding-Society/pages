// Changing something and then thinking again: stopping in the middle, questions before something is lost or removed, and
// what is sent and said.
process.env.TZ = 'America/Los_Angeles'; // read when the first date is shown
import assert from 'node:assert/strict';
import test from 'node:test';
import { cancel, LEARNERS, losing, NO_ANSWER, openRemove, reason, remove, sent, waiting, ways } from './change-helpers.mjs';
import { openHub, refusal, rememberingBackend, rest, TEACHER, words } from './class-page.mjs';
import { document, same, window } from './helpers.mjs';
import { root } from './stand-ins.mjs';

// --- stopping in the middle --------------------------------------------------------------------------------------------

for (const [name, leave] of Object.entries(ways)) {
  test(`${name} stops taking students out before the next one, and says how many are out`, async () => {
    const server = waiting();
    const page = await openHub({ hash: '#classes/1', answer: server.answer });
    await openRemove(page);
    await remove(page);
    assert.equal(server.held.length, 1);
    await leave(page);
    same(page.dialog(), null);
    await server.next();
    while (server.held.length) await server.next();
    assert.equal(sent(page, 'DELETE'), 1);
    assert.equal(page.toast(), 'Removed 1 of 8. The rest are still in the class.');
    assert.match(page.menu()[0], /7 students/);
  });
}

test('going to another class stops it too, and nothing is ever sent for that other class', async () => {
  const server = waiting();
  const page = await openHub({ hash: '#classes/1', answer: server.answer });
  await openRemove(page);
  await remove(page);
  await page.go('#classes/2');
  await server.next();
  while (server.held.length) await server.next();
  assert.equal(sent(page, 'DELETE'), 1);
  assert.ok(page.changes()[0].startsWith(`DELETE ${LEARNERS}/`));
  assert.equal(page.toast(), 'Remove students from Sample Period 1: Removed 1 of 8. The rest are still in the class.');
  assert.match(page.work(), /^Sample Period 4/);
  assert.match(page.menu()[1], /4 students/);
});

/** 150 people who can be added to class 1, a hundred in a request. `answers` is what each request gets. */
function crowd(answers) {
  const works = rememberingBackend();
  const people = Array.from({ length: 150 }, (_, index) => ({ uid: `s${index}`, name: `S ${index}`, role: 'User', active: true, sections: [] }));
  const left = [...answers];
  return (method, path, body) => {
    if (path === '/api/admin/accounts') return { accounts: people };
    if (method !== 'POST') return works(method, path, body);
    const answer = left.shift();
    return typeof answer === 'function' ? answer(body.uids) : answer;
  };
}
const added = (uids) => ({ added: uids, already: [], refused: [] });

test('N2: Back leads to the other class, also when the open student was just taken out and the next one failed', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1/sample-ben', answer: (method, path, body) => (method === 'DELETE' && path.endsWith('cleo') ? refusal(403, 'Not now') : works(method, path, body)) });
  await openRemove(page, 'sample-ben', 'sample-cleo');
  await remove(page);
  assert.match(page.dialog().textContent, /Not now/);
  await page.go('#classes/2');
  assert.equal(window.location.hash, '#classes/2');
  assert.match(page.work(), /^Sample Period 4/);
});

test('N1: after a refusal it is known that the rest are not in the class, and after a lost answer it is not', async () => {
  for (const [failure, end] of [[refusal(400, 'No'), 'The rest are not in the class yet.'], [refusal(0, 'No answer'), 'Look in the class for the rest.']]) {
    const page = await openHub({ hash: '#classes/1', answer: crowd([added, failure]) });
    await page.press(words.classes.add);
    await page.press('Select all that match', { within: page.dialog() });
    await page.submit();
    await page.go('#classes/2');
    assert.ok(page.toast().endsWith(`Added 100 of 150. ${end}`), page.toast());
  }
});

test('N3: a refusal after a lost answer does not make it certain that the rest are not in the class', async () => {
  const page = await openHub({ hash: '#classes/1', answer: crowd([added, refusal(0, 'No answer'), refusal(429, 'Too many requests')]) });
  await page.press(words.classes.add);
  await page.press('Select all that match', { within: page.dialog() });
  await page.submit();
  await page.submit();
  await page.go('#classes/2');
  assert.ok(page.toast().endsWith('Added 100 of 150. Look in the class for the rest.'), page.toast());
});

test('Cancel stops adding before the next hundred', async () => {
  let finish;
  const page = await openHub({ hash: '#classes/1', answer: crowd([(uids) => new Promise((resolve) => { finish = () => resolve(added(uids)); }), added]) });
  await page.press(words.classes.add);
  await page.press('Select all that match', { within: page.dialog() });
  await page.submit();
  await page.press(cancel, { within: page.dialog() });
  finish();
  await rest(12);
  assert.deepEqual(page.changes(), [`POST ${LEARNERS}`]);
  assert.equal(page.toast(), 'Added 100 of 150. The rest are not in the class yet.');
});

test('a part that worked is told after the next one failed and the teacher leaves', async () => {
  const page = await openHub({ hash: '#classes/1', answer: crowd([
    ([first, ...uids]) => ({ added: uids, already: [], refused: [{ uid: first, reason: 'This account is not active.' }] }), refusal(500, 'It broke'),
  ]) });
  await page.press(words.classes.add);
  await page.press('Select all that match', { within: page.dialog() });
  await page.submit();
  assert.match(page.dialog().textContent, /It broke/);
  await page.press(cancel, { within: page.dialog() });
  if (page.dialog()) await page.press(words.editing.drop, { within: page.dialog() });
  assert.equal(page.toast(), 'Added 99 of 150. Not added: s0 (This account is not active). Look in the class for the rest.');
});

// --- the smaller ones --------------------------------------------------------------------------------------------------


test('M1: a student who was taken out though the answer was lost does not stop the others', async () => {
  const page = await openHub({ hash: '#classes/1', answer: losing('DELETE', [NO_ANSWER]) });
  await openRemove(page, 'sample-ben', 'sample-cleo');
  await remove(page);
  assert.equal(reason(page), words.sign_in.problems.no_answer);
  await page.submit();
  same(page.dialog(), null);
  assert.equal(page.toast(), '2 students are no longer in Sample Period 1.');
  assert.match(page.menu()[0], /6 students/);
});

test('M1: a class that is gone is not taken for a student who is', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1', answer: works });
  await openRemove(page, 'sample-ben');
  await works('DELETE', '/api/vr/classes/1');
  await remove(page);
  assert.match(page.dialog().textContent, /No class with that id/);
});

test('M1: students whose answer was lost while adding count as added, not as already there', async () => {
  const page = await openHub({ hash: '#classes/2', answer: losing('POST', [NO_ANSWER]) });
  await page.press(words.classes.add);
  page.choose('sample-ben');
  await page.submit();
  await page.submit();
  assert.equal(page.toast(), '1 student is added.');
});

test('M2: an edit sends only what changed, so what another window saved meanwhile stays', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1', answer: works });
  await page.press('Edit Install the RAM');
  await works('PUT', '/api/vr/assignments/4', { note: 'Bring headphones', min_score: 90 });
  page.field('due').value = '2099-01-04T09:30';
  await page.submit();
  assert.deepEqual(page.lastBodyOf('PUT'), { due_at: '2099-01-04T17:30:00Z' });
  assert.match(page.work(), /Bring headphones/);
});

test('M2: saving an edit that changed nothing sends nothing and says so', async () => {
  const page = await openHub({ hash: '#classes/1' });
  await page.press('Edit Install the RAM');
  await page.submit();
  same(page.dialog(), null);
  assert.deepEqual(page.changes(), []);
  assert.equal(page.toast(), 'Install the RAM is as it was. You changed nothing.');
});

test('M5: Remove names who first, also the ones a search hides, and going back keeps everything', async () => {
  const page = await openHub({ hash: '#classes/1' });
  await openRemove(page, 'sample-ben', 'sample-cleo');
  const search = page.dialog().querySelector('[id="vr-hub-leave-search"]');
  search.value = 'cleo';
  search.oninput();
  await page.submit();
  assert.deepEqual(page.changes(), [], 'nothing before the question is answered');
  assert.equal(reason(page), 'Remove 2 students from Sample Period 1? Ben Pretend, Cleo Madeup.');
  assert.equal(page.dialog().querySelector('form').firstChild.inert, true, 'who is chosen stays what the question says');
  await page.press(words.editing.go_back, { within: page.dialog() });
  assert.equal(reason(page), '');
  assert.match(page.dialog().textContent, /2 selected/);
  await page.press('Clear', { within: page.dialog() });
  await page.press('Select all that match', { within: page.dialog() });
  await page.submit();
  assert.equal(reason(page), 'Remove Cleo Madeup from Sample Period 1?');
  await page.press(page.yes().textContent, { within: page.dialog() });
  assert.deepEqual(page.changes(), [`DELETE ${LEARNERS}/sample-cleo`]);
});

test('M5: with many, the question names the first few and counts the rest', async () => {
  const page = await openHub({ hash: '#classes/1' });
  await openRemove(page);
  await page.submit();
  assert.match(reason(page), /^Remove 8 students from Sample Period 1\? Ada Example, Ben Pretend, Cleo Madeup, Dot Notreal, Eli Invented and 3 more\.$/);
});

test('M6: a second Delete does nothing while the first is on its way, also after the page was drawn again', async () => {
  for (const name of ['Delete Install the RAM', words.classes.delete]) {
    const server = waiting();
    const page = await openHub({ hash: '#classes/1', answer: server.answer });
    let asked = 0;
    window.confirm = () => { asked += 1; return true; };
    const button = await page.press(name);
    assert.equal(button.getAttribute('aria-disabled'), 'true', name);
    button.removeAttribute('aria-disabled'); // as the new one is that is drawn in its place
    await page.press(name);
    assert.deepEqual([asked, sent(page, 'DELETE')], [1, 1], name);
    await server.next();
    assert.equal(page.alert(), '');
    assert.equal(button.getAttribute('aria-disabled'), null);
  }
});

test('M7: for an Admin, the question and the titles say whose class it is', async () => {
  const asked = [];
  const page = await openHub({ hash: '#classes/1', person: { ...TEACHER, role: 'Admin', is_admin: true } });
  window.confirm = (text) => { asked.push(text); return false; };
  await page.press(words.classes.delete);
  assert.match(asked[0], /^Delete Sample Period 1 \(Ms\. Sample Teacher's class\) and its assignments\?/);
  for (const [open, title] of [
    [words.assign.button, "Assign a mission to Sample Period 1 (Ms. Sample Teacher's class)"],
    [words.classes.add, "Add students to Sample Period 1 (Ms. Sample Teacher's class)"],
    [words.classes.remove, "Remove students from Sample Period 1 (Ms. Sample Teacher's class)"],
    [words.classes.rename, "Rename Sample Period 1 (Ms. Sample Teacher's class)"],
    ['Edit Install the RAM', "Edit Install the RAM in Sample Period 1 (Ms. Sample Teacher's class)"],
  ]) {
    await page.press(open);
    assert.equal(page.dialog().querySelector('h3').textContent, title);
    await page.press(cancel, { within: page.dialog() });
  }
});

test('M10: the reason of a refused save does not follow the teacher to another class', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1', answer: (method, ...asked) => (method === 'POST' ? refusal(400, 'Not like that') : works(method, ...asked)) });
  await page.press(words.assign.button);
  await page.submit();
  assert.equal(reason(page), 'Not like that');
  await page.go('#classes/2');
  assert.equal(page.toast(), '');
  assert.match(page.work(), /^Sample Period 4/);
});

test('M12: Cancel and Escape ask before typed work is dropped, and only then', async () => {
  const page = await openHub({ hash: '#classes/1' });
  for (const leave of Object.values(ways)) {
    await page.press(words.assign.button);
    await leave(page);
    same(page.dialog(), null, 'nothing was typed');

    await page.press(words.assign.button);
    page.field('note').value = 'A long note';
    await leave(page);
    assert.ok(page.dialog(), 'it asks');
    assert.equal(reason(page), "What you filled in isn't saved yet.");
    assert.equal(document.activeElement.textContent, words.editing.keep);
    await ways.Escape(page); // no: back to the form
    assert.equal(reason(page), '');
    assert.equal(page.field('note').value, 'A long note');
    await leave(page);
    await page.press(words.editing.drop, { within: page.dialog() });
    same(page.dialog(), null);
  }
  assert.equal(root.querySelectorAll('dialog').length, 0);
  assert.deepEqual(page.changes(), []);
});

test('the button says how many are chosen, and Remove does not look like Add', async () => {
  const page = await openHub({ hash: '#classes/1' });
  const save = () => page.dialog().querySelectorAll('button').find(({ type }) => type === 'submit');
  await openRemove(page, 'sample-ben', 'sample-cleo');
  assert.equal(save().textContent, 'Remove 2');
  assert.match(save().className, /alert-red/);
  page.choose('sample-cleo');
  assert.equal(save().textContent, 'Remove 1');
  page.choose('sample-ben');
  assert.equal(save().textContent, 'Remove');
  await page.press(cancel, { within: page.dialog() });
  await page.press(words.assign.button);
  assert.equal(save().textContent, 'Assign');
  page.field('who').value = 'some';
  page.field('who').onchange();
  page.choose('sample-ben');
  assert.equal(save().textContent, 'Assign to 1');
});

test('old news goes when a dialog opens, and what has to be read stays', async () => {
  const page = await openHub({ hash: '#today' });
  await page.press(words.assign.button);
  await page.submit();
  assert.match(page.toast(), /is assigned/);
  await page.press(words.assign.button);
  assert.equal(page.toast(), '');
});

test('N5: after a part failed, the button counts only who is left', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1', answer: (method, path, body) => (method === 'DELETE' && path.endsWith('cleo') ? refusal(403, 'Not now') : works(method, path, body)) });
  await openRemove(page, 'sample-ben', 'sample-cleo');
  await remove(page);
  assert.match(page.dialog().textContent, /Not now/);
  assert.equal(page.dialog().querySelectorAll('button').find(({ type }) => type === 'submit').textContent, 'Remove 1');
});

test('N9: the question names the same students as the button counts', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1', answer: (method, path, body) => (method === 'DELETE' && path.endsWith('cleo') ? refusal(403, 'Not now') : works(method, path, body)) });
  await openRemove(page, 'sample-ben', 'sample-cleo');
  await remove(page);
  page.choose('sample-dot');
  await page.submit();
  assert.match(reason(page), /^Remove 2 students from Sample Period 1\?/);
  assert.doesNotMatch(reason(page), /Ben/);
  assert.equal(page.yes().textContent, 'Remove 2');
});
