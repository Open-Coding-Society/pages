// Draws what students will see for one cell, next to its text in the editor. Everything is built
// with text nodes and ocs__ grammar, never innerHTML, so a file from anyone is safe to open. Code
// runs only when the author clicks Run, through the runCode function the page passes in.
import { classifyCell, frontMatterFields } from './lesson-cells.js';
import { inlineSpans, markdownBlocks } from './lesson-markdown.js';
import { mcqQuestions, runnableCode } from './lesson-editor-model.js';

/** A short name for what a cell becomes, shown as the cell's label. */
export const KIND_LABELS = {
  'front-matter': 'Front matter',
  markdown: 'Text',
  reflection: 'Reflection runner',
  mcq: 'MCQ runner',
  code: 'Code runner',
  ui: 'UI runner',
  game: 'Game runner',
  pseudocode: 'Pseudocode runner',
  'plain-code': 'Code, not a runner',
  raw: 'Raw cell',
};

const LANGUAGE_LABELS = { javascript: 'JavaScript', python: 'Python', java: 'Java', html: 'HTML' };

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function appendSpans(parent, text) {
  for (const span of inlineSpans(text)) {
    if (span.type === 'text') parent.append(span.text);
    else if (span.type === 'link') {
      const link = element('a', '', span.text);
      link.href = span.href;
      if (/^https?:/i.test(span.href)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      parent.append(link);
    } else parent.append(element({ strong: 'strong', em: 'em', code: 'code' }[span.type], '', span.text));
  }
  return parent;
}

/** Text cells: headings, paragraphs, lists, tables, quotes and code, from lesson-markdown.js. */
function drawMarkdown(target, source) {
  const blocks = markdownBlocks(source);
  if (!blocks.length) target.append(element('p', 'ocs__text', 'Empty text cell.'));
  for (const block of blocks) {
    if (block.type === 'heading') {
      // OCS lessons start at h2; the page title is the only h1.
      target.append(appendSpans(element(`h${Math.min(6, Math.max(2, block.level))}`), block.text));
    } else if (block.type === 'paragraph') {
      target.append(appendSpans(element('p'), block.text));
    } else if (block.type === 'list') {
      const list = element(block.ordered ? 'ol' : 'ul');
      block.items.forEach((item) => list.append(appendSpans(element('li'), item)));
      target.append(list);
    } else if (block.type === 'quote') {
      target.append(appendSpans(element('blockquote'), block.text));
    } else if (block.type === 'code') {
      const pre = element('pre');
      pre.append(element('code', '', block.text));
      target.append(pre);
    } else if (block.type === 'table') {
      const wrap = element('div', 'ocs__table-wrap');
      const table = element('table', 'ocs__table');
      const head = element('thead');
      const headRow = element('tr');
      block.head.forEach((cell) => headRow.append(appendSpans(element('th'), cell)));
      head.append(headRow);
      const body = element('tbody');
      block.rows.forEach((row) => {
        const tr = element('tr');
        row.forEach((cell) => tr.append(appendSpans(element('td'), cell)));
        body.append(tr);
      });
      table.append(head, body);
      wrap.append(table);
      target.append(wrap);
    } else if (block.type === 'liquid') {
      const note = element('p', 'ocs__text', 'Site code, drawn on the built page: ');
      note.append(element('code', '', block.text));
      target.append(note);
    }
  }
}

function drawReflection(target, label) {
  const box = element('div', 'ocs__callout ocs__stack');
  box.append(element('strong', '', 'Reflection'), element('p', '', label));
  const answer = element('textarea', 'ocs__input');
  answer.rows = 3;
  answer.placeholder = 'Students write their answer here.';
  answer.setAttribute('aria-label', 'Where students answer');
  box.append(answer);
  target.append(box);
}

function drawMcq(target, source, label) {
  const { questions, error } = mcqQuestions(source);
  if (error) {
    const problem = element('p', 'ocs__callout');
    problem.append(element('b', 'ocs__status-pill ocs__status-pill--bad', 'Fix'), ` ${error}`);
    target.append(problem);
    return;
  }
  target.append(element('strong', '', label));
  questions.forEach((question, number) => {
    const item = element('div', 'ocs__stack');
    item.append(appendSpans(element('p'), `${number + 1}. ${question.q}`));
    if (question.code) {
      const pre = element('pre');
      pre.append(element('code', '', question.code));
      item.append(pre);
    }
    const choices = element('ol');
    choices.type = 'A';
    question.choices.forEach((choice, index) => {
      const row = appendSpans(element('li'), String(choice));
      if (index === question.answer) row.append(' ', element('b', 'ocs__status-pill ocs__status-pill--good', 'Answer'));
      choices.append(row);
    });
    item.append(choices);
    if (question.why) item.append(appendSpans(element('p', 'ocs__text'), `Why: ${question.why}`));
    target.append(item);
  });
}

function drawRunner(target, { label, language, code }, runCode, note) {
  const challenge = element('p');
  challenge.append(element('strong', '', 'Challenge: '), label);
  const run = element('button', 'ocs__btn small pill accent fill', `Run ${LANGUAGE_LABELS[language] ?? ''}`.trim());
  run.type = 'button';
  const controls = element('div', 'ocs__links');
  controls.append(run);
  // The same output markup as the runner includes (_projects/systems/runners/includes/code.html and html.html), so
  // output wraps, scrolls and looks the way it will on the lesson page. Long lines wrap inside the
  // box instead of widening the cell.
  const box = element('div', language === 'html' ? 'code-runner-container ui-runner-container' : 'code-runner-container');
  const outputArea = element('div', 'output-container');
  const output = element('div', language === 'html' ? 'ui-output' : 'output-content');
  output.setAttribute('aria-live', 'polite');
  output.textContent = 'Click Run to see the output.';
  outputArea.append(output);
  box.append(outputArea);
  const time = element('small', 'ocs__text');
  run.addEventListener('click', async () => {
    run.disabled = true;
    try {
      await runCode({ language, code, outputElement: output, timeElement: time });
    } catch (error) {
      output.textContent = `Could not run: ${error.message}`;
    } finally {
      run.disabled = false;
    }
  });
  target.append(challenge, controls, box, time);
  if (note) target.append(element('p', 'ocs__text', note));
}

function uiCode(source) {
  return source.split('\n').filter((line, index) => !(index === 0 && line.trim().startsWith('%%'))
    && !/^<!--\s*UI_RUNNER:.*-->$/i.test(line.trim())).join('\n');
}

function drawFrontMatter(target, lesson) {
  const fields = frontMatterFields(lesson);
  const keys = ['title', 'description', 'author', 'permalink', 'layout'].filter((key) => fields[key]);
  if (!keys.length) {
    target.append(element('p', 'ocs__text', 'No title yet: set it under Details.'));
    return;
  }
  const wrap = element('div', 'ocs__table-wrap');
  const table = element('table', 'ocs__table ocs__table--list');
  const body = element('tbody');
  keys.forEach((key) => {
    const row = element('tr');
    row.append(element('th', '', key), element('td', '', fields[key]));
    body.append(row);
  });
  table.append(body);
  wrap.append(table);
  target.append(wrap);
}

/**
 * Fills a cell's preview area.
 * @param {HTMLElement} target emptied first
 * @param {object} lesson the whole lesson, for front matter
 * @param {number} index the cell's position
 * @param {(job: object) => Promise<void>} runCode runs a runner's code into an output element
 * @returns {{kind: string, language?: string, label?: string}} the cell's classification
 */
export function drawPreview(target, lesson, index, runCode) {
  const cell = lesson.cells[index];
  const info = classifyCell(cell, index);
  target.replaceChildren();
  if (info.kind === 'markdown') drawMarkdown(target, cell.source);
  else if (info.kind === 'front-matter') drawFrontMatter(target, lesson);
  else if (info.kind === 'reflection') drawReflection(target, info.label);
  else if (info.kind === 'mcq') drawMcq(target, cell.source, info.label);
  else if (info.kind === 'code') drawRunner(target, { ...info, code: runnableCode(cell.source) }, runCode);
  else if (info.kind === 'ui') {
    drawRunner(target, { ...info, code: uiCode(cell.source) }, runCode, 'A UI runner draws itself when the page loads; Run shows it here.');
  } else if (info.kind === 'plain-code') {
    target.append(element('p', 'ocs__text', 'Students see this code but cannot run it. Make it a runner to let them run and change it.'));
    const make = element('button', 'ocs__btn small pill', 'Make it a runner');
    make.type = 'button';
    make.dataset.cellAction = 'make-runner';
    const row = element('div', 'ocs__links');
    row.append(make);
    target.append(row);
  } else if (info.kind === 'game' || info.kind === 'pseudocode') {
    target.append(element('p', 'ocs__text', `${KIND_LABELS[info.kind]}: "${info.label}". It plays on the built page.`));
  } else {
    target.append(element('p', 'ocs__text', 'A raw cell goes onto the page as it is.'));
  }
  return info;
}

/** The label above a cell: what it becomes, as a status pill, and its language. */
export function drawKind(target, info) {
  target.replaceChildren();
  const tone = info.kind === 'markdown' || info.kind === 'front-matter' || info.kind === 'raw' ? 'neutral'
    : info.kind === 'plain-code' ? 'warn' : 'good';
  target.append(element('b', `ocs__status-pill ocs__status-pill--${tone}`, KIND_LABELS[info.kind]));
  if (info.language && LANGUAGE_LABELS[info.language]) target.append(` ${LANGUAGE_LABELS[info.language]}`);
}
