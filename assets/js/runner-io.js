/**
 * runner-io.js — reading and writing code runners.
 *
 * Knows how a runner stores its code on the page; knows nothing about where
 * that code is going. It must never import gist.js (or any transport) — that
 * is what lets the same reader feed a gist, an AI grader, or a Slack message
 * without dragging any of them along.
 *
 *   import { readRunners } from '/assets/js/runner-io.js';
 *   const files = readRunners();
 *
 * Students choose which runners go into a code submission ("Add to submission"), because
 * lessons mix graded hacks with practice runners. The choice is stored next to the runner's
 * code, under `<storageKey>__submit`, so it survives a refresh like the code does.
 *
 * GitHub file runners save a link instead of code; fetchRunnerFiles() reads the linked files.
 * Reading a runner's source is still reading, not transport, so it belongs here.
 */

import { GitHubFileLink } from './pages/runners/core/GitHubFileLink.js';

const RUNNER_SELECTOR = '.code-runner-container';

/**
 * Reflection runners (_includes/runners/reflection.html) share the container class so they
 * are saved, listed and bundled with the code runners; they mark themselves with
 * `data-runner-kind="reflection"` and their written answer travels as Markdown.
 */
export const REFLECTION_KIND = 'reflection';

/** MCQ runners (_includes/runners/mcq.html) do the same; their stored answers are readable text. */
export const MCQ_KIND = 'mcq';

/** Activity runners (_includes/runners/activity.html) too: a record of finished levels, not prose to grade. */
export const ACTIVITY_KIND = 'activity';

const ANSWER_EXTENSION = 'md';

/** Suffix of the localStorage key that remembers a runner is in the submission. */
const SELECTED_SUFFIX = '__submit';

/** Fired on document whenever a runner is added to or removed from the submission. */
export const SELECTION_CHANGE_EVENT = 'runner-selection-change';

/**
 * Fired on document when a runner saves or clears its work after a wait (a GitHub link is
 * checked before it is saved), so lists that re-read on click see the result.
 */
export const SAVED_CHANGE_EVENT = 'runner-saved-change';

/** `data-file-source` of file runners that save a GitHub link (_includes/runners/github-file.html). */
export const GITHUB_FILE_SOURCE = 'github';

/** Runner language -> file extension. Unknown languages fall back to .txt */
const EXTENSIONS = {
  python: 'py',
  java: 'java',
  javascript: 'js',
  html: 'html',
  pseudocode: 'txt',
};

/** First line of an activity runner's record: whose results they are. */
export const ownerLine = (uid) => `OCS user ID: ${uid}`;

/** Runners that are reading their work from a server right now, each with the promise of its end. */
const reading = new WeakMap();

/** A runner tells that it started to read its work. `work` never rejects. */
export function setRunnerReading(el, work) {
  reading.set(el, work);
}

/** Resolves once a runner has finished reading, also when it started again meanwhile. */
export async function runnerReady(el) {
  let work;
  while (work !== reading.get(el)) {
    work = reading.get(el);
    await work;
  }
}

/** Every runner on the page, in document order. */
export function listRunners() {
  return [...document.querySelectorAll(RUNNER_SELECTOR)];
}

/**
 * Runners whose code has not been saved with the 💾 button.
 * A runner stores to localStorage under the key it declares in
 * `data-storage-key`, so "unsaved" means that key holds nothing.
 */
export function unsavedRunners() {
  return listRunners().filter((el) => {
    const key = el.dataset.storageKey;
    return !key || localStorage.getItem(key) === null;
  });
}

/** True when the student added this runner to the submission. */
export function isRunnerSelected(el) {
  const key = el.dataset.storageKey;
  return Boolean(key) && localStorage.getItem(key + SELECTED_SUFFIX) === 'true';
}

/** Add a runner to the submission (selected = true) or take it out again. */
export function setRunnerSelected(el, selected) {
  const key = el.dataset.storageKey;
  if (!key) throw new Error(`Runner "${el.dataset.runnerId || '?'}" has no storage key, so it cannot be submitted.`);
  if (selected) {
    localStorage.setItem(key + SELECTED_SUFFIX, 'true');
  } else {
    localStorage.removeItem(key + SELECTED_SUFFIX);
  }
  // Toggles on the runners and the submit panel's list both listen, so they stay in step.
  document.dispatchEvent(new CustomEvent(SELECTION_CHANGE_EVENT, { detail: { runner: el, selected } }));
}

/** Runners the student added to the submission, in document order. */
export function selectedRunners() {
  return listRunners().filter(isRunnerSelected);
}

/**
 * Where the submission stands: every runner, the selected ones, and the selected ones that
 * have nothing saved yet (those block the submit; unselected runners never do).
 *
 * @returns {{ runners: Element[], selected: Element[], selectedUnsaved: Element[] }}
 */
export function submissionStatus() {
  const runners = listRunners();
  const selected = runners.filter(isRunnerSelected);
  const selectedUnsaved = selected.filter((el) => readRunner(el) === null);
  return { runners, selected, selectedUnsaved };
}

/**
 * Which runners were submitted and which were left out, for the gist manifest. The grader
 * uses it to tell required work that is missing from practice runners the student skipped.
 *
 * @returns {{ total: number, submitted: {id, title}[], skipped: {id, title}[] }}
 */
export function runnerSelectionSummary() {
  const submitted = [];
  const skipped = [];
  listRunners().forEach((container, index) => {
    const entry = { id: runnerIdOf(container, index), title: runnerTitle(container, index) };
    (isRunnerSelected(container) && readRunner(container) ? submitted : skipped).push(entry);
  });
  return { total: submitted.length + skipped.length, submitted, skipped };
}

/** The saved code for one runner element, or null. */
export function readRunner(el) {
  if (el.dataset.dependencyDirty === 'true') return null;
  const key = el.dataset.storageKey;
  if (!key) return null;
  return localStorage.getItem(key)?.trim() || null;
}

/**
 * Collect every runner's saved work into a files bundle. GitHub file runners give their saved
 * link here; submissions use fetchRunnerFiles(), which reads the files.
 *
 * @param {Object} [opts]
 * @param {boolean} [opts.includeQuestion=true] prepend the challenge prompt so
 *        the bundle is readable on its own, away from the lesson page.
 * @param {boolean} [opts.selectedOnly=false] only the runners added to the submission.
 * @returns {Object} { "runner_id.java": { content: "..." }, ... }
 */
export function readRunners(opts = {}) {
  const files = {};
  savedRunners(opts).forEach(({ container, index, saved }) => {
    files[runnerFile(container, index).name] = { content: fileContent(container, index, saved, opts) };
  });
  return files;
}

/**
 * readRunners(), but a GitHub file runner contributes the file its link opens, read now, so a
 * submission holds the code the student pushed. The files are read in parallel.
 *
 * @param {Object} [opts] the same options as readRunners()
 * @param {Function} [fetchImpl] replaces fetch, for tests
 * @returns {Promise<Object>} { "votes.py": { content: "..." }, ... }
 * @throws {Error} starting with the file name whose link could not be read
 */
export async function fetchRunnerFiles(opts = {}, fetchImpl) {
  const entries = await Promise.all(savedRunners(opts).map(async ({ container, index, saved }) => {
    const { name } = runnerFile(container, index);
    if (container.dataset.fileSource !== GITHUB_FILE_SOURCE) {
      return [name, fileContent(container, index, saved, opts)];
    }
    try {
      const link = GitHubFileLink.parse(saved);
      const text = await GitHubFileLink.fetchText(link, fetchImpl);
      return [name, fileContent(container, index, text.trim(), opts, link.pageUrl)];
    } catch (error) {
      throw new Error(`${name}: ${error.message}`, { cause: error });
    }
  }));
  return Object.fromEntries(entries.map(([name, content]) => [name, { content }]));
}

/**
 * The runners a bundle reads, with their saved work. Every runner is visited (not just the
 * selected ones) so unnamed runners keep the same runner_<n> name whatever else was selected.
 */
function savedRunners(opts) {
  const runners = [];
  listRunners().forEach((container, index) => {
    if (opts.selectedOnly && !isRunnerSelected(container)) return;
    const saved = readRunner(container);
    if (saved) runners.push({ container, index, saved });
  });
  return runners;
}

/** One bundle file: the work, after the challenge prompt unless opts.includeQuestion is false. */
function fileContent(container, index, code, opts, source) {
  if (opts.includeQuestion === false) return code;
  const { runnerId, kind } = runnerFile(container, index);
  const desc = container.querySelector('.challenge-box')?.querySelector('p')?.textContent.trim() || '';
  const label = kind === 'code' ? 'runner' : kind;
  const from = source ? `, from ${source}` : '';
  return `Question: ${runnerTitle(container, index)}\n${desc}\n\nAnswer (${label}: ${runnerId}${from}):\n\n${code}`;
}

/**
 * What each file readRunners() produces holds: "code", "reflection", "mcq" or "activity". Sent in the gist
 * manifest so the grader knows which answers are written prose rather than code.
 *
 * @param {Object} [opts]
 * @param {boolean} [opts.selectedOnly=false] only the runners added to the submission.
 * @returns {Object} { "runner_id.java": "code", "reflection_id.md": "reflection", ... }
 */
export function readRunnerKinds(opts = {}) {
  const kinds = {};
  listRunners().forEach((container, index) => {
    if (opts.selectedOnly && !isRunnerSelected(container)) return;
    if (!readRunner(container)) return;
    const { name, kind } = runnerFile(container, index);
    kinds[name] = kind;
  });
  return kinds;
}

/** A runner's id, falling back to its position for runners included without one. */
export function runnerIdOf(container, index) {
  return container.dataset.runnerId || `runner_${index + 1}`;
}

/** The runner's heading ("Popcorn Hack #2"), which tells a reader what the runner is for. */
export function runnerTitle(container, index) {
  return container.querySelector('.challenge-box')?.querySelector('h3')?.textContent.trim() || `Part ${index + 1}`;
}

/** The bundle filename and kind for one runner element. */
function runnerFile(container, index) {
  const runnerId = runnerIdOf(container, index);
  const { runnerKind, fileName } = container.dataset;
  // File runners (_includes/runners/file.html) hold a file the student wrote elsewhere; it keeps its name.
  if (fileName) {
    return { runnerId, name: fileName.replace(/[^A-Za-z0-9_.-]/g, '_'), kind: 'code' };
  }
  if ([REFLECTION_KIND, MCQ_KIND, ACTIVITY_KIND].includes(runnerKind)) {
    return { runnerId, name: `${safeName(runnerId)}.${ANSWER_EXTENSION}`, kind: runnerKind };
  }
  // Runners without a language menu (API Runner, API UI) declare theirs on the container.
  const lang = container.querySelector('.languageSelect')?.value || container.dataset.runnerLanguage || 'java';
  const ext = EXTENSIONS[lang] || 'txt';
  return { runnerId, name: `${safeName(runnerId)}.${ext}`, kind: 'code' };
}

/**
 * Load code into the runners on this page — the reverse direction, used by
 * anything that hands a student prepared code (starter files, a peer's
 * solution). Matches by runner id; unmatched entries are ignored.
 *
 * Writes through the same localStorage key the runner reads from, so the code
 * survives a refresh exactly like the student's own work.
 *
 * @param {Object} files bundle keyed by "<runner_id>.<ext>"
 * @returns {string[]} ids of the runners that were written
 */
export function writeRunners(files) {
  const written = [];

  listRunners().forEach((container, index) => {
    const runnerId = container.dataset.runnerId || `runner_${index + 1}`;
    const key = container.dataset.storageKey;
    if (!key) return;

    const match = Object.keys(files).find(
      (name) => name.replace(/\.[^.]+$/, '') === safeName(runnerId)
    );
    if (!match) return;

    const code = files[match]?.content;
    if (typeof code !== 'string') return;

    localStorage.setItem(key, code);
    written.push(runnerId);
  });

  return written;
}

/** Runner ids become filenames, so keep them to characters a filename can hold. */
function safeName(runnerId) {
  return runnerId.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}
