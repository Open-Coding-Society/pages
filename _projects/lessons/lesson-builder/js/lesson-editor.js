// Binds the notebook editor page (pages/edit.html) to the lesson model. One value, `lesson`, holds
// the notebook; every change goes through lesson-editor-model.js and then redraws. Typing in a cell
// redraws only that cell's preview and label, so the text box keeps its focus and cursor.
import { classifyCell, frontMatterFields, readLessonFile, readNotebook, sectionsOf, setFrontMatterField, writeNotebook } from './lesson-cells.js';
import {
  blankCell, insertCell, lessonFileName, lessonLanguage, makeRunner, moveCell, nextRunnerId, removeCell, updateCellSource,
} from './lesson-editor-model.js';
import { AI_KINDS, aiErrorMessage, cellRequest, reviewRequest } from './lesson-ai.js';
import { drawKind, drawMarkdown, drawPreview, KIND_LABELS } from './lesson-preview.js';

const DRAFT_KEY = 'ocs-lesson-editor-draft';
const SAVE_DELAY_MS = 400;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Rows for a text box: its lines, counting a long line as the rows it wraps to, from 3 to 24. */
function rowsFor(text) {
  const rows = text.split('\n').reduce((total, line) => total + Math.max(1, Math.ceil(line.length / 56)), 0);
  return Math.min(24, Math.max(3, rows + 1));
}

/**
 * Starts the editor.
 * @param {HTMLElement} root the page's #lessonEditor
 * @param {{storage: Storage|null, runCode: Function, askAi?: Function, starterUrl: string, fetchText?: Function}} options
 *   askAi(body) resolves to {status, data}; status 0 means the backend couldn't be reached.
 */
export function startLessonEditor(root, { storage, runCode, askAi, starterUrl, fetchText = defaultFetchText }) {
  const cellsHost = root.querySelector('[data-cells]');
  const cellTemplate = document.querySelector('template[data-template="cell"]');
  const message = root.querySelector('[data-message]');
  const languageSelect = root.querySelector('[data-language]');
  let lesson = loadDraft(storage);
  let saveTimer = null;
  // Bumped on every full redraw, so a hint that comes back after cells were added, moved or deleted
  // is dropped instead of landing under the wrong cell.
  let drawCount = 0;

  function say(text) {
    message.textContent = text;
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!storage) return;
      try {
        if (lesson) storage.setItem(DRAFT_KEY, JSON.stringify({ notebook: writeNotebook(lesson) }));
        else storage.removeItem(DRAFT_KEY);
      } catch {
        say('This browser could not keep your draft. Download the notebook to keep your work.');
      }
    }, SAVE_DELAY_MS);
  }

  /** Replaces the lesson and redraws everything: after opening, adding, moving or deleting cells. */
  function setLesson(next, { focus } = {}) {
    lesson = next;
    drawAll();
    save();
    if (focus !== undefined) cellsHost.querySelectorAll('[data-source]')[focus]?.focus();
  }

  function drawCell(card, index) {
    const info = drawPreview(card.querySelector('[data-preview]'), lesson, index, runCode);
    drawKind(card.querySelector('[data-kind]'), info);
    card.querySelector('[data-source-label]').textContent = `Cell ${index + 1} text`;
    // Front matter stays the first cell, so it can't move and nothing moves above it.
    const firstMovable = classifyCell(lesson.cells[0], 0).kind === 'front-matter' ? 1 : 0;
    card.querySelector('[data-cell-action="up"]').disabled = index <= firstMovable;
    card.querySelector('[data-cell-action="down"]').disabled = index < firstMovable || index === lesson.cells.length - 1;
    card.dataset.kind = info.kind;
    card.querySelector('[data-ai]').hidden = !askAi || !AI_KINDS.has(info.kind);
    return info;
  }

  function drawAll() {
    drawCount += 1;
    root.querySelector('[data-empty]').hidden = Boolean(lesson);
    root.querySelector('[data-download-ready]').hidden = !lesson;
    root.querySelector('[data-file-line]').hidden = !lesson;
    cellsHost.replaceChildren();
    if (!lesson) {
      drawSidebar();
      return;
    }
    lesson.cells.forEach((cell, index) => {
      const card = cellTemplate.content.firstElementChild.cloneNode(true);
      card.id = `le-cell-${index}`;
      card.dataset.index = String(index);
      const source = card.querySelector('[data-source]');
      source.id = `le-source-${index}`;
      card.querySelector('[data-source-label]').htmlFor = source.id;
      source.value = cell.source;
      const question = card.querySelector('[data-ai-question]');
      question.id = `le-ai-${index}`;
      card.querySelector('[data-ai-label]').htmlFor = question.id;
      source.rows = rowsFor(cell.source);
      card.querySelector('[data-add]').setAttribute('aria-label', `Add a cell after cell ${index + 1}`);
      cellsHost.append(card);
      drawCell(card, index);
    });
    drawSidebar();
  }

  function drawSidebar() {
    const fields = lesson ? frontMatterFields(lesson) : {};
    root.querySelectorAll('[data-front]').forEach((input) => {
      if (document.activeElement !== input) input.value = fields[input.dataset.front] ?? '';
      input.disabled = !lesson;
    });
    root.querySelector('[data-file-name]').textContent = lesson ? lessonFileName(lesson) : '';
    root.querySelector('[data-action="review"]').disabled = !lesson || !askAi;
    drawSummary();
    drawOutline();
  }

  function drawSummary() {
    const summary = root.querySelector('[data-summary]');
    if (!lesson) {
      summary.textContent = '';
      return;
    }
    const counts = {};
    [...cellsHost.children].forEach((card) => { counts[card.dataset.kind] = (counts[card.dataset.kind] ?? 0) + 1; });
    const runners = ['code', 'reflection', 'mcq', 'ui', 'game', 'pseudocode']
      .filter((kind) => counts[kind])
      .map((kind) => `${counts[kind]} ${KIND_LABELS[kind].replace(/^[A-Z][a-z]/, (word) => word.toLowerCase())}${counts[kind] === 1 ? '' : 's'}`);
    summary.textContent = `${lesson.cells.length} cells${runners.length ? `: ${runners.join(', ')}` : ''}.`;
  }

  function drawOutline() {
    const outline = root.querySelector('[data-outline]');
    outline.replaceChildren();
    if (!lesson) return;
    const sections = sectionsOf(lesson);
    if (!sections.length) {
      outline.append(element('p', 'ocs__text', 'Add ## headings to see the sections here.'));
      return;
    }
    const tree = element('div', 'ocs__tree');
    let branch = tree;
    for (const section of sections) {
      const row = element('div', 'ocs__tree-item');
      const link = element('a', '', section.title);
      link.href = `#le-cell-${section.cell}`;
      row.append(link);
      if (section.level === 2) {
        tree.append(row);
        branch = element('div', 'ocs__tree');
        tree.append(branch);
      } else {
        branch.append(row);
      }
    }
    outline.append(tree);
  }

  /** Draws a hint as Markdown with the preview's text-only renderer, so a reply can't add HTML. */
  function showHint(target, hint) {
    target.replaceChildren();
    drawMarkdown(target, hint);
  }

  async function askAboutCell(card) {
    const index = Number(card.dataset.index);
    const status = card.querySelector('[data-ai-status]');
    const request = cellRequest(lesson, index, card.querySelector('[data-ai-question]').value);
    if (request.error) {
      status.textContent = request.error;
      return;
    }
    const button = card.querySelector('[data-cell-action="ask"]');
    const asked = drawCount;
    button.disabled = true;
    status.textContent = 'Asking the AI...';
    const { status: code, data } = await askAi(request.body);
    if (asked !== drawCount) return;
    button.disabled = false;
    if (code === 200 && typeof data?.hint === 'string') {
      status.textContent = 'Read the hint, then make the change yourself.';
      showHint(card.querySelector('[data-ai-hint]'), data.hint);
    } else {
      status.textContent = aiErrorMessage(code, data);
    }
  }

  async function reviewLesson(button) {
    const status = root.querySelector('[data-review-status]');
    const target = root.querySelector('[data-review]');
    button.disabled = true;
    status.textContent = 'Reading your lesson...';
    const { status: code, data } = await askAi(reviewRequest(lesson));
    button.disabled = !lesson;
    if (code === 200 && typeof data?.hint === 'string') {
      status.textContent = 'Cell numbers match the editor.';
      showHint(target, data.hint);
    } else {
      status.textContent = aiErrorMessage(code, data);
    }
  }

  async function openFile(file) {
    try {
      const next = readLessonFile(file.name, await file.text());
      setLesson(next);
      languageSelect.value = lessonLanguage(next);
      say(`Opened ${file.name}.${/\.md/i.test(file.name) ? ' Fenced code with a CODE_RUNNER line became a code runner; other code stays as example code.' : ''}`);
    } catch (error) {
      say(`Could not open ${file.name}: ${error.message}`);
    }
  }

  async function openStarter() {
    if (lesson && !window.confirm('Replace the lesson you have open with the sections starter? Download it first to keep it.')) return;
    say('Loading the sections starter...');
    try {
      const next = readNotebook(await fetchText(starterUrl));
      setLesson(next);
      languageSelect.value = lessonLanguage(next);
      say('Opened the sections starter. Change each ✏️ line, top to bottom.');
    } catch (error) {
      say(`Could not load the sections starter (${error.message}). Download it from the guide and open it here.`);
    }
  }

  function download() {
    const name = lessonFileName(lesson);
    const blob = new Blob([writeNotebook(lesson)], { type: 'application/x-ipynb+json' });
    const link = element('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
    const folder = { python: 'python', java: 'java', html: 'sass' }[lessonLanguage(lesson)] ?? 'javascript';
    say(`Saved ${name}. Put it in your lesson folder, such as _projects/lessons/${folder}/notebooks/, then build to check it.`);
  }

  root.addEventListener('input', (event) => {
    const source = event.target.closest('[data-source]');
    if (source) {
      const card = source.closest('[data-cell]');
      const index = Number(card.dataset.index);
      lesson = updateCellSource(lesson, index, source.value);
      source.rows = rowsFor(source.value);
      drawCell(card, index);
      drawSidebar();
      save();
      return;
    }
    const front = event.target.closest('[data-front]');
    if (front && lesson) {
      lesson = setFrontMatterField(lesson, front.dataset.front, front.value);
      const first = cellsHost.firstElementChild;
      if (first?.dataset.kind === 'front-matter') {
        first.querySelector('[data-source]').value = lesson.cells[0].source;
        drawCell(first, 0);
        drawSidebar();
      } else {
        drawAll();
      }
      save();
    }
  });

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const card = button.closest('[data-cell]');
    const index = card ? Number(card.dataset.index) : -1;
    const action = button.dataset.cellAction;
    if (action === 'up' || action === 'down') {
      const step = action === 'up' ? -1 : 1;
      setLesson(moveCell(lesson, index, step), { focus: index + step });
    } else if (action === 'remove') {
      if (lesson.cells[index].source.trim() && !window.confirm(`Delete cell ${index + 1}? Its text is not saved anywhere else.`)) return;
      setLesson(removeCell(lesson, index));
      say(`Deleted cell ${index + 1}.`);
    } else if (action === 'make-runner') {
      setLesson(updateCellSource(lesson, index, makeRunner(lesson.cells[index].source)), { focus: index });
      say(`Cell ${index + 1} is a code runner now. Its challenge is the CODE_RUNNER line: change it to tell students what to do.`);
    } else if (button.dataset.addKind) {
      const kind = button.dataset.addKind;
      const cell = blankCell(kind, languageSelect.value, nextRunnerId(lesson, kind));
      setLesson(insertCell(lesson, index + 1, cell), { focus: index + 1 });
      say(`Added a ${kind === 'markdown' ? 'text' : kind} cell after cell ${index + 1}.`);
    } else if (action === 'ask' && askAi) {
      askAboutCell(card);
    } else if (button.dataset.action === 'review' && lesson && askAi) {
      reviewLesson(button);
    } else if (button.dataset.action === 'starter') {
      openStarter();
    } else if (button.dataset.action === 'download' && lesson) {
      download();
    }
  });

  // Enter in a hint question asks, as the Ask AI button does.
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !event.target.closest('[data-ai-question]') || !askAi) return;
    event.preventDefault();
    askAboutCell(event.target.closest('[data-cell]'));
  });

  root.querySelector('[data-action="open"]').addEventListener('change', (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    if (lesson && !window.confirm(`Replace the lesson you have open with ${file.name}? Download it first to keep it.`)) return;
    openFile(file);
  });

  drawAll();
  if (lesson) {
    languageSelect.value = lessonLanguage(lesson);
    say('Your draft from last time is open.');
  }
  return { get lesson() { return lesson; } };
}

function loadDraft(storage) {
  try {
    const saved = storage && JSON.parse(storage.getItem(DRAFT_KEY) || 'null');
    return saved?.notebook ? readNotebook(saved.notebook) : null;
  } catch {
    return null;
  }
}

async function defaultFetchText(url) {
  const response = await fetch(url, { credentials: 'omit' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}
