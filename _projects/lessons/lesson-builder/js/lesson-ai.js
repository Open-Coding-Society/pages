// What the lesson editor asks the AI, and how it checks what comes back. Pure: the page passes in
// an askAi function that sends { prompt, text } to Flask's /api/gemini (which joins them as
// "prompt: text") and resolves to the reply's text.
import { classifyCell, sectionsOf, sourceText } from './lesson-cells.js';
import { lessonLanguage, mcqQuestions } from './lesson-editor-model.js';

export const MAX_REQUEST_LENGTH = 500;
export const MAX_REVIEW_LENGTH = 20000;

const LANGUAGE_NAMES = { javascript: 'JavaScript', python: 'Python', java: 'Java', html: 'HTML' };

const KIND_NAMES = {
  'front-matter': 'front matter',
  markdown: 'text cell',
  reflection: 'reflection runner',
  mcq: 'MCQ runner',
  code: 'code runner',
  ui: 'UI runner',
  game: 'game runner',
  pseudocode: 'pseudocode runner',
  'plain-code': 'code cell that is not a runner',
  raw: 'raw cell',
};

// The rules the site's notebook converter needs for each kind of cell, in words the AI can follow.
const CELL_RULES = {
  markdown: [
    'Return Markdown only.',
    'Use ## and ### headings, never a single #.',
    'Fence any code with ~~~, never with backticks.',
  ],
  code: [
    'Keep the first lines exactly as they are: the %% line if there is one, and the CODE_RUNNER comment line in the same comment style. You may change the words after "CODE_RUNNER:", which are the challenge students see.',
    'Return only code that runs, with short comments. Students are beginners.',
    'In Java, never write the words File, Thread, sleep, socket or reflection, not even in comments.',
  ],
  reflection: [
    'Keep the first line in the form <!-- REFLECTION_RUNNER: question | id: the-same-id -->, with the same id.',
    'Ask one question students can answer in two or three sentences.',
  ],
  mcq: [
    'Keep the first line in the form <!-- MCQ_RUNNER: title | id: the-same-id -->, with the same id.',
    'After it put a ```json fence holding an array of questions. Each question has "q", "choices" (2 to 4 strings), "answer" (the index of the right choice, starting at 0) and "why".',
  ],
};

/** The lesson rules every request follows (from the OCS lesson guidelines). */
const LESSON_RULES = 'OCS lessons get students doing something within five minutes, use short popcorn hacks, and teach three ideas well rather than ten.';

function lessonTitle(lesson) {
  const front = lesson.cells.find((cell, index) => classifyCell(cell, index).kind === 'front-matter');
  const match = front && sourceText(front.source).match(/^title:\s*(.+)$/m);
  return match ? match[1].trim().replace(/^["']|["']$/g, '') : 'Untitled lesson';
}

function sectionOf(lesson, index) {
  const before = sectionsOf(lesson).filter((section) => section.cell <= index && section.level === 2);
  return before.length ? before[before.length - 1].title : '';
}

/** Whether the editor can ask the AI to rewrite this kind of cell. */
export function canRewrite(kind) {
  return Boolean(CELL_RULES[kind]);
}

/**
 * The request for a new version of one cell.
 * @returns {{prompt: string, text: string}|{error: string}}
 */
export function cellRequest(lesson, index, request) {
  const wanted = String(request ?? '').trim();
  if (!wanted) return { error: 'Say what should change first, such as "make it shorter" or "add a popcorn hack".' };
  if (wanted.length > MAX_REQUEST_LENGTH) return { error: `Keep the request under ${MAX_REQUEST_LENGTH} characters.` };
  const cell = lesson.cells[index];
  const info = classifyCell(cell, index);
  if (!canRewrite(info.kind)) return { error: `The AI can't rewrite a ${KIND_NAMES[info.kind]}. Edit it yourself.` };
  const language = LANGUAGE_NAMES[info.language ?? lessonLanguage(lesson)] ?? 'JavaScript';
  const section = sectionOf(lesson, index);
  const prompt = [
    `You are helping a teacher write one cell of a ${language} lesson notebook called "${lessonTitle(lesson)}".`,
    LESSON_RULES,
    `The cell is a ${KIND_NAMES[info.kind]}${section ? ` in the section "${section}"` : ''}.`,
    ...CELL_RULES[info.kind],
    'Do what the teacher asks and keep everything else the same.',
    'Reply with only the new cell, with no explanation before or after it and no fence around the whole reply.',
  ].join(' ');
  const text = `Teacher's request: ${wanted}\n\nCurrent cell:\n${sourceText(cell.source)}`;
  return { prompt, text };
}

// Models often wrap a whole reply in one fence even when asked not to.
function unwrapFence(reply, original) {
  const lines = reply.split('\n');
  const opens = /^(```|~~~)[\w-]*\s*$/.test(lines[0] ?? '');
  const closes = /^(```|~~~)\s*$/.test(lines[lines.length - 1] ?? '');
  if (!opens || !closes || lines.length < 3 || /^(```|~~~)/.test(original.trimStart())) return reply;
  return lines.slice(1, -1).join('\n');
}

/**
 * Checks the AI's version of a cell: it must still be the same kind of cell (and the same
 * language), and an MCQ must still build.
 * @returns {{source: string}|{error: string}}
 */
export function suggestionFrom(reply, lesson, index) {
  const cell = lesson.cells[index];
  const original = sourceText(cell.source);
  const source = unwrapFence(String(reply ?? '').replace(/\r\n/g, '\n').trim(), original).trim();
  if (!source) return { error: 'The AI sent back an empty cell. Ask again.' };
  const before = classifyCell(cell, index);
  const after = classifyCell({ ...cell, source }, index);
  if (after.kind !== before.kind) {
    return { error: `The AI's version would turn this ${KIND_NAMES[before.kind]} into a ${KIND_NAMES[after.kind]}. Ask again, or edit it yourself.` };
  }
  if (before.language && after.language !== before.language) {
    return { error: `The AI's version is ${LANGUAGE_NAMES[after.language] ?? after.language}, not ${LANGUAGE_NAMES[before.language]}. Ask again.` };
  }
  if (after.kind === 'mcq') {
    const { error } = mcqQuestions(source);
    if (error) return { error: `The AI's MCQ would stop the build: ${error}` };
  }
  return { source };
}

/**
 * The request for a review of the whole lesson: each cell, numbered as the editor numbers them.
 * @returns {{prompt: string, text: string, cut: boolean}}
 */
export function reviewRequest(lesson) {
  const parts = lesson.cells.map((cell, index) => {
    const info = classifyCell(cell, index);
    if (info.kind === 'front-matter') return `[Cell ${index + 1}: front matter] title: ${lessonTitle(lesson)}`;
    const language = info.language ? `, ${LANGUAGE_NAMES[info.language] ?? info.language}` : '';
    return `[Cell ${index + 1}: ${KIND_NAMES[info.kind]}${language}]\n${sourceText(cell.source)}`;
  });
  let text = parts.join('\n\n');
  const cut = text.length > MAX_REVIEW_LENGTH;
  if (cut) text = `${text.slice(0, MAX_REVIEW_LENGTH)}\n\n[The rest of the lesson was cut to fit.]`;
  const prompt = [
    'You are reviewing a lesson notebook a student teacher wrote for an Open Coding Society computer science class.',
    LESSON_RULES,
    'Lessons use ## headings, never a single #. Runners are cells students run or answer on the page.',
    'Reply in Markdown with at most six bullet points, most important first.',
    'Each bullet names the cell number and one concrete change. Do not rewrite the lesson.',
  ].join(' ');
  return { prompt, text, cut };
}

/** A message for a failed AI request that tells the author what to do. */
export function aiErrorMessage(error) {
  const text = String(error?.message ?? error ?? '');
  if (/\b(401|403)\b|Login required|Authentication/i.test(text)) return 'Log in to use AI help, then try again.';
  if (/\b429\b|rate limit/i.test(text)) return 'The AI is busy right now. Wait a minute and try again.';
  if (/\b503\b/.test(text)) return 'The AI is not available right now. Try again later.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(text)) return 'Could not reach the backend for AI help. Check your connection and try again.';
  return `The AI could not answer: ${text || 'unknown error'}`;
}
