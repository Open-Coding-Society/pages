process.env.TZ = 'America/Los_Angeles'; // read when the first date is shown, so it also holds for the modules below
import assert from 'node:assert/strict';
import test from 'node:test';
import { document, named, rest, words } from './helpers.mjs';
import { CalendarView } from '../js/calendar-view.js';
import { SignedOutError } from '../js/hub-data.js';

const WORDS = words();
const NOW = '2026-12-25T18:00:00Z';
const TEACHER = { uid: 'tilda', name: 'Tilda Teacher', role: 'Teacher', is_teacher: true, is_admin: false };
const STUDENT = { uid: 'sam', name: 'Sam Sample', role: 'Student', is_teacher: false, is_admin: false };

const task = (id, title, due_at, more = {}) => ({ id, mission_id: `m.${id}`, title, note: '', min_score: 0, due_at, ...more });
const mine = (id, title, due_at, more = {}) => ({
  class_name: 'Period 1', status: 'todo', overdue: false, score: null, best_score: null, played_at: null, ...task(id, title, due_at), ...more,
});
const result = (assignment_id, status, more = {}) => ({ assignment_id, status, overdue: false, score: null, best_score: null, runs: 0, ...more });
const learner = (name, ...results) => ({ uid: name.toLowerCase(), name, active: true, results });
const results = (name, assignments, ...rows) => ({ class: { id: 1, name }, assignments, rows });

/** The view on the page with stand-ins for the data holder and the details pane. */
async function open({ person = STUDENT, classId = 1, own = [], answers = {}, now = NOW, data = {} } = {}) {
  const pane = document.createElement('aside');
  const shown = [];
  const holder = {
    person, classId, mine: async () => ({ server_time: NOW, assignments: own }), results: async (id) => answers[id], ...data,
  };
  const view = new CalendarView({
    data: holder, words: WORDS, map: {}, baseurl: '', go() {}, now: () => new Date(now),
    showDetails(node, title) { shown.push(title ?? null); pane.replaceChildren(...(node ? [node] : [])); },
  });
  document.body.replaceChildren(view.element, pane);
  await view.show({ tab: 'calendar' });
  await rest();
  const month = () => view.element.querySelector('.vr-hub__calendar-month');
  const list = () => view.element.querySelector('.vr-hub__calendar-list');
  return {
    view, holder, pane, shown, month, list,
    heading: () => month().querySelector('h3').textContent,
    press: (name) => named(view.element, 'button', name)[0].click(),
    /** The month's cell for a day, by the day in its <time>. */
    cell: (day) => month().querySelectorAll('td').find((cell) => cell.querySelector('time').getAttribute('datetime') === day),
    /** Chooses an assignment by its title, in the list that has them all. */
    choose: (title) => view.element.querySelectorAll('button').find((button) => button.textContent.startsWith(title)).click(),
  };
}
const rows = (table) => table.querySelectorAll('tr').map((row) => row.children.map((cell) => cell.textContent));

test('due on a Saturday, a Sunday, December 28 and never: all of it shows', async () => {
  const page = await open({ own: [
    mine(1, 'Saturday work', '2026-12-27T07:59:00Z'), mine(2, 'Sunday work', '2026-12-28T07:59:00Z'),
    mine(3, 'Break work', '2026-12-29T07:59:00Z'), mine(4, 'Whenever work', null),
  ] });
  for (const [day, title] of [['2026-12-26', 'Saturday work'], ['2026-12-27', 'Sunday work'], ['2026-12-28', 'Break work']]) {
    assert.match(page.cell(day).textContent, new RegExp(title));
    assert.match(page.list().textContent, new RegExp(title));
  }
  assert.doesNotMatch(page.month().textContent + page.list().textContent, /Whenever/);
  assert.match(page.view.element.textContent, /No due dateWhenever work/);
  assert.equal(page.month().querySelectorAll('th').length, 7);
});

test('a student sees their own status, and choosing shows the details', async () => {
  const page = await open({ own: [mine(1, 'Install RAM', '2027-01-11T07:59:00Z', {
    status: 'below', score: 60, best_score: 72, min_score: 80, note: 'Take your time.\nAsk for help.',
  })] });
  assert.equal(page.heading(), 'January 2027', 'it opens where the next thing is due');
  assert.match(page.cell('2027-01-10').textContent, /Install RAM.*Score too low/, '07:59Z is still Sunday in San Diego');
  page.choose('Install RAM');
  assert.deepEqual(page.shown, ['Install RAM']);
  const facts = Object.fromEntries(rows(page.pane));
  assert.deepEqual([facts.Mission, facts.Class, facts['Score needed'], facts.Status, facts.Score], ['Install RAM', 'Period 1', '80 or more', 'Score too low', '60 (best 72)']);
  assert.match(facts.Due, /Jan 10, 2027.*11:59/);
  assert.equal(facts.Note, 'Take your time.Ask for help.');
  assert.equal(page.pane.querySelectorAll('br').length, 1);
});

test('a teacher sees the class’s count, and who is finished', async () => {
  const tasks = [task(1, 'Install RAM', '2027-01-08T20:00:00Z'), task(2, 'Install CPU', '2027-01-08T22:00:00Z'), task(3, 'For nobody', '2027-01-09T22:00:00Z')];
  const page = await open({ person: TEACHER, answers: { 1: results('Period 1', tasks,
    learner('Ana', result(1, 'done', { score: 90, best_score: 95 }), result(2, 'todo')),
    learner('Bo', result(1, 'late', { score: 70, best_score: 70 })),
    learner('Cy', result(1, 'todo'), result(2, 'done', { score: 80, best_score: 80 })),
    { ...learner('Dee', result(1, 'todo'), result(2, 'todo')), active: false }) } });
  assert.match(page.view.element.querySelector('h2').textContent, /Period 1/);
  const day = page.cell('2027-01-08').querySelectorAll('button').map((button) => button.textContent);
  assert.equal(day.length, 2, 'each one of a full day has its own button');
  assert.match(day[0], /^Install RAM2 of 3 finished/);
  assert.match(day[1], /^Install CPU1 of 2 finished/, 'only learners who have it and can play count, as on Today');
  assert.match(page.cell('2027-01-09').textContent, /No students yet/);
  page.choose('Install RAM');
  const [facts, who] = page.pane.querySelectorAll('table');
  assert.equal(Object.fromEntries(rows(facts))['Score needed'], 'Any score');
  assert.deepEqual(rows(who), [['Student', 'Status', 'Score'], ['Ana', 'Done', '90 (best 95)'], ['Bo', 'Done late', '70'], ['Cy', 'Not started', '']]);
  assert.equal(who.querySelector('a').href, '#classes/1/ana', 'a name leads to that student');
});

test('overdue is what the server says, however wrong the computer’s clock is', async () => {
  const own = [mine(1, 'Long gone', '2026-12-10T20:00:00Z', { overdue: true }), mine(2, 'Still fine', '2026-12-30T20:00:00Z')];
  for (const now of ['2020-01-01T12:00:00Z', NOW, '2035-01-01T12:00:00Z']) {
    const page = await open({ own, now });
    const overdue = page.view.element.querySelectorAll('section').find((part) => part.querySelector('h3').textContent === 'Overdue');
    assert.match(overdue.textContent, /Long gone/, now);
    assert.doesNotMatch(overdue.textContent, /Still fine/, now);
    page.choose('Still fine');
    assert.equal(Object.fromEntries(rows(page.pane)).Status, 'Not started', now);
  }
  const page = await open({ person: TEACHER, answers: { 1: results('Period 1', [task(1, 'Long gone', '2026-12-10T20:00:00Z')],
    learner('Ana', result(1, 'todo', { overdue: true })), learner('Bo', result(1, 'done'))) } });
  assert.match(page.view.element.textContent, /Overdue.*Long gone1 of 2 finished.*1 overdue/);
});

test('today is marked with a word, and the Today button comes back to it', async () => {
  const page = await open({ own: [mine(1, 'Later', '2027-02-10T20:00:00Z')] });
  assert.equal(page.heading(), 'February 2027');
  page.press('Today in the calendar');
  assert.equal(page.heading(), 'December 2026');
  const marked = page.month().querySelectorAll('td').filter((cell) => cell.getAttribute('aria-current') === 'date');
  assert.deepEqual(marked.map((cell) => cell.textContent), ['25Today']);
});

test('finished work doesn’t decide where it opens, and nothing due opens on today', async () => {
  const finished = await open({ own: [mine(1, 'Done early', '2027-01-08T20:00:00Z', { status: 'done' }), mine(2, 'Next', '2027-02-08T20:00:00Z')] });
  assert.equal(finished.heading(), 'February 2027');
  const nothing = await open();
  assert.equal(nothing.heading(), 'December 2026');
  assert.match(nothing.view.element.textContent, /You have no assignments yet/);
});

test('with the keyboard: buttons with names, the focus stays, and the new month is announced', async () => {
  const page = await open({ own: [mine(1, 'Install RAM', '2027-01-11T07:59:00Z')] });
  const heading = page.month().querySelector('h3');
  assert.equal(heading.getAttribute('aria-live'), 'polite');
  const next = named(page.view.element, 'button', 'Next month')[0];
  next.focus();
  next.click();
  assert.equal(document.activeElement, next);
  assert.ok(next.isConnected);
  assert.equal(page.month().querySelector('h3'), heading, 'the same heading, so its change is announced');
  assert.equal(heading.textContent, 'February 2027');
  page.press('Previous month');
  const [item] = page.cell('2027-01-10').querySelectorAll('button');
  assert.match(item.getAttribute('aria-label'), /^Install RAM, Not started, Due .*Jan 10, 2027/);
  assert.ok(page.view.element.querySelectorAll('button').every((button) => button.type === 'button' && (button.getAttribute('aria-label') ?? button.textContent)));
});

test('a note and a name holding HTML are text', async () => {
  const bad = '<img src=x onerror=alert(1)>';
  const page = await open({ person: TEACHER, answers: { 1: results(bad, [task(1, 'Install RAM', null, { note: bad })], learner(bad, result(1, 'todo'))) } });
  page.choose('Install RAM');
  assert.equal(document.body.querySelectorAll('img').length, 0);
  assert.equal(page.pane.textContent.split(bad).length - 1, 3, 'the class, the note and the name');
});

test('clear() leaves nothing personal, in the details too', async () => {
  const page = await open({ person: TEACHER, answers: { 1: results('Period 1', [task(1, 'Install RAM', '2027-01-08T20:00:00Z')], learner('Ana', result(1, 'done', { score: 91 }))) } });
  page.choose('Install RAM');
  assert.match(page.pane.textContent, /Ana/);
  const details = page.pane.children[0];
  page.view.clear();
  assert.equal(page.view.element.textContent, WORDS.calendar.title);
  assert.equal(page.pane.textContent, '');
  assert.equal(details.textContent, '');
});

test('details another view has put up since are left alone', async () => {
  const page = await open({ own: [mine(1, 'Install RAM', '2027-01-08T20:00:00Z')] });
  page.choose('Install RAM');
  const other = document.createElement('p');
  other.textContent = 'Another view';
  page.pane.replaceChildren(other);
  page.view.clear();
  assert.equal(page.pane.textContent, 'Another view');
});

test('a late answer for another class, or after signing out, isn’t drawn', async () => {
  const waiting = {};
  const page = await open({ person: TEACHER, classId: 1, answers: { 1: results('Period 1', []) } });
  page.holder.results = (id) => new Promise((resolve) => { waiting[id] = () => resolve(results(`Class ${id}`, [task(id, `Work of ${id}`, null)])); });
  page.holder.classId = 2;
  page.view.show({});
  page.holder.classId = 3;
  page.view.show({});
  waiting[3]();
  await rest();
  waiting[2]();
  await rest();
  assert.match(page.view.element.textContent, /Work of 3/);
  assert.doesNotMatch(page.view.element.textContent, /Class 2|Work of 2/);
  page.holder.classId = 4;
  page.view.show({});
  page.view.clear();
  waiting[4]();
  await rest();
  assert.doesNotMatch(page.view.element.textContent, /Class 4|Work of/);
});

test('the same class keeps its month, and another class opens on its own', async () => {
  const page = await open({ person: TEACHER, answers: {
    1: results('Period 1', [task(1, 'One', '2027-01-08T20:00:00Z')]), 2: results('Period 2', [task(2, 'Two', '2027-04-08T20:00:00Z')]),
  } });
  page.press('Next month');
  await page.view.show({});
  assert.equal(page.heading(), 'February 2027');
  page.holder.classId = 2;
  await page.view.show({});
  assert.equal(page.heading(), 'April 2027');
});

test('what can’t be loaded says so, and Try again loads it without losing the focus', async () => {
  let fail = true;
  const page = await open({ data: { mine: async () => {
    if (fail) throw Object.assign(new Error('The server is resting.'), { status: 503 });
    return { assignments: [mine(1, 'Install RAM', null)] };
  } } });
  assert.match(page.view.element.textContent, /The server is resting/);
  fail = false;
  page.press('Try again');
  await rest();
  assert.match(page.view.element.textContent, /Install RAM/);
  assert.doesNotMatch(page.view.element.textContent, /resting/);
  assert.equal(document.activeElement, page.view.element.querySelector('h2'));
});

test('signed out in the middle is the shell’s to show, and no class asks for one', async () => {
  const signedOut = await open({ data: { mine: async () => { throw new SignedOutError(); } } });
  assert.equal(signedOut.view.element.querySelectorAll('button').length, 0);
  assert.doesNotMatch(signedOut.view.element.textContent, /signed in/i);
  const none = await open({ person: TEACHER, classId: null, data: { results: () => assert.fail('no request without a class') } });
  assert.match(none.view.element.textContent, /Choose a class/);
});
