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
