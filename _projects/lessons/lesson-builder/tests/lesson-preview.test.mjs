// The editor's preview of each cell, on the Messages system's fake DOM (no jsdom in this repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, settle } from '../../../systems/messages/tests/fake-dom.mjs';
import { newCell } from '../js/lesson-cells.js';
import { blankCell } from '../js/lesson-editor-model.js';
import { drawKind, drawPreview } from '../js/lesson-preview.js';

installFakeDom();
const lessonOf = (...cells) => ({ rest: {}, cells: [newCell('raw', '---\ntitle: T\n---'), ...cells] });
const preview = (cell, runCode = async () => {}) => {
  const target = document.createElement('div');
  const info = drawPreview(target, lessonOf(cell), 1, runCode);
  return { target, info };
};

test('text from an opened file is drawn as words, never as HTML', () => {
  const { target } = preview(newCell('markdown', 'Hi <img src=x onerror="alert(1)"> **bold** [bad](javascript:void) [ok](/lesson-builder/)\n\n<script>alert(1)</script>'));
  assert.equal(target.querySelectorAll('img').length, 0);
  assert.equal(target.querySelectorAll('script').length, 0);
  assert.equal(target.querySelector('strong').textContent, 'bold');
  const links = target.querySelectorAll('a');
  assert.deepEqual(links.map((link) => link.href), ['/lesson-builder/']);
  assert.match(target.textContent, /Hi\s+bold bad ok/);
});

test('a code runner runs its cleaned code in its language, one click at a time', async () => {
  const jobs = [];
  let finish;
  const { target, info } = preview(blankCell('code', 'python'), (job) => {
    jobs.push(job);
    return new Promise((resolve) => { finish = resolve; });
  });
  assert.equal(info.kind, 'code');
  const run = target.querySelector('button');
  assert.equal(run.textContent, 'Run Python');
  run.click();
  assert.equal(jobs[0].language, 'python');
  assert.equal(jobs[0].code, 'print("Hello")');
  assert.equal(run.disabled, true);
  finish();
  await settle();
  assert.equal(run.disabled, false);
});

test('a runner that fails to run says why in its output', async () => {
  const { target } = preview(blankCell('code', 'javascript'), async () => { throw new Error('backend is down'); });
  target.querySelector('button').click();
  await settle();
  assert.equal(target.querySelector('.output-content').textContent, 'Could not run: backend is down');
});

test('reflection, MCQ and plain code previews show what students will meet', () => {
  assert.match(preview(blankCell('reflection', 'javascript', 'r-1')).target.textContent, /ReflectionYour question/);
  const mcq = preview(blankCell('mcq', 'javascript', 'm-1')).target;
  assert.equal(mcq.querySelectorAll('li').length, 2);
  assert.match(mcq.textContent, /The right answer Answer/);
  const broken = preview(newCell('markdown', '<!-- MCQ_RUNNER: Check -->\n```json\n[{"q":"Q","choices":["A"],"answer":0}]\n```')).target;
  assert.match(broken.textContent, /^Fix Question 1 needs 2 to 4 choices/);
  const plain = preview(newCell('code', 'print(1)')).target;
  assert.equal(plain.querySelector('button').dataset.cellAction, 'make-runner');
});

test('each cell is labeled with what it becomes', () => {
  const label = document.createElement('p');
  drawKind(label, { kind: 'code', language: 'java' });
  assert.equal(label.textContent, 'Code runner Java');
  assert.equal(label.querySelector('b').className, 'ocs__status-pill ocs__status-pill--good');
  drawKind(label, { kind: 'plain-code', language: 'python' });
  assert.equal(label.querySelector('b').className, 'ocs__status-pill ocs__status-pill--warn');
});

test('the front matter cell shows its main fields as a list table', () => {
  const target = document.createElement('div');
  drawPreview(target, { rest: {}, cells: [newCell('raw', '---\ntitle: Loops\npermalink: /csse/loops/\ncourses:\n  csse: {week: 3}\n---')] }, 0, async () => {});
  assert.equal(target.querySelector('table').className, 'ocs__table ocs__table--list');
  assert.deepEqual(target.querySelectorAll('th').map((cell) => cell.textContent), ['title', 'permalink']);
});

test('runner output uses the lesson page runner markup, so long lines wrap inside its box', () => {
  // The fake DOM reads one compound selector at a time, so the nesting is checked step by step.
  const code = preview(blankCell('code', 'javascript')).target;
  const codeOutput = code.querySelector('.code-runner-container').querySelector('.output-container').querySelector('.output-content');
  assert.equal(codeOutput.getAttribute('aria-live'), 'polite');
  assert.equal(code.querySelectorAll('pre').length, 0);
  const html = preview(blankCell('code', 'html')).target;
  assert.ok(html.querySelector('.code-runner-container.ui-runner-container').querySelector('.output-container').querySelector('.ui-output'));
});
