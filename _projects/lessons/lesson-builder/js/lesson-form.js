// The Lesson Builder page: binds the form in pages/new.html to a lesson spec, shows the checks and
// the outline as the author types, keeps a draft in this browser and downloads the notebook.
// All lesson logic is in the pure modules; this file only reads and writes the page.
import {
  autoPermalink, blankExample, blankPopcorn, blankQuestion, blankReferenceRow, blankSpec, changeLanguage,
  followsTitle, normalizeSpec, POPCORN_LEVELS,
} from './lesson-spec.js';
import { buildNotebook, notebookFileName, notebookFolder, outline, readSpecFromNotebook, serializeNotebook } from './lesson-notebook.js';
import { checkLesson, summarize } from './lesson-checks.js';
import { SAMPLE_SPEC } from './lesson-sample.js';

const DRAFT_KEY = 'ocs-lesson-builder-draft';

const NEW_ITEM = {
  reference: () => blankReferenceRow(),
  examples: (spec) => blankExample(spec.language),
  popcorn: (spec) => blankPopcorn(spec.language, POPCORN_LEVELS[Math.min(spec.popcorn.length, POPCORN_LEVELS.length - 1)]),
  mcq: () => blankQuestion(),
};

function getPath(object, path) {
  return path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), object);
}

function setPath(object, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const parent = keys.reduce((value, key) => value[key], object);
  parent[last] = value;
}

function readControl(control) {
  if (control.type === 'checkbox') return control.checked;
  if (control.type === 'number') return control.value === '' ? null : Number(control.value);
  if (control.dataset.itemField === 'answer') return Number(control.value);
  return control.value;
}

function writeControl(control, value) {
  if (control.type === 'checkbox') control.checked = Boolean(value);
  else control.value = value == null ? '' : String(value);
}

function today() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function startLessonBuilder(root, { storage = null } = {}) {
  const form = root.querySelector('[data-form]');
  const lists = Object.fromEntries([...root.querySelectorAll('[data-list]')].map((node) => [node.dataset.list, node]));
  const templates = Object.fromEntries([...document.querySelectorAll('template[data-template]')].map((node) => [node.dataset.template, node]));
  const startMessage = root.querySelector('[data-start-message]');
  let spec = loadDraft();

  function loadDraft() {
    try {
      const saved = storage && storage.getItem(DRAFT_KEY);
      if (saved) return normalizeSpec(JSON.parse(saved));
    } catch (error) {
      // A draft that no longer parses is dropped; the author starts from a blank lesson.
    }
    return blankSpec('java');
  }

  function saveDraft() {
    try {
      if (storage) storage.setItem(DRAFT_KEY, JSON.stringify(spec));
    } catch (error) {
      // Full or blocked storage: the form keeps working, only the draft is not kept.
    }
  }

  function itemNodes(name) {
    return [...lists[name].children].filter((node) => node.matches('[data-item]'));
  }

  // One card per item, cloned from its template. Labels are tied to their controls by id.
  function renderList(name) {
    const container = lists[name];
    container.replaceChildren();
    spec[name].forEach((item, index) => {
      const card = templates[name].content.firstElementChild.cloneNode(true);
      card.querySelectorAll('[data-item-field]').forEach((control) => {
        control.id = `lb-${name}-${index}-${control.dataset.itemField.replace('.', '-')}`;
        writeControl(control, getPath(item, control.dataset.itemField));
      });
      card.querySelectorAll('.ocs__field').forEach((field) => {
        const label = field.querySelector('.ocs__label');
        const control = field.querySelector('[data-item-field]');
        if (label && control) label.htmlFor = control.id;
      });
      const number = card.querySelector('[data-item-number]');
      if (number) number.textContent = String(index + 1);
      const letter = card.querySelector('[data-item-letter]');
      if (letter) letter.textContent = String.fromCharCode(65 + index);
      card.querySelector('[data-remove]').dataset.remove = `${name}.${index}`;
      container.append(card);
    });
  }

  function writeForm() {
    form.querySelectorAll('[data-field]').forEach((control) => writeControl(control, getPath(spec, control.dataset.field)));
    root.querySelectorAll('[data-language]').forEach((button) => {
      const chosen = button.dataset.language === spec.language;
      button.setAttribute('aria-pressed', String(chosen));
      button.classList.toggle('ocs__hub-card--selected', chosen);
    });
    Object.keys(lists).forEach(renderList);
  }

  function readForm() {
    const next = structuredClone(spec);
    form.querySelectorAll('[data-field]').forEach((control) => setPath(next, control.dataset.field, readControl(control)));
    Object.keys(lists).forEach((name) => {
      next[name] = itemNodes(name).map((card, index) => {
        const item = structuredClone(spec[name][index]);
        card.querySelectorAll('[data-item-field]').forEach((control) => setPath(item, control.dataset.itemField, readControl(control)));
        return item;
      });
    });
    return normalizeSpec(next);
  }

  // The control a check points at, so its message can link there.
  function controlFor(path) {
    const scalar = form.querySelector(`[data-field="${path}"]`);
    if (scalar) return scalar;
    const [name, index, ...rest] = path.split('.');
    if (!lists[name]) return null;
    const card = itemNodes(name)[Number(index)];
    if (!card) return root.querySelector(`[data-add="${name}"]`);
    return card.querySelector(`[data-item-field="${rest.join('.')}"]`);
  }

  function renderChecks(problems) {
    const list = root.querySelector('[data-checks]');
    list.replaceChildren();
    form.querySelectorAll('[aria-invalid]').forEach((control) => control.removeAttribute('aria-invalid'));
    if (!problems.length) {
      const item = element('li', 'done');
      item.append(element('b', 'ocs__checklist-box'), element('b', 'ocs__status-pill ocs__status-pill--good', 'Done'),
        document.createTextNode(' Every check passes.'));
      list.append(item);
      return;
    }
    // Errors first: they are what blocks the download.
    const ordered = [...problems].sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
    for (const problem of ordered) {
      const control = controlFor(problem.path);
      if (control && problem.level === 'error') control.setAttribute('aria-invalid', 'true');
      const item = element('li', 'open');
      const tone = problem.level === 'error' ? 'bad' : 'warn';
      item.append(element('b', 'ocs__checklist-box'), element('b', `ocs__status-pill ocs__status-pill--${tone}`, problem.level === 'error' ? 'Fix' : 'Tip'));
      const link = element('a', '', problem.message);
      if (control && control.id) link.href = `#${control.id}`;
      link.addEventListener('click', (event) => {
        if (!control) return;
        event.preventDefault();
        control.scrollIntoView({ block: 'center' });
        control.focus({ preventScroll: true });
      });
      item.append(link);
      list.append(item);
    }
  }

  function renderOutline(notebook) {
    const container = root.querySelector('[data-outline]');
    const top = element('div', 'ocs__tree');
    let branch = null;
    for (const entry of outline(notebook)) {
      const row = element('div', 'ocs__tree-item', entry.text);
      for (const runner of entry.runners) {
        row.append(' ', element('b', 'ocs__status-pill ocs__status-pill--neutral', runner));
      }
      if (entry.level === 2) {
        top.append(row);
        branch = null;
        continue;
      }
      if (!branch) {
        branch = element('div', 'ocs__tree');
        top.append(branch);
      }
      branch.append(row);
    }
    container.replaceChildren(top);
  }

  function render() {
    const problems = checkLesson(spec);
    const summary = summarize(problems);
    const notebook = buildNotebook(spec);
    renderChecks(problems);
    renderOutline(notebook);

    const status = root.querySelector('[data-status]');
    status.replaceChildren(summary.ready
      ? element('b', 'ocs__status-pill ocs__status-pill--good', 'Ready to download')
      : element('b', 'ocs__status-pill ocs__status-pill--bad', `${summary.errors} to fix`));
    if (summary.warnings) status.append(' ', element('b', 'ocs__status-pill ocs__status-pill--warn', `${summary.warnings} ${summary.warnings === 1 ? 'tip' : 'tips'}`));
    // The grammar gives a disabled button no look of its own, so the button is shown only when it works.
    // `hidden` goes on plain wrappers: ocs__links sets display, which would beat it.
    root.querySelector('[data-download-ready]').hidden = !summary.ready;
    root.querySelector('[data-download-blocked]').hidden = summary.ready;
    root.querySelector('[data-file-name]').textContent = notebookFileName(spec, today());
    root.querySelector('[data-folder]').textContent = notebookFolder(spec);

    const total = Object.values(spec.weights).reduce((sum, value) => sum + value, 0);
    root.querySelector('[data-weight-total]').textContent = `${total}%`;
    const words = spec.techTalk.trim() ? spec.techTalk.trim().split(/\s+/).length : 0;
    root.querySelector('[data-words="techTalk"]').textContent = `(${words} words)`;
  }

  function update(next) {
    spec = next;
    saveDraft();
    render();
  }

  function replaceLesson(next, message) {
    spec = normalizeSpec(next);
    writeForm();
    saveDraft();
    render();
    startMessage.textContent = message;
  }

  // Typing: read the form, and keep a title-made permalink following the title.
  form.addEventListener('input', () => {
    const previous = spec;
    const next = readForm();
    if (followsTitle(previous) && next.permalink === previous.permalink) {
      next.permalink = autoPermalink(next);
      writeControl(form.querySelector('[data-field="permalink"]'), next.permalink);
    }
    update(next);
  });

  root.addEventListener('click', (event) => {
    const language = event.target.closest('[data-language]');
    if (language) {
      spec = changeLanguage(readForm(), language.dataset.language);
      writeForm();
      update(spec);
      return;
    }
    const add = event.target.closest('[data-add]');
    if (add) {
      const name = add.dataset.add;
      const next = readForm();
      next[name] = [...next[name], NEW_ITEM[name](next)];
      spec = next;
      renderList(name);
      update(spec);
      const cards = itemNodes(name);
      cards[cards.length - 1].querySelector('[data-item-field]').focus();
      return;
    }
    const remove = event.target.closest('[data-remove]');
    if (remove) {
      const [name, index] = remove.dataset.remove.split('.');
      const next = readForm();
      next[name] = next[name].filter((item, position) => position !== Number(index));
      spec = next;
      renderList(name);
      update(spec);
      root.querySelector(`[data-add="${name}"]`).focus();
      return;
    }
    const action = event.target.closest('[data-action]');
    if (!action) return;
    const hasWork = Boolean(spec.title.trim() || spec.objective.trim());
    if (action.dataset.action === 'sample') {
      if (hasWork && !window.confirm('Replace your lesson with the sample lesson?')) return;
      replaceLesson(SAMPLE_SPEC, 'Opened the sample lesson. Change anything, or start a blank one.');
    } else if (action.dataset.action === 'blank') {
      if (hasWork && !window.confirm('Clear your lesson and start a blank one?')) return;
      replaceLesson(blankSpec(spec.language), 'Started a blank lesson.');
    } else if (action.dataset.action === 'download' && summarize(checkLesson(spec)).ready) {
      download();
    }
  });

  root.querySelector('[data-action="open"]').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    try {
      replaceLesson(readSpecFromNotebook(await file.text()), `Opened ${file.name}.`);
    } catch (error) {
      startMessage.textContent = error.message;
    }
  });

  function download() {
    const blob = new Blob([serializeNotebook(buildNotebook(spec))], { type: 'application/x-ipynb+json' });
    const link = element('a');
    link.href = URL.createObjectURL(blob);
    link.download = notebookFileName(spec, today());
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
  }

  writeForm();
  render();
}
