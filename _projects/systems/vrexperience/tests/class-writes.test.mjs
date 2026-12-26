// Which class a change goes to, how often it is sent, and the limits of what can be typed. The code is right in all of
// these, and a mistake in one would show only in somebody's class.
import assert from 'node:assert/strict';
import test from 'node:test';
import { AssignmentEditor } from '../js/assignment-editor.js';
import { ClassEditor } from '../js/class-editor.js';
import { HubActions } from '../js/hub-actions.js';
import { SignedOutError } from '../js/hub-data.js';
import { openHub, refusal, rememberingBackend, rest, words } from './class-page.mjs';
import { document, fakeEvent, same, window } from './helpers.mjs';
import { root, work } from './stand-ins.mjs';

const OPEN = { isOpen: () => true };
const account = (index) => ({ uid: `s${index}`, name: `S ${String(index).padStart(3, '0')}`, role: 'User', active: true, sections: [] });

/**
 * The editors with class 3 chosen, and `choose(id)` for another one. Their dialogs aren't shown: `dialog()` is what the last
 * one would do. `sent` has each request with the class or assignment it is for.
 */
function editors({ people = [], rows = [] } = {}) {
  const sent = [];
  let options = null;
  const answer = (name) => async (id, body) => {
    sent.push([name, id, ...(Array.isArray(body) ? [body.length] : [])]);
    return { added: body, already: [], refused: [], class: { id: 9, name: 'New' } };
  };
  const source = Object.fromEntries(['renameClass', 'deleteClass', 'addLearners', 'removeLearner', 'addAssignment'].map((name) => [name, answer(name)]));
  const data = {
    classId: 3,
    person: { uid: 'tess' },
    people: async () => ({ people, sections: {} }),
    results: async (id) => ({ class: { id, name: `Class ${id}` }, assignments: [], rows }),
    classes: async () => ({ classes: [3, 4, 5].map((id) => ({ id, name: `Class ${id}` })) }),
    catalog: async () => ({ missions: [{ id: 'm.one', title: 'One', module: 'm', module_title: 'M' }] }),
  };
  const actions = {
    fetch: (event, get) => get(),
    open: async (given) => { options = given; },
    change: (send) => send(source),
    maker: (send) => (values) => send(values, source),
    once: (event, key, { work: change }) => change(),
    run: () => {},
  };
  actions.classes = new ClassEditor({ actions, data, words, choose: () => {} });
  actions.assignments = new AssignmentEditor({ actions, data, words });
  const choose = (id) => { data.classId = id; actions.classes.show({ id, name: `Class ${id}` }); };
  choose(3);
  const press = async (button) => { button.click(); await rest(); };
  const tool = (name) => actions.classes.element.querySelectorAll('button').find((one) => one.textContent === name);
  return { sent, choose, actions, press, tool, dialog: () => options };
}

test('every request of a long change is for the class of its dialog, also when another class is chosen partway', async () => {
  for (const [name, method, sizes] of [[words.classes.add, 'addLearners', [100, 50]], [words.classes.remove, 'removeLearner', Array(150).fill(undefined)]]) {
    const people = Array.from({ length: 150 }, (_, index) => account(index));
    const page = editors({ people, rows: method === 'removeLearner' ? people : [] });
    await page.press(page.tool(name));
    page.choose(4);
    const { sent } = page;
    const push = sent.push.bind(sent);
    sent.push = (call) => { page.choose(5 + sent.length); return push(call); }; // and another one with every request
    await page.dialog().save({ uids: people.map(({ uid }) => uid) }, OPEN);
    assert.deepEqual(sent.map(([, id]) => id), sizes.map(() => 3), name);
    assert.deepEqual(sent.map(([called, , size]) => [called, size]), sizes.map((size) => [method, size]));
  }
});

test('assigning and renaming are for the class of the dialog, and deleting is for the class in the question', async () => {
  const page = editors();
  await page.press(page.actions.assignments.assignButton());
  page.choose(4);
  await page.dialog().save({ mission: 'm.one', note: '', minScore: '0', due: '', who: 'all', learners: [] }, OPEN);
  page.choose(3);
  await page.press(page.tool(words.classes.rename));
  page.choose(4);
  await page.dialog().save({ name: 'New name' }, OPEN);
  page.choose(3);
  await page.press(page.tool(words.classes.delete));
  assert.deepEqual(page.sent.map(([name, id]) => [name, id]), [['addAssignment', 3], ['renameClass', 3], ['deleteClass', 3]]);
});

test('a form that is sent twice makes one request', async () => {
  const works = rememberingBackend();
  let finish;
  const page = await openHub({ hash: '#classes/1', answer: (method, ...asked) => (method === 'POST'
    ? new Promise((resolve) => { finish = () => resolve(works(method, ...asked)); }) : works(method, ...asked)) });
  await page.press(words.assign.button);
  const form = page.dialog().querySelector('form');
  form.dispatchEvent(fakeEvent('submit'));
  form.dispatchEvent(fakeEvent('submit'));
  await rest(12);
  form.dispatchEvent(fakeEvent('submit'));
  await rest(12);
  finish();
  await rest(12);
  assert.deepEqual(page.changes(), ['POST /api/vr/classes/1/assignments']);
});

test('a second press opens one dialog, also with the button that was drawn again meanwhile', async () => {
  const works = rememberingBackend();
  const waiting = [];
  const page = await openHub({ hash: '#classes/1', answer: (method, path, body) => (path === '/api/vr/missions'
    ? new Promise((resolve) => { waiting.push(() => resolve(works(method, path, body))); }) : works(method, path, body)) });
  const button = await page.press(words.assign.button);
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  button.removeAttribute('aria-disabled'); // as the new one is
  await page.press(words.assign.button);
  waiting.forEach((answer) => answer());
  await rest(12);
  assert.equal(root.querySelectorAll('dialog').length, 1);
});

test('the fields have the limits of the server', async () => {
  const page = await openHub({ hash: '#classes/1' });
  await page.press(words.assign.button);
  const { type, min, max } = page.field('minScore');
  assert.deepEqual([type, min, max], ['number', 0, 100]);
  assert.equal(page.field('note').maxLength, 280);
  await page.press(words.editing.cancel, { within: page.dialog() });
  for (const name of [words.classes.new, words.classes.rename]) {
    await page.press(name);
    assert.deepEqual([page.field('name').maxLength, page.field('name').required], [80, true]);
    await page.press(words.editing.cancel, { within: page.dialog() });
  }
});

test('who was not added stays on the screen until it is closed, and other news does not', async (t) => {
  for (const [refused, stays] of [[[{ uid: 's1', reason: 'This account is not active.' }], true], [[], false]]) {
    const works = rememberingBackend();
    const page = await openHub({ hash: '#classes/1', answer: (method, path, body) => {
      if (path === '/api/admin/accounts') return { accounts: [account(0), account(1)] };
      return method === 'POST' ? { added: ['s0'], already: [], refused } : works(method, path, body);
    } });
    await page.press(words.classes.add);
    page.choose('s0');
    const timers = [];
    const real = globalThis.setTimeout;
    t.mock.method(globalThis, 'setTimeout', (call, ms, ...more) => (ms >= 8000 ? timers.push(call) : real(call, ms, ...more)));
    await page.submit();
    assert.match(page.toast(), /^1 student is added\./);
    timers.forEach((call) => call());
    assert.equal(page.toast() !== '', stays);
    globalThis.setTimeout.mock.restore();
  }
});

test('of 300 people the list draws 100 and says how many more there are, and choosing all takes everyone', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1', answer: (method, path, body) => (path === '/api/admin/accounts'
    ? { accounts: Array.from({ length: 300 }, (_, index) => account(index)) } : works(method, path, body)) });
  await page.press(words.classes.add);
  assert.equal(page.dialog().querySelectorAll('.ocs__menu-item').length, 100);
  assert.match(page.dialog().textContent, /200 more\. Search to narrow the list\./);
  await page.press('Select all that match', { within: page.dialog() });
  assert.match(page.dialog().textContent, /300 selected/);
});

test('deleting an assignment says before that it is for good, and what starts again', async () => {
  const page = await openHub({ hash: '#classes/1' });
  let asked = '';
  window.confirm = (text) => { asked = text; return false; };
  await page.press('Delete Install the RAM');
  assert.match(asked, /You can't undo this\. The scores stay in each student's own progress, but if you assign it again, everyone starts from Not started\.$/);
  assert.ok(asked.includes(words.status.statuses.todo), 'the words of the table');
});

test('a refusal that comes after the dialog was closed says what it is about when the teacher is somewhere else', async () => {
  const works = rememberingBackend();
  let finish;
  const page = await openHub({ hash: '#classes/1', answer: (method, ...asked) => (method === 'PUT'
    ? new Promise((resolve) => { finish = () => resolve(refusal(400, 'Not like that')); }) : works(method, ...asked)) });
  await page.press(words.classes.rename);
  page.field('name').value = 'Other';
  await page.submit();
  await page.go('#calendar');
  same(page.dialog(), null);
  finish();
  await rest(12);
  assert.equal(page.alert(), 'Rename Sample Period 1: Not like that');
  assert.ok(work().textContent.length > 10);
});

/** A server whose list of classes waits, from when the test says so. */
function slowList() {
  const works = rememberingBackend();
  const held = [];
  const server = { isSlow: false, held };
  server.answer = async (method, path, body) => {
    if (server.isSlow && method === 'GET' && path === '/api/vr/classes') await new Promise((resolve) => { held.push(resolve); });
    return works(method, path, body);
  };
  server.goOn = async () => { server.isSlow = false; held.splice(0).forEach((resolve) => resolve()); await rest(12); };
  return server;
}

test('S6: a class that was just chosen is the one the dialog names and the mission goes to', async () => {
  const server = slowList();
  const page = await openHub({ hash: '#today', answer: server.answer });
  server.isSlow = true;
  await page.press(words.assign.button);
  await page.submit(); // saved in Period 1, so the list is asked for again
  await page.pickClass('Sample Period 4');
  await page.press(words.assign.button);
  await server.goOn();
  const title = page.dialog().querySelector('h3').textContent;
  await page.submit();
  assert.equal(title, 'Assign a mission to Sample Period 4');
  assert.match(page.changes().at(-1), /^POST \/api\/vr\/classes\/2\/assignments/);
});

test('S6: so is a class that was just made', async () => {
  const server = slowList();
  const page = await openHub({ hash: '#today', answer: server.answer });
  await page.press(words.classes.new);
  page.field('name').value = 'Period 9';
  server.isSlow = true;
  await page.submit();
  await page.press(words.assign.button, { within: work() });
  await server.goOn();
  const title = page.dialog().querySelector('h3').textContent;
  await page.submit();
  assert.equal(title, 'Assign a mission to Period 9');
  assert.match(page.changes().at(-1), /^POST \/api\/vr\/classes\/4\/assignments/);
});

test('after a sign-out a change that is asked for sends nothing', async () => {
  const sent = [];
  const actions = new HubActions({
    data: { change: async () => { sent.push('change'); } }, words, host: document.createElement('div'), reload: async () => { sent.push('reload'); }, choose: () => {},
    frame: { remember() {}, keepFocus() {}, focusPane() {} },
  });
  actions.stop();
  await assert.rejects(actions.change(() => {}), SignedOutError);
  await actions.run(() => { sent.push('work'); }, 'Done.');
  assert.deepEqual(sent, []);
});

test('N4: Assign does nothing while no class is chosen, such as right after one was deleted', async () => {
  const page = editors();
  const button = page.actions.assignments.assignButton();
  page.choose(null);
  await page.press(button);
  assert.equal(page.dialog(), null);
  assert.deepEqual(page.sent, []);
});
