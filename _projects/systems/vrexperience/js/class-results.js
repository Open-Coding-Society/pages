// The rules for reading one class's results (GET /api/vr/classes/<id>/results), with no DOM and no requests.
// Overdue always comes from vr-backend's own flag. The computer's clock is never asked.
import { isFinished, showDue } from './assignment-words.js';

/** An assignment's due date as a number to sort by. One with no due date comes after every other. */
export const dueOrder = ({ due_at: due }) => (due ? Date.parse(due) : Number.MAX_SAFE_INTEGER);

/** The class to show: the one asked for, else the one already chosen, else the first. null when there are none. */
export function chosenClass(classes, ...ids) {
  const wanted = ids.find((id) => id !== null && id !== undefined);
  return classes.find(({ id }) => String(id) === String(wanted)) ?? classes[0] ?? null;
}

/** Someone whose account is switched off can't play, so nothing waits for them. */
const isActive = (row) => row.active !== false;

/** How many students of a class no count includes, so a page that says "2 of 7" can say why it isn't 8. */
export const inactiveCount = (rows) => rows.filter((row) => !isActive(row)).length;

/** {given, finished, left, overdue} for one assignment, counting the learners who have it and can play. */
export function assignmentCounts(assignmentId, rows) {
  const results = rows.filter(isActive).flatMap((row) => row.results).filter((result) => result.assignment_id === assignmentId);
  const finished = results.filter(isFinished).length;
  return { given: results.length, finished, left: results.length - finished, overdue: results.filter(({ overdue }) => overdue).length };
}

/**
 * {given, finished, overdue, low} for one learner's results, or lines of GET /api/vr/assignments. Work that is both
 * overdue and below the score needed counts once, as overdue.
 */
export function learnerCounts(results) {
  return {
    given: results.length,
    finished: results.filter(isFinished).length,
    overdue: results.filter(({ overdue }) => overdue).length,
    low: results.filter(({ status, overdue }) => status === 'below' && !overdue).length,
  };
}

/** The learners with overdue work or a score that is too low, the most first: [{row, overdue, low}]. */
export function needsLook(rows) {
  return rows.filter(isActive)
    .map((row) => ({ row, ...learnerCounts(row.results) }))
    .filter(({ overdue, low }) => overdue + low > 0)
    .sort((a, b) => (b.overdue + b.low) - (a.overdue + a.low) || b.overdue - a.overdue || a.row.name.localeCompare(b.row.name));
}

/**
 * When a learner's newest run that counts was, for what this class was assigned, or null. `played_at` is the run that
 * counts for an assignment, which can be older than the newest one, so this isn't when they last played.
 */
export function lastCounted(row) {
  const times = row.results.map((result) => result.played_at).filter(Boolean);
  return times.reduce((latest, time) => (Date.parse(time) > Date.parse(latest) ? time : latest), times[0] ?? null);
}

/** One learner's assignments in this class, each with its result: the same shape GET /api/vr/assignments has. */
export function assignmentsOf(row, assignments) {
  const byId = new Map(row.results.map((result) => [result.assignment_id, result]));
  return assignments.filter(({ id }) => byId.has(id))
    .map((assignment) => ({ ...assignment, ...byId.get(assignment.id) }))
    .sort((a, b) => dueOrder(a) - dueOrder(b));
}

/** Each assignment's title, for a column or a button: the mission, with the due date, then a number, when the title isn't enough. */
export function columnTitles(assignments, words) {
  const isRepeated = (title, titles) => titles.filter((other) => other === title).length > 1;
  const names = assignments.map(({ title }) => title);
  const dated = names.map((name, index) => (isRepeated(name, names) ? `${name} (${showDue(assignments[index].due_at, words)})` : name));
  return dated.map((name, index) => (isRepeated(name, dated)
    ? `${name}, ${dated.slice(0, index + 1).filter((other) => other === name).length}` : name));
}
