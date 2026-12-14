// A lesson notebook as a list of cells the builder can edit, read and written without losing anything.
// Each cell is classified the way scripts/convert_notebooks.py will read it, so the editor can show
// "this becomes a reflection box" before the site builds. Pure: no DOM, no network.

/** The kinds of cell the converter turns into something on the page. */
export const CELL_KINDS = ['front-matter', 'markdown', 'reflection', 'mcq', 'code', 'ui', 'game', 'pseudocode', 'plain-code', 'raw'];

// The converter's marker patterns (scripts/convert_notebooks.py), matched case-insensitively per line.
const CODE_RUNNER = {
  javascript: /^\/\/\s*CODE_RUNNER:\s*(.+)$/i,
  python: /^#\s*CODE_RUNNER:\s*(.+)$/i,
  java: /^\/\/\s*CODE_RUNNER:\s*(.+)$/i,
  html: /^<!--\s*CODE_RUNNER:\s*(.+)\s*-->$/i,
};
const UI_RUNNER = /^<!--\s*UI_RUNNER:\s*(.+)\s*-->$/i;
const GAME_RUNNER = /^\/\/\s*GAME_RUNNER:\s*(.+)$/i;
const PSEUDOCODE_RUNNER = /^\/\/\s*PSEUDOCODE_RUNNER:\s*(.+)$/i;
const REFLECTION_RUNNER = /^<!--\s*REFLECTION_RUNNER:\s*(.+?)\s*-->$/i;
const MCQ_RUNNER = /^<!--\s*MCQ_RUNNER:\s*(.+?)\s*-->$/i;
const JAVA_LAST_LINE = /^\w+\.main\s*\(\s*null\s*\)\s*;?\s*$/;

/** Thrown when a file is not a notebook the builder can open. */
export class NotALessonNotebook extends Error {}

/** A notebook cell's source as one string, whether the file stored it as a string or a list of lines. */
export function sourceText(source) {
  return Array.isArray(source) ? source.join('') : String(source ?? '');
}

/** Splits text into the list-of-lines form Jupyter writes, each line keeping its newline. */
export function sourceLines(text) {
  return text === '' ? [] : text.match(/[^\n]*\n|[^\n]+$/g);
}

/** The text after a marker, without its `| option: value` part. */
function markerText(content) {
  return content.split('|')[0].trim();
}

function firstMatch(pattern, text) {
  for (const line of text.split('\n')) {
    const match = line.trim().match(pattern);
    if (match) return markerText(match[1]);
  }
  return null;
}

/** The language the converter gives a code cell: %%js, %%html, Java by its main call, else Python. */
export function codeLanguage(text) {
  const lines = text.split('\n');
  const first = (lines[0] ?? '').trim();
  if (first.startsWith('%%js')) return 'javascript';
  if (first.startsWith('%%html')) return 'html';
  const last = [...lines].reverse().find((line) => line.trim()) ?? '';
  return JAVA_LAST_LINE.test(last.trim()) ? 'java' : 'python';
}

/**
 * What a cell becomes on the page.
 * @param {{type: string, source: string}} cell
 * @param {number} index position in the notebook; only the first cell can be front matter
 * @returns {{kind: string, language?: string, label?: string}}
 */
export function classifyCell(cell, index) {
  const text = cell.source;
  if (cell.type === 'code') {
    const trimmed = text.trim();
    if (trimmed.startsWith('%%js')) {
      const game = firstMatch(GAME_RUNNER, text);
      if (game) return { kind: 'game', language: 'javascript', label: game };
    }
    const language = codeLanguage(text);
    const challenge = firstMatch(CODE_RUNNER[language], text);
    if (challenge) return { kind: 'code', language, label: challenge };
    if (trimmed.startsWith('%%html')) {
      const ui = firstMatch(UI_RUNNER, text);
      if (ui) return { kind: 'ui', language: 'html', label: ui };
    }
    return { kind: 'plain-code', language };
  }
  if (cell.type === 'raw') {
    if (index === 0 && text.startsWith('---')) return { kind: 'front-matter' };
    const ui = firstMatch(UI_RUNNER, text);
    return ui ? { kind: 'ui', language: 'html', label: ui } : { kind: 'raw' };
  }
  if (index === 0 && text.startsWith('---')) return { kind: 'front-matter' };
  const firstLine = text.trim().split('\n')[0].trim();
  const reflection = firstLine.match(REFLECTION_RUNNER);
  if (reflection) return { kind: 'reflection', label: markerText(reflection[1]) };
  const mcq = firstLine.match(MCQ_RUNNER);
  if (mcq) return { kind: 'mcq', label: markerText(mcq[1]) };
  const pseudocode = firstMatch(PSEUDOCODE_RUNNER, text);
  if (pseudocode) return { kind: 'pseudocode', label: pseudocode };
  return { kind: 'markdown' };
}

/**
 * Reads a notebook file. Every field the file has is kept, so writing it back changes nothing.
 * @param {string} text the .ipynb file's contents
 * @returns {{cells: Array<{type: string, source: string, rest: object}>, rest: object}}
 */
export function readNotebook(text) {
  let notebook;
  try {
    notebook = JSON.parse(text);
  } catch {
    throw new NotALessonNotebook('This file is not a notebook: it is not valid JSON.');
  }
  if (!notebook || !Array.isArray(notebook.cells)) {
    throw new NotALessonNotebook('This file is not a notebook: it has no cells.');
  }
  const { cells, ...rest } = notebook;
  return {
    rest,
    cells: cells.map((cell, index) => {
      if (!cell || typeof cell.cell_type !== 'string') {
        throw new NotALessonNotebook(`Cell ${index + 1} has no cell_type.`);
      }
      const { cell_type: type, source, ...cellRest } = cell;
      return { type, source: sourceText(source), rest: cellRest };
    }),
  };
}

/** A new cell of a Jupyter type, with the fields Jupyter expects. */
export function newCell(type, source = '') {
  const rest = type === 'code' ? { execution_count: null, metadata: {}, outputs: [] } : { metadata: {} };
  return { type, source, rest };
}

/** Writes the lesson back as an .ipynb file: one-space indent and a final newline, like Jupyter. */
export function writeNotebook(lesson) {
  const cells = lesson.cells.map((cell) => ({ cell_type: cell.type, ...cell.rest, source: sourceLines(cell.source) }));
  const rest = { metadata: {}, nbformat: 4, nbformat_minor: 4, ...lesson.rest };
  return `${JSON.stringify({ cells, ...rest }, null, 1)}\n`;
}
