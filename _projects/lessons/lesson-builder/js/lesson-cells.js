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

// Markdown import. A .md lesson becomes cells the converter reads the same way:
// - front matter becomes the first (raw) cell;
// - each ## heading starts a new markdown cell, so the editor can show and move sections;
// - a fenced block whose code carries a runner marker becomes a code cell (%%js or %%html added);
// - REFLECTION_RUNNER and MCQ_RUNNER markers start their own cell, as the converter requires;
// - every other fence is kept in its markdown cell, with backticks changed to tildes, because a
//   backtick fence in a markdown cell shifts the converter's runners into the wrong section.
const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w+-]*)/;
const FENCE_LANGUAGES = { js: 'javascript', javascript: 'javascript', python: 'python', py: 'python', java: 'java', html: 'html' };
const NOTEBOOK_METADATA = {
  metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' }, language_info: { name: 'python' } },
  nbformat: 4,
  nbformat_minor: 4,
};

/** The code cell a fenced block becomes, or null when it is example code to keep in the text. */
function fencedRunner(language, code) {
  const kind = FENCE_LANGUAGES[language.toLowerCase()];
  if (!kind) return null;
  const source = kind === 'javascript' ? `%%js\n${code}` : kind === 'html' ? `%%html\n${code}` : code;
  const cell = newCell('code', source);
  return classifyCell(cell, 1).kind === 'plain-code' ? null : cell;
}

/** A fence that keeps its language but uses tildes, longer than any tilde run inside it. */
function tildeFence(indent, language, lines) {
  const longest = Math.max(2, ...lines.map((line) => (line.match(/^\s*(~+)/)?.[1].length ?? 0)));
  const fence = '~'.repeat(longest + 1);
  return [`${indent}${fence}${language}`, ...lines, `${indent}${fence}`];
}

/**
 * Reads a Markdown lesson into notebook cells.
 * @param {string} text the .md file's contents
 */
export function readMarkdown(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const cells = [];
  let markdown = [];
  const flush = () => {
    const source = markdown.join('\n').replace(/^\n+|\n+$/g, '');
    if (source) cells.push(newCell('markdown', source));
    markdown = [];
  };

  let start = 0;
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) {
      cells.push(newCell('raw', lines.slice(0, end + 1).join('\n')));
      start = end + 1;
    }
  }

  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();
    const fence = line.match(FENCE);
    if (fence) {
      const [, indent, marker, language] = fence;
      let close = index + 1;
      while (close < lines.length && !lines[close].trim().startsWith(marker)) close += 1;
      const body = lines.slice(index + 1, close);
      index = close;
      const runner = indent === '' ? fencedRunner(language, body.join('\n')) : null;
      if (runner) {
        flush();
        cells.push(runner);
      } else {
        markdown.push(...tildeFence(indent, language, body));
      }
      continue;
    }
    if (MCQ_RUNNER.test(trimmed)) {
      flush();
      // The questions' ```json fence stays as is: the converter reads exactly that.
      const mcq = [trimmed];
      let next = index + 1;
      while (next < lines.length && !lines[next].trim()) next += 1;
      if (/^```json\s*$/.test(lines[next]?.trim() ?? '')) {
        let close = next + 1;
        while (close < lines.length && lines[close].trim() !== '```') close += 1;
        mcq.push(...lines.slice(next, close + 1));
        index = close;
      }
      cells.push(newCell('markdown', mcq.join('\n')));
      continue;
    }
    if (REFLECTION_RUNNER.test(trimmed)) {
      flush();
      cells.push(newCell('markdown', trimmed));
      continue;
    }
    if (/^##\s/.test(line)) flush();
    markdown.push(line);
  }
  flush();
  return { rest: structuredClone(NOTEBOOK_METADATA), cells };
}

/**
 * Opens a lesson file by its name: a notebook, or a Markdown lesson.
 * @param {string} fileName
 * @param {string} text
 */
export function readLessonFile(fileName, text) {
  if (/\.ipynb$/i.test(fileName)) return readNotebook(text);
  if (/\.(md|markdown)$/i.test(fileName)) return readMarkdown(text);
  throw new NotALessonNotebook('Open a .ipynb notebook or a .md lesson.');
}

// Front matter and outline, for the editor's header and section list.

const FIELD_LINE = /^([A-Za-z_][\w-]*):(?:\s(.*))?$/;

function unquote(value) {
  const match = value.match(/^(["'])(.*)\1$/);
  return match ? match[2] : value;
}

/** The front matter's top-level `key: value` lines, as text. Nested values are left out. */
export function frontMatterFields(lesson) {
  const cell = lesson.cells[0];
  if (!cell || classifyCell(cell, 0).kind !== 'front-matter') return {};
  const fields = {};
  for (const line of cell.source.split('\n').slice(1)) {
    if (line.trim() === '---') break;
    const match = line.match(FIELD_LINE);
    if (match && match[2] !== undefined) fields[match[1]] = unquote(match[2].trim());
  }
  return fields;
}

/**
 * The lesson with one front matter field set, adding the front matter cell if there is none.
 * Returns a new lesson; the one passed in is not changed.
 */
export function setFrontMatterField(lesson, key, value) {
  if (!FIELD_LINE.test(`${key}:`)) throw new Error(`"${key}" is not a front matter key.`);
  const cells = [...lesson.cells];
  const hasFrontMatter = cells[0] && classifyCell(cells[0], 0).kind === 'front-matter';
  const front = hasFrontMatter ? cells[0] : newCell('raw', '---\n---');
  const lines = front.source.split('\n');
  const end = lines.indexOf('---', 1) > 0 ? lines.indexOf('---', 1) : lines.length;
  const at = lines.slice(1, end).findIndex((line) => line.match(FIELD_LINE)?.[1] === key);
  const line = `${key}: ${value}`;
  if (at >= 0) lines[at + 1] = line;
  else lines.splice(end, 0, line);
  const updated = { ...front, source: lines.join('\n') };
  if (hasFrontMatter) cells[0] = updated;
  else cells.unshift(updated);
  return { ...lesson, cells };
}

/** The lesson's ## and ### headings, with the cell each is in, skipping fenced code. */
export function sectionsOf(lesson) {
  const sections = [];
  lesson.cells.forEach((cell, index) => {
    if (cell.type !== 'markdown' || classifyCell(cell, index).kind !== 'markdown') return;
    let fence = null;
    for (const line of cell.source.split('\n')) {
      const marker = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
      if (marker && (!fence || marker.startsWith(fence))) {
        fence = fence ? null : marker;
        continue;
      }
      const heading = !fence && line.match(/^(#{2,3})\s+(.+?)\s*#*\s*$/);
      if (heading) sections.push({ level: heading[1].length, title: heading[2], cell: index });
    }
  });
  return sections;
}
