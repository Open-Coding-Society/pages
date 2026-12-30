// The Calendar and Issues tabs' group filters: their options carry a group's id.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const page = await readFile(new URL('../index.md', import.meta.url), 'utf8');

// The source of a function: `opening` matches its first line up to the body's `{`.
function source(opening) {
  const match = page.match(opening);
  assert.ok(match, `index.md has no ${opening}`);
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < page.length; i += 1) {
    if (page[i] === '{') depth += 1;
    if (page[i] === '}') depth -= 1;
    if (depth === 0) return page.slice(match.index, i + 1);
  }
  throw new Error(`index.md: ${opening} never closes`);
}

const sources = (names) => names.map((opening) => (page.match(opening) ? source(opening) : '')).join('\n');
// Group 7 is chosen in the filter.
const window = { groupNamesById: { 7: 'Team Rocket' }, allGroupsById: { 7: 'Period 1 - Team Rocket' } };

test('the calendar filter finds the chosen group\'s events and issues', () => {
  const events = [
    { title: 'rocket event', start: '2026-09-01', extendedProps: { type: 'event', groupName: 'Team Rocket' } },
    { title: 'other event', start: '2026-09-01', extendedProps: { type: 'event', groupName: 'Section 7' } },
    { title: 'rocket issue', start: '2026-09-01', extendedProps: { type: 'issue', isIssue: true, assignedGroups: ['7'] } },
  ];
  const filterEvents = new Function('window', 'allEvents', `
    const filterMode = 'all', activeToolbarGroupId = '', userGroups = [];
    const getCalendarEventFilterValues = () => ({ query: '', source: 'all', type: '', group: '7', start: '', end: '' });
    const isCsPathwayEvent = () => false;
    const formatDate = (date) => date;
    ${sources([/function groupNameFor\(value\) \{/, /function filterEvents\(\) \{/])}
    return filterEvents;
  `)(window, events);
  assert.deepEqual(filterEvents().map((event) => event.title).sort(), ['rocket event', 'rocket issue']);
});

test('the issues filter finds the issues assigned to the chosen group', () => {
  const issues = [
    { title: 'assigned', dueDate: '2026-09-01', assignedGroups: ['7'] },
    { title: 'someone else', dueDate: '2026-09-02', assignedGroups: ['70'] },
    { title: 'no group', dueDate: '2026-09-03', assignedGroups: [] },
  ];
  const getFilteredIssues = new Function('window', 'calendarIssues', `
    const ISSUE_PRIORITY_ORDER = {};
    const getIssueElements = () => ({ filterGroup: { value: '7' } });
    ${sources([/function normalizeTags\(tags\) \{/, /function groupNameFor\(value\) \{/, /function getFilteredIssues\(options = \{\}\) \{/])}
    return getFilteredIssues;
  `)(window, issues);
  assert.deepEqual(getFilteredIssues().map((issue) => issue.title), ['assigned']);
});
