// CalendarGroups: the groups the Group box lists, and the course an event saves as its period, from the
// group it's for. Coming up on a course home and the calls room display show an event only on its
// course's home, or on every course home when it has no course, so a group's course has to be found
// even for a group the person saving isn't in, such as the class a teacher's call picks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CalendarGroups } from '../js/CalendarGroups.js';
import { readDocLaunchParams, pickLaunchGroup } from '../js/CalendarDocLinks.js';

const ORIGIN = 'https://pages.opencodingsociety.com';
// As Spring sends them: the teacher's own groups (GET /api/groups/person/{id}), then the groups GET /api/groups returns.
const teachersGroups = [{ id: 54, name: 'Demo Team', period: '1', course: null }];
const apiGroups = [
  { id: 9, name: 'CSA', period: '2', course: 'CSA' },
  { id: 10, name: 'CSP', period: '3', course: 'CSP' },
  { id: 54, name: 'Demo Team', period: '1', course: null },
  { id: 153, name: 'Student Team', period: '1', course: 'csp' },
];
// The Group box as the page fills it: -- Select Group --, the user's own groups, then the other groups
// GET /api/groups returns (CalendarGroups.unlisted), each option with its group's id.
function box(ownGroups, groups) {
  const options = [{ value: '', groupId: '' }, ...ownGroups.map((group) => ({ value: group.name, groupId: String(group.id) }))];
  for (const group of CalendarGroups.unlisted(groups, options)) options.push({ value: group.name, groupId: String(group.id) });
  return options;
}
// The option a launch picks, and what Save sends as the event's period for it.
function savedCourse(search, ownGroups, groups) {
  const options = box(ownGroups, groups);
  const picked = options[pickLaunchGroup(readDocLaunchParams(search, ORIGIN), options)];
  return { picked: picked?.value, course: CalendarGroups.course({ id: picked?.groupId, name: picked?.value }, ownGroups, groups) };
}

test("a launch-picked group the teacher isn't in saves its course as the period", () => {
  for (const [search, name, course] of [
    ['?doc=%2Fcalls%2F%3Fcourse%3DCSA&title=CSA%20call&group=CSA', 'CSA', 'CSA'],
    ['?doc=%2Fcalls%2F%3Fgroup%3D153&title=Student%20Team%20call&groupId=153', 'Student Team', 'CSP'],
  ]) {
    assert.ok(!teachersGroups.some((group) => group.name === name), `the teacher isn't in ${name}`);
    assert.deepEqual(savedCourse(search, teachersGroups, apiGroups), { picked: name, course }, name);
  }
});

test('a group\'s call picks its group by id, even beside a group of almost the same name', () => {
  const groups = [...apiGroups, { id: 12, name: 'Team Turing', period: '1', course: 'CSP' }, { id: 13, name: 'Team Turing ', period: '2', course: 'CSA' }];
  const options = box(teachersGroups, groups);
  assert.ok(options.some((option) => option.value === 'Team Turing') && options.some((option) => option.value === 'Team Turing '), 'the box lists both');
  for (const [id, name, course] of [['12', 'Team Turing', 'CSP'], ['13', 'Team Turing ', 'CSA']]) {
    assert.deepEqual(savedCourse(`?doc=%2Fcalls%2F%3Fgroup%3D${id}&title=Team%20Turing%20call&groupId=${id}`, teachersGroups, groups),
      { picked: name, course }, `group ${id}`);
  }
});

test("the Group box lists the user's own groups, then the other groups GET /api/groups returns, each once", () => {
  assert.deepEqual(box(teachersGroups, apiGroups).map((option) => option.groupId), ['', '54', '9', '10', '153']);
});

test('two groups with the same name each get an option, so a call picks the second by its id', () => {
  // Spring refuses a new group whose name is taken, but older data can have two with one name.
  const groups = [...apiGroups, { id: 20, name: 'Robotics', period: '1', course: 'CSP' }, { id: 21, name: 'Robotics', period: '4', course: 'CSA' }];
  assert.deepEqual(box(teachersGroups, groups).filter((option) => option.value === 'Robotics').map((option) => option.groupId), ['20', '21']);
  assert.deepEqual(savedCourse('?doc=%2Fcalls%2F%3Fgroup%3D21&title=Robotics%20call&groupId=21', teachersGroups, groups),
    { picked: 'Robotics', course: 'CSA' });
});

test('a group without an id is told apart by its exact name, and a group without a name gets no option', () => {
  const listed = [{ value: '', groupId: '' }, { value: 'Demo Team', groupId: '54' }];
  assert.deepEqual(CalendarGroups.unlisted([{ name: 'Demo Team' }, { name: 'Demo Team ' }, { id: 7, name: '' }, { id: 8 }], listed), [{ name: 'Demo Team ' }]);
  assert.equal(CalendarGroups.unlisted([{ id: 9, name: 'CSA' }, { id: 9, name: 'CSA' }], listed).length, 1, 'a group repeated in the list gets one option');
  assert.deepEqual(CalendarGroups.unlisted(undefined, listed), [], 'GET /api/groups gave no list');
});

test('reopening an event picks, of two groups with its name, the one with its saved course', () => {
  const groups = [...apiGroups, { id: 20, name: 'Robotics', period: '1', course: 'CSP' }, { id: 21, name: 'Robotics', period: '4', course: 'CSA' }];
  const options = box(teachersGroups, groups);
  const reopened = (event) => options[CalendarGroups.optionForEvent(options, event, teachersGroups, groups)];
  // Saving an edit sends the picked option's group's course, so the event keeps the course it was saved with.
  const picked = reopened({ groupName: 'Robotics', period: 'CSA' });
  assert.equal(picked.groupId, '21');
  assert.equal(CalendarGroups.course({ id: picked.groupId, name: picked.value }, teachersGroups, groups), 'CSA');
  assert.equal(reopened({ groupName: 'Robotics', period: 'csa' }).groupId, '21', 'courses compare upper-cased');
  assert.equal(reopened({ groupName: 'Robotics', period: 'Personal' }).groupId, '20', 'no course to go by: the first');
  assert.equal(reopened({ groupName: 'Demo Team', period: '' }).groupId, '54', 'one group with the name');
  assert.equal(CalendarGroups.optionForEvent(options, { groupName: '' }, teachersGroups, groups), 0, '-- Select Group --');
  assert.equal(CalendarGroups.optionForEvent(options, { groupName: 'Nobody' }, teachersGroups, groups), -1);
});

test("a group the user is in gives its course from the user's own groups", () => {
  const studentsGroups = [{ id: 153, name: 'Student Team', period: '1', course: 'csp' }];
  assert.equal(CalendarGroups.course({ id: '153', name: 'Student Team' }, studentsGroups), 'CSP', 'upper-cased, as the calendar compares courses');
  assert.equal(CalendarGroups.course({ id: 153 }, studentsGroups, []), 'CSP', 'an id as Spring sends it');
});

test('an option without an id, such as an edited event\'s group, is found by its exact name', () => {
  const studentsGroups = [{ id: 153, name: 'Student Team', period: '1', course: 'csp' }];
  assert.equal(CalendarGroups.course({ id: '', name: 'Student Team' }, studentsGroups), 'CSP');
  assert.equal(CalendarGroups.course({ name: 'Student Team ' }, studentsGroups), '', 'names match exactly');
});

test("a group with no course saves none, so its event shows on every course home", () => {
  assert.equal(CalendarGroups.course({ id: '54', name: 'Demo Team' }, teachersGroups, apiGroups), '');
});

test('no group, or a group no list has, saves no course', () => {
  assert.equal(CalendarGroups.course({ id: '', name: '' }, teachersGroups, apiGroups), '', '-- Select Group --');
  assert.equal(CalendarGroups.course({ name: 'Nobody' }, teachersGroups, apiGroups), '');
  assert.equal(CalendarGroups.course({ id: '999' }, teachersGroups, apiGroups), '');
  assert.equal(CalendarGroups.course(null, teachersGroups, apiGroups), '');
  assert.equal(CalendarGroups.course({ id: '9', name: 'CSA' }), '');
});

test("when GET /api/groups fails, a group the user isn't in saves no course", () => {
  assert.equal(CalendarGroups.course({ id: '9', name: 'CSA' }, teachersGroups, []), '');
  assert.equal(CalendarGroups.course({ id: '9', name: 'CSA' }, teachersGroups, undefined), '');
});

// The calendar page (index.md) wires the Group box to these functions in its own script, so these tests
// read its source: without one of these lines a call's group quietly stops being picked or keeping its
// course, and no other test notices.
const page = readFileSync(new URL('../index.md', import.meta.url), 'utf8');
// A function's body in the page: from the brace after its parameters to the brace that closes it.
function pageFunction(name) {
  const found = new RegExp(`function ${name}\\(`).exec(page);
  assert.ok(found, `the calendar page has ${name}`);
  let at = found.index + found[0].length;
  for (let parens = 1; parens > 0; at += 1) {
    if (page[at] === '(') parens += 1;
    else if (page[at] === ')') parens -= 1;
  }
  const start = page.indexOf('{', at);
  for (let depth = 0, end = start; end < page.length; end += 1) {
    if (page[end] === '{') depth += 1;
    else if (page[end] === '}' && (depth -= 1) === 0) return page.slice(start, end + 1);
  }
  throw new Error(`${name} never closes`);
}

test("both ways the page fills the Group box give each option its group's id", () => {
  assert.match(pageFunction('populateGroupDropdown'), /opt\.dataset\.groupId = String\(group\.id\);/, "the user's own groups");
  const fromApi = pageFunction('populateGroupsSelect');
  // Each option goes in with its group's id, which unlisted tells groups apart by.
  assert.match(fromApi, /CalendarGroups\.unlisted\(groups, Array\.from\(editGroupSelect\.options, option => \(\{ value: option\.value, groupId: option\.dataset\.groupId \|\| '' \}\)\)\)/,
    'the other groups, told apart by id');
  assert.match(fromApi, /opt2\.dataset\.groupId = String\(group\.id\);/, 'the other groups');
  assert.match(fromApi, /everyGroup = groups;/, "kept for the course of a group the user isn't in");
});

test("Save reads the chosen option's group id and finds its course by it", () => {
  assert.match(pageFunction('readEventForm'), /groupId: document\.getElementById\("editGroupName"\)\.selectedOptions\[0\]\?\.dataset\.groupId \|\| ''/);
  assert.match(pageFunction('getGroupCourse'), /CalendarGroups\.course\(\{ id: form\.groupId, name: form\.groupName \}, userGroups, everyGroup\)/);
});

test("reopening an event picks its option by the event's saved course too", () => {
  const reopen = pageFunction('selectEventGroup');
  assert.match(reopen, /if \(picked >= 0\) select\.selectedIndex = picked;/, 'the box shows the picked option');
  assert.match(reopen,
    /const picked = CalendarGroups\.optionForEvent\(Array\.from\(select\.options, option => \(\{ value: option\.value, groupId: option\.dataset\.groupId \|\| '' \}\)\), \{ groupName: groupName \|\| '', period \}, userGroups, everyGroup\)/);
  assert.match(page, /selectEventGroup\(currentEvent\.extendedProps\.groupName, currentEvent\.extendedProps\.period\);/);
});

test("a call's link picks its group in the box, and the address drops it once read", () => {
  const modal = pageFunction('openAddEventModal');
  assert.match(modal, /const launchOption = pickLaunchGroup\(group, Array\.from\(groupSelect\.options, option => \(\{ value: option\.value, groupId: option\.dataset\.groupId \|\| '' \}\)\)\);/);
  assert.match(modal, /if \(launchOption >= 0\) groupSelect\.selectedIndex = launchOption;/);
  const launch = pageFunction('openAddEventFromDocLink');
  for (const param of ['doc', 'title', 'group', 'groupId']) assert.match(launch, new RegExp(`searchParams\\.delete\\('${param}'\\);`), param);
  assert.match(launch, /group: \{ groupName: launch\.groupName, groupId: launch\.groupId \}/);
});
