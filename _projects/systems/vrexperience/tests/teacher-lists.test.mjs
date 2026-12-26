// A teacher's lists when there is a lot in them: what shows first, what stays open, and where the page and the scores stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { document, named, rest, same, window, words } from './helpers.mjs';
import { assignment, classResults, line, map, result, row } from './progress-fixtures.mjs';
import { WORDS, over, done, PERIOD_2, today, students } from './teacher-page.mjs';

// --- a big class -------------------------------------------------------------------------------------------------------

/** 30 students with long names and every kind of result for one mission that asks for 80. */
const KINDS = [
  { status: 'done', score: 100, best_score: 100 }, { status: 'below', overdue: true, score: 60, best_score: 60 }, { status: 'started', overdue: true },
  { status: 'todo', overdue: true }, { status: 'done', score: 90, best_score: 95 }, { status: 'below', score: 70, best_score: 70 }, { status: 'late', score: 100, best_score: 100 },
];
const BIG = classResults(3, 'Period 2', [assignment(1, { title: 'Install the RAM', min_score: 80, due_at: '2026-12-23T07:59:00Z' })],
  Array.from({ length: 30 }, (_, at) => row(`u-${at}`, `Bartholomew Testerson-Placeholder ${at}`, [result(1, KINDS[at % KINDS.length])])));

test('in a mission\'s details a score is a cell of its own with all its digits, and a long status is two short pills', async () => {
  const { view, pane } = await today({ results: BIG });
  named(view.element, 'button', 'Install the RAM')[0].click();
  const lines = pane.querySelectorAll('table')[1].querySelectorAll('tr').slice(1).map((tr) => {
    const [name, status, score] = tr.querySelectorAll('td');
    return { name: name.textContent, pills: status.querySelectorAll('.ocs__status-pill').map((one) => one.textContent), score: score.textContent };
  });
  assert.equal(lines.length, 30);
  assert.deepEqual(lines.filter(({ pills }) => pills[0] === 'Done late').map(({ score }) => score), ['100', '100', '100', '100']);
  assert.ok(lines.some(({ pills, score }) => pills.join() === 'Overdue,Below 80' && score === '60'));
  assert.ok(lines.some(({ pills }) => pills.join() === 'Overdue,Started'));
  assert.ok(lines.flatMap(({ pills }) => pills).every((words) => words.length <= 12), 'no pill is long enough to widen the table');
  const order = lines.map(({ pills }) => (pills[0] === 'Overdue' ? 0 : pills[0] === 'Below 80' ? 1 : pills[0].startsWith('Done') ? 3 : 2));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'the unfinished first: they are why a teacher opens it');
});

test('five need a look first, and Show all opens the rest with a button that keeps the focus and says its state', async () => {
  const { data, view } = await today({ results: (id) => (id === 3 ? BIG : { ...BIG, class: { id, name: 'Period 5' } }) });
  const seen = () => view.element.querySelector('table').querySelectorAll('tr').slice(1).filter((tr) => !tr.hidden).length;
  const button = () => view.element.querySelectorAll('button').find((one) => one.getAttribute('aria-expanded'));
  assert.deepEqual([seen(), button().textContent, button().getAttribute('aria-expanded')], [5, 'Show all 17', 'false']);
  const pressed = button();
  pressed.focus();
  pressed.click();
  assert.deepEqual([seen(), pressed.textContent, pressed.getAttribute('aria-expanded')], [17, WORDS.today.show_fewer, 'true']);
  same(document.activeElement, pressed);
  assert.ok(pressed.isConnected);
  await view.show();
  assert.deepEqual([seen(), button().getAttribute('aria-expanded')], [17, 'true'], 'drawn again for the same class');
  data.classId = 4;
  await view.show();
  assert.equal(seen(), 5, 'another class starts short');
  const few = await today();
  assert.equal(few.view.element.querySelectorAll('button').filter((one) => one.getAttribute('aria-expanded')).length, 0);
});

test('the open mission is marked beside its details, also when the list is drawn again, and not where they cover the list', async () => {
  const { view, pane } = await today();
  const marked = () => view.element.querySelectorAll('[aria-current="true"]').map((one) => one.textContent);
  view.element.offsetWidth = 700;
  named(view.element, 'button', 'Sooner one')[0].click();
  assert.deepEqual(marked(), ['Sooner one']);
  named(view.element, 'button', 'Later one')[0].click();
  assert.deepEqual(marked(), ['Later one']);
  await view.show();
  assert.deepEqual(marked(), ['Later one']);
  assert.match(pane.textContent, /Who is finished/);
  view.element.offsetWidth = 0;
  named(view.element, 'button', 'Sooner one')[0].click();
  assert.deepEqual(marked(), []);
});

test('a mission nobody has is past due when its date is, and has no bar', async () => {
  const results = classResults(3, 'Period 2', [
    assignment(1, { title: 'Old', due_at: '2026-10-31T07:59:00Z' }), assignment(2, { title: 'New', due_at: '2027-10-31T07:59:00Z' }), assignment(3, { title: 'Undated' }),
  ], [row('a', 'A', []), row('off', 'Off', [over(1)], false)]);
  const { view, cards } = await today({ results }, { now: () => new Date('2026-12-25T18:00:00Z') });
  assert.deepEqual(Object.entries(cards()).map(([title, lines]) => [title, lines.map((line) => /^(Old|New|Undated)/.exec(line)[1])]), [['Coming up', ['New', 'Undated']], ['Past due', ['Old']]]);
  assert.ok(view.element.querySelectorAll('tr').filter((tr) => tr.textContent.includes(WORDS.today.nobody_has_it)).every((tr) => !tr.querySelector('progress')));
});

test('the last column is the newest run that counts, and never Not yet for somebody who started', async () => {
  const cell = (view, name) => view.element.querySelectorAll('tr').find((tr) => tr.textContent.startsWith(name)).querySelectorAll('td').at(-1).textContent;
  const rows = [row('a', 'Ada', [done(1)]), row('b', 'Bo', [result(1, { status: 'started' })]), row('c', 'Cy', [result(1)])];
  const counted = await students({ results: classResults(3, 'Period 2', [assignment(1)], rows) });
  assert.deepEqual(['Ada', 'Bo', 'Cy'].map((name) => cell(counted.view, name).replace(', 2026', '')), ['Dec 1', 'Started', 'Not yet']);
  assert.match(counted.view.element.textContent, /Last scored is the newest run that counts/);
});

test('sorting and searching leave the page where it was', async () => {
  const { view, search } = await students();
  const [before, went] = [window.scrollTo, []];
  Object.assign(window, { scrollX: 3, scrollY: 640, scrollTo: (...place) => went.push(place) });
  try {
    view.element.querySelector('.ocs__table-sort').click();
    await search('ana');
  } finally {
    Object.assign(window, { scrollX: 0, scrollY: 0, scrollTo: before });
  }
  assert.deepEqual(went, [[3, 640], [3, 640]]);
});

test('new results keep the search, the order and Next, also when something was assigned meanwhile', async () => {
  let results = PERIOD_2;
  const page = await students({ results: () => results }, { classId: 3, uid: 'u-di' });
  const names = () => page.names().filter((name) => /^(Ana|Ben|Cy|Di)$/.test(name));
  const again = async (next) => { results = next; page.view.show({ classId: 3, uid: 'u-di' }); await rest(); };
  page.view.element.querySelector('.ocs__table-sort').click(); // Z to A
  assert.deepEqual(names(), ['Di', 'Cy', 'Ben', 'Ana']);
  const box = page.view.element.querySelector('input');
  const finished = PERIOD_2.rows.map((one) => (one.uid === 'u-ben' ? { ...one, results: [done(1), done(2), done(3)] } : one));
  await again({ ...PERIOD_2, rows: finished });
  assert.deepEqual(names(), ['Di', 'Cy', 'Ben', 'Ana']);
  same(page.view.element.querySelector('input'), box, 'the same field, with what is typed in it');
  assert.match(page.view.element.querySelectorAll('tr').find((tr) => tr.textContent.startsWith('Ben')).textContent, /3 of 3/, 'and the new results');
  await page.search('i');
  assert.deepEqual(names(), ['Di']);
  await again({ ...PERIOD_2, rows: finished, assignments: [...PERIOD_2.assignments, assignment(4, { title: 'Another' })] });
  assert.equal(page.view.element.querySelector('input').value, 'i');
  assert.deepEqual(names(), ['Di']);
  await page.search('');
  assert.deepEqual(names(), ['Di', 'Cy', 'Ben', 'Ana']);
  await page.step(WORDS.students.next);
  assert.equal(page.state.title, 'Cy', 'Next follows the order on the page');
});

test('another class starts with its own table', async () => {
  const page = await students();
  await page.search('ana');
  page.view.show({ classId: 4 });
  await rest();
  assert.equal(page.view.element.querySelector('input').value, '');
});

test('a changed score or due date is in the table too', async () => {
  let results = classResults(3, 'Period 2', [assignment(1, { min_score: 80 })], [row('a', 'Ada', [result(1, { status: 'below', score: 60, best_score: 60 })])]);
  const page = await students({ results: () => results });
  assert.match(page.view.element.textContent, /Below 80/);
  results = { ...results, assignments: [{ ...results.assignments[0], min_score: 70 }] };
  page.view.show({ classId: 3 });
  await rest();
  assert.match(page.view.element.textContent, /Below 70/);
});

test('a button never hides just one row', async () => {
  const late = (count) => classResults(3, 'Period 2', [assignment(1)], Array.from({ length: count }, (_, index) => row(`s${index}`, `S ${index}`, [over(1)])));
  const buttons = async (count) => (await today({ results: late(count) })).view.element.querySelectorAll('button').map((button) => button.textContent).filter((text) => text.startsWith('Show all'));
  assert.deepEqual(await buttons(6), []);
  assert.deepEqual(await buttons(7), ['Show all 7']);
});
