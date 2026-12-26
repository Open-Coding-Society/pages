// What the tests of a teacher's Today and Students share: two classes, and each view opened with a pane for its details.
import { document, rest, words } from './helpers.mjs';
import { assignment, classResults, line, map, progress, result, row, standIn } from './progress-fixtures.mjs';
import { StudentsView } from '../js/students-view.js';
import { TeacherToday } from '../js/teacher-today.js';

export const WORDS = words();
export const CLASSES = { classes: [{ id: 3, name: 'Period 2' }, { id: 4, name: 'Period 5' }] };
export const over = (id, status = 'todo') => result(id, { status, overdue: true });
export const done = (id, score = 90) => result(id, { status: 'done', score, best_score: score, runs: 1, played_at: '2026-12-01T18:00:00Z' });
export const low = (id) => result(id, { status: 'below', score: 40, best_score: 40, runs: 1, played_at: '2026-12-03T18:00:00Z' });

export const PERIOD_2 = classResults(3, 'Period 2', [
  assignment(1, { title: 'Later one', due_at: '2027-02-01T07:59:00Z' }),
  assignment(2, { title: 'Sooner one', due_at: '2027-01-05T07:59:00Z', min_score: 80 }),
  assignment(3, { title: 'Undated one' }),
], [
  row('u-ana', 'Ana', [done(1), low(2), result(3)]),
  row('u-ben', 'Ben', [over(1), over(2, 'below'), result(3)]),
  row('u-cy', 'Cy', [done(1), done(2), done(3)]),
  row('u-di', 'Di', [result(1), over(2), done(3)]),
]);
export const PERIOD_5 = classResults(4, 'Period 5', [], [row('u-eve', 'Eve')]);
export const resultsOf = (id) => ({ 3: PERIOD_2, 4: PERIOD_5 }[id]);

export async function today(answers, options = {}) {
  const data = standIn({ classes: CLASSES, results: resultsOf, ...answers });
  const pane = document.createElement('div');
  const opened = [];
  const view = new TeacherToday({ data, words: WORDS, map, ...options, showDetails: (node, title) => { opened.push(title ?? null); pane.replaceChildren(...(node ? [node] : [])); } });
  document.body.replaceChildren(view.element, pane);
  view.show({ tab: 'today' });
  await rest();
  /** Each card's title with its rows, without the headings. */
  const cards = () => Object.fromEntries(view.element.querySelectorAll('section').map((part) => [
    part.querySelector('h3')?.textContent, part.querySelectorAll('tr').slice(1).map((tr) => tr.textContent)]));
  return { data, view, pane, opened, cards, text: () => view.element.textContent };
}

/** Students as the shell has it: go() changes the address and shows the view again, and the details have a pane. */
export async function students(answers = {}, params = { classId: 3 }) {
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
