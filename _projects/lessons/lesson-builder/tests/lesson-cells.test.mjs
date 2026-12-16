// Reading a notebook into cells, classifying them the way the converter will, and writing it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyCell, codeLanguage, NotALessonNotebook, newCell, readNotebook, sourceLines, writeNotebook } from '../js/lesson-cells.js';

const NOTEBOOKS = new URL('../notebooks/', import.meta.url);
const kindOf = (type, source, index = 1) => classifyCell({ type, source }, index);

test('code cells get the converter\'s language and runner', () => {
  assert.equal(codeLanguage('%%js\nlet a = 1;'), 'javascript');
  assert.equal(codeLanguage('%%html\n<p>hi</p>'), 'html');
  assert.equal(codeLanguage('public class Main {}\nMain.main(null);\n\n'), 'java');
  assert.equal(codeLanguage('print("hi")'), 'python');
  assert.deepEqual(kindOf('code', '%%js\n// CODE_RUNNER: Run it | autostart: true\nlet a;'),
    { kind: 'code', language: 'javascript', label: 'Run it' });
  assert.deepEqual(kindOf('code', '# code_runner: Try it\nprint(1)'), { kind: 'code', language: 'python', label: 'Try it' });
  assert.deepEqual(kindOf('code', '%%js\n// GAME_RUNNER: Win the level\n'), { kind: 'game', language: 'javascript', label: 'Win the level' });
  assert.deepEqual(kindOf('code', '%%html\n<!-- UI_RUNNER: A card -->\n<div></div>'), { kind: 'ui', language: 'html', label: 'A card' });
  assert.deepEqual(kindOf('code', 'print(1)'), { kind: 'plain-code', language: 'python' });
});

test('a JavaScript marker in a Python cell is not a runner, as in the converter', () => {
  assert.equal(kindOf('code', '// CODE_RUNNER: wrong comment\nprint(1)').kind, 'plain-code');
});

test('markdown markers count only on the first line, and front matter only in the first cell', () => {
  assert.deepEqual(kindOf('markdown', '<!-- REFLECTION_RUNNER: Why? | id: why -->'), { kind: 'reflection', label: 'Why?' });
  assert.deepEqual(kindOf('markdown', '<!-- MCQ_RUNNER: Check | id: c -->\n```json\n[]\n```'), { kind: 'mcq', label: 'Check' });
  assert.equal(kindOf('markdown', 'Intro\n<!-- REFLECTION_RUNNER: Why? -->').kind, 'markdown');
  assert.equal(kindOf('raw', '---\ntitle: A\n---', 0).kind, 'front-matter');
  assert.equal(kindOf('markdown', '---\ntitle: A\n---', 0).kind, 'front-matter');
  assert.equal(kindOf('raw', '---\ntitle: A\n---', 3).kind, 'raw');
});

test('every template reads into cells and writes back unchanged', () => {
  for (const name of ['2026-12-01-template-javascript-lesson.ipynb', '2026-12-01-template-frontend-lesson.ipynb',
    '2026-12-11-template-lesson-sections.ipynb']) {
    const text = readFileSync(new URL(name, NOTEBOOKS), 'utf8');
    assert.deepEqual(JSON.parse(writeNotebook(readNotebook(text))), JSON.parse(text), name);
  }
});

test('the sections starter classifies into the runners its page shows', () => {
  const lesson = readNotebook(readFileSync(new URL('2026-12-11-template-lesson-sections.ipynb', NOTEBOOKS), 'utf8'));
  const kinds = lesson.cells.map((cell, index) => classifyCell(cell, index).kind);
  assert.equal(kinds[0], 'front-matter');
  assert.equal(kinds.filter((kind) => kind === 'code').length, 3);
  assert.equal(kinds.filter((kind) => kind === 'reflection').length, 3);
  assert.equal(kinds.filter((kind) => kind === 'mcq').length, 1);
});

test('files that are not notebooks are refused with a reason', () => {
  assert.throws(() => readNotebook('# Just markdown'), NotALessonNotebook);
  assert.throws(() => readNotebook('{"cells": "no"}'), /no cells/);
  assert.throws(() => readNotebook('{"cells": [{"source": "x"}]}'), /Cell 1 has no cell_type/);
});

test('new cells and line splitting match what Jupyter writes', () => {
  assert.deepEqual(sourceLines('a\nb\n'), ['a\n', 'b\n']);
  assert.deepEqual(sourceLines('a\nb'), ['a\n', 'b']);
  assert.deepEqual(sourceLines(''), []);
  const notebook = JSON.parse(writeNotebook({ rest: {}, cells: [newCell('code', '%%js\nlet a;'), newCell('markdown', '## Hi')] }));
  assert.deepEqual(notebook.cells[0], { cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: ['%%js\n', 'let a;'] });
  assert.deepEqual(notebook.cells[1], { cell_type: 'markdown', metadata: {}, source: ['## Hi'] });
  assert.equal(notebook.nbformat, 4);
});

test('every lesson notebook in the repo opens and writes back unchanged', async () => {
  const { execFileSync } = await import('node:child_process');
  const root = new URL('../../../../', import.meta.url);
  const files = execFileSync('git', ['ls-files', '*.ipynb'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  assert.ok(files.length > 100, `found only ${files.length} notebooks`);
  for (const file of files) {
    const text = readFileSync(new URL(file, root), 'utf8');
    const original = JSON.parse(text);
    assert.deepEqual(JSON.parse(writeNotebook(readNotebook(text))), normalized(original), file);
  }
});

// Jupyter may store a source as one string; the builder always writes lines. Same text either way.
function normalized(notebook) {
  return { ...notebook, cells: notebook.cells.map((cell) => ({ ...cell, source: sourceLines(Array.isArray(cell.source) ? cell.source.join('') : cell.source) })) };
}

const MARKDOWN_FIXTURE = new URL('../../../../tests/fixtures/lesson-builder/imported-lesson.md', import.meta.url);
const IMPORTED_FIXTURE = new URL('../../../../tests/fixtures/lesson-builder/imported-lesson.ipynb', import.meta.url);

test('a Markdown lesson opens as cells: sections, runners and example code in place', async () => {
  const { readMarkdown } = await import('../js/lesson-cells.js');
  const lesson = readMarkdown(readFileSync(MARKDOWN_FIXTURE, 'utf8'));
  const kinds = lesson.cells.map((cell, index) => classifyCell(cell, index).kind);
  assert.deepEqual(kinds, ['front-matter', 'markdown', 'reflection', 'markdown', 'markdown', 'code', 'code', 'ui',
    'markdown', 'mcq', 'markdown', 'reflection']);
  const reference = lesson.cells[3].source;
  assert.match(reference, /^~~~js\nlet score = 0; \/\/ an example, not a runner\n~~~$/m, 'example code stays as tilde-fenced text');
  assert.ok(!lesson.cells.some((cell, index) => kinds[index] === 'markdown' && cell.source.includes('```')), 'no backtick fences in markdown cells');
  assert.equal(lesson.cells[5].source.split('\n')[0], '%%js');
  assert.equal(lesson.cells[7].source.split('\n')[0], '%%html');
  assert.match(lesson.cells[9].source, /^<!-- MCQ_RUNNER: Variables Check \| id: imported-mcq -->\n```json\n/);
});

test('the imported Markdown lesson is saved as the checked-in notebook fixture', async () => {
  const { readMarkdown } = await import('../js/lesson-cells.js');
  const written = writeNotebook(readMarkdown(readFileSync(MARKDOWN_FIXTURE, 'utf8')));
  if (process.env.UPDATE_FIXTURES) (await import('node:fs')).writeFileSync(IMPORTED_FIXTURE, written);
  assert.equal(written, readFileSync(IMPORTED_FIXTURE, 'utf8'), 'rerun with UPDATE_FIXTURES=1 after a deliberate change');
});

test('files open by their kind', async () => {
  const { readLessonFile } = await import('../js/lesson-cells.js');
  assert.equal(readLessonFile('lesson.MD', '## Hi').cells.length, 1);
  assert.equal(readLessonFile('lesson.ipynb', '{"cells": []}').cells.length, 0);
  assert.throws(() => readLessonFile('lesson.docx', ''), /Open a \.ipynb notebook or a \.md lesson/);
});

test('a fence with no end and tildes inside example code stay readable', async () => {
  const { readMarkdown } = await import('../js/lesson-cells.js');
  const tildes = readMarkdown('```bash\necho ~~~\n~~~ inside\n```').cells[0].source;
  assert.equal(tildes, '~~~~bash\necho ~~~\n~~~ inside\n~~~~');
  assert.equal(readMarkdown('```js\nlet a;').cells[0].source, '~~~js\nlet a;\n~~~');
});

test('front matter fields read and change one line at a time', async () => {
  const { frontMatterFields, setFrontMatterField } = await import('../js/lesson-cells.js');
  const lesson = { rest: {}, cells: [newCell('raw', "---\nlayout: post\ntitle: 'Loops'\ncourses:\n  csse: {week: 3}\n---"), newCell('markdown', '## A')] };
  assert.deepEqual(frontMatterFields(lesson), { layout: 'post', title: 'Loops' });
  const renamed = setFrontMatterField(lesson, 'title', 'While Loops');
  assert.equal(renamed.cells[0].source, '---\nlayout: post\ntitle: While Loops\ncourses:\n  csse: {week: 3}\n---');
  assert.equal(lesson.cells[0].source.includes("'Loops'"), true, 'the original lesson is unchanged');
  const added = setFrontMatterField(renamed, 'author', 'Ada');
  assert.equal(frontMatterFields(added).author, 'Ada');
  const fresh = setFrontMatterField({ rest: {}, cells: [newCell('markdown', '## A')] }, 'title', 'New');
  assert.equal(fresh.cells[0].source, '---\ntitle: New\n---');
  assert.equal(classifyCell(fresh.cells[0], 0).kind, 'front-matter');
  assert.throws(() => setFrontMatterField(lesson, 'bad key', 'x'), /not a front matter key/);
});

test('the outline lists ## and ### headings, not headings inside code or runner cells', async () => {
  const { sectionsOf } = await import('../js/lesson-cells.js');
  const lesson = { rest: {}, cells: [
    newCell('raw', '---\ntitle: A\n---'),
    newCell('markdown', '## 1. Plan\n\n### Tech Talk\n\n~~~python\n## not a heading\n~~~'),
    newCell('code', '## comment in Python'),
    newCell('markdown', '#### Level: too deep\n## 2. Hacks ##'),
  ] };
  assert.deepEqual(sectionsOf(lesson), [
    { level: 2, title: '1. Plan', cell: 1 },
    { level: 3, title: 'Tech Talk', cell: 1 },
    { level: 2, title: '2. Hacks', cell: 3 },
  ]);
});
