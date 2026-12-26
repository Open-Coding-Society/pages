// One assignment up close, in the details pane. Today and the calendar open the same details from here, so a mission
// says the same wherever it is pressed, and a teacher changes it there. An "item" is an assignment with what this reader sees of it.
//
// Overdue and late come from the server's `overdue` and `status`, never from the clock.
import { counted, isFinished, scoreText, showTime, statusOf } from './assignment-words.js';
import { assignmentCounts, inactiveCount } from './class-results.js';
import { fill, lines, make } from './dom.js';
import { heading, learnerLink, listTable, pill, statusPill, text } from './progress-parts.js';

/** An item for a teacher: {status, tone, extra} say how the class is doing, `brief` the same where there is little room. */
export function classAssignment(assignment, results, words) {
  const { class: { id, name }, rows } = results;
  const say = words.calendar;
  const counts = assignmentCounts(assignment.id, rows);
  const { given, finished, left, overdue } = counts;
  const everyone = given > 0 && left === 0;
  const late = fill(say.students_overdue, { count: overdue });
  // The pill has the reason for its colour, so the number of students who finished moves beside it.
  const said = (done) => (overdue ? { status: late, extra: done } : { status: done, extra: '' });
  return {
    ...assignment,
    results, // the class as the server sent it, for the buttons that change the assignment
    counts,
    class_name: name,
    learners: rows.map((row) => ({ classId: id, row, result: row.results.find((result) => result.assignment_id === assignment.id) }))
      .filter(({ row, result }) => result && row.active !== false), // the same learners as the count
    inactive: inactiveCount(rows),
    ...said(given ? fill(say.finished, { finished, given }) : say.nobody),
    brief: said(given ? fill(say.finished_brief, { finished, given }) : say.nobody),
    tone: (overdue && 'bad') || (everyone && 'good') || 'neutral',
    overdue: overdue > 0,
    finished: everyone,
  };
}

/** An item for the student whose assignment it is, from GET /api/vr/assignments. */
export function ownAssignment(assignment, words) {
  const { text: status, pill: tone } = statusOf(assignment, words, { own: true });
  return { ...assignment, status, tone, extra: '', finished: isFinished(assignment), score: scoreText(assignment, words) };
}

export class AssignmentDetails {
  #words;
  #showDetails;
  #actions;
  #element = null; // what is in the pane, while it is ours
  #openId = null; // the assignment it is about
  #held = null; // the one to open again when the view has its new answers

  /** `actions` is js/hub-actions.js, only for a teacher: with it, the details have the buttons that change the assignment. */
  constructor({ words, showDetails, actions = null }) {
    this.#words = words;
    this.#showDetails = showDetails;
    this.#actions = actions;
  }

  /** Opens an item. The pane's own title says which mission it is. */
  open(item) {
    this.#openId = item.id;
    this.#element = make('div', { className: 'ocs__stack' }, this.#facts(item), this.#buttons(item), this.#who(item));
    this.#showDetails(this.#element, item.title);
  }

  /**
   * The view is about to draw the same place again, after a change. What is open is emptied, because it may be out of
   * date, but the pane stays, so nothing jumps. again() then fills it. After a move the pane is closed already, and
   * then there is nothing to keep.
   */
  hold() {
    if (this.#element?.isConnected) this.#held = this.#openId;
    this.#empty();
  }

  /** Opens what was held, from the new `items`, or closes the pane when it isn't one of them any more. */
  again(items = []) {
    if (this.#held === null) return;
    const item = items.find(({ id }) => id === this.#held);
    this.#held = null;
    if (item) this.open(item);
    else this.#showDetails(null);
  }

  /** Takes every name off the page, and closes the pane unless another view's details are in it by now. */
  clear() {
    const ours = this.#held !== null || this.#element?.isConnected;
    this.#held = null;
    this.#empty();
    if (ours) this.#showDetails(null);
  }

  #empty() {
    this.#element?.replaceChildren();
    this.#element = null;
    this.#openId = null;
  }

  #buttons({ id, results }) {
    if (!this.#actions) return null;
    return this.#actions.assignments.editButtons(results.assignments.find((assignment) => assignment.id === id), results);
  }

  #facts(item) {
    const { facts, any_score: any, at_least: atLeast, no_score: noScore } = this.#words.calendar;
    const own = !item.learners;
    const rows = [
      [facts.status, pill(item.status, item.tone), item.extra ? ` ${item.extra}` : ''],
      own ? [facts.score, item.score || noScore] : null,
      [facts.due, showTime(item.due_at, this.#words.status.no_due)],
      [facts.needed, item.min_score > 0 ? fill(atLeast, { score: item.min_score }) : any],
      item.note ? [own ? facts.note_from : facts.note, ...lines(item.note)] : null,
      own ? [facts.class, item.class_name] : null, // a student can be in two classes, and a teacher's title says which
    ].filter(Boolean);
    return make('div', { className: 'ocs__table-wrap' }, make('table', { className: 'ocs__table ocs__table--list', 'aria-label': item.title },
      make('tbody', {}, ...rows.map(([name, ...value]) => make('tr', {}, make('th', { scope: 'row' }, name), make('td', {}, ...value))))));
  }

  #who({ learners, inactive, min_score: needed }) {
    if (!learners?.length) return null;
    const { who, student, facts } = this.#words.calendar;
    return make('section', { className: 'ocs__stack' }, heading('h3', who),
      listTable(who, [student, facts.status, facts.score], learners.map(({ classId, row, result }) => [
        learnerLink(classId, row), statusPill(result, this.#words, { needed }), scoreText(result, this.#words),
      ])),
      inactive ? text(counted(this.#words.today.not_counted, inactive)) : null);
  }
}
