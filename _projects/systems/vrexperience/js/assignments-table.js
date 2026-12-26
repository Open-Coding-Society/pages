// A class's assignments under its students: who each one is for, when it is due, how many are finished, and the
// buttons to change it. Only for somebody who can change them.
import { AdminTable } from './admin-table.js';
import { classAssignment } from './assignment-details.js';
import { neededText, showDue, showTime } from './assignment-words.js';
import { assignmentCounts } from './class-results.js';
import { fill, lines, make } from './dom.js';
import { card, heading, pill, ROOMY, TIGHT } from './progress-parts.js';
import { findMission, missionTitle } from './star-map.js';

const NAMES_MAX = 3;

export class AssignmentsTable {
  #words;
  #say;
  #map;
  #baseurl;
  #results = null;
  #table;

  /** @param {object} options.editor the AssignmentEditor, for the buttons */
  constructor({ words, editor, map = null, baseurl = '' }) {
    this.#words = words;
    this.#map = map;
    this.#baseurl = baseurl;
    this.#say = words.assign;
    const { columns } = this.#say;
    this.#table = new AdminTable({
      label: this.#say.table,
      empty: this.#say.no_match,
      words,
      sort: 2, // by due date, as on Today and in the calendar
      columns: [
        { title: columns.mission, text: ({ title, note }) => `${title} ${note}`, show: (assignment) => this.#mission(assignment) },
        { title: columns.who, look: ROOMY, text: (assignment) => this.#forWhom(assignment) },
        // Without a date it comes last.
        { title: columns.due, look: ROOMY, text: ({ due_at: due }) => due ?? '9999', show: ({ due_at: due }) => showTime(due, words.status.no_due) },
        {
          title: columns.finished,
          look: ROOMY,
          text: ({ id }) => assignmentCounts(id, this.#results.rows).finished,
          show: (assignment) => make('div', { className: 'vr-hub__pills' }, ...this.#finished(assignment)),
        },
        { title: columns.change, show: (assignment) => editor.editButtons(assignment, this.#results) },
      ],
    });
    this.title = heading('h3', this.#say.table_title);
    this.element = card(this.title, this.#table.element);
  }

  show(results) {
    this.#results = results;
    this.#table.show(results.assignments);
  }

  /** How far the class is, as the calendar and the details say it. */
  #finished(assignment) {
    const { status, tone, extra } = classAssignment(assignment, this.#results, this.#words);
    return [pill(status, tone), extra ? make('small', {}, extra) : null].filter(Boolean);
  }

  /** The mission and what is asked. Without room for more columns, the rest is under it. */
  #mission(assignment) {
    const cell = make('div', {},
      missionTitle(assignment.title, findMission(this.#map, assignment.mission_id)?.module.adventure, this.#baseurl), make('br'), make('small', {}, neededText(assignment, this.#words)));
    if (assignment.note) cell.append(make('br'), make('small', {}, make('strong', {}, this.#words.summary.note), ' ', ...lines(assignment.note)));
    cell.append(make('div', { className: `vr-hub__pills ${TIGHT}` }, make('small', {}, showDue(assignment.due_at, this.#words)),
      make('small', {}, this.#forWhom(assignment)), ...this.#finished(assignment)));
    return cell;
  }

  #forWhom({ whole_class: whole, learners }) {
    if (whole) return this.#say.whole_class;
    const names = this.#results.rows.filter(({ uid }) => learners.includes(uid)).map(({ name }) => name);
    if (!names.length) return this.#say.nobody_now;
    return names.length > NAMES_MAX ? fill(this.#say.some_count, { count: names.length }) : names.join(', ');
  }
}
