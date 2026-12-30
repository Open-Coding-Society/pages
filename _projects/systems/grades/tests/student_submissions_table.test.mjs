// The student Submission Page lists earlier submissions for the assignment that is chosen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const page = await readFile(new URL('../pages/stu-submissions.md', import.meta.url), 'utf8');
const script = page.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^\s*import .*$/m, '');

function element() {
  return {
    style: {}, children: [], textContent: '', innerText: '', value: '', listeners: {},
    classList: { add() {} },
    set innerHTML(html) { this.children = []; },
    appendChild(child) { this.children.push(child); },
    addEventListener(type, handler) { this.listeners[type] = handler; },
  };
}

// Loads the page for student 5; `respond` answers each request.
async function open(assignments, submissions, onSubmit = () => {}) {
  const elements = {};
  const ready = [];
  const document = {
    getElementById: (id) => (elements[id] ??= element()),
    createElement: element,
    addEventListener: (type, handler) => ready.push(handler),
  };
  const fetch = async (url, options) => {
    const answers = { '/api/person/get': { id: 5, name: 'Student' }, '/api/assignments/debug': assignments, '/api/submissions/getSubmissions/5': submissions };
    if (url.includes('/submit/')) onSubmit(url, JSON.parse(options.body));
    return { ok: true, json: async () => answers[url] ?? {} };
  };
  new Function('document', 'fetch', 'javaURI', 'fetchOptions', 'console', 'alert', script)(
    document, fetch, '', {}, { log() {}, error() {} }, () => {});
  for (const handler of ready) await handler();
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  return {
    elements, settle,
    async choose(index) {
      const select = elements['assignment-select'];
      Object.assign(select, { selectedIndex: index, value: assignments[index - 1].name });
      select.listeners.change.call(select);
      await settle();
    },
    rows: () => elements['submissions-tbody'].children.map((row) => row.children.map((cell) => cell.textContent)),
  };
}

test('the table shows the chosen assignment\'s submissions', async () => {
  const assignment = (id, name) => ({ id, name, description: '', dueDate: '2026-09-01' });
  const student = await open([assignment(41, 'Loops'), assignment(2, 'Arrays')], [
    { assignment: { id: 41 }, content: 'my loops' },
    { assignment: { id: 2 }, content: 'my arrays' },
  ]);
  assert.deepEqual(student.rows(), [], 'nothing before an assignment is chosen');
  await student.choose(1);
  assert.deepEqual(student.rows().map(([content]) => content), ['my loops']);
  await student.choose(2);
  assert.deepEqual(student.rows().map(([content]) => content), ['my arrays']);
});
