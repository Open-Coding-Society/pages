// Changing a class the way a teacher does: opening dialogs, filling them in, pressing Back, and what the page shows when
// vr-backend refuses something. Ported from the old VR site's classes-page.test.mjs (vr-game-frontend 2d8aa76).
import assert from 'node:assert/strict';
import test from 'node:test';
import { AdminToasts } from '../js/admin-toasts.js';
import { document, openHub, refusal, rest, words } from './class-page.mjs';
import { same, window } from './helpers.mjs';
import { root, work } from './stand-ins.mjs';

const MISSIONS = [{ id: 'setup_pc.unbox', title: 'Unbox the PC', module: 'setup_pc', module_title: 'Set up a PC' }];
const learner = (uid, results = []) => ({ uid, name: `Student ${uid}`, active: true, results });
const assignment = (id, more = {}) => ({
  id, mission_id: 'setup_pc.unbox', title: 'Unbox the PC', note: 'Old note', min_score: 70, due_at: null, whole_class: true, learners: [], ...more,
});
const results = (id, { assignments = [], rows = [learner('hop')] } = {}) => ({ class: { id, name: `Class ${id}` }, assignments, rows });
const account = (uid, name = uid) => ({ uid, name, role: 'User', active: true, sections: [], email: `${uid}@example.invalid` });
const NOTHING = words.students.no_assignments;

/** A backend with classes 2 and 3. `more` answers first; undefined leaves it to this one. */
const backend = (more = () => undefined, classes = {}) => (method, path, body) => {
  const said = more(method, path, body);
  if (said !== undefined) return said;
  const open = /^\/api\/vr\/classes\/(\d+)\/results$/.exec(path);
  if (open) return classes[open[1]] ?? results(Number(open[1]));
  if (path === '/api/vr/classes') return { classes: [2, 3].map((id) => ({ id, name: `Class ${id}`, learners: 1, assignments: 0, owner: null })) };
  if (path === '/api/vr/missions') return { missions: MISSIONS };
  if (path === '/api/admin/accounts') return { accounts: [] };
  if (path === '/api/section') return [];
  return {};
};
const withAccounts = (accounts, more = () => undefined) => backend((method, path, body) => (path === '/api/admin/accounts' ? { accounts } : more(method, path, body)));
const openAssign = (page) => page.press(words.assign.button);
const loads = (page) => page.calls.filter((call) => call.endsWith('/results')).length;
const closed = (page) => assert.ok(page.dialog() === null, 'the dialog is still open');

test('Back closes an open dialog, so it can never save to another class', async () => {
  const page = await openHub({ hash: '#classes/2', answer: backend() });
  await page.go('#classes/3');
  await openAssign(page);
  assert.match(page.dialog().textContent, /Assign a mission to Class 3/);
  await page.go('#classes/2');
  closed(page);
  assert.match(page.work(), /Class 2/);
  assert.deepEqual(page.changes(), []);
});

test('a dialog saves to the class it was opened in, also when the address changes while it saves', async () => {
  let finish;
  const page = await openHub({
    hash: '#classes/3', answer: backend((method) => (method === 'POST' ? new Promise((resolve) => { finish = resolve; }) : undefined)),
  });
  await openAssign(page);
  await page.submit();
  await page.go('#classes/2');
  closed(page);
  finish({});
  await rest(12);
  assert.deepEqual(page.changes(), ['POST /api/vr/classes/3/assignments']);
  assert.match(page.work(), /Class 2/);
  assert.equal(page.toast(), 'Unbox the PC is assigned to Class 3.');
});

test('students are added to the class the dialog was opened in, and never after leaving it', async () => {
  const added = { added: ['ada'], already: [], refused: [] };
  const page = await openHub({ hash: '#classes/3', answer: withAccounts([account('ada', 'Ada')], (method) => (method === 'POST' ? added : undefined)) });
  await page.press('Add students');
  page.choose('ada');
  await page.go('#calendar');
  closed(page);
  assert.deepEqual(page.changes(), []);
  await page.press('Add students');
  assert.match(page.dialog().textContent, /Add students to Class 3/);
  page.choose('ada');
  await page.submit();
  assert.deepEqual(page.changes(), ['POST /api/vr/classes/3/learners']);
  assert.equal(page.toast(), '1 student is added.');
});

test('a list of accounts that comes after the teacher went on opens no dialog', async () => {
  let finish;
  const page = await openHub({
    hash: '#classes/3', answer: backend((method, path) => (path === '/api/admin/accounts' ? new Promise((resolve) => { finish = resolve; }) : undefined)),
  });
  const button = await page.press('Add students');
  assert.equal(button.getAttribute('aria-disabled'), 'true', "a second click can't open it twice");
  await page.go('#today');
  finish({ accounts: [account('ada')] });
  await rest(12);
  closed(page);
  assert.equal(button.getAttribute('aria-disabled'), null);
});

/** A class whose one assignment is gone as soon as somebody tries to change it. */
function vanishing(change, status = 404) {
  let gone = false;
  return backend((method, path) => {
    if (method === change) { gone = true; return refusal(status, 'No assignment with that id'); }
    return path.endsWith('/results') ? results(3, { assignments: gone ? [] : [assignment(8)] }) : undefined;
  });
}

test('a refused change loads the class again and says why', async () => {
  const page = await openHub({ hash: '#classes/3', answer: vanishing('DELETE') });
  assert.match(page.work(), /Unbox the PC/);
  await page.press('Delete Unbox the PC');
  assert.equal(page.toast(), 'No assignment with that id');
  assert.ok(page.work().includes(NOTHING));
});

test('a refused save says why in the dialog, and leaving the dialog loads the class again', async () => {
  const page = await openHub({ hash: '#classes/3', answer: vanishing('PUT') });
  await page.press('Edit Unbox the PC');
  page.field('note').value = 'New note';
  await page.submit();
  const foot = page.dialog().querySelector('form').children.at(-1);
  assert.equal(foot.className, 'ocs__modal-foot', 'the form ends in it, so it stays in sight');
  assert.match(foot.textContent, /^No assignment with that id/, 'beside the buttons');
  await page.press('Cancel', { within: page.dialog() });
  await page.press(words.editing.drop, { within: page.dialog() });
  assert.equal(page.toast(), 'No assignment with that id');
  assert.ok(page.work().includes(NOTHING));
});

test('a refusal is still acted on when the next try is stopped by the form itself', async () => {
  const page = await openHub({ hash: '#classes/3', answer: withAccounts([account('ada', 'Ada')], (method) => (method === 'POST' ? refusal(500, 'It broke') : undefined)) });
  await page.press('Add students');
  page.choose('ada');
  await page.submit();
  await page.press('Clear', { within: page.dialog() });
  await page.submit();
  assert.match(page.dialog().textContent, /Choose at least one student/);
  const before = loads(page);
  await page.press('Cancel', { within: page.dialog() });
  assert.equal(loads(page), before + 1);
});

test('two assignments of one mission have buttons that say which is which', async () => {
  const twice = [assignment(8), assignment(9, { due_at: '2027-01-15T12:00:00Z' })];
  const asked = [];
  const page = await openHub({ hash: '#classes/3', answer: backend(undefined, { 3: results(3, { assignments: twice }) }) });
  window.confirm = (text) => { asked.push(text); return true; };
  await page.press('Delete Unbox the PC (No due date)');
  assert.match(asked[0], /^Delete the assignment Unbox the PC \(No due date\) in Class 3\?/);
  assert.deepEqual(page.changes(), ['DELETE /api/vr/assignments/8']);
});

test('a question that is answered with no changes nothing', async () => {
  const page = await openHub({ hash: '#classes/3', answer: backend(undefined, { 3: results(3, { assignments: [assignment(8)] }) }) });
  window.confirm = () => false;
  await page.press('Delete Unbox the PC');
  await page.press('Delete class');
  assert.deepEqual(page.changes(), []);
});

test('the list of students is one Tab stop, and the arrow keys, Home and End move in it', async () => {
  const page = await openHub({ hash: '#classes/3', answer: withAccounts(['ada', 'gm', 'hop2'].map((uid) => account(uid))) });
  await page.press('Add students');
  const list = page.dialog().querySelector('.ocs__menu');
  const rows = () => list.querySelectorAll('.ocs__menu-item');
  const stops = () => rows().map((row) => row.tabIndex);
  const key = (name) => {
    const event = { type: 'keydown', key: name, preventDefault() { this.defaultPrevented = true; } };
    list.dispatchEvent(event);
    return [rows().indexOf(document.activeElement), Boolean(event.defaultPrevented)];
  };
  assert.deepEqual(stops(), [0, -1, -1]);
  rows()[0].focus();
  assert.deepEqual(['ArrowDown', 'End', 'ArrowDown', 'ArrowUp', 'Home', 'ArrowUp'].map((name) => key(name)[0]), [1, 2, 2, 1, 0, 0]);
  assert.deepEqual(key('ArrowDown'), [1, true]);
  assert.deepEqual(stops(), [-1, 0, -1]);
  assert.deepEqual(key('a'), [1, false]);
  const chosen = () => rows().map((row) => row.getAttribute('aria-selected'));
  assert.deepEqual([key(' '), chosen()], [[1, true], ['false', 'true', 'false']]);
  assert.deepEqual([key('Enter'), chosen()], [[1, true], ['false', 'false', 'false']]);
});

test('Escape closes a dialog, and keeps the key from the rest of the site', async () => {
  const page = await openHub({ hash: '#classes/3', answer: backend() });
  await openAssign(page);
  const event = { type: 'keydown', key: 'Escape', preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } };
  page.dialog().dispatchEvent(event);
  await rest();
  closed(page);
  assert.deepEqual([event.prevented, event.stopped], [true, true]);
  assert.deepEqual(page.changes(), []);
  assert.equal(document.activeElement.textContent, words.assign.button, 'the focus is back on what opened it');
});

test('Escape while a character is being composed is left to the keyboard', async () => {
  const page = await openHub({ hash: '#classes/3', answer: backend() });
  await openAssign(page);
  page.dialog().dispatchEvent({ type: 'keydown', key: 'Escape', isComposing: true, preventDefault() {}, stopPropagation() {} });
  assert.ok(page.dialog() !== null, 'the dialog closed');
});

test('how many students are picked is on the button and over the list, before anything is sent', async () => {
  const page = await openHub({ hash: '#classes/3', answer: withAccounts(['ada', 'bo', 'cy'].map((uid) => account(uid))) });
  for (const [tool, label] of [['Add students', 'Add'], ['Remove students', 'Remove']]) {
    await page.press(tool);
    const save = page.dialog().querySelectorAll('button').find(({ type }) => type === 'submit');
    const says = (text) => page.dialog().textContent.indexOf(text);
    assert.equal(save.textContent, label);
    assert.ok(says(words.people.none_selected) > 0 && says(words.people.none_selected) < says(page.dialog().querySelector('.ocs__menu').textContent), 'over the list, so it is in sight');
    await page.press(words.people.select_all, { within: page.dialog() });
    const { length } = page.dialog().querySelectorAll('.ocs__menu-item');
    assert.equal(save.textContent, `${label} ${length}`);
    assert.match(page.dialog().textContent, new RegExp(`${length} selected`));
    assert.deepEqual(page.changes(), []);
    await page.press(words.people.clear, { within: page.dialog() });
    await page.press(words.editing.cancel, { within: page.dialog() });
  }
});

test('Escape in a search box clears the search first, and keeps the dialog and who was chosen', async () => {
  const page = await openHub({ hash: '#classes/3', answer: withAccounts(['ada', 'gm'].map((uid) => account(uid))) });
  await page.press('Add students');
  page.choose('ada');
  const search = page.dialog().querySelector('[id="vr-hub-join-search"]');
  const escape = () => page.dialog().dispatchEvent({ type: 'keydown', key: 'Escape', target: search, preventDefault() {}, stopPropagation() {} });
  search.value = 'gm';
  search.oninput();
  escape();
  assert.equal(search.value, '');
  assert.equal(page.dialog().querySelectorAll('.ocs__menu-item').length, 2);
  assert.match(page.dialog().textContent, /1 selected/);
  escape();
  assert.ok(page.dialog().textContent.includes(words.editing.unsaved), 'now it asks, because somebody is chosen');
});

test('an error is an alert that stays until it is closed, and the list is open before the text is added', async () => {
  const page = await openHub({
    hash: '#classes/3', answer: backend((method) => (method === 'DELETE' ? refusal(500, 'No') : undefined), { 3: results(3, { assignments: [assignment(8)] }) }),
  });
  const region = root.querySelector('.ocs__toasts');
  const list = region.querySelector('[role="alert"]');
  const append = list.append;
  let openWhenAdded = null;
  list.append = function add(...nodes) { openWhenAdded = region.popoverOpen === true; return append.apply(this, nodes); };
  await page.press('Delete Unbox the PC');
  assert.equal(openWhenAdded, true);
  assert.equal(page.alert(), 'No');
  await page.press('Close this message');
  assert.deepEqual([page.alert(), region.popoverOpen], ['', false]);
  same(document.activeElement, work().querySelector('.vr-hub__view').querySelector('h2'));
});

test('news is no alert, and leaves by itself with the focus kept only when its close button had it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let moved = 0;
  const toasts = new AdminToasts({ words, onClose: () => { moved += 1; } });
  document.body.replaceChildren(toasts.element);
  document.activeElement = document.body;
  toasts.say('Saved.');
  assert.equal(toasts.element.querySelector('[role="status"]').textContent.startsWith('Saved.'), true);
  assert.equal(toasts.element.querySelector('[role="alert"]').textContent, '');
  t.mock.timers.tick(8000);
  assert.deepEqual([toasts.element.textContent, moved], ['', 0]);
  toasts.say('Saved.');
  toasts.element.querySelector('button').focus();
  t.mock.timers.tick(8000);
  assert.deepEqual([toasts.element.textContent, moved], ['', 1]);
});

test('leaving a dialog that nothing was refused in asks the server nothing', async () => {
  const page = await openHub({ hash: '#classes/3', answer: backend() });
  await openAssign(page);
  const before = page.calls.length;
  await page.press('Cancel', { within: page.dialog() });
  assert.equal(page.calls.length, before);
});

test('trying again after a part of the students failed sends only the rest, and counts each once', async () => {
  const accounts = Array.from({ length: 150 }, (_, index) => account(`s${String(index).padStart(3, '0')}`));
  const batches = [];
  const page = await openHub({
    hash: '#classes/3',
    answer: withAccounts(accounts, (method, path, body) => {
      if (method !== 'POST') return undefined;
      batches.push(body.uids.length);
      return batches.length === 2 ? refusal(500, 'It broke') : { added: body.uids, already: [], refused: [] };
    }),
  });
  await page.press('Add students');
  await page.press('Select all that match', { within: page.dialog() });
  await page.submit();
  assert.match(page.dialog().textContent, /It broke/);
  await page.submit();
  assert.deepEqual(batches, [100, 50, 50]);
  assert.equal(page.toast(), '150 students are added.');
});

test('trying again after taking out a part of the students failed takes out only the rest', async () => {
  let tries = 0;
  const page = await openHub({
    hash: '#classes/3',
    answer: backend((method) => {
      if (method !== 'DELETE') return undefined;
      tries += 1;
      return tries === 2 ? refusal(500, 'It broke') : { message: 'ok' };
    }, { 3: results(3, { rows: ['a/b', 'gm', 'hop'].map((uid) => learner(uid)) }) }),
  });
  await page.press('Remove students');
  await page.press('Select all that match', { within: page.dialog() });
  await page.submit();
  await page.press('Remove 3', { within: page.dialog() });
  assert.match(page.dialog().textContent, /It broke/);
  await page.submit();
  const path = '/api/vr/classes/3/learners';
  assert.deepEqual(page.changes(), [`DELETE ${path}/a%2Fb`, `DELETE ${path}/gm`, `DELETE ${path}/gm`, `DELETE ${path}/hop`]);
  assert.equal(page.toast(), '3 students are no longer in Class 3.');
});

test('an assignment nobody has any more can still have its note edited', async () => {
  const page = await openHub({ hash: '#classes/3', answer: backend(undefined, { 3: results(3, { assignments: [assignment(8, { whole_class: false })] }) }) });
  assert.match(page.work(), /Nobody now/);
  await page.press('Edit Unbox the PC');
  page.field('note').value = 'New note';
  await page.submit();
  closed(page);
  assert.deepEqual(page.changes(), ['PUT /api/vr/assignments/8']);
  assert.deepEqual(page.lastBodyOf('PUT'), { note: 'New note' }, "who has it and the score aren't sent, because they didn't change");
  assert.equal(page.toast(), 'Unbox the PC is saved.');
});

test("the search in one class doesn't carry over to another, and a change keeps it", async () => {
  const classes = { 2: () => results(2, { rows: [learner('hop'), learner('ada')] }), 3: () => results(3, { rows: [learner('gm')] }) };
  const page = await openHub({ hash: '#classes/2', answer: backend((method, path) => classes[/(\d)\/results$/.exec(path)?.[1]]?.()) });
  page.search('students').value = 'hop';
  await page.press('Rename');
  page.field('name').value = 'Class 2';
  await page.submit();
  assert.equal(page.toast(), 'The class is now Class 2.');
  assert.equal(page.search('students').value, 'hop');
  assert.match(page.work(), /Showing 1 of 2/);
  await page.go('#classes/3');
  assert.equal(page.search('students').value, '');
  assert.match(page.work(), /Student gm/);
});

test('the list of students is hidden until only some of them get the assignment', async () => {
  const page = await openHub({ hash: '#classes/3', answer: backend() });
  await openAssign(page);
  const listed = () => {
    for (let element = page.dialog().querySelector('.ocs__menu'); element; element = element.parentNode) if (element.hidden) return false;
    return true;
  };
  assert.equal(listed(), false);
  page.field('who').value = 'some';
  page.field('who').onchange();
  assert.equal(listed(), true);
  await page.submit();
  assert.match(page.dialog().textContent, /Choose at least one student/);
  page.choose('hop');
  await page.submit();
  assert.deepEqual(page.changes(), ['POST /api/vr/classes/3/assignments']);
});
