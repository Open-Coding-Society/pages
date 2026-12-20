// The Team Teach signup page lists the students signed up for each topic, by the names they
// chose for their accounts. The script is inline, so this reads the row builder out of the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const page = await readFile(new URL('../_projects/systems/class_manage/pages/2025-04-04-TeamTeachToolkit_Signup.md', import.meta.url), 'utf8');

function source(opening) {
  const match = page.match(opening);
  if (!match) return '';
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < page.length; i += 1) {
    if (page[i] === '{') depth += 1;
    if (page[i] === '}') depth -= 1;
    if (depth === 0) return page.slice(match.index, i + 1);
  }
  throw new Error(`signup page: ${opening} never closes`);
}

test('signed-up names and topic text are shown as text', async () => {
  const PAYLOAD = '<img src=x onerror=alert(1)>';
  const rows = [];
  const row = () => ({ innerHTML: '', querySelector: () => ({ addEventListener() {} }) });
  const document = {
    createElement: row,
    getElementById: () => ({ appendChild: (r) => rows.push(r) }),
  };
  const fetch = async () => ({ json: async () => [{ id: 7, name: PAYLOAD }] });
  const AsyncFunction = (async () => {}).constructor;
  const code = `${source(/function escapeHtml\(value\) \{/)}\n${source(/async function fetchAssignTopics\(topic\) \{/)}`;
  const topic = { id: 1, name: PAYLOAD, description: `"${PAYLOAD}`, dueDate: '2026-12-01' };
  await new AsyncFunction('document', 'fetch', 'javaURI', 'fetchOptions', 'userId', 'signUpForTopic', 'topic',
    `${code}\nawait fetchAssignTopics(topic);`)(document, fetch, 'https://spring.test', {}, 1, () => {}, topic);
  assert.equal(rows.length, 1);
  assert.ok(!rows[0].innerHTML.includes('<img'), rows[0].innerHTML);
  assert.ok(rows[0].innerHTML.includes('&lt;img src=x onerror=alert(1)&gt; (7)'));
});
