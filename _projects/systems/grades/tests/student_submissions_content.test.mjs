// The student Submission Page sends what Spring's /api/submissions/submit accepts: an object
// whose type matches the assignment.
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

async function submit(assignmentType, text) {
  const sent = [];
  const student = await open([{ id: 1, name: 'A', description: '', dueDate: '2026-09-01', assignmentType }], [],
    (url, body) => sent.push(body.content));
  await student.choose(1);
  student.elements.submissionContent = { value: text };
  student.elements['submit-assignment'].listeners.click();
  await student.settle();
  return sent;
}

test('a link, code or issue assignment sends the address', async () => {
  for (const type of ['link', 'code', 'github_issue']) {
    assert.deepEqual(await submit(type, ' https://site.test/1 '), [{ type, url: 'https://site.test/1' }]);
  }
});

test('an assignment that takes a file is not sent as text', async () => {
  assert.deepEqual(await submit('file', 'my work'), []);
});

test('an earlier submission shows its address or file name', async () => {
  const student = await open([{ id: 1, name: 'A', description: '', dueDate: '2026-09-01' }], [
    { assignment: { id: 1 }, content: { type: 'link', url: 'https://site.test/1' } },
    { assignment: { id: 1 }, content: { type: 'file', filename: 'work.pdf' } },
  ]);
  await student.choose(1);
  assert.deepEqual(student.rows().map(([content]) => content), ['https://site.test/1', 'work.pdf']);
});
