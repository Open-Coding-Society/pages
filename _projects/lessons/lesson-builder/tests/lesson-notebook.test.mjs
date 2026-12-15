// The notebook the Lesson Builder writes: runner markers, front matter, grading headings, reopening.
// The sample's notebook is also checked in as a fixture, which tests/test_lesson_builder_notebook.py
// runs through the real converter. Rewrite it after a deliberate change with:
//   UPDATE_FIXTURES=1 node --test _projects/lessons/lesson-builder/tests/lesson-notebook.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildNotebook, serializeNotebook, readSpecFromNotebook, NotLessonBuilderNotebook, frontMatter,
  notebookFileName, notebookFolder, outline, runnerCell,
} from '../js/lesson-notebook.js';
import { normalizeSpec } from '../js/lesson-spec.js';
import { SAMPLE_SPEC } from '../js/lesson-sample.js';

const FIXTURE = fileURLToPath(new URL('../../../../tests/fixtures/lesson-builder/anatomy-of-a-class.ipynb', import.meta.url));
const source = (cell) => cell.source.join('');

test('the sample lesson builds to the checked-in fixture', () => {
  const written = serializeNotebook(buildNotebook(SAMPLE_SPEC));
  if (process.env.UPDATE_FIXTURES) writeFileSync(FIXTURE, written);
  assert.equal(written, readFileSync(FIXTURE, 'utf8'));
});

test('each language gets the first lines its runner is found by', () => {
  assert.match(source(runnerCell('javascript', 'Run it', 'console.log(1);')), /^%%js\n\/\/ CODE_RUNNER: Run it\n/);
  assert.match(source(runnerCell('python', 'Run it', 'print(1)')), /^# CODE_RUNNER: Run it\n/);
  const java = source(runnerCell('java', 'Run it', 'public class Main { public static void main(String[] a) {} }'));
  assert.match(java, /^\/\/ CODE_RUNNER: Run it\n/);
  assert.match(java, /\nMain\.main\(null\);$/, 'the converter knows a Java cell by this last line');
});

test('a Java cell that already ends with Main.main(null) is not given a second one', () => {
  const java = source(runnerCell('java', 'Run it', 'public class Main {}\nMain.main(null);\n'));
  assert.equal(java.match(/Main\.main/g).length, 1);
});

test('a challenge written over several lines stays on the marker line', () => {
  assert.match(source(runnerCell('python', 'Run it,\n  then change it', 'x = 1')), /^# CODE_RUNNER: Run it, then change it\nx = 1$/);
});

test('only weighted hacks are numbered, and the grading plan lists just those', () => {
  const notebook = buildNotebook({ ...SAMPLE_SPEC, weights: { popcorn: 0, mcq: 30, homework: 50, reflection: 20 } });
  const headings = outline(notebook).map((item) => item.text);
  assert.ok(headings.includes('Practice: Popcorn Hacks'));
  assert.ok(headings.includes('Hack #1 (Weight: 30%): MCQ Check'));
  assert.ok(headings.includes('Hack #2 (Weight: 50%): Homework Hack'));
  assert.ok(headings.includes('Hack #3 (Weight: 20%): Reflection'));
  const plan = notebook.cells.map(source).find((text) => text.includes('### Grading Plan'));
  assert.doesNotMatch(plan, /Popcorn/);
});

test('blank MCQ choices are dropped and the answer still points at the right one', () => {
  const spec = { ...SAMPLE_SPEC, mcq: [{ q: 'Pick B', code: '', choices: ['A', '', 'B', ''], answer: 2, why: '' }] };
  const cell = buildNotebook(spec).cells.map(source).find((text) => text.startsWith('<!-- MCQ_RUNNER:'));
  const questions = JSON.parse(/```json\n([\s\S]*)\n```/.exec(cell)[1]);
  assert.deepEqual(questions, [{ q: 'Pick B', choices: ['A', 'B'], answer: 1 }]);
});

test('a draft stays out of the course timeline; a ready lesson joins its week', () => {
  const draft = frontMatter(normalizeSpec({ ...SAMPLE_SPEC, status: 'draft', week: 3 }));
  assert.match(draft, /\nlesson_status: draft\nplanned_week: 3\n/);
  assert.doesNotMatch(draft, /courses:/);
  const ready = frontMatter(normalizeSpec({ ...SAMPLE_SPEC, status: 'ready', week: 3 }));
  assert.match(ready, /\ncourses: \{ csa: \{week: 3\} \}\n/);
  assert.doesNotMatch(ready, /lesson_status/);
});

test('assignment creators are written only for an assignment', () => {
  const spec = { ...SAMPLE_SPEC, creators: 'Akshaj-G, MathMemer' };
  assert.doesNotMatch(frontMatter(normalizeSpec(spec)), /assignment_creator_uids/);
  assert.match(frontMatter(normalizeSpec({ ...spec, assignment: true })), /\nassignment: true\n[\s\S]*assignment_creator_uids: \[Akshaj-G, MathMemer\]\n/);
});

test('reference rows escape | so the table keeps its columns', () => {
  const spec = { ...SAMPLE_SPEC, reference: [{ term: 'or', meaning: 'either side', example: 'a || b' }] };
  const cell = buildNotebook(spec).cells.map(source).find((text) => text.includes('Reference Guide'));
  assert.match(cell, /\| or \| either side \| `a \\\|\\\| b` \|/);
});

test('optional parts are left out, and the parts after them renumber', () => {
  const spec = { ...SAMPLE_SPEC, hook: '', reference: [], apply: '' };
  const parts = outline(buildNotebook(spec)).filter((item) => item.level === 2).map((item) => item.text);
  assert.deepEqual(parts, ['1. Lesson Plan', '2. Code Examples (In-Class)', '3. Hacks & Practice Tasks',
    '4. Lesson Revisions', '5. Feedback Evidence', '6. LxD Cycle Process', '7. References']);
});

test('the outline puts each runner under the heading it follows', () => {
  const items = outline(buildNotebook(SAMPLE_SPEC));
  assert.deepEqual(items.find((item) => item.text.startsWith('A. ')).runners, ['Reflection', 'Code']);
  assert.deepEqual(items.find((item) => item.text.startsWith('Hack #2')).runners, ['MCQ']);
});

test('a notebook the builder wrote reopens as the same lesson', () => {
  const text = serializeNotebook(buildNotebook(SAMPLE_SPEC));
  assert.deepEqual(readSpecFromNotebook(text), normalizeSpec(SAMPLE_SPEC));
});

test('other notebooks and other files are refused with a reason', () => {
  assert.throws(() => readSpecFromNotebook('not json'), NotLessonBuilderNotebook);
  assert.throws(() => readSpecFromNotebook(JSON.stringify({ cells: [], metadata: {} })), /not made by the Lesson Builder/);
});

test('the file name and folder follow the lesson\'s title and language', () => {
  assert.equal(notebookFileName(SAMPLE_SPEC, '2026-12-09'), '2026-12-09-anatomy-of-a-class-predict-first.ipynb');
  assert.equal(notebookFolder({ language: 'python' }), '_projects/lessons/python/notebooks/');
});
