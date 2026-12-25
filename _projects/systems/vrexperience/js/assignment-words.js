// How an assignment reads in the hub: its status, its times and its score. Today, the class table and a learner's
// summary all use these, so the same result is worded the same everywhere. The words are in the `status` section.
import { fill } from './dom.js';

const PILLS = Object.freeze({ todo: 'neutral', started: 'neutral', below: 'warn', done: 'good', late: 'warn' });

/** {text, pill} for a result from vr-backend. Unfinished work past its due date says so first. */
export function statusOf({ status, overdue }, words) {
  const { statuses, overdue: past } = words.status;
  if (overdue) return { text: past[status] ?? past.todo, pill: 'bad' };
  return { text: statuses[status] ?? String(status), pill: PILLS[status] ?? 'neutral' };
}

export const isFinished = ({ status }) => status === 'done' || status === 'late';

/** A time from vr-backend (UTC) in the reader's own time zone, or `none` when there isn't one. */
export function showTime(time, none = '') {
  return time ? new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : none;
}

/** A due date with its day of the week, which is how people plan, or the words for having none. */
export function showDue(time, words) {
  if (!time) return words.status.no_due;
  const at = new Date(time).toLocaleString(undefined, {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
  return fill(words.status.due, { due: at });
}

/** A datetime-local field's value for a time from vr-backend: the reader's own date and clock time. */
export function toField(time) {
  if (!time) return '';
  const at = new Date(time);
  const two = (number) => String(number).padStart(2, '0');
  return `${String(at.getFullYear()).padStart(4, '0')}-${two(at.getMonth() + 1)}-${two(at.getDate())}T${two(at.getHours())}:${two(at.getMinutes())}`;
}

/** What a datetime-local field says, as the UTC time vr-backend keeps, or null when it is empty. */
export function fromField(value) {
  return value ? new Date(value).toISOString().replace(/\.\d+Z$/, 'Z') : null;
}

/** The score of the run that counts, and the best one when a later run beat it. Empty with no finished run. */
export function scoreText({ score, best_score: best }, words) {
  if (score === null || score === undefined) return '';
  return best > score ? fill(words.status.score_and_best, { score, best }) : String(score);
}

/** The score an assignment asks for. 0 means that any finished run is enough. */
export function neededText({ min_score: needed }, words) {
  return needed ? fill(words.status.needed, { score: needed }) : words.status.needed_any;
}

/** `forms` is {one, many}: the words for one of something, and for any other number of them. */
export function counted(forms, count, values = {}) {
  return fill(count === 1 ? forms.one : forms.many, { count, ...values });
}
