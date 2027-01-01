/**
 * activity-runner.js — the game part of a lesson (_includes/runners/activity.html).
 *
 * A lesson lists levels of a game in its front matter. Flask knows which of them the signed-in
 * student finished (GET /api/activities/results). This shows them and saves them as the runner's
 * answer, so the lesson's Submit Code sends them in the Gist with everything else.
 *
 * The results are read again whenever the student comes back to the page, because they play in
 * another window. The last ones stay until the new answer is here, and Submit Code waits for it
 * (readSubmission in runner-submission.js), so switching windows while submitting drops nothing.
 * They go away when the page opens and when they can't be read, and the first line says whose they
 * are, because on a shared computer they can be another student's.
 */
import { SAVED_CHANGE_EVENT, ownerLine, setRunnerReading } from './runner-io.js';
import { formatDuration } from './submission-analytics.js';

const TIME_LIMIT_MS = 10_000;
const NONE = '–';
const CANT_READ = "Your levels can't be read right now. Click Check again in a minute, and submit when they show.";

const shown = (value) => (value === null || value === undefined ? NONE : String(value));
const time = ({ duration_s: seconds }) => (Number.isFinite(seconds) ? formatDuration(seconds) : NONE);

/** Each level of the lesson with its result from Flask, or null while it isn't finished. */
export function readLevels(levels, activities) {
  const finished = new Map(activities.filter((result) => result.finished).map((result) => [result.activity_id, result]));
  return levels.map(({ activity_id: id, title }) => ({ id, title, result: finished.get(id) ?? null }));
}

const finishedCount = (levels) => levels.filter(({ result }) => result).length;

/** The results as Markdown, for the teacher and the grader reading the Gist. */
export function recordText({ uid, levels, now }) {
  const rows = levels.map(({ title, result }) => (result
    ? [title, 'finished', shown(result.best_score), shown(result.mistakes), time(result), shown(result.first_completed_at)]
    : [title, 'not finished', NONE, NONE, NONE, NONE]));
  return [
    ownerLine(uid),
    `Levels finished: ${finishedCount(levels)} of ${levels.length}`,
    '',
    '| Level | Result | Best score (of 100) | Mistakes | Time | First finished |',
    '| --- | --- | --- | --- | --- | --- |',
    ...rows.map((cells) => `| ${cells.join(' | ')} |`),
    '',
    `Read from OCS: ${now.toISOString()}`,
  ].join('\n');
}

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function heading(scope, name) {
  const cell = element('th', '', name);
  cell.setAttribute('scope', scope);
  return cell;
}

function levelTable(levels) {
  const head = element('tr', '', ...['Level', 'Status', 'Best score', 'Time', 'Mistakes'].map((name) => heading('col', name)));
  const rows = levels.map(({ title, result }) => element('tr', '',
    heading('row', title),
    element('td', '', element('span', `ocs__status-pill ocs__status-pill--${result ? 'good' : 'neutral'}`, result ? 'Finished' : 'Not finished')),
    element('td', '', result ? shown(result.best_score) : NONE),
    element('td', '', result ? time(result) : NONE),
    element('td', '', result ? shown(result.mistakes) : NONE)));
  return element('div', 'ocs__table-wrap', element('table', 'ocs__table', element('thead', '', head), element('tbody', '', ...rows)));
}

/**
 * @param {HTMLElement} container the .code-runner-container from _includes/runners/activity.html
 * @param {{ activity_id: string, title: string }[]} levels the page's front matter
 * @param {{ pythonURI: string, fetchOptions: Object, loginUrl: string, fetchImpl?: Function, now?: () => Date }} options
 */
export function mountActivityRunner(container, levels, { pythonURI, fetchOptions, loginUrl, fetchImpl = fetch, now = () => new Date() }) {
  const { storageKey, lessonId } = container.dataset;
  const status = element('p', 'ocs__text');
  status.setAttribute('role', 'status');
  const table = element('div');
  const check = element('button', 'ocs__btn', 'Check again');
  check.type = 'button';
  check.addEventListener('click', () => read());
  container.querySelector('[data-activity-root]').append(status, table, check);
  let latest = 0; // only the newest request may change the page

  function save(text) {
    if (text === null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, text);
    document.dispatchEvent(new CustomEvent(SAVED_CHANGE_EVENT, { detail: { runner: container } }));
  }

  function showProblem(...message) {
    save(null);
    table.replaceChildren();
    status.replaceChildren(...message);
  }

  async function results() {
    const url = `${pythonURI}/api/activities/results?lesson_id=${encodeURIComponent(lessonId)}`;
    const response = await fetchImpl(url, { ...fetchOptions, method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(TIME_LIMIT_MS) });
    return { status: response.status, ok: response.ok, body: await response.json().catch(() => ({})) };
  }

  function read() {
    setRunnerReading(container, refresh());
  }

  async function refresh() {
    latest += 1;
    const mine = latest;
    status.replaceChildren('Checking your levels...');
    try {
      const { ok, status: code, body } = await results();
      if (mine !== latest) return;
      if (code === 401) {
        const login = element('a', '', 'Log in to OCS');
        login.setAttribute('href', loginUrl);
        showProblem(login, ' to see your levels. Use the same account as in the game.');
        return;
      }
      if (code === 403 && body.message) {
        showProblem(body.message);
        return;
      }
      if (!ok) throw new Error(`Flask answered ${code}`);
      const played = readLevels(levels, body.activities);
      save(recordText({ uid: body.uid, levels: played, now: now() }));
      table.replaceChildren(levelTable(played));
      const count = finishedCount(played);
      status.replaceChildren(count === levels.length ? `You finished all ${count} levels.` : `You finished ${count} of ${levels.length} levels.`);
    } catch (error) {
      if (mine !== latest) return;
      console.error('Activity runner: the results could not be read', error);
      showProblem(CANT_READ);
    }
  }

  // The game has its own window, so the page may never be hidden while they play.
  window.addEventListener('focus', () => read());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') read();
  });
  save(null);
  read();
}
