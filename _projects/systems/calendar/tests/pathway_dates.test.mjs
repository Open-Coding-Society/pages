// The CS Pathway tab lists a student's game tasks by date.
process.env.TZ = 'America/Los_Angeles';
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

test('tasks are in date order, each with its own day', () => {
  const elements = { 'cs-pathway-task-list': {}, 'cs-pathway-empty': { classList: { add() {}, remove() {} } } };
  const allEvents = ['2026-10-01', '2026-09-05', '2026-09-20'].map((start) => ({ title: `Task due ${start}`, start, isCsPathway: true }));
  const render = new Function('document', 'allEvents', `
    const CalendarSafeHtml = { escape: String, clean: String };
    const getCsPathwayEvents = () => [...allEvents];
    ${source(/function formatDate\(dateInput\) \{/)}
    ${source(/function renderCsPathwayPanel\(\) \{/)}
    return renderCsPathwayPanel;
  `)({ getElementById: (id) => elements[id] }, allEvents);
  render();
  const shown = [...elements['cs-pathway-task-list'].innerHTML.matchAll(/task-date">([^<]*)<[\s\S]*?Task due ([\d-]+)/g)]
    .map(([, date, start]) => [start, date]);
  const day = (year, month, date) => new Date(year, month - 1, date).toLocaleDateString();
  assert.deepEqual(shown, [['2026-09-05', day(2026, 9, 5)], ['2026-09-20', day(2026, 9, 20)], ['2026-10-01', day(2026, 10, 1)]]);
});
