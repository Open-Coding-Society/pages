// The rules for changing classes and assignments. Ported from the old VR site's classes.test.mjs (vr-game-frontend 2d8aa76).
import assert from 'node:assert/strict';
import test from 'node:test';
import { matchingPeople } from '../js/admin-people.js';
import { sortedRows } from '../js/admin-table.js';
import { fromField, scoreText, showTime, statusesOf, toField } from '../js/assignment-words.js';
import { columnTitles } from '../js/class-results.js';
import { addedText, assignmentFrom, canJoin, dueInAWeek, firstMission, missionGroups } from '../js/classes-model.js';
import { localDay } from '../js/due-weeks.js';
import { words as readWords } from './helpers.mjs';

const words = readWords();
const FORM = { note: ' Before the lab ', minScore: '70', due: '', who: 'all', learners: [] };
const uids = (people) => people.map((person) => person.uid);
const MISSIONS = [
  { id: 'setup_pc.unbox', title: 'Unbox the PC', module: 'setup_pc', module_title: 'Set up a pre-built PC' },
  { id: 'build_network.switch', title: 'Add a switch', module: 'build_network', module_title: 'Build a Network' },
  { id: 'setup_pc.power_on', title: 'Plug in power', module: 'setup_pc', module_title: 'Set up a pre-built PC' },
];
const listed = (groups) => groups.map((group) => [group.label, group.options.map((option) => option.value)]);

test('missions are grouped by module, in the order they came', () => {
  assert.deepEqual(listed(missionGroups(MISSIONS)), [
    ['Set up a pre-built PC', ['setup_pc.unbox', 'setup_pc.power_on']], ['Build a Network', ['build_network.switch']],
  ]);
});

test("an adventure's missions come first, and the others are listed once after them", () => {
  const adventure = { title: 'Hop to it', mission_ids: ['build_network.switch', 'setup_pc.power_on', 'gone.mission'] };
  assert.deepEqual(listed(missionGroups(MISSIONS, adventure)), [
    ['Hop to it', ['build_network.switch', 'setup_pc.power_on']], ['Set up a pre-built PC', ['setup_pc.unbox']],
  ]);
});

test('the mission to start with is the first the class does not have yet', () => {
  const groups = missionGroups(MISSIONS);
  assert.equal(firstMission(groups, []), 'setup_pc.unbox');
  assert.equal(firstMission(groups, [{ mission_id: 'setup_pc.unbox' }]), 'setup_pc.power_on');
  assert.equal(firstMission(groups, MISSIONS.map(({ id }) => ({ mission_id: id }))), 'setup_pc.unbox');
  assert.equal(firstMission([], []), '');
});

test("from an adventure it is always one of the adventure's own, or nothing", () => {
  const adventure = { title: 'Set up', mission_ids: ['setup_pc.unbox', 'setup_pc.power_on'] };
  const groups = missionGroups(MISSIONS, adventure);
  const given = (...ids) => ids.map((id) => ({ mission_id: id }));
  assert.equal(firstMission(groups, given('setup_pc.unbox'), adventure), 'setup_pc.power_on');
  assert.equal(firstMission(groups, given('setup_pc.unbox', 'setup_pc.power_on'), adventure), 'setup_pc.unbox');
  assert.equal(firstMission(groups, [], { title: 'New', mission_ids: ['not.there'] }), '');
});

test('11:59 PM is the end of that minute, and every other time is what the field says', () => {
  process.env.TZ = 'America/Los_Angeles';
  const due = (field) => assignmentFrom({ ...FORM, due: field }, words, { now: 0 }).due_at;
  assert.equal(due('2027-01-15T23:59'), '2027-01-16T07:59:59Z');
  assert.equal(due('2027-01-15T23:58'), '2027-01-16T07:58:00Z');
  assert.equal(due('2027-01-15T11:59'), '2027-01-15T19:59:00Z');
  // It reads as that day, as one from before does, and an edit that leaves it alone doesn't send it.
  for (const time of ['2027-01-16T07:59:59Z', '2027-01-16T07:59:00Z']) {
    assert.equal(showTime(time, '', new Date('2027-01-02T12:00:00Z')), 'Fri, Jan 15');
    assert.equal(localDay(time), '2027-01-15');
    assert.equal(toField(time), '2027-01-15T23:59');
    assert.deepEqual(assignmentFrom({ ...FORM, due: toField(time) }, words, { was: { note: 'Before the lab', min_score: 70, due_at: time, whole_class: true, learners: [] } }), {});
  }
});

test('a note from a table has its tabs as spaces, because the server refuses a tab', () => {
  assert.equal(assignmentFrom({ ...FORM, note: '\tBring\theadphones\nand water' }, words).note, 'Bring headphones\nand water');
});

test('the due date to start with is the end of the day in a week, also over a clock change', () => {
  process.env.TZ = 'America/Los_Angeles';
  assert.equal(toField(dueInAWeek(new Date('2027-03-10T18:00:00Z'))), '2027-03-17T23:59');
  assert.equal(toField(dueInAWeek(new Date(2026, 11, 28, 9))), '2027-01-04T23:59');
});

test('only active student accounts that are not in the class yet can be added', () => {
  const accounts = [
    { uid: 'hop', role: 'User', active: true }, { uid: 'in', role: 'User', active: true }, { uid: 'idle', role: 'User', active: false },
    { uid: 'niko', role: 'Teacher', active: true }, { uid: 'toby', role: 'Admin', active: true },
    { uid: 'visitor', role: 'Guest', active: true }, { uid: 'mel', role: 'Mentor', active: true },
  ];
  assert.deepEqual(uids(canJoin(accounts, ['in'])), ['hop', 'mel']);
});

test('people are found by name, user ID and course section', () => {
  const people = [{ uid: 'hop', name: 'Grace Hopper', sections: ['CSP'] }, { uid: 'ada', name: 'Ada Lovelace', sections: [] }, { uid: 'gm', name: 'Grace Murray' }];
  assert.deepEqual(uids(matchingPeople(people, 'grace')), ['hop', 'gm']);
  assert.deepEqual(uids(matchingPeople(people, 'ADA')), ['ada']);
  assert.deepEqual(uids(matchingPeople(people, '', 'CSP')), ['hop']);
  assert.deepEqual(uids(matchingPeople(people, 'ada', 'CSP')), []);
});

test('an assignment form becomes what vr-backend takes', () => {
  assert.deepEqual(assignmentFrom(FORM, words), { note: 'Before the lab', min_score: 70, due_at: null, learners: null });
  assert.equal(assignmentFrom({ ...FORM, minScore: '' }, words).min_score, 0);
  assert.deepEqual(assignmentFrom({ ...FORM, who: 'some', learners: ['hop'] }, words).learners, ['hop']);
  // Students chosen before going back to the whole class don't narrow it.
  assert.equal(assignmentFrom({ ...FORM, who: 'all', learners: ['hop'] }, words).learners, null);
  assert.throws(() => assignmentFrom({ ...FORM, who: 'some' }, words), /at least one student/);
});

test('an edit sends the students only when they changed', () => {
  const sends = (was, learners) => 'learners' in assignmentFrom({ ...FORM, who: learners ? 'some' : 'all', learners: learners ?? [] }, words, { was: { due_at: null, ...was } });
  const everyone = { whole_class: true, learners: [] };
  const some = { whole_class: false, learners: ['hop', 'ada'] };
  assert.equal(sends(everyone, null), false);
  assert.equal(sends(everyone, ['hop']), true);
  assert.equal(sends(some, ['ada', 'hop']), false);
  assert.equal(sends(some, ['ada']), true);
  assert.equal(sends(some, ['ada', 'gm']), true);
  assert.equal(sends(some, null), true);
  assert.throws(() => sends(some, []), /at least one student/);
  assert.equal(sends({ whole_class: false, learners: [] }, []), false); // nobody has it now, and that isn't changed
});

test('a due date that was not touched is not sent, so it cannot move', () => {
  process.env.TZ = 'America/Los_Angeles';
  // 1:30 in the night the clocks go back happens twice; the field can only say it once.
  for (const due of ['2026-11-01T08:30:00Z', '2026-11-01T09:30:00Z', '2027-01-15T23:59:42Z', null]) {
    const was = { due_at: due, whole_class: true, learners: [] };
    assert.equal('due_at' in assignmentFrom({ ...FORM, due: toField(due) }, words, { was }), false, String(due));
  }
  const was = { due_at: '2027-01-15T23:59:00Z', whole_class: true, learners: [] };
  assert.equal(assignmentFrom({ ...FORM, due: '' }, words, { was }).due_at, null);
});

test('assignments of the same mission get titles that can be told apart', () => {
  process.env.TZ = 'UTC';
  const titles = columnTitles([
    { title: 'Unbox', due_at: null }, { title: 'Power', due_at: null }, { title: 'Unbox', due_at: '2027-01-15T23:59:00Z' }, { title: 'Unbox', due_at: null },
  ], words);
  assert.equal(titles[0], 'Unbox (No due date), 1');
  assert.equal(titles[1], 'Power');
  assert.match(titles[2], /^Unbox \(.*15.*\)$/);
  assert.equal(titles[3], 'Unbox (No due date), 2');
});

test('a due date in the past is refused, unless it is the one the assignment already had', () => {
  const now = Date.parse('2027-01-10T12:00:00Z');
  const past = toField('2027-01-09T12:00:00Z');
  assert.throws(() => assignmentFrom({ ...FORM, due: past }, words, { now }), /already passed/);
  assert.equal('due_at' in assignmentFrom({ ...FORM, due: past }, words, { now, was: { due_at: '2027-01-09T12:00:00Z', whole_class: true, learners: [] } }), false);
  assert.equal(assignmentFrom({ ...FORM, due: toField('2027-01-11T12:00:00Z') }, words, { now }).due_at, '2027-01-11T12:00:00Z');
});

test('a due date survives the field, in any time zone and across a clock change', () => {
  for (const zone of ['America/Los_Angeles', 'Asia/Kolkata', 'UTC', 'Pacific/Auckland']) {
    process.env.TZ = zone;
    for (const time of ['2027-01-15T23:59:00Z', '2027-03-14T10:30:00Z', '2027-07-01T00:00:00Z']) assert.equal(fromField(toField(time)), time, zone);
  }
  process.env.TZ = 'America/Los_Angeles';
  assert.equal(toField('2027-01-16T07:59:00Z'), '2027-01-15T23:59');
  assert.equal(fromField('2027-01-15T23:59'), '2027-01-16T07:59:00Z');
  assert.match(showTime('2027-01-16T07:59:00Z'), /Jan 15/);
  assert.equal(toField(null), '');
  assert.equal(fromField(''), null);
  assert.equal(showTime(null, 'No due date'), 'No due date');
});

test('a result says its status and score in words', () => {
  assert.deepEqual(statusesOf({ status: 'done', overdue: false }, words), [{ text: 'Done', pill: 'good' }]);
  assert.deepEqual(statusesOf({ status: 'late', overdue: false }, words), [{ text: 'Done late', pill: 'warn' }]);
  assert.deepEqual(statusesOf({ status: 'todo', overdue: true }, words), [{ text: 'Overdue', pill: 'bad' }]);
  assert.deepEqual(statusesOf({ status: 'below', overdue: true, min_score: 80 }, words).map(({ text }) => text), ['Overdue', 'Below 80']);
  assert.equal(statusesOf({ status: 'something new' }, words)[0].text, 'something new');
  assert.equal(scoreText({ score: 70, best_score: 100 }, words), '70 (best 100)');
  assert.equal(scoreText({ score: 0, best_score: 0 }, words), '0');
  assert.equal(scoreText({ score: null, best_score: null }, words), '');
});

test('results in a column sort with the scores in them by size', () => {
  const column = { text: (row) => row };
  assert.deepEqual(sortedRows(['Done 100', 'Done 90', 'Done 9'], column), ['Done 9', 'Done 90', 'Done 100']);
});

test('adding students says who was added, who was in already and who was refused', () => {
  assert.equal(addedText({ added: ['a'], already: [], refused: [] }, words), '1 student is added.');
  assert.equal(
    addedText({ added: [], already: ['b'], refused: [{ uid: 'c', reason: 'This account is not active.' }] }, words),
    '0 students are added. 1 already in the class. Not added: c (This account is not active).',
  );
});

test('a new due date is a week away, or the first school day after a break', () => {
  const breaks = [{ from: '2026-12-21', to: '2027-01-01', name: null }];
  const due = (...now) => { const at = dueInAWeek(new Date(...now), breaks); return [at.getFullYear(), at.getMonth() + 1, at.getDate(), at.getHours(), at.getMinutes()]; };
  assert.deepEqual(due(2026, 11, 10), [2026, 12, 17, 23, 59]);
  assert.deepEqual(due(2026, 11, 25), [2027, 1, 4, 23, 59], 'not New Year\'s Day, nor the weekend after it');
  assert.deepEqual(due(2026, 11, 12), [2026, 12, 19, 23, 59], 'a weekend is fine by itself');
  assert.deepEqual(due(2026, 11, 19), [2027, 1, 4, 23, 59], 'but not one inside a break');
});
