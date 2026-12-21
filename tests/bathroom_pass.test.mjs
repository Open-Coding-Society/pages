// The bathroom pass and queue pages show names that other people typed: anyone can add any
// name to a teacher's queue, and people search returns names users chose for themselves.
// The scripts are inline, so this reads the functions out of the pages and runs them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const PAYLOAD = "<img src=x onerror=alert(1)>');alert(2);('";

async function functionsFrom(path, names) {
  const page = await readFile(new URL(path, import.meta.url), 'utf8');
  const source = (name) => {
    const match = page.match(new RegExp(`(async )?function ${name}\\([^)]*\\) \\{`));
    assert.ok(match, `${path} has no ${name}`);
    let depth = 0;
    for (let i = match.index + match[0].length - 1; i < page.length; i += 1) {
      if (page[i] === '{') depth += 1;
      if (page[i] === '}') depth -= 1;
      if (depth === 0) return page.slice(match.index, i + 1);
    }
    throw new Error(`${path}: ${name} never closes`);
  };
  const present = names.filter((name) => page.match(new RegExp(`function ${name}\\(`)));
  return present.map(source).join('\n');
}

function element() {
  return {
    innerHTML: '', textContent: '', value: '', dataset: {},
    classList: { add() {}, remove() {} },
    querySelector: () => element(),
    querySelectorAll() { return []; },
    addEventListener() {},
  };
}

for (const path of ['../navigation/toolkit/bathroom_pass.md', '../navigation/toolkit/bathroom_queue.md']) {
  test(`${path.split('/').pop()} shows queued names as text`, async () => {
    const code = await functionsFrom(path, ['escapeHtml', 'updateQueueUI', 'returnFromBathroom']);
    const elements = {};
    const document = { getElementById: (id) => (elements[id] ??= element()) };
    new Function('document', `${code}\nupdateQueueUI({ away: 1, maxOccupancy: 2, peopleQueue: ${JSON.stringify(PAYLOAD)} });`)(document);
    const html = elements.queueList.innerHTML;
    assert.ok(!html.includes('<img'), html);
    assert.ok(!html.includes('onclick'), 'no inline handler is built from a name');
  });
}

test('people search results show names as text', async () => {
  const code = await functionsFrom('../navigation/toolkit/bathroom_pass.md', ['escapeHtml', 'searchPeople', 'selectPerson']);
  const elements = { emergencyName: { ...element(), value: 'al' } };
  const document = { getElementById: (id) => (elements[id] ??= element()) };
  const fetch = async () => ({ ok: true, json: async () => [{ name: PAYLOAD, uid: 'u1' }] });
  const AsyncFunction = (async () => {}).constructor;
  await new AsyncFunction('document', 'fetch', 'javaURI', 'fetchOptions', `${code}\nawait searchPeople();`)(
    document, fetch, 'https://spring.test', {});
  const html = elements.emergencySuggestions.innerHTML;
  assert.ok(html.includes('&lt;img'), html);
  assert.ok(!html.includes('<img'), html);
  assert.ok(!html.includes('onclick'), 'no inline handler is built from a name');
});
