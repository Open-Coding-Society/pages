// What the lesson editor sends to Spring's lesson AI, and the messages it shows when that fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newCell } from '../js/lesson-cells.js';
import { blankCell } from '../js/lesson-editor-model.js';
import { aiErrorMessage, cellRequest, MAX_CELL, MAX_QUESTION, reviewRequest, sectionOf } from '../js/lesson-ai.js';

const lesson = () => ({
  rest: {},
  cells: [
    newCell('raw', '---\ntitle: Loops\npermalink: /csse/loops/\n---'),
    newCell('markdown', '## For loops\n\nA loop repeats.'),
    blankCell('code', 'python', 'loops-1'),
    newCell('markdown', '### Practice'),
    blankCell('mcq', 'python', 'loops-mcq'),
    newCell('code', 'print("not a runner")'),
  ],
});

test('a cell question names the lesson, the cell, its kind and its section', () => {
  const { body, error } = cellRequest(lesson(), 2, '  why does it fail?  ');
  assert.equal(error, undefined);
  assert.equal(body.mode, 'cell');
  assert.equal(body.question, 'why does it fail?');
  assert.deepEqual(body.lesson, { title: 'Loops', language: 'python' });
  assert.equal(body.cell.number, 3);
  assert.equal(body.cell.kind, 'code');
  assert.equal(body.cell.language, 'python');
  assert.equal(body.cell.section, 'For loops');
  assert.equal(body.cell.text, lesson().cells[2].source);
});

test('the section is the last heading at or before the cell', () => {
  assert.equal(sectionOf(lesson(), 0), '');
  assert.equal(sectionOf(lesson(), 1), 'For loops');
  assert.equal(sectionOf(lesson(), 4), 'Practice');
});

test('a question is refused before sending when it is empty, too long, or about a cell with nothing to coach', () => {
  assert.match(cellRequest(lesson(), 2, '   ').error, /stuck on/);
  assert.match(cellRequest(lesson(), 2, 'q'.repeat(MAX_QUESTION + 1)).error, /under 500/);
  assert.match(cellRequest(lesson(), 0, 'help').error, /AI help works on/);
  assert.match(cellRequest(lesson(), 5, 'help').error, /AI help works on/);
  const long = lesson();
  long.cells[1] = newCell('markdown', 'x'.repeat(MAX_CELL + 1));
  assert.match(cellRequest(long, 1, 'help').error, /too long/);
});

test('the review sends every cell, numbered as the editor numbers them', () => {
  const body = reviewRequest(lesson());
  assert.equal(body.mode, 'review');
  assert.deepEqual(body.cells.map((cell) => [cell.number, cell.kind]),
    [[1, 'front-matter'], [2, 'markdown'], [3, 'code'], [4, 'markdown'], [5, 'mcq'], [6, 'plain-code']]);
});

test('each failure says what to do next', () => {
  assert.match(aiErrorMessage(0), /reach the OCS backend/);
  assert.match(aiErrorMessage(401, { error: 'x' }), /Log in/);
  assert.match(aiErrorMessage(403), /Reload/);
  assert.equal(aiErrorMessage(503, { error: 'Spring says why.' }), 'Spring says why.');
  assert.match(aiErrorMessage(429, null), /this hour/);
  assert.match(aiErrorMessage(500, null), /Try again/);
});
