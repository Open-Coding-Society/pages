// A group's button in the calendar toolbar shows that group's events, its course's events and breaks.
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

const event = (title, groupName, period) => ({ title, start: '2026-09-01', extendedProps: { type: 'event', groupName, period } });
const EVENTS = [
  event('ours', 'Team 1', ''),
  event('other team', 'Team 12', ''),
  event('csa', '', 'CSA'),
  event('personal', '', ''),
  { title: 'break', start: '2026-09-07', isBreak: true, extendedProps: { isBreak: true } },
];

function shownFor(group) {
  const filterEvents = new Function('userGroups', 'allEvents', `
    const filterMode = 'group';
    const activeToolbarGroupId = '1';
    const getCalendarEventFilterValues = () => ({ query: '', source: 'all', type: '', group: '', start: '', end: '' });
    const isCsPathwayEvent = () => false;
    const formatDate = (date) => date;
    ${source(/function filterEvents\(\) \{/)}
    return filterEvents;
  `)([group], EVENTS.map((each) => ({ ...each })));
  return filterEvents().map((each) => each.title).sort();
}

test('a group with no course shows only its own events', () => {
  assert.deepEqual(shownFor({ id: 1, name: 'Team 1', course: null }), ['break', 'ours']);
});

test('a group with a course also shows the course events', () => {
  assert.deepEqual(shownFor({ id: 1, name: 'Team 1', course: 'CSA' }), ['break', 'csa', 'ours']);
});
