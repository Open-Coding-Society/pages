import assert from 'node:assert/strict';
import test from 'node:test';
import { AdventuresView, missionsDone, showMissionCounts, studentsDone } from '../js/adventures-view.js';
import { make } from '../js/dom.js';
import { document, rest, same, words as readWords } from './helpers.mjs';

const words = readWords();
const student = { uid: 'ana', name: 'Ana Sample', role: 'User' };
const teacher = { uid: 'tess', name: 'Tess Sample', is_teacher: true };
const adventures = [
  { url: '/preview/vrexperience/adventures/one', title: 'One', mission_ids: ['a.one', 'a.two'] },
  { url: '/preview/vrexperience/adventures/two', title: 'Two', mission_ids: ['b.one'] },
  { url: '/preview/vrexperience/adventures/none', title: 'No missions', mission_ids: [] },
];
const progress = { modules: [
  { module: 'a.one', completed: true }, { module: 'a.two', completed: false }, { module: 'b.one', completed: true },
] };
const row = (uid, results, active = true) => ({
  uid, name: uid, active, results: Object.entries(results).map(([id, status]) => ({ assignment_id: Number(id), status })),
});
const results = {
  class: { id: 3, name: 'Period 2' },
  assignments: [{ id: 1, mission_id: 'a.one' }, { id: 2, mission_id: 'a.two' }, { id: 4, mission_id: 'c.one' }],
  rows: [
    row('ana', { 1: 'done', 2: 'late', 4: 'todo' }), row('ben', { 1: 'done', 2: 'below' }), row('cy', { 4: 'done' }),
    row('off', { 1: 'todo' }, false),
  ],
};

/** The cards as Jekyll draws them: a grid with a title that is a link in each. */
function catalog() {
  const element = make('div', {}, make('h2', {}, 'Adventures'), make('div', { className: 'ocs__grid' }, ...[
    ...adventures, { url: '/preview/elsewhere', title: 'Not an adventure' },
  ].map(({ url, title }) => {
    const link = make('a', {}, title);
    link.setAttribute('href', url);
    return make('article', { className: 'ocs__grid-cell' }, make('h3', {}, link));
  })));
  document.body.replaceChildren(element);
  return element;
}

/** What somebody sees of a card: nothing that is hidden. */
const shown = (card) => card.children.filter(({ hidden }) => !hidden).map((part) => part.textContent).join('');

const setUp = (data) => {
  const element = catalog();
  const view = new AdventuresView({ data: { classId: null, ...data }, words, catalog: element, adventures });
  return { element, view, before: element.innerHTML, cards: () => element.querySelectorAll('.ocs__grid-cell').map(shown) };
};

test('missions are counted from progress, and a class from what each student was assigned', () => {
  assert.equal(missionsDone(['a.one', 'a.two', 'never.played'], progress), 1);
  // Cy has nothing from this adventure and "off" can't play, so neither counts.
  assert.deepEqual(studentsDone(['a.one', 'a.two'], results), { done: 1, total: 2 });
  assert.deepEqual(studentsDone(['b.one'], results), { done: 0, total: 0 });
});

test('a student sees how many missions of each adventure they finished', async () => {
  const asked = [];
  const { view, cards } = setUp({ person: student, progress: async (uid) => { asked.push(uid); return progress; } });
  await view.show();
  assert.deepEqual(asked, ['ana']);
  assert.deepEqual(cards(), ['One1 of 2 finished', 'TwoAll 1 finished', 'No missions', 'Not an adventure']);
});

test('a teacher sees how many of the chosen class finished, and only once after a second look', async () => {
  const { view, cards } = setUp({ person: teacher, classId: 3, results: async () => results });
  await view.show();
  await view.show();
  assert.deepEqual(cards().slice(0, 2), ['One1 of 2 students finished in Period 2', 'TwoNot assigned in Period 2']);
});

test('each card says how many missions it has, and the number of finished ones takes its place while it is there', async () => {
  const { view, element, cards } = setUp({ person: student, progress: async () => progress });
  showMissionCounts({ catalog: element, adventures, words });
  const plain = ['One2 missions', 'Two1 mission', 'No missions', 'Not an adventure'];
  assert.deepEqual(cards(), plain);
  await view.show();
  assert.equal(cards()[0], 'One1 of 2 finished');
  view.clear();
  assert.deepEqual(cards(), plain);
});

test('signed out, as a guest, or with no class yet, the cards stay as they are and nothing is asked', async () => {
  for (const person of [null, { uid: 'g', role: 'Guest', limited: true }, teacher]) {
    const { view, element, before } = setUp({ person }); // asking would throw: this data has no such method
    await view.show();
    assert.equal(element.innerHTML, before);
  }
});

test('when the counts fail the cards stay, and Try again puts the counts on', async () => {
  let works = false;
  const { view, element, cards } = setUp({ person: student, progress: async () => {
    if (!works) throw new Error('no answer');
    return progress;
  } });
  await view.show();
  assert.ok(element.textContent.startsWith(words.adventures.counts_failed));
  assert.equal(cards()[0], 'One');
  works = true;
  element.querySelector('button').click();
  same(document.activeElement, element);
  await rest();
  assert.ok(!element.textContent.includes(words.adventures.counts_failed));
  assert.equal(cards()[0], 'One1 of 2 finished');
});

test('clear takes the counts away, and an answer after it adds nothing', async () => {
  let answer;
  const { view, element, before } = setUp({ person: student, progress: () => new Promise((resolve) => { answer = resolve; }) });
  const shown = view.show();
  view.clear();
  answer(progress);
  await shown;
  assert.equal(element.innerHTML, before);

  const second = setUp({ person: student, progress: async () => progress });
  await second.view.show();
  assert.notEqual(second.element.innerHTML, second.before);
  second.view.clear();
  assert.equal(second.element.innerHTML, second.before);
});

test('a late answer for the last class does not replace the new one', async () => {
  const waiting = [];
  const data = { person: teacher, classId: 3, results: () => new Promise((resolve) => { waiting.push(resolve); }) };
  const element = catalog();
  const view = new AdventuresView({ data, words, catalog: element, adventures });
  const first = view.show();
  const second = view.show();
  waiting[1]({ ...results, class: { id: 4, name: 'Period 5' } });
  waiting[0](results);
  await Promise.all([first, second]);
  assert.match(element.textContent, /Period 5/);
  assert.doesNotMatch(element.textContent, /Period 2/);
});
