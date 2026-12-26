// How an assignment reads in the hub: its status, its times and its score. Today, the class table and a learner's
// summary all use these, so the same result is worded the same everywhere. The words are in the `status` section.
import { fill } from './dom.js';

const PILLS = Object.freeze({ todo: 'neutral', started: 'neutral', below: 'warn', done: 'good', late: 'warn' });

/**
 * [{text, pill}] for a result from vr-backend, what matters most first. Unfinished work past its due date is "Overdue",
 * and then how far it got, unless it wasn't started. `needed` is the score the assignment asks for, which a class's
 * results don't have beside them. `own` words it for the student who reads it.
 */
export function statusesOf({ status, overdue, min_score: asked }, words, { needed = asked, own = false } = {}) {
  const { statuses, overdue: late, below } = words.status;
  const reached = status === 'below' && needed
    ? { text: fill(own ? below.own : below.class, { score: needed }), pill: PILLS.below }
    : { text: statuses[status] ?? String(status), pill: PILLS[status] ?? 'neutral' };
  if (!overdue) return [reached];
  return [{ text: late, pill: 'bad' }, ...(status === 'todo' ? [] : [reached])];
}

export const isFinished = ({ status }) => status === 'done' || status === 'late';

/** The end of a day is what a due date means when no time was chosen, so that time isn't worth saying. */
export const isDayEnd = (at) => at.getHours() === 23 && at.getMinutes() === 59;

/**
 * A time from vr-backend (UTC) as the reader's own day: "Sat, Dec 26". It has the time only when that isn't 11:59 PM,
 * and the year only when it isn't this one. `none` is what to say when there is no time.
 */
export function showTime(time, none = '', now = new Date()) {
  if (!time) return none;
  const at = new Date(time);
  const year = at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' };
  const clock = isDayEnd(at) ? {} : { hour: 'numeric', minute: '2-digit' };
  return at.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...year, ...clock });
}

/** The day alone, for a table's narrow column: "Dec 22". */
export function showDay(time, none = '', now = new Date()) {
  if (!time) return none;
  const at = new Date(time);
  return at.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

/** "Due Sat, Dec 26", or the words for having no due date. */
export const showDue = (time, words) => (time ? fill(words.status.due, { due: showTime(time) }) : words.status.no_due);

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
