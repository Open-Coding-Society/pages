// A grade of 0 is a grade, for the student and in the Grader View.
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

test('the student sees a 0, and "Ungraded" only without a grade', async () => {
  const student = await open([{ id: 1, name: 'A', description: '', dueDate: '2026-09-01' }],
    [0, null, 0.9].map((grade) => ({ assignment: { id: 1 }, content: 'work', grade })));
  await student.choose(1);
  assert.deepEqual(student.rows().map(([, grade]) => grade), [0, 'Ungraded', 0.9]);
});

test('the Grader View shows a 0, and "Not graded" only without a grade', async () => {
  const grader = await readFile(new URL('../pages/assign-grades.md', import.meta.url), 'utf8');
  const [, cell] = grader.match(/<td class="p-3">\$\{escapeHtml\((submission\.grade [^)]*)\)\}/);
  const shown = new Function('submission', `return ${cell};`);
  assert.deepEqual([0, null, 0.9].map((grade) => shown({ grade })), [0, 'Not graded', 0.9]);
});
