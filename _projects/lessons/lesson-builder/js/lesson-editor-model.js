// What the notebook editor does to a lesson, as pure functions over the cells from lesson-cells.js.
// Each change returns a new lesson, so the page can keep an undo copy and redraw from one value.
import { classifyCell, codeLanguage, frontMatterFields, newCell } from './lesson-cells.js';
import { slugify } from './lesson-spec.js';

/** The languages a new code runner can be written in, with the cell's first line for each. */
export const RUNNER_LANGUAGES = {
  javascript: { label: 'JavaScript', magic: '%%js\n', comment: '//' },
  python: { label: 'Python', magic: '', comment: '#' },
  java: { label: 'Java', magic: '', comment: '//' },
  html: { label: 'HTML', magic: '%%html\n', comment: null },
};

/** The kinds of cell the editor can add. */
export const NEW_CELL_KINDS = ['markdown', 'code', 'reflection', 'mcq'];

const MCQ_MAX_CHOICES = 4;

/**
 * A new cell that already works: a runner the converter reads, with text to replace.
 * @param {'markdown'|'code'|'reflection'|'mcq'} kind
 * @param {string} language for code cells, a key of RUNNER_LANGUAGES
 * @param {string} id a runner id, unique in the lesson
 */
export function blankCell(kind, language = 'javascript', id = 'runner') {
  if (kind === 'markdown') return newCell('markdown', '## New section\n\nWrite here.');
  if (kind === 'reflection') return newCell('markdown', `<!-- REFLECTION_RUNNER: Your question | id: ${id} -->`);
  if (kind === 'mcq') {
    const questions = [{ q: 'Your question', choices: ['The right answer', 'A wrong answer'], answer: 0, why: 'Why it is right' }];
    return newCell('markdown', `<!-- MCQ_RUNNER: Check | id: ${id} -->\n\`\`\`json\n${JSON.stringify(questions, null, 2)}\n\`\`\``);
  }
  if (kind === 'code') return newCell('code', starterRunner(language));
  throw new Error(`Unknown cell kind "${kind}".`);
}

function starterRunner(language) {
  if (language === 'python') return '# CODE_RUNNER: Run it, then change one thing\nprint("Hello")';
  if (language === 'java') {
    return '// CODE_RUNNER: Run it, then change one thing\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello");\n    }\n}\nMain.main(null);';
  }
  if (language === 'html') return '%%html\n<!-- CODE_RUNNER: Run it, then change one thing -->\n<p class="ocs__callout">Hello</p>';
  return '%%js\n// CODE_RUNNER: Run it, then change one thing\nconsole.log("Hello");';
}

/** A runner id for a new cell: the lesson's slug and the first number not taken yet. */
export function nextRunnerId(lesson, kind) {
  const base = `${slugify(frontMatterFields(lesson).title || 'lesson') || 'lesson'}-${kind}`;
  const taken = lesson.cells.map((cell) => cell.source).join('\n');
  let number = 1;
  while (taken.includes(`id: ${base}-${number}`)) number += 1;
  return `${base}-${number}`;
}

function withCells(lesson, cells) {
  return { ...lesson, cells };
}

/** The lesson with a cell put at an index. */
export function insertCell(lesson, index, cell) {
  const cells = [...lesson.cells];
  cells.splice(Math.max(0, Math.min(index, cells.length)), 0, cell);
  return withCells(lesson, cells);
}

/** The lesson without the cell at an index. */
export function removeCell(lesson, index) {
  return withCells(lesson, lesson.cells.filter((_, at) => at !== index));
}

/** The lesson with a cell moved up (-1) or down (+1). Front matter stays first. */
export function moveCell(lesson, index, step) {
  const target = index + step;
  const frontMatter = classifyCell(lesson.cells[0] ?? newCell('markdown'), 0).kind === 'front-matter';
  const first = frontMatter ? 1 : 0;
  if (index < first || target < first || target >= lesson.cells.length) return lesson;
  const cells = [...lesson.cells];
  [cells[index], cells[target]] = [cells[target], cells[index]];
  return withCells(lesson, cells);
}

/** The lesson with one cell's text replaced. */
export function updateCellSource(lesson, index, source) {
  return withCells(lesson, lesson.cells.map((cell, at) => (at === index ? { ...cell, source } : cell)));
}

/**
 * The code a runner starts with on the page: the cell without its %% line, its marker, and Java's
 * closing main call, the same as the converter's CodeRunner.clean_code.
 */
export function runnableCode(source) {
  const language = codeLanguage(source);
  const lines = source.split('\n');
  const marker = { javascript: /^\/\/\s*CODE_RUNNER:/i, java: /^\/\/\s*CODE_RUNNER:/i, python: /^#\s*CODE_RUNNER:/i, html: /^<!--\s*CODE_RUNNER:.*-->$/i }[language];
  let last = -1;
  if (language === 'java') last = lines.findLastIndex((line) => line.trim());
  const kept = lines.filter((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('%%')) return false;
    if (marker.test(trimmed)) return false;
    if (language === 'html' && line.trimStart().startsWith('<!-- NOTEBOOK_ONLY -->')) return false;
    if (index === last && /^\w+\.main\s*\(\s*null\s*\)\s*;?\s*$/.test(trimmed)) return false;
    return true;
  });
  return kept.join('\n').replace(/\s+$/, '').replace(/^\n+/, '');
}

/** A plain code cell turned into a runner, by adding the marker line its language needs. */
export function makeRunner(source, challenge = 'Run it, then change one thing') {
  const language = codeLanguage(source);
  if (language === 'html') {
    const [first, ...rest] = source.split('\n');
    return [first, `<!-- CODE_RUNNER: ${challenge} -->`, ...rest].join('\n');
  }
  const comment = RUNNER_LANGUAGES[language].comment;
  if (language === 'javascript') {
    const [first, ...rest] = source.split('\n');
    return [first, `${comment} CODE_RUNNER: ${challenge}`, ...rest].join('\n');
  }
  return `${comment} CODE_RUNNER: ${challenge}\n${source}`;
}

/**
 * An MCQ cell's questions, or the reason the converter would stop the build, in its words.
 * @returns {{questions: Array<object>, error: string|null}}
 */
export function mcqQuestions(source) {
  const [, ...rest] = source.trim().split('\n');
  const fenced = rest.join('\n').trim().match(/^```json\s*\n([\s\S]*?)\n```/);
  if (!fenced) return { questions: [], error: 'Put the questions in a ```json fence right under the MCQ_RUNNER line.' };
  let questions;
  try {
    questions = JSON.parse(fenced[1]);
  } catch (error) {
    return { questions: [], error: `The questions are not valid JSON: ${error.message}` };
  }
  if (!Array.isArray(questions) || !questions.length) return { questions: [], error: 'The MCQ needs a JSON array of questions.' };
  for (const [index, item] of questions.entries()) {
    const number = index + 1;
    const choices = item && Array.isArray(item.choices) ? item.choices : null;
    if (!choices || choices.length < 2 || choices.length > MCQ_MAX_CHOICES) {
      return { questions: [], error: `Question ${number} needs 2 to ${MCQ_MAX_CHOICES} choices.` };
    }
    if (typeof item.q !== 'string' || !item.q.trim()) return { questions: [], error: `Question ${number} needs its "q" text.` };
    if (!Number.isInteger(item.answer) || item.answer < 0 || item.answer >= choices.length) {
      return { questions: [], error: `Question ${number} needs "answer", the index of the right choice.` };
    }
  }
  return { questions, error: null };
}

/** The language most of the lesson's code runners use, for new code cells. */
export function lessonLanguage(lesson) {
  const counts = {};
  lesson.cells.forEach((cell, index) => {
    const { kind, language } = classifyCell(cell, index);
    if (kind === 'code') counts[language] = (counts[language] ?? 0) + 1;
  });
  const [top] = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return top ? top[0] : 'javascript';
}

/** The notebook's file name: the date and the last part of its permalink (or its title). */
export function lessonFileName(lesson, date = new Date()) {
  const fields = frontMatterFields(lesson);
  const fromPermalink = (fields.permalink || '').split('/').filter(Boolean).pop();
  const slug = slugify(fromPermalink || fields.title || '') || 'lesson';
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
  return `${day}-${slug}.ipynb`;
}
