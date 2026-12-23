// The notebook editor's changes to a lesson: adding, moving and editing cells, and reading runners.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyCell, newCell } from '../js/lesson-cells.js';
import {
  blankCell, insertCell, lessonFileName, lessonLanguage, makeRunner, mcqQuestions, moveCell, nextRunnerId,
  NEW_CELL_KINDS, removeCell, runnableCode, RUNNER_LANGUAGES, updateCellSource,
} from '../js/lesson-editor-model.js';

const lesson = (...cells) => ({ rest: {}, cells });
const front = () => newCell('raw', '---\ntitle: Loops and Lists\npermalink: /csse/loops/\n---');

test('every new cell is already the runner it says it is', () => {
  const expected = { markdown: 'markdown', code: 'code', reflection: 'reflection', mcq: 'mcq' };
  for (const kind of NEW_CELL_KINDS) {
    assert.equal(classifyCell(blankCell(kind, 'javascript', 'x-1'), 1).kind, expected[kind], kind);
  }
  for (const language of Object.keys(RUNNER_LANGUAGES)) {
    assert.deepEqual(classifyCell(blankCell('code', language), 1).language === language, true, language);
  }
  assert.equal(mcqQuestions(blankCell('mcq').source).error, null);
  assert.throws(() => blankCell('video'), /Unknown cell kind/);
});

test('new runner ids are named for the lesson and never repeat', () => {
  let current = lesson(front());
  assert.equal(nextRunnerId(current, 'reflection'), 'loops-and-lists-reflection-1');
  current = insertCell(current, 1, blankCell('reflection', 'javascript', nextRunnerId(current, 'reflection')));
  assert.equal(nextRunnerId(current, 'reflection'), 'loops-and-lists-reflection-2');
  assert.equal(nextRunnerId(lesson(), 'mcq'), 'lesson-mcq-1');
});

test('cells insert, move and go away without changing the lesson passed in', () => {
  const start = lesson(front(), newCell('markdown', 'A'), newCell('markdown', 'B'));
  const added = insertCell(start, 2, newCell('markdown', 'New'));
  assert.deepEqual(added.cells.map((cell) => cell.source.slice(0, 3)), ['---', 'A', 'New', 'B']);
  assert.equal(start.cells.length, 3);
  assert.deepEqual(moveCell(start, 2, -1).cells.map((cell) => cell.source.slice(0, 3)), ['---', 'B', 'A']);
  assert.equal(moveCell(start, 1, -1), start, 'nothing moves above the front matter');
  assert.equal(moveCell(start, 0, 1), start, 'the front matter stays first');
  assert.equal(moveCell(start, 2, 1), start);
  assert.deepEqual(removeCell(start, 1).cells.map((cell) => cell.source.slice(0, 3)), ['---', 'B']);
  assert.equal(updateCellSource(start, 1, 'Changed').cells[1].source, 'Changed');
});

test('the code a runner starts with matches the converter\'s clean_code', () => {
  assert.equal(runnableCode('%%js\n// CODE_RUNNER: Run it\nlet a = 1;\nconsole.log(a);\n\n'), 'let a = 1;\nconsole.log(a);');
  assert.equal(runnableCode('# CODE_RUNNER: Try\nprint(1)'), 'print(1)');
  assert.equal(runnableCode('// CODE_RUNNER: Go\npublic class Main {}\nMain.main(null);\n'), 'public class Main {}');
  assert.equal(runnableCode('%%html\n<!-- CODE_RUNNER: Look -->\n<!-- NOTEBOOK_ONLY --> x\n<p>Hi</p>'), '<p>Hi</p>');
});

test('plain code becomes a runner with the marker its language needs', () => {
  for (const source of ['%%js\nlet a;', 'print(1)', 'public class Main {}\nMain.main(null);', '%%html\n<p>Hi</p>']) {
    const runner = makeRunner(source, 'Try it');
    assert.deepEqual(classifyCell(newCell('code', runner), 1).label, 'Try it', source);
    assert.equal(runnableCode(runner), runnableCode(source), source);
  }
});

test('MCQ questions are read, and a broken MCQ says why in the converter\'s terms', () => {
  const marker = '<!-- MCQ_RUNNER: Check -->\n';
  const ok = mcqQuestions(`${marker}\`\`\`json\n[{"q":"Q","choices":["A","B"],"answer":1}]\n\`\`\``);
  assert.deepEqual(ok, { questions: [{ q: 'Q', choices: ['A', 'B'], answer: 1 }], error: null });
  assert.match(mcqQuestions(marker).error, /```json fence/);
  assert.match(mcqQuestions(`${marker}\`\`\`json\n[{]\n\`\`\``).error, /not valid JSON/);
  assert.match(mcqQuestions(`${marker}\`\`\`json\n[]\n\`\`\``).error, /array of questions/);
  assert.match(mcqQuestions(`${marker}\`\`\`json\n[{"q":"Q","choices":["A"],"answer":0}]\n\`\`\``).error, /Question 1 needs 2 to 4 choices/);
  assert.match(mcqQuestions(`${marker}\`\`\`json\n[{"q":"","choices":["A","B"],"answer":0}]\n\`\`\``).error, /"q" text/);
  assert.match(mcqQuestions(`${marker}\`\`\`json\n[{"q":"Q","choices":["A","B"],"answer":2}]\n\`\`\``).error, /"answer"/);
});

test('new code cells use the lesson\'s language, and the file is named for its permalink', () => {
  assert.equal(lessonLanguage(lesson(front())), 'javascript');
  assert.equal(lessonLanguage(lesson(front(), blankCell('code', 'python'), blankCell('code', 'python'), blankCell('code', 'java'))), 'python');
  const date = new Date(2026, 11, 14);
  assert.equal(lessonFileName(lesson(front()), date), '2026-12-14-loops.ipynb');
  assert.equal(lessonFileName(lesson(newCell('raw', '---\ntitle: Café Lists\n---')), date), '2026-12-14-cafe-lists.ipynb');
  assert.equal(lessonFileName(lesson(), date), '2026-12-14-lesson.ipynb');
});
