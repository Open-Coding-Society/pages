// One assignment up close, in the details pane. Today and the calendar open the same details from here, so a mission
// says the same wherever it is pressed, and a teacher changes it there. An "item" is an assignment with what this reader sees of it.
//
// Overdue and late come from the server's `overdue` and `status`, never from the clock.
import { counted, isFinished, scoreText, showTime, statusesOf } from './assignment-words.js';
import { assignmentCounts, inactiveCount } from './class-results.js';
import { fill, lines, make } from './dom.js';
import { heading, learnerLink, listTable, pill, siteHref, statusPills, text } from './progress-parts.js';
import { findMission } from './star-map.js';

/** The students a teacher has to talk to come first: overdue, too low, not finished, finished. The rest is by name, as it came. */
function urgency({ result }) {
  if (result.overdue) return 0;
  if (result.status === 'below') return 1;
  return isFinished(result) ? 3 : 2;
}

/** An item for a teacher: {status, tone, extra} say how the class is doing. */
export function classAssignment(assignment, results, words) {
  const { class: { id, name }, rows } = results;
  const say = words.calendar;
  const counts = assignmentCounts(assignment.id, rows);
  const { given, finished, left, overdue } = counts;
  const everyone = given > 0 && left === 0;
  const done = given ? fill(say.finished, { finished, given }) : say.nobody;
  return {
    ...assignment,
    results, // the class as the server sent it, for the buttons that change the assignment
    counts,
    class_name: name,
    learners: rows.map((row) => ({ classId: id, row, result: row.results.find((result) => result.assignment_id === assignment.id) }))
      .filter(({ row, result }) => result && row.active !== false) // the same learners as the count
      .sort((a, b) => urgency(a) - urgency(b)),
    inactive: inactiveCount(rows),
    // The pill has the reason for its colour, so the number of students who finished moves beside it.
    ...(overdue ? { status: fill(say.students_overdue, { count: overdue }), extra: done } : { status: done, extra: '' }),
    tone: (overdue && 'bad') || (everyone && 'good') || 'neutral',
    overdue: overdue > 0,
    finished: everyone,
  };
}

/** An item for the student whose assignment it is, from GET /api/vr/assignments. */
export function ownAssignment(assignment, words) {
  const [{ text: status, pill: tone }, ...more] = statusesOf(assignment, words, { own: true });
  return { ...assignment, status, tone, extra: more.map((one) => one.text).join(', '), finished: isFinished(assignment), score: scoreText(assignment, words) };
}

export class AssignmentDetails {
  #words;
  #showDetails;
  #actions;
  #map;
  #baseurl;
  #element = null; // what is in the pane, while it is ours
  #openId = null; // the assignment it is about
  #held = null; // the one to open again when the view has its new answers

  /** `actions` is js/hub-actions.js, only for a teacher: with it, the details have the buttons that change the assignment. */
  constructor({ words, showDetails, map = null, baseurl = '', actions = null }) {
    this.#words = words;
    this.#showDetails = showDetails;
    this.#map = map;
    this.#baseurl = baseurl;
    this.#actions = actions;
  }

  /** Opens an item. The pane's own title says which mission it is. */
  open(item) {
    this.#openId = item.id;
    this.#element = make('div', { className: 'ocs__stack' }, this.#facts(item), this.#next(item) ?? this.#buttons(item), this.#who(item));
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

  /** Opens what was held, from the new `items`, or closes the pane when it isn't one of them any more. The item, or null. */
  again(items = []) {
    if (this.#held === null) return null;
    const item = items.find(({ id }) => id === this.#held) ?? null;
    this.#held = null;
    if (item) this.open(item);
    else this.#showDetails(null);
    return item;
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

  /** What a student does with it: read the adventure, as on Today. */
  #next({ learners, mission_id: id }) {
    const adventure = learners ? null : findMission(this.#map, id)?.module.adventure;
    if (!adventure) return null;
    return make('div', { className: 'ocs__links' },
      make('a', { className: 'ocs__btn accent fill', href: siteHref(this.#baseurl, adventure) }, this.#words.today.read_adventure));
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
    return make('div', { className: 'ocs__table-wrap' }, make('table', { className: 'ocs__table ocs__table--list vr-hub__facts', 'aria-label': item.title },
      make('tbody', {}, ...rows.map(([name, ...value]) => make('tr', {}, make('th', { scope: 'row' }, name), make('td', {}, ...value))))));
  }

  #who({ learners, counts, inactive, min_score: needed }) {
    if (!learners?.length) return null;
    const { who, who_count: whoCount, student, facts } = this.#words.calendar;
    return make('section', { className: 'ocs__stack' }, heading('h3', fill(whoCount, counts)),
      listTable(who, [student, facts.status, facts.score], learners.map(({ classId, row, result }) => [
        learnerLink(classId, row), statusPills(result, this.#words, { needed }), scoreText(result, this.#words),
      ])),
      inactive ? text(counted(this.#words.today.not_counted, inactive)) : null);
  }
}
