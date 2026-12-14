import test from 'node:test';
import assert from 'node:assert/strict';
import { newCell } from '../js/lesson-cells.js';
import { blankCell } from '../js/lesson-editor-model.js';
import { aiErrorMessage, cellRequest, MAX_REVIEW_LENGTH, reviewRequest, suggestionFrom } from '../js/lesson-ai.js';

const lesson = {
  rest: {},
  cells: [
    newCell('raw', '---\ntitle: "Variables"\nlesson_language: Python\n---'),
    newCell('markdown', '## 1. What is a Variable?\n\nA name for a value.'),
    blankCell('code', 'python'),
    blankCell('mcq', 'python', 'vars-mcq-1'),
    blankCell('reflection', 'python', 'vars-reflection-1'),
  ],
};

test('a cell request names the lesson, the section, the kind of cell and its rules', () => {
  const { prompt, text } = cellRequest(lesson, 2, 'use a name and an age');
  assert.match(prompt, /Python lesson notebook called "Variables"/);
  assert.match(prompt, /code runner in the section "1\. What is a Variable\?"/);
  assert.match(prompt, /CODE_RUNNER comment line/);
  assert.match(prompt, /never write the words File, Thread/);
  assert.match(text, /^Teacher's request: use a name and an age\n\nCurrent cell:\n# CODE_RUNNER:/);
});

test('a cell request needs a short request and a cell the AI can rewrite', () => {
  assert.match(cellRequest(lesson, 1, '  ').error, /Say what should change/);
  assert.match(cellRequest(lesson, 1, 'x'.repeat(501)).error, /under 500 characters/);
  assert.match(cellRequest(lesson, 0, 'shorter').error, /can't rewrite a front matter/);
});

test("the AI's cell is used when it is still the same kind of cell", () => {
  assert.deepEqual(suggestionFrom('```python\n# CODE_RUNNER: Print your age\nage = 15\nprint(age)\n```', lesson, 2),
    { source: '# CODE_RUNNER: Print your age\nage = 15\nprint(age)' });
  assert.deepEqual(suggestionFrom('## 1. Variables\n\nA box with a label.\n\n~~~python\nx = 1\n~~~', lesson, 1).source,
    '## 1. Variables\n\nA box with a label.\n\n~~~python\nx = 1\n~~~');
});

test("the AI's cell is refused when it would change what the cell is or break the build", () => {
  assert.match(suggestionFrom('age = 15\nprint(age)', lesson, 2).error, /turn this code runner into a code cell that is not a runner/);
  assert.match(suggestionFrom('%%js\n// CODE_RUNNER: Go\nconsole.log(1)', lesson, 2).error, /is JavaScript, not Python/);
  assert.match(suggestionFrom('<!-- MCQ_RUNNER: Check | id: vars-mcq-1 -->\n```json\n[{"q":"Q","choices":["A"],"answer":0}]\n```', lesson, 3).error, /MCQ would stop the build: Question 1 needs 2 to 4 choices/);
  assert.match(suggestionFrom('Why do we name values?', lesson, 4).error, /reflection runner into a text/);
  assert.match(suggestionFrom('   ', lesson, 1).error, /empty cell/);
});

test('a review request numbers every cell and cuts a long lesson', () => {
  const { prompt, text, cut } = reviewRequest(lesson);
  assert.match(prompt, /at most six bullet points/);
  assert.match(text, /^\[Cell 1: front matter\] title: Variables\n\n\[Cell 2: text cell\]\n## 1\./);
  assert.match(text, /\[Cell 3: code runner, Python\]/);
  assert.equal(cut, false);
  const long = { ...lesson, cells: [...lesson.cells, newCell('markdown', 'x'.repeat(MAX_REVIEW_LENGTH))] };
  const review = reviewRequest(long);
  assert.equal(review.cut, true);
  assert.match(review.text, /\[The rest of the lesson was cut to fit\.\]$/);
});

test('failed requests say what to do next', () => {
  assert.equal(aiErrorMessage(new Error('HTTP 401: {"message":"Token is missing"}')), 'Log in to use AI help, then try again.');
  assert.match(aiErrorMessage(new Error('HTTP 429: Rate limit exceeded')), /busy/);
  assert.match(aiErrorMessage(new TypeError('Failed to fetch')), /Could not reach/);
  assert.equal(aiErrorMessage(new Error('Gemini API key not configured')), 'The AI could not answer: Gemini API key not configured');
});
