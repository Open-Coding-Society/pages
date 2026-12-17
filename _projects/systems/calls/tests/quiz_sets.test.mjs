// QuizSetsPage (/calls/quiz-sets/?course=CSA): a class's quiz sets. A teacher makes a set (saved as
// approved, or as a draft), edits, deletes and approves what students proposed; a student saves a
// draft or proposes one and sees the approved sets. A set file imports into the editor. The editor
// says what's wrong on the field it's on before Spring would refuse it, and titles and questions from
// Spring show as text.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as kit from '../../../../assets/js/motion/index.js';
import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { QuizSetsPage } from '../js/quiz-sets.js';
import { flush } from './fake-mesh.mjs';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';

const WORDS = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/quiz.yml', import.meta.url))], { encoding: 'utf8', env: { ...process.env, LANG: 'en_US.UTF-8' } }));
const S = WORDS.sets;
const strings = readStrings();
const FIXTURE = readFileSync(fileURLToPath(new URL('./fixtures/quiz-3.json', import.meta.url)), 'utf8');
const TEACHER = { id: 1, uid: 'callteacher', name: 'Ms. Lopez', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_TEACHER' }] };
const STUDENT = { id: 3, uid: 'callstudent1', name: 'Ada', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_STUDENT' }] };
const Q = (text, answer = 1) => ({ text, code: null, choices: ['3', '4', '5'], answer, seconds: 20 });
const SETS = [
  { id: 5, course: 'CSA', title: 'Arrays warm-up', status: 'APPROVED', mine: true, count: 2, questions: [Q('First?'), Q('Second?', 0)] },
  { id: 7, course: 'CSA', title: 'Loops by Ada', status: 'PROPOSED', mine: false, count: 1, questions: [Q('Loop?')] },
];
const SETTINGS = { media: 'galene', features: { 'quiz.max-questions': 3, 'quiz.max-seconds': 60 } };

function spring({ me = TEACHER, sets = SETS, groups = [{ id: 11, name: 'CSA' }, { id: 12, name: 'Jarvis3000' }], save = null } = {}) {
  let list = [...sets];
  return (method, path, call) => {
    if (method === 'GET' && path === '/api/person/get') return me ? answer(200, me) : answer(401, {});
    if (method === 'GET' && path === '/api/calls/settings') return answer(200, SETTINGS);
    if (method === 'GET' && path === `/api/groups/person/${me?.id}`) return answer(200, groups);
    if (method === 'GET' && path === '/api/calls/quiz-sets?course=CSA') return answer(200, list);
    if ((method === 'POST' && path === '/api/calls/quiz-sets') || (method === 'PUT' && path.startsWith('/api/calls/quiz-sets/'))) {
      if (save) return save(call);
      const id = method === 'POST' ? 9 : Number(path.split('/').pop());
      const staff = me === TEACHER;
      const status = staff ? (call.body.draft ? 'DRAFT' : 'APPROVED') : (call.body.propose ? 'PROPOSED' : 'DRAFT');
      const view = { id, course: 'CSA', title: call.body.title, status, mine: true, count: call.body.questions.length, questions: call.body.questions };
      list = [view, ...list.filter((set) => set.id !== id)];
      return answer(200, view);
    }
    if (method === 'POST' && path === '/api/calls/quiz-sets/7/approve') {
      list = list.map((set) => (set.id === 7 ? { ...set, status: 'APPROVED' } : set));
      return answer(200, list.find((set) => set.id === 7));
    }
    if (method === 'DELETE' && path.startsWith('/api/calls/quiz-sets/')) {
      list = list.filter((set) => `/api/calls/quiz-sets/${set.id}` !== path);
      return answer(204);
    }
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

async function open({ routes = spring(), search = '?course=CSA', springEnabled = true } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('main');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const page = new QuizSetsPage({
    root, strings, words: WORDS, config: { ...CONFIG, springEnabled }, motion: kit,
    registry: { reasons: readRegistry().reasons }, search, fetch: scripted.fetch,
  });
  await page.begin();
  await flush(10);
  return { page, root, document, calls: scripted.calls };
}

const hook = (root, name) => root.querySelector(`[data-quiz="${name}"]`);
const hooks = (root, name) => root.querySelectorAll(`[data-quiz="${name}"]`);
const row = (root, id) => root.querySelector(`[data-set="${id}"]`);
const asks = (env, method, path) => env.calls.filter((call) => call.method === method && (path === undefined || call.path === path));
const question = (root, index) => root.querySelector(`[data-question="${index}"]`);
async function press(element) {
  assert.ok(element, 'the control is on the page');
  element.click();
  await flush(10);
}
async function fill(root, index, { text, choices, right, seconds }) {
  const card = question(root, index);
  if (text !== undefined) hook(card, 'text').value = text;
  if (choices) hooks(card, 'choice').forEach((input, at) => { input.value = choices[at] ?? ''; });
  if (right !== undefined) await press(hooks(card, 'right')[right]);
  if (seconds !== undefined) hook(card, 'seconds').value = String(seconds);
}

test('a Flask-only site sends nothing', async () => {
  const env = await open({ springEnabled: false });
  assert.equal(env.calls.length, 0);
  assert.ok(env.root.textContent.includes(S.turned_off));
});

test('signed out, the page asks to sign in and reads no sets', async () => {
  const env = await open({ routes: spring({ me: null }) });
  assert.ok(env.root.textContent.includes(S.signed_out));
  assert.equal(asks(env, 'GET', '/api/calls/quiz-sets?course=CSA').length, 0);
});

test('a teacher sees the class\'s sets with their counts and where each stands, and can approve a proposed one', async () => {
  const env = await open();
  assert.equal(env.page.state, 'list');
  const arrays = row(env.root, 5);
  assert.equal(arrays.querySelector('.ocs__file-name').textContent, 'Arrays warm-up');
  assert.equal(arrays.querySelector('.ocs__file-meta').textContent, '2 questions');
  assert.equal(arrays.querySelector('.ocs__status-pill').textContent, S.status_APPROVED);
  const loops = row(env.root, 7);
  assert.equal(loops.querySelector('.ocs__status-pill').textContent, S.status_PROPOSED);
  assert.equal(arrays.querySelector('[data-quiz="approve"]'), null);
  await press(loops.querySelector('[data-quiz="approve"]'));
  assert.equal(asks(env, 'POST', '/api/calls/quiz-sets/7/approve').length, 1);
  assert.equal(row(env.root, 7).querySelector('.ocs__status-pill').textContent, S.status_APPROVED);
});

test('a set\'s state and buttons sit in a row of their own under its name, so a phone keeps the name', async () => {
  // At the row's end, a pill and three labeled buttons ran past a 390px screen and left the name a letter.
  const env = await open();
  const loops = row(env.root, 7);
  assert.equal(loops.querySelector('.ocs__file-actions'), null);
  const line = loops.querySelector('[data-quiz="approve"]').parentNode;
  assert.equal(line.className, 'ocs__links');
  assert.equal(line.parentNode.className, 'ocs__file-text', 'under the name and the count');
  assert.deepEqual([...line.children].map((child) => child.getAttribute('data-quiz') ?? child.className.split(' ')[0]), ['ocs__status-pill', 'approve', 'edit', 'delete']);
});

test('a student can change only their own sets that aren\'t approved, and approves nothing', async () => {
  const mineDraft = { id: 8, course: 'CSA', title: 'My draft', status: 'DRAFT', mine: true, count: 1, questions: [Q('Mine?')] };
  const theirs = { id: 5, course: 'CSA', title: 'Arrays warm-up', status: 'APPROVED', mine: false, count: 2, questions: null };
  const mineApproved = { id: 6, course: 'CSA', title: 'My approved set', status: 'APPROVED', mine: true, count: 1, questions: [Q('Locked?')] };
  const env = await open({ routes: spring({ me: STUDENT, sets: [mineDraft, theirs, mineApproved] }) });
  assert.equal(row(env.root, 6).querySelector('[data-quiz="edit"]'), null, 'an approved set is a teacher\'s to change');
  assert.equal(row(env.root, 6).querySelector('[data-quiz="delete"]'), null);
  assert.ok(row(env.root, 8).querySelector('[data-quiz="edit"]'));
  assert.ok(row(env.root, 8).querySelector('[data-quiz="delete"]'));
  assert.equal(row(env.root, 5).querySelector('[data-quiz="edit"]'), null);
  assert.equal(row(env.root, 5).querySelector('[data-quiz="delete"]'), null);
  assert.equal(env.root.querySelectorAll('[data-quiz="approve"]').length, 0);
});

test('a teacher makes a set: Save and approve sends it as Spring wants it, and the list shows it', async () => {
  const env = await open();
  await press(hook(env.root, 'new'));
  assert.equal(env.page.state, 'editor');
  hook(env.root, 'title').value = '  Strings quiz ';
  await fill(env.root, 0, { text: 'Which method gives a String\'s length?', choices: ['size()', 'length()'], right: 1, seconds: 15 });
  await press(hook(env.root, 'save'));
  const [post] = asks(env, 'POST', '/api/calls/quiz-sets');
  assert.deepEqual(post.body, {
    course: 'CSA', title: 'Strings quiz', draft: false,
    questions: [{ text: 'Which method gives a String\'s length?', code: null, choices: ['size()', 'length()'], answer: 1, seconds: 15 }],
  });
  assert.equal(env.page.state, 'list');
  assert.equal(row(env.root, 9).querySelector('.ocs__status-pill').textContent, S.status_APPROVED);
});

test('a student proposes a set or keeps it as a draft', async () => {
  const env = await open({ routes: spring({ me: STUDENT, sets: [] }) });
  assert.ok(env.root.textContent.includes('No quiz sets for CSA yet.'));
  await press(hook(env.root, 'new'));
  assert.equal(hook(env.root, 'save-draft').textContent.trim(), S.save_draft);
  hook(env.root, 'title').value = 'Loops';
  await fill(env.root, 0, { text: 'How many times?', choices: ['1', '2'], right: 0 });
  await press(hook(env.root, 'propose'));
  assert.equal(asks(env, 'POST', '/api/calls/quiz-sets')[0].body.propose, true);
  assert.equal(row(env.root, 9).querySelector('.ocs__status-pill').textContent, S.status_PROPOSED);
});

test('choices go from 2 to 4 and questions up to the school\'s limit', async () => {
  const env = await open();
  await press(hook(env.root, 'new'));
  const card = question(env.root, 0);
  assert.equal(hooks(card, 'choice').length, 2);
  assert.equal(hooks(card, 'remove-choice').every((button) => button.disabled), true, 'two is the fewest');
  await press(hook(card, 'add-choice'));
  await press(hook(question(env.root, 0), 'add-choice'));
  assert.equal(hooks(question(env.root, 0), 'choice').length, 4);
  assert.equal(hook(question(env.root, 0), 'add-choice').disabled, true, 'four is the most');
  const shapes = hooks(question(env.root, 0), 'choice').map((input) => input.closest('.ocs__field').querySelector('label').querySelector('i'));
  assert.ok(shapes.every((shape) => shape.classList.contains('fa-fw')), 'the shapes take one width, so Choice A to D line up');
  await press(hook(env.root, 'add-question'));
  await press(hook(env.root, 'add-question'));
  assert.ok(question(env.root, 2));
  assert.equal(hook(env.root, 'add-question').disabled, true, 'the school allows three');
  await press(hook(question(env.root, 1), 'remove-question'));
  assert.equal(question(env.root, 2), null);
  assert.equal(hook(env.root, 'add-question').disabled, false);
});

test('what typed into a question stays when another question is added', async () => {
  const env = await open();
  await press(hook(env.root, 'new'));
  await fill(env.root, 0, { text: 'Kept?', choices: ['yes', 'no'], right: 0 });
  await press(hook(env.root, 'add-question'));
  const card = question(env.root, 0);
  assert.equal(hook(card, 'text').value, 'Kept?');
  assert.deepEqual(hooks(card, 'choice').map((input) => input.value), ['yes', 'no']);
  assert.equal(hooks(card, 'right')[0].getAttribute('aria-pressed'), 'true');
});

test('a set with a problem isn\'t sent: the page points at the field that needs it', async () => {
  const env = await open();
  await press(hook(env.root, 'new'));
  await press(hook(env.root, 'save'));
  assert.equal(asks(env, 'POST').length, 0);
  assert.equal(hook(env.root, 'title').getAttribute('aria-invalid'), 'true');
  assert.ok(env.root.textContent.includes(S.needs_title));
  hook(env.root, 'title').value = 'Quiz';
  await fill(env.root, 0, { text: 'No right one yet', choices: ['a', 'b'] });
  await press(hook(env.root, 'save'));
  assert.equal(asks(env, 'POST').length, 0);
  assert.ok(env.root.textContent.includes(S.needs_right));
});

test('Spring\'s refusal is said in words and the editor stays open', async () => {
  const env = await open({ routes: spring({ save: () => answer(400, { reason: 'QUIZ_NOT_VALID' }) }) });
  await press(hook(env.root, 'new'));
  hook(env.root, 'title').value = 'Quiz';
  await fill(env.root, 0, { text: 'Q?', choices: ['a', 'b'], right: 0 });
  await press(hook(env.root, 'save'));
  assert.equal(env.page.state, 'editor');
  assert.equal(hook(env.root, 'status').textContent, readRegistry().reasons.find((item) => item.id === 'QUIZ_NOT_VALID').entry.text);
});

test('a quiz set file fills the editor, and a file that isn\'t one says so', async () => {
  const env = await open();
  await env.page.importText(FIXTURE);
  await flush(10);
  assert.equal(env.page.state, 'editor');
  assert.equal(hook(env.root, 'title').value, 'CSA warm-up: arrays and loops');
  assert.ok(question(env.root, 2));
  assert.equal(hooks(question(env.root, 2), 'right')[1].getAttribute('aria-pressed'), 'true');
  await press(hook(env.root, 'cancel'));
  await env.page.importText('{"nope": true}');
  await flush(10);
  assert.equal(env.page.state, 'list');
  assert.ok(env.root.textContent.includes(S.import_failed));
});

test('Edit opens a set and saves it with PUT; Delete asks first', async () => {
  const env = await open();
  await press(row(env.root, 5).querySelector('[data-quiz="edit"]'));
  assert.equal(hook(env.root, 'title').value, 'Arrays warm-up');
  assert.equal(hooks(question(env.root, 1), 'right')[0].getAttribute('aria-pressed'), 'true');
  hook(env.root, 'title').value = 'Arrays warm-up, take two';
  await press(hook(env.root, 'save'));
  const [put] = asks(env, 'PUT', '/api/calls/quiz-sets/5');
  assert.equal(put.body.title, 'Arrays warm-up, take two');
  assert.equal(put.body.questions.length, 2);
  await press(row(env.root, 7).querySelector('[data-quiz="delete"]'));
  assert.equal(asks(env, 'DELETE').length, 0, 'nothing is deleted before Delete is confirmed');
  await press(env.root.querySelector('[data-call="confirm"]'));
  assert.equal(asks(env, 'DELETE', '/api/calls/quiz-sets/7').length, 1);
  assert.equal(row(env.root, 7), null);
});

test('titles and questions from Spring show as text, never as markup', async () => {
  const sneaky = [{ id: 5, course: 'CSA', title: '<img src=x onerror=alert(1)>', status: 'APPROVED', mine: true, count: 1, questions: [{ ...Q('<b>bold?</b>'), choices: ['<i>a</i>', 'b'] }] }];
  const env = await open({ routes: spring({ sets: sneaky }) });
  assert.equal(row(env.root, 5).querySelector('.ocs__file-name').textContent, '<img src=x onerror=alert(1)>');
  await press(row(env.root, 5).querySelector('[data-quiz="edit"]'));
  assert.equal(env.root.querySelectorAll('img').length + env.root.querySelectorAll('b.bold').length, 0);
  assert.equal(hook(question(env.root, 0), 'text').value, '<b>bold?</b>');
});

test('without a class in the address, a person in one class gets it; in several, the page asks which', async () => {
  const one = await open({ search: '' });
  assert.equal(asks(one, 'GET', '/api/calls/quiz-sets?course=CSA').length, 1);
  const several = await open({ search: '', routes: spring({ groups: [{ id: 11, name: 'CSA' }, { id: 13, name: 'csp' }] }) });
  assert.equal(several.page.state, 'pick');
  const links = several.root.querySelectorAll('a[data-quiz="class"]');
  assert.deepEqual(links.map((link) => link.getAttribute('href')), ['?course=CSA', '?course=CSP']);
});
