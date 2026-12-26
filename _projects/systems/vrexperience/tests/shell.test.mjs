// The frame with stand-in views: who sees what, the chosen class, moving about and focus.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CalendarView } from '../js/calendar-view.js';
import { StudentToday } from '../js/student-view.js';
import { StudentsView } from '../js/students-view.js';
import { TeacherToday } from '../js/teacher-today.js';
import { document, named, rest, same } from './helpers.mjs';
import {
  CLASSES, current, details, errors, GUEST, log, moved, open, pane, press, refused, root, standInSource, status, STUDENT, tabs, TEACHER, text,
  visit, words, work,
} from './stand-ins.mjs';

test('a failing test about two elements says so at once, and does not print the whole page', () => {
  const { first, last } = { first: document.createElement('p'), last: document.createElement('p') };
  for (let count = 0; count < 200; count += 1) document.body.append(document.createElement('b'), 'text');
  document.body.append(first, last);
  assert.throws(() => assert.equal(first, last), (error) => error.message.length < 5000);
  assert.ok(!Object.keys(first).includes('parentNode') && !Object.keys(first).includes('ownerDocument'));
});

/** What only a screen reader gets. */
const heard = () => root.querySelector('.vr-hub__heard').textContent;

// --- who sees what -----------------------------------------------------------------------------------------------------

test('signed out, Adventures can be read and the rest shows the VR sign-in', async () => {
  await open(standInSource(null));
  assert.deepEqual(tabs(), ['Adventures', 'Sign in']);
  assert.equal(current(), 'Adventures');
  assert.match(work().textContent, /Build a network/);
  assert.equal(work().querySelectorAll('form').length, 0);
  for (const address of ['#today', '#calendar', '#classes/3']) {
    await visit(address);
    assert.equal(work().querySelectorAll('form').length, 1, address);
    assert.match(work().textContent, /This is the account you use in the game/);
    assert.equal(current(), 'Sign in');
  }
  assert.deepEqual(log.shown, []);
});

test('a teacher gets four tabs and the class menu, a student three tabs and one column', async () => {
  await open(standInSource(TEACHER));
  assert.deepEqual(tabs(), ['Today', 'Students', 'Calendar', 'Adventures']);
  assert.deepEqual(log.shown, [['TeacherToday', { tab: 'today', classId: 3, uid: null }]]);
  assert.equal(root.dataset.layout, 'panes');
  assert.match(root.querySelector('.vr-hub__list').textContent, /Period 2.*2 students, 1 assignment.*Period 5.*Tom Sample.*9 students, 0 assignments/);

  log.shown = [];
  await open(standInSource(STUDENT));
  assert.deepEqual(tabs(), ['Today', 'Calendar', 'Adventures']);
  assert.deepEqual(log.shown.map(([kind]) => kind), ['StudentToday']);
  assert.equal(root.dataset.layout, 'one');
  assert.equal(root.querySelector('.vr-hub__list').textContent, '');
});

test('an Admin is shown the teacher view', async () => {
  await open(standInSource({ ...TEACHER, role: 'Admin', is_teacher: false, is_admin: true }));
  assert.equal(log.shown[0][0], 'TeacherToday');
});

test('a guest gets a plain sentence, the adventures and a way out, and nothing is asked for them', async () => {
  const source = standInSource(GUEST);
  await open(source);
  assert.deepEqual(tabs(), ['Today', 'Adventures']);
  assert.equal(work().textContent, text.guest);
  await visit('#adventures');
  assert.match(work().textContent, /Build a network/);
  assert.equal(named(root, 'button', text.not_you).length, 1);
  assert.deepEqual([...new Set(source.calls)], ['me']);
});

test('the VR name and the way to sign out are there on every tab', async () => {
  await open(standInSource(TEACHER));
  for (const address of ['#today', '#students', '#calendar', '#adventures']) {
    await visit(address);
    assert.match(root.querySelector('.vr-hub__account').textContent, /Tess Sample.*Not you\? Sign out/);
  }
});

test('a name with HTML in it shows as text', async () => {
  await open(standInSource({ ...STUDENT, name: '<img src=x onerror=alert(1)>' }));
  assert.equal(root.querySelectorAll('img').length, 0);
  assert.match(root.textContent, /<img src=x onerror=alert\(1\)>/);
});

test('a student who opens a teacher address gets Today, and the address says so', async () => {
  await open(standInSource(STUDENT), { hash: '#classes/3/ben' });
  assert.deepEqual(log.shown, [['StudentToday', { tab: 'today', classId: null, uid: null }]]);
  assert.equal(window.location.hash, '#today');
});

test('when the server does not answer, the adventures stay and the sign-in tab says why', async () => {
  const source = standInSource(null, { me: async () => { throw refused(0); } });
  await open(source);
  assert.match(work().textContent, /Build a network/);
  await visit('#today');
  assert.match(work().textContent, new RegExp(errors.offline));
  source.me = async () => STUDENT;
  await press('Try again');
  assert.equal(log.shown[0][0], 'StudentToday');
});

// --- the chosen class --------------------------------------------------------------------------------------------------

test('the chosen class stays chosen across tabs, and choosing one shows the same tab again', async () => {
  await open(standInSource(TEACHER));
  const [, second] = root.querySelectorAll('.ocs__hub-card');
  second.click();
  await rest();
  assert.deepEqual(log.shown.at(-1), ['TeacherToday', { tab: 'today', classId: 4, uid: null }]);
  assert.equal(second.getAttribute('aria-pressed'), 'true');
  await visit('#calendar');
  assert.deepEqual(log.shown.at(-1), ['CalendarView', { tab: 'calendar', classId: 4, uid: null }]);
  await visit('#classes/3');
  await visit('#today');
  assert.equal(log.shown.at(-1)[1].classId, 3);
});

test('on Students, choosing a class changes the address', async () => {
  await open(standInSource(TEACHER), { hash: '#classes/3/ana' });
  assert.match(details().textContent, /Ana Sample/);
  root.querySelectorAll('.ocs__hub-card')[1].click();
  await rest();
  assert.equal(window.location.hash, '#classes/4');
  assert.doesNotMatch(details().textContent, /Ana Sample/);
});

test('an address with a class that is not theirs shows one that is, and says so', async () => {
  await open(standInSource(TEACHER), { hash: '#classes/99/ana' });
  assert.deepEqual(log.shown.at(-1), ['StudentsView', { tab: 'students', classId: 3, uid: null }]);
  assert.equal(window.location.hash, '#classes/3');
  assert.equal(status(), text.unknown_class);
});

test('a teacher with no class is told how to get one, in one column', async () => {
  await open(standInSource(TEACHER, { classes: async () => ({ classes: [] }) }));
  assert.match(work().textContent, new RegExp(words.today.no_class.title));
  assert.equal(root.dataset.layout, 'one');
  await visit('#adventures');
  assert.match(work().textContent, /Build a network/);
});

test('classes that do not load leave the adventures alone and can be tried again', async () => {
  const source = standInSource(TEACHER, { classes: async () => { throw refused(500, 'It broke'); } });
  await open(source, { hash: '#adventures' });
  assert.match(work().textContent, /Build a network/);
  await visit('#today');
  assert.match(work().textContent, /It broke/);
  source.classes = async () => ({ classes: CLASSES });
  await press('Try again');
  assert.equal(log.shown.at(-1)[0], 'TeacherToday');
});

// --- moving, details and focus -----------------------------------------------------------------------------------------

test('focus stays on a tab that was pressed, and goes to the work when what was pressed is gone', async () => {
  await open(standInSource(STUDENT));
  const tab = root.querySelector('[data-tab="calendar"]');
  tab.focus();
  await visit('#calendar');
  same(document.activeElement, tab);
  const [link] = named(work(), 'a', 'See the calendar');
  link.focus();
  await visit('#adventures');
  same(document.activeElement, work());
});

test('opening the page does not take the focus', async () => {
  await open(standInSource(STUDENT));
  same(document.activeElement, document.body);
});

test('where one pane fits, details take the work\'s place, and Back puts focus on what opened them', async () => {
  await open(standInSource(STUDENT), { wide: false });
  const opener = await press('Open Ana');
  assert.equal(pane(), 'details');
  assert.match(details().textContent, /About Ana Sample/);
  same(document.activeElement, details().querySelector('h2'));
  await press(text.back);
  assert.equal(pane(), 'work');
  same(document.activeElement, opener);
  assert.doesNotMatch(details().textContent, /Ana/);
});

test('beside the work, details open without moving the focus, and are announced', async () => {
  await open(standInSource(TEACHER));
  const opener = await press('Open Ana');
  same(document.activeElement, opener);
  assert.equal(heard(), 'Showing details: Ana Sample');
  assert.equal(status(), '', 'only a screen reader needs it: the pane has the name as its title');
  await visit('#calendar');
  assert.equal(heard(), '');
});

test('Back from a learner\'s address goes to the class, with focus on the new button of the same name', async () => {
  await open(standInSource(TEACHER), { hash: '#classes/3', wide: false });
  named(work(), 'button', 'Open Ana')[0].focus();
  await visit('#classes/3/ana');
  assert.equal(pane(), 'details');
  await press(text.back);
  assert.equal(window.location.hash, '#classes/3');
  assert.equal(pane(), 'work');
  same(document.activeElement, named(work(), 'button', 'Open Ana')[0]);
});

test('from learner to learner the focus stays on Next and the browser\'s Back needs one step', async () => {
  await open(standInSource(TEACHER), { hash: '#classes/3', wide: false });
  const { go } = log.views.StudentsView.options;
  await go('#classes/3/ana');
  const next = named(details(), 'button', 'Next')[0];
  next.focus();
  await go('#classes/3/ben');
  assert.deepEqual(moved, [['push', '#classes/3/ana'], ['replace', '#classes/3/ben']]);
  same(document.activeElement, next);
  assert.equal(pane(), 'details');
});

test('on a phone the class menu opens in place of the work, and choosing puts focus back on its button', async () => {
  await open(standInSource(TEACHER), { wide: false });
  const change = await press('Period 2 (change or edit)');
  assert.equal(pane(), 'list');
  assert.equal(document.activeElement.getAttribute('aria-pressed'), 'true');
  root.querySelectorAll('.ocs__hub-card')[1].click();
  await rest();
  assert.equal(pane(), 'work');
  same(document.activeElement, change);
  assert.equal(change.textContent, 'Period 5 (change or edit)');
});

/** Puts an element so many pixels above the top of the window, as when the page is scrolled past it. */
const scrolledPast = (element, pixels) => { element.getBoundingClientRect = () => ({ top: -pixels }); };

test('a new tab starts at the top of the hub, and the page stays put when that already shows', async () => {
  await open(standInSource(TEACHER));
  await visit('#calendar');
  assert.equal(root.scrolledIntoView, undefined);
  scrolledPast(root, 400);
  root.querySelectorAll('.ocs__hub-card')[1].click(); // the same tab
  await rest();
  assert.equal(root.scrolledIntoView, undefined);
  await visit('#adventures');
  assert.deepEqual(root.scrolledIntoView, { block: 'start' });
});

test('details that open beside the work do not move the page. In its place, they show from their top', async () => {
  for (const wide of [true, false]) {
    root.replaceChildren();
    await open(standInSource(TEACHER), { wide });
    scrolledPast(details(), 900);
    await press('Open Ana');
    assert.deepEqual(details().scrolledIntoView, wide ? undefined : { block: 'start' });
  }
});

test('focus that has lost its place goes to the title of the view, and does not scroll the page', async () => {
  await open(standInSource(STUDENT), { views: { StudentToday, StudentsView, TeacherToday, CalendarView } });
  const asked = [];
  const make = document.createElement;
  document.createElement = (tag) => { const element = make(tag); if (tag === 'h2') element.focus = (how) => { asked.push(how); document.activeElement = element; }; return element; };
  try {
    document.activeElement = document.body; // what was pressed is gone
    await visit('#calendar');
  } finally {
    document.createElement = make;
  }
  assert.equal(document.activeElement.textContent, 'Calendar');
  assert.equal(document.activeElement.tabIndex, -1);
  assert.deepEqual(asked, [{ preventScroll: true }]);
});

test('the classes are in the order of their names, and Period 2 is before Period 10', async () => {
  const classes = ['Period 10', 'Period 2', 'Period 1'].map((name, at) => ({ id: at + 1, name, learners: 1, assignments: 0 }));
  await open(standInSource(TEACHER, { classes: async () => ({ classes }) }));
  assert.deepEqual(root.querySelectorAll('.ocs__hub-card-title').map((one) => one.textContent), ['Period 1', 'Period 2', 'Period 10']);
  assert.deepEqual(classes.map(({ id }) => id), [1, 2, 3], 'the answer itself stays as it came');
});

test('a problem that takes the whole tab has a way to what still works', async () => {
  await open(standInSource(null, { me: async () => { throw refused(0); } }), { hash: '#today' });
  const [link] = named(work(), 'a', text.read_adventures);
  assert.equal(link.href, '#adventures');
});

test('a title that gets the focus has a ring only for somebody who uses the keyboard', async () => {
  await open(standInSource(STUDENT));
  const key = (name) => document.dispatchEvent({ type: 'keydown', key: name });
  key('a');
  assert.equal(root.dataset.keys, undefined, 'typing in a field is not moving with the keyboard');
  key('Tab');
  assert.equal(root.dataset.keys, 'true');
  document.dispatchEvent({ type: 'pointerdown' });
  assert.equal(root.dataset.keys, undefined);
});

test('a class with nobody in it says Empty', async () => {
  const classes = [{ id: 3, name: 'Period 2', learners: 0, assignments: 0 }, { id: 4, name: 'Period 5', learners: 0, assignments: 2 }];
  await open(standInSource(TEACHER, { classes: async () => ({ classes }) }));
  assert.deepEqual(root.querySelectorAll('.ocs__hub-card').map((one) => one.querySelector('p').textContent), ['Empty', 'Empty, 2 assignments']);
});

test('Escape closes the class menu on a phone, back to the button that opened it, and does nothing beside the work', async () => {
  await open(standInSource(TEACHER), { wide: false });
  const list = root.querySelector('.vr-hub__list');
  const change = await press('Period 2 (change or edit)');
  list.dispatchEvent({ type: 'keydown', key: 'a' });
  assert.equal(pane(), 'list');
  list.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(pane(), 'work');
  same(document.activeElement, change);
  const other = root.querySelectorAll('.ocs__hub-card')[1];
  other.focus();
  list.dispatchEvent({ type: 'keydown', key: 'Escape' });
  same(document.activeElement, other);
});

test('a view that was left cannot open details over another tab', async () => {
  await open(standInSource(TEACHER));
  const left = log.views.TeacherToday;
  await visit('#calendar');
  left.open('Ana Sample');
  assert.doesNotMatch(root.textContent, /Ana Sample/);
});

test('a view that throws says so and can be tried again', async (t) => {
  t.mock.method(console, 'error', () => {});
  log.fail = new Error('Odd answer');
  await open(standInSource(STUDENT));
  assert.match(work().textContent, /Odd answer/);
  log.fail = null;
  await press('Try again');
  assert.match(work().textContent, /StudentToday for Ana Sample/);
});
