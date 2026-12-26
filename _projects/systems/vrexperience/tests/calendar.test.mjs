process.env.TZ = 'America/Los_Angeles'; // read when the first date is shown, so it also holds for the modules below
import assert from 'node:assert/strict';
import test from 'node:test';
import { document, named, rest, same, words } from './helpers.mjs';
import { CalendarView } from '../js/calendar-view.js';
import { SignedOutError } from '../js/hub-data.js';

const WORDS = words();
const MAP = { modules: [{ id: 'm', adventure: '/adventures/m', missions: [{ id: 'm.1', title: 'Install RAM' }] }] };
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
async function open({ person = STUDENT, classId = 1, own = [], answers = {}, now = NOW, data = {}, school = null } = {}) {
  const pane = document.createElement('aside');
  const shown = [];
  const holder = {
    person, classId, mine: async () => ({ server_time: NOW, assignments: own }), results: async (id) => answers[id], ...data,
  };
  const view = new CalendarView({
    data: holder, words: WORDS, map: MAP, baseurl: '/pages', go() {}, now: () => new Date(now),
    school,
    showDetails(node, title) { shown.push(title ?? null); pane.replaceChildren(...(node ? [node] : [])); },
  });
  document.body.replaceChildren(view.element, pane);
  await view.show({ tab: 'calendar' });
  await rest();
  const month = () => view.element.querySelector('.vr-hub__table--month');
  const list = () => view.element.querySelector('.vr-hub__table--days');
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
  assert.match(page.cell('2027-01-10').textContent, /Install RAM.*Try again for 80/, '07:59Z is still Sunday in San Diego');
  page.choose('Install RAM');
  assert.deepEqual(page.shown, ['Install RAM']);
  const facts = Object.fromEntries(rows(page.pane));
  assert.deepEqual([facts.Class, facts['Score needed'], facts.Status, facts.Score], ['Period 1', '80 or more', 'Try again for 80', '60 (best 72)']);
  assert.match(facts.Due, /^Sun, Jan 10/);
  assert.doesNotMatch(facts.Due, /11:59/, 'the end of the day goes without saying');
  assert.equal(facts["Your teacher's note"], 'Take your time.Ask for help.');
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
  assert.match(day[0], /^Install RAM12:00 PM, 2 of 3 finished$/);
  assert.match(day[1], /^Install CPU.*1 of 2 finished$/, 'only learners who have it and can play count, as on Today');
  assert.match(page.cell('2027-01-09').textContent, /No students yet/);
  page.choose('Install RAM');
  const [facts, who] = page.pane.querySelectorAll('table');
  assert.deepEqual(rows(facts).map(([name]) => name), ['Status', 'Due', 'Score needed'], 'the pane says which mission, the page which class');
  assert.equal(Object.fromEntries(rows(facts))['Score needed'], 'Any score');
  assert.match(page.pane.textContent, /1 inactive student isn't counted/);
  assert.deepEqual(rows(who), [['Student', 'Status', 'Score'], ['Cy', 'Not started', ''], ['Ana', 'Done', '90 (best 95)'], ['Bo', 'Done late', '70']]);
  assert.equal(who.querySelector('a').href, '#classes/1/cy', 'a name leads to that student');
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
  assert.match(page.view.element.textContent, /Overdue.*Long gone1 overdue.*1 of 2 finished/);
});

test('today is marked with a word, and the Today button comes back to it', async () => {
  const page = await open({ own: [mine(1, 'Later', '2027-02-10T20:00:00Z')] });
  assert.equal(page.heading(), 'February 2027');
  page.press('Today in the calendar');
  assert.equal(page.heading(), 'December 2026');
  const marked = page.month().querySelectorAll('td').filter((cell) => cell.getAttribute('aria-current') === 'date');
  assert.deepEqual(marked.map((cell) => cell.textContent), ['25 Today']);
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
  same(document.activeElement, next);
  assert.ok(next.isConnected);
  same(page.month().querySelector('h3'), heading, 'the same heading, so its change is announced');
  assert.equal(heading.textContent, 'February 2027');
  page.press('Previous month');
  const [item] = page.cell('2027-01-10').querySelectorAll('button');
  assert.match(item.getAttribute('aria-label'), /^Install RAM, Not started, Due Sun, Jan 10/);
  assert.ok(page.view.element.querySelectorAll('button').every((button) => button.type === 'button' && (button.getAttribute('aria-label') ?? button.textContent)));
});

test('a note and a name holding HTML are text', async () => {
  const bad = '<img src=x onerror=alert(1)>';
  const page = await open({ person: TEACHER, answers: { 1: results(bad, [task(1, 'Install RAM', null, { note: bad })], learner(bad, result(1, 'todo'))) } });
  page.choose('Install RAM');
  assert.equal(document.body.querySelectorAll('img').length, 0);
  assert.equal(page.pane.textContent.split(bad).length - 1, 2, 'the note and the name');
  assert.ok(page.view.element.textContent.includes(bad), 'the class');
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
  same(document.activeElement, page.view.element.querySelector('h2'));
});

test('signed out in the middle is the shell’s to show, and no class asks for one', async () => {
  const signedOut = await open({ data: { mine: async () => { throw new SignedOutError(); } } });
  assert.equal(signedOut.view.element.querySelectorAll('button').length, 0);
  assert.doesNotMatch(signedOut.view.element.textContent, /signed in/i);
  const none = await open({ person: TEACHER, classId: null, data: { results: () => assert.fail('no request without a class') } });
  assert.match(none.view.element.textContent, /Choose a class/);
});

const titlesOf = (part) => part.querySelectorAll('h3').map((title) => title.textContent);
const isBefore = (text, first, second) => text.indexOf(first) !== -1 && text.indexOf(first) < text.indexOf(second);

test('overdue work is first and only once: not again under Earlier, and still on its day in the month', async () => {
  const page = await open({ own: [
    mine(1, 'Older late', '2026-12-04T20:00:00Z', { overdue: true }), mine(2, 'Newer late', '2026-12-15T20:00:00Z', { overdue: true }),
    mine(3, 'Long done', '2026-12-10T20:00:00Z', { status: 'done' }), mine(4, 'To do', '2026-12-30T20:00:00Z'),
  ] });
  const [first] = page.view.element.querySelectorAll('section');
  assert.deepEqual(titlesOf(first), ['Overdue']);
  assert.ok(first.querySelector('.ocs__bar-list--scroll'), 'a long list scrolls, so the month stays in sight');
  assert.ok(isBefore(first.textContent, 'Newer late', 'Older late'));
  assert.deepEqual(titlesOf(page.list()), ['Today and later', 'Earlier']);
  assert.doesNotMatch(page.list().textContent, /(Older|Newer) late/);
  assert.match(page.list().textContent, /Long done/);
  assert.match(page.cell('2026-12-04').textContent, /Older late/);
});

test('the pill has the reason, and a time is said only when it is not the end of the day', async () => {
  const page = await open({ person: TEACHER, answers: { 1: results('Period 1', [
    task(1, 'Late one', '2026-12-24T07:59:00Z'), task(2, 'At three', '2026-12-31T23:00:00Z'),
  ], learner('Ana', result(1, 'todo', { overdue: true }), result(2, 'todo')), learner('Bo', result(1, 'done'))) } });
  const late = page.view.element.querySelectorAll('section')[0].querySelector('button');
  assert.equal(late.querySelector('.ocs__status-pill').textContent, '1 overdue');
  assert.match(late.querySelector('.ocs__status-pill').className, /--bad/);
  assert.equal(late.querySelector('.ocs__status-pill').parentNode.className, '', 'in a plain box, or a title on two lines stretches it');
  assert.match(late.querySelector('em').textContent, /^Due Wed, Dec 23(, 2026)?, 1 of 2 finished$/);
  assert.match(page.cell('2026-12-31').textContent, /3:00 PM/);
  assert.doesNotMatch(page.view.element.textContent, /11:59/);
});

const SCHOOL = { weeks: ['2026-12-07', '2026-12-14', '2027-01-04', '2027-01-11'].map((monday) => ({ monday })).concat({ monday: '2027-01-18', holidays: ['MLK Day'] }) };

test('a school break has its name on its days, and what is due in it still shows', async () => {
  const page = await open({ school: SCHOOL, own: [
    mine(1, 'Break work', '2026-12-29T07:59:00Z'), mine(2, 'After it', '2027-01-20T07:59:00Z'),
  ] });
  assert.match(page.cell('2026-12-28').textContent, /^28No school.*Break work/);
  assert.match(page.cell('2027-01-01').textContent, /No school/);
  for (const weekend of ['2026-12-20', '2026-12-26', '2026-12-27', '2027-01-02']) assert.doesNotMatch(page.cell(weekend).textContent, /No school/);
  assert.doesNotMatch(page.cell('2026-12-18').textContent, /No school/);
  page.press('Next month');
  assert.match(page.cell('2027-01-18').textContent, /^18MLK Day/);
  const list = page.list().textContent;
  assert.ok(isBefore(list, 'No school: Mon, Dec 21 to Fri, Jan 1, 2027', 'Break work'), list);
  assert.ok(isBefore(list, 'MLK Day: Mon, Jan 18, 2027', 'After it'), list);
});

test('without a school calendar the page is the same but for the breaks', async () => {
  const own = [mine(1, 'Break work', '2026-12-29T07:59:00Z')];
  const plain = await open({ own });
  const text = plain.view.element.textContent;
  assert.doesNotMatch(text, /No school/);
  const broken = await open({ own, school: { weeks: 'soon' } });
  assert.equal(broken.view.element.textContent, text);
});

test('in a month only what is overdue is a pill, and a count is the same sentence as everywhere', async () => {
  const page = await open({ person: TEACHER, answers: { 1: results('Period 1', [
    task(1, 'Late one', '2026-12-09T20:00:00Z'), task(2, 'All done', '2026-12-10T20:00:00Z'), task(3, 'Coming', '2026-12-30T20:00:00Z'),
  ], learner('Ana', result(1, 'todo', { overdue: true }), result(2, 'done'), result(3, 'todo'))) } });
  const pillsOn = (day) => page.cell(day).querySelector('button').querySelectorAll('.ocs__status-pill').map((one) => one.textContent);
  assert.deepEqual([pillsOn('2026-12-09'), pillsOn('2026-12-10'), pillsOn('2026-12-30')], [['1 overdue'], [], []]);
  assert.match(page.cell('2026-12-10').textContent, /1 of 1 finished/);
  assert.doesNotMatch(page.view.element.textContent, /\d\/\d/);
});

test('a student goes from the calendar to what to read, and a teacher has no such button', async () => {
  const page = await open({ own: [mine(1, 'Install RAM', '2026-12-30T20:00:00Z'), mine(2, 'In no adventure', '2026-12-30T20:00:00Z')] });
  page.choose('Install RAM');
  const [link] = page.pane.querySelectorAll('a');
  assert.deepEqual([link.textContent, link.href], [WORDS.today.read_adventure, '/pages/adventures/m']);
  page.choose('In no adventure');
  assert.equal(page.pane.querySelectorAll('a').length, 0);
  const class1 = await open({ person: TEACHER, answers: { 1: results('Period 1', [task(1, 'Install RAM', null)], learner('Ana', result(1, 'todo'))) } });
  class1.choose('Install RAM');
  assert.deepEqual(class1.pane.querySelectorAll('a').map((one) => one.textContent), ['Ana']);
});

test('drawn again in the same place, the open details show the new answer', async () => {
  const own = [mine(1, 'Install RAM', '2026-12-30T20:00:00Z')];
  const page = await open({ own });
  page.choose('Install RAM');
  own[0] = { ...own[0], status: 'done', score: 100, best_score: 100 };
  await page.view.show({});
  assert.match(page.pane.textContent, /Done.*100/);
  assert.ok(!page.shown.includes(null), 'the pane never closed');
  own.length = 0;
  await page.view.show({});
  assert.equal(page.pane.textContent, '', 'and it closes when the assignment is gone');
});

test('every list stands on a card, as the lists of the other tabs do', async () => {
  const page = await open({ own: [
    mine(1, 'Late', '2026-12-20T18:00:00Z', { overdue: true }), mine(2, 'Soon', '2026-12-28T18:00:00Z'), mine(3, 'Any day', null),
  ] });
  const lists = page.view.element.querySelectorAll('.ocs__bar-list').filter((list) => !list.closest('td'));
  assert.equal(lists.length, 3);
  assert.ok(lists.every((list) => list.closest('.ocs__band--card')));
});
