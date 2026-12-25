import test from 'node:test';
import assert from 'node:assert/strict';
import { document, named, rest, words } from './helpers.mjs';
import { HTML, assignment, classResults, everything, later, line, map, progress, result, row, standIn } from './progress-fixtures.mjs';
import { assignmentCounts, needsLook } from '../js/class-results.js';
import { StudentsView, columnTitles } from '../js/students-view.js';
import { TeacherToday } from '../js/teacher-today.js';

const WORDS = words();
const CLASSES = { classes: [{ id: 3, name: 'Period 2' }, { id: 4, name: 'Period 5' }] };
const over = (id, status = 'todo') => result(id, { status, overdue: true });
const done = (id, score = 90) => result(id, { status: 'done', score, best_score: score, runs: 1, played_at: '2026-12-01T18:00:00Z' });
const low = (id) => result(id, { status: 'below', score: 40, best_score: 40, runs: 1, played_at: '2026-12-03T18:00:00Z' });

const PERIOD_2 = classResults(3, 'Period 2', [
  assignment(1, { title: 'Later one', due_at: '2027-02-01T07:59:00Z' }),
  assignment(2, { title: 'Sooner one', due_at: '2027-01-05T07:59:00Z', min_score: 80 }),
  assignment(3, { title: 'Undated one' }),
], [
  row('u-ana', 'Ana', [done(1), low(2), result(3)]),
  row('u-ben', 'Ben', [over(1), over(2, 'below'), result(3)]),
  row('u-cy', 'Cy', [done(1), done(2), done(3)]),
  row('u-di', 'Di', [result(1), over(2), done(3)]),
]);
const PERIOD_5 = classResults(4, 'Period 5', [], [row('u-eve', 'Eve')]);
const resultsOf = (id) => ({ 3: PERIOD_2, 4: PERIOD_5 }[id]);

async function today(answers) {
  const data = standIn({ classes: CLASSES, results: resultsOf, ...answers });
  const view = new TeacherToday({ data, words: WORDS, map });
  view.show({ tab: 'today' });
  await rest();
  return { data, view, text: () => view.element.textContent };
}

/** Students as the shell has it: go() changes the address and shows the view again, and the details have a pane. */
async function students(answers = {}, params = { classId: 3 }) {
  const data = standIn({ classes: CLASSES, results: resultsOf, progress: (uid) => progress([line('net.switch', { best_score: uid.length })]), ...answers });
  const pane = document.createElement('div');
  const state = { went: [], title: null };
  const view = new StudentsView({
    data, words: WORDS, map,
    go: (hash) => { state.went.push(hash); const [, classId, uid] = hash.split('/'); return view.show({ classId: Number(classId), uid: decodeURIComponent(uid) }); },
    showDetails: (node, title) => { state.title = title ?? null; pane.replaceChildren(...(node ? [node] : [])); },
  });
  document.body.replaceChildren(view.element, pane);
  view.show(params);
  await rest();
  const names = () => view.element.querySelectorAll('a').map((link) => link.textContent);
  const step = async (label) => { pane.querySelectorAll('button').find((button) => button.textContent === label).click(); await rest(); };
  const search = async (words) => { const box = view.element.querySelector('input'); box.value = words; box.oninput(); await rest(); };
  return { data, view, pane, state, names, step, search };
}

test('what is due: the soonest first, with how many finished and how many still to do', async () => {
  const { data, view } = await today();
  assert.equal(data.classId, 3, 'with no class chosen, the first one, and it stays chosen');
  const [due] = view.element.querySelectorAll('section');
  const [first, second, third] = due.querySelectorAll('tr').slice(1).map((tr) => tr.textContent);
  assert.match(first, /Sooner one.*1 of 4 finished.*3 still to do.*2 overdue/);
  assert.match(second, /Later one.*2 of 4 finished.*2 still to do.*1 overdue/);
  assert.match(third, /Undated one.*No due date.*2 of 4 finished/);
  assert.deepEqual(assignmentCounts(2, PERIOD_2.rows), { given: 4, finished: 1, left: 3, overdue: 2 });
});

test('the chosen class is the one shown', async () => {
  const { text } = await today({ classId: 4 });
  assert.match(text(), /Period 5/);
  assert.doesNotMatch(text(), /Period 2/);
});

test('needs a look: overdue work or a low score, the most first, each one link from the learner', async () => {
  assert.deepEqual(needsLook(PERIOD_2.rows).map(({ row: { name }, overdue, low: tooLow }) => [name, overdue, tooLow]), [['Ben', 2, 0], ['Di', 1, 0], ['Ana', 0, 1]]);
  const { view } = await today();
  const [, look] = view.element.querySelectorAll('section');
  assert.deepEqual(look.querySelectorAll('a').map(({ textContent, href }) => [textContent, href]), [
    ['Ben', '#classes/3/u-ben'], ['Di', '#classes/3/u-di'], ['Ana', '#classes/3/u-ana'],
  ]);
  assert.match(look.textContent, /2 overdue/);
  assert.match(look.textContent, /1 scored too low/);
  assert.equal(needsLook([row('off', 'Off', [over(1)], false)]).length, 0, 'an account that is switched off can\'t play');
});

test('overdue is the server\'s, not the clock\'s', () => {
  const rows = [row('a', 'A', [result(1)]), row('b', 'B', [over(1)])];
  assert.deepEqual(needsLook(rows).map(({ row: { uid } }) => uid), ['b']);
});

test('nobody to look at, nothing left to do, no classes, an empty class and nothing assigned each say so', async () => {
  const calm = await today({ results: classResults(3, 'Period 2', [assignment(1)], [row('a', 'A', [done(1)])]) });
  assert.ok(calm.text().includes(WORDS.today.nobody_needs_look));
  assert.ok(calm.text().includes(WORDS.today.everything_done));
  for (const [answers, hint] of [
    [{ classes: { classes: [] } }, WORDS.today.no_class],
    [{ results: classResults(3, 'Period 2', [assignment(1)], []) }, WORDS.today.empty_class],
    [{ classId: 4 }, WORDS.today.no_assignments],
  ]) {
    const { text, view } = await today(answers);
    assert.ok(text().includes(hint.about));
    assert.ok(named(view.element, 'a', WORDS.today.open_classes)[0].href);
    assert.doesNotMatch(text(), /null|undefined/);
  }
  const table = await students({}, { classId: 4 });
  assert.ok(table.view.element.textContent.includes(WORDS.students.no_assignments));
  const empty = await students({ results: classResults(3, 'Period 2', [], []) });
  assert.ok(empty.view.element.textContent.includes(WORDS.today.empty_class.about));
});

test('the table has a cell for each of a few assignments, and counts when there are many', async () => {
  const few = await students();
  const cells = (view) => view.element.querySelectorAll('tr')[2].querySelectorAll('td').map((cell) => cell.textContent);
  assert.match(few.view.element.querySelectorAll('th').map((head) => head.textContent).join('|'), /Student\|Later one\|Sooner one\|Undated one\|Last played/);
  assert.match(cells(few.view)[2], /Overdue, score too low/);
  assert.equal(cells(few.view)[4], WORDS.students.never);

  const ids = [1, 2, 3, 4, 5, 6];
  const many = await students({ results: classResults(3, 'Period 2', ids.map((id) => assignment(id)), [row('a', 'A', ids.map((id) => done(id))), row('b', 'B', [over(1), low(2), done(3)])]) });
  assert.equal(many.view.element.querySelectorAll('th').length, 5);
  assert.deepEqual(cells(many.view).slice(1, 4), ['1 of 3', '1', '1']);
});

test('the same mission assigned twice has columns that can be told apart', () => {
  const titles = columnTitles([assignment(1, { title: 'Hop' }), assignment(2, { title: 'Hop' }), assignment(3, { title: 'Skip' })], WORDS);
  assert.deepEqual(titles, ['Hop (No due date), 1', 'Hop (No due date), 2', 'Skip']);
});

test('sorting and searching: headings turn the order round, and the search reads names and user ids', async () => {
  const { view, names, search } = await students();
  assert.deepEqual(names(), ['Ana', 'Ben', 'Cy', 'Di']);
  const heading = view.element.querySelector('.vr-hub__sort');
  heading.click();
  assert.deepEqual(names(), ['Di', 'Cy', 'Ben', 'Ana']);
  assert.equal(heading.parentNode.getAttribute('aria-sort'), 'descending');
  assert.ok(heading.isConnected, 'the heading that was pressed keeps its focus');
  await search('u-ben');
  assert.deepEqual(names(), ['Ben']);
  assert.match(view.element.textContent, /Showing 1 of 4/);
  await search('zzz');
  assert.ok(view.element.textContent.includes(WORDS.students.no_match));
});

test('Previous and Next go by name in the table\'s order, also after sorting and searching', async () => {
  const { view, pane, state, step, search } = await students({}, { classId: 3, uid: 'u-ana' });
  assert.equal(state.title, 'Ana');
  assert.match(pane.textContent, /1 of 4/);
  const [previous, next] = pane.querySelectorAll('button');
  assert.equal(previous.getAttribute('aria-disabled'), 'true');
  assert.equal(next.getAttribute('aria-label'), 'Next: Ben');
  next.focus();
  await step('Next');
  assert.equal(state.title, 'Ben');
  assert.equal(document.activeElement, next, 'focus stays on Next');
  assert.ok(next.isConnected);
  view.element.querySelector('.vr-hub__sort').click(); // Di, Cy, Ben, Ana
  assert.equal(next.getAttribute('aria-label'), 'Next: Ana');
  await step('Previous');
  assert.equal(state.title, 'Cy');
  await search('ana');
  assert.equal(next.getAttribute('aria-label'), 'Next: Ana', 'a search that hides the open learner starts at the first one found');
  assert.deepEqual(state.went, ['#classes/3/u-ben', '#classes/3/u-cy']);
});

test('the open learner is marked in the table, which is not drawn again for them', async () => {
  const { view } = await students();
  const [ana, ben] = view.element.querySelectorAll('a');
  view.show({ classId: 3, uid: 'u-ben' });
  await rest();
  assert.ok(ben.isConnected, 'the link that was pressed keeps its focus');
  assert.equal(ben.getAttribute('aria-current'), 'true');
  assert.equal(ana.getAttribute('aria-current'), null);
});

test('a user id with a slash or a space in it is encoded in its address', async () => {
  const uid = 'a/b c';
  const { view } = await students({ results: classResults(3, 'Period 2', [], [row(uid, 'Slash')]) });
  assert.equal(view.element.querySelector('a').href, '#classes/3/a%2Fb%20c');
});

test('someone who is not in the class gets a sentence, and nothing is asked about them', async () => {
  const { data, pane } = await students({}, { classId: 3, uid: 'stranger' });
  assert.equal(pane.textContent, WORDS.students.not_in_class);
  assert.deepEqual(data.asked, ['classes', 'results/3']);
});

test('names and notes that look like HTML are shown as text', async () => {
  const results = classResults(3, HTML, [assignment(1, { title: HTML, note: HTML })], [row('x', HTML, [over(1)]), row('y', HTML, [low(1)], false)]);
  const { view, pane } = await students({ results }, { classId: 3, uid: 'x' });
  const { view: home } = await today({ results });
  for (const element of [view.element, pane, home.element]) {
    assert.ok(element.textContent.includes(HTML));
    assert.equal(element.querySelector('img'), null);
  }
  assert.match(view.element.textContent, /onerror=alert\(1\)>x/, 'two learners with one name also show their user ids');
});

test('a late answer for another class or learner is not drawn', async () => {
  const slow = { 3: later(), 4: later() };
  const { view, state, pane } = await students({ results: (id) => slow[id].promise });
  view.show({ classId: 4 });
  await rest();
  slow[4].resolve(PERIOD_5);
  await rest();
  slow[3].resolve(PERIOD_2);
  await rest();
  assert.match(view.element.textContent, /Period 5.*Eve/);
  assert.doesNotMatch(view.element.textContent, /Period 2|Ana/);

  const answers = { 'u-ana': later(), 'u-ben': later() };
  const second = await students({ progress: (uid) => answers[uid].promise }, { classId: 3, uid: 'u-ana' });
  await second.step('Next');
  answers['u-ben'].resolve(progress([line('net.switch', { best_score: 22 })]));
  await rest();
  answers['u-ana'].resolve(progress([line('net.switch', { best_score: 11 })]));
  await rest();
  assert.match(second.pane.textContent, /Best score 22/);
  assert.doesNotMatch(second.pane.textContent, /Best score 11/);
  assert.equal(state.title, null);
  assert.equal(pane.textContent, '');
});

test('clear leaves no name, score or date, in the page or in the details', async () => {
  const { view, pane, state } = await students({}, { classId: 3, uid: 'u-ana' });
  const details = pane.firstChild;
  assert.match(everything(details), /Ana.*Ben/s);
  view.clear();
  for (const element of [view.element, details, pane]) assert.doesNotMatch(everything(element), /Ana|Ben|Cy|Di\b|Period|u-|\d/);
  assert.equal(view.element.textContent, '');
  assert.equal(state.title, null);
  const { view: home } = await today();
  home.clear();
  assert.equal(everything(home.element).trim(), 'ocs__stack ocs__stack--wide');

  const slow = later();
  const waiting = await today({ results: () => slow.promise });
  waiting.view.clear();
  slow.resolve(PERIOD_2);
  await rest();
  assert.equal(waiting.text(), '');
});

test('a class that can\'t be loaded says so and can be tried again', async () => {
  for (const start of [today, students]) {
    let tries = 0;
    const results = () => { tries += 1; if (tries === 1) throw new Error('No answer'); return PERIOD_2; };
    const { view } = await start({ results });
    assert.match(view.element.textContent, /No answer/);
    view.element.querySelector('.ocs__banner-action').click();
    await rest();
    assert.match(view.element.textContent, /Period 2/);
  }
});
