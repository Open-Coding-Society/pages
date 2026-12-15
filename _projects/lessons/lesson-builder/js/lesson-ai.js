// What the lesson editor sends to Spring's POST /api/lesson-builder/ai, and what it shows for the answer.
// Pure: no DOM or network. Spring writes the prompt and picks the AI (the author's own keys, then OCS
// Intelligence, then the school's keys), and it coaches instead of answering: it points at lines and asks
// questions, and it always fixes syntax a line at a time. So the reply is a hint to read, never a cell to drop in.
import { classifyCell, frontMatterFields, sectionsOf } from './lesson-cells.js';
import { lessonLanguage } from './lesson-editor-model.js';

export const AI_PATH = '/api/lesson-builder/ai';
export const MAX_QUESTION = 500;
export const MAX_CELL = 6000;
/** Cells the AI can coach on. Front matter, raw and plain code cells have nothing to coach. */
export const AI_KINDS = new Set(['markdown', 'code', 'reflection', 'mcq', 'ui', 'game', 'pseudocode']);

function lessonInfo(lesson) {
  return { title: frontMatterFields(lesson).title ?? '', language: lessonLanguage(lesson) };
}

function cellInfo(lesson, index) {
  const info = classifyCell(lesson.cells[index], index);
  return { number: index + 1, kind: info.kind, language: info.language ?? '', text: lesson.cells[index].source };
}

/** The section heading a cell sits under, or '' before the first heading. */
export function sectionOf(lesson, index) {
  let title = '';
  for (const section of sectionsOf(lesson)) {
    if (section.cell > index) break;
    title = section.title;
  }
  return title;
}

/**
 * The body for a question about one cell, or {error} when it can't be sent.
 * @returns {{body?: object, error?: string}}
 */
export function cellRequest(lesson, index, question) {
  const asked = (question ?? '').trim();
  if (!asked) return { error: 'Say what you are stuck on first.' };
  if (asked.length > MAX_QUESTION) return { error: `Keep the question under ${MAX_QUESTION} characters.` };
  const cell = cellInfo(lesson, index);
  if (!AI_KINDS.has(cell.kind)) return { error: 'AI help works on text, runner, reflection and MCQ cells.' };
  if (cell.text.length > MAX_CELL) return { error: 'This cell is too long to send. Split it, or ask about part of it.' };
  return { body: { mode: 'cell', question: asked, lesson: lessonInfo(lesson), cell: { ...cell, section: sectionOf(lesson, index) } } };
}

/** The body for "Review my lesson": every cell, numbered. Spring cuts a long lesson. */
export function reviewRequest(lesson) {
  const cells = lesson.cells.map((_, index) => cellInfo(lesson, index)).filter((cell) => cell.kind !== 'raw' || cell.text.trim());
  return { mode: 'review', lesson: lessonInfo(lesson), cells };
}

/** What to tell the author when the request fails. `status` 0 means the backend couldn't be reached. */
export function aiErrorMessage(status, body) {
  if (status === 0) return "Couldn't reach the OCS backend. Check your connection and try again.";
  if (status === 401) return 'Log in to use AI help, then try again.';
  if (status === 403) return 'AI help only works from an OCS page. Reload this page and try again.';
  if (body && typeof body.error === 'string' && body.error) return body.error;
  if (status === 429) return 'That is a lot of hints this hour. Try again later.';
  return 'No AI could answer right now. Try again in a minute.';
}
