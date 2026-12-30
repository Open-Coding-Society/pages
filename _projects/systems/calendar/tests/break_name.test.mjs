// Make Break saves the name as it was typed, not as the title field's HTML.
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

test('a break name with & is saved as typed', () => {
  const start = page.indexOf('document.getElementById("makeBreakButton").onclick = function () {');
  const handler = source(/document\.getElementById\("makeBreakButton"\)\.onclick = function \(\) \{/);
  assert.ok(start > 0);
  const elements = {
    makeBreakButton: {},
    editDate: { value: '2026-11-26' },
    editTitle: { textContent: ' Turkey & Pie Day ', innerHTML: ' Turkey &amp; Pie Day ' },
    editDescription: {},
  };
  const sent = [];
  new Function('document', 'fetch', `
    const javaURI = '', fetchOptions = {};
    const CalendarSafeHtml = { editorHtml: () => '' };
    const isBreakDay = () => false, formatDisplayDate = String, confirm = () => true, alert = () => {};
    ${handler};
  `)({ getElementById: (id) => elements[id] }, (url, options) => {
    sent.push(JSON.parse(options.body));
    return new Promise(() => {});
  });
  elements.makeBreakButton.onclick();
  assert.equal(sent[0].name, 'Turkey & Pie Day');
});
