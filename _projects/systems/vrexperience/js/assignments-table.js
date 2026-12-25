// A class's assignments under its students: who each one is for, when it is due, how many are finished, and the
// buttons to change it. Only for somebody who can change them.
import { AdminTable } from './admin-table.js';
import { neededText, showTime } from './assignment-words.js';
import { assignmentCounts } from './class-results.js';
import { fill, lines, make } from './dom.js';
import { card, heading } from './progress-parts.js';

const NAMES_MAX = 3;

export class AssignmentsTable {
  #words;
  #say;
  #results = null;
  #table;

  /** @param {object} options.editor the AssignmentEditor, for the buttons */
  constructor({ words, editor }) {
    this.#words = words;
    this.#say = words.assign;
    const { columns } = this.#say;
    this.#table = new AdminTable({
      label: this.#say.table,
      empty: this.#say.no_match,
      words,
      columns: [
        { title: columns.mission, text: ({ title, note }) => `${title} ${note}`, show: (assignment) => this.#mission(assignment) },
        { title: columns.who, text: (assignment) => this.#forWhom(assignment) },
        { title: columns.due, text: ({ due_at: due }) => due ?? '', show: ({ due_at: due }) => showTime(due, words.status.no_due) },
        {
          title: columns.finished,
          text: ({ id }) => assignmentCounts(id, this.#results.rows).finished,
          show: ({ id }) => fill(words.students.finished_count, assignmentCounts(id, this.#results.rows)),
        },
        { title: columns.change, show: (assignment) => editor.editButtons(assignment, this.#results) },
      ],
    });
    this.element = card(heading('h3', this.#say.table_title), this.#table.element);
  }

  show(results) {
    this.#results = results;
    this.#table.show(results.assignments);
  }

  #mission(assignment) {
    const cell = make('div', {}, make('strong', {}, assignment.title), make('br'), make('small', {}, neededText(assignment, this.#words)));
    if (assignment.note) cell.append(make('br'), make('small', {}, ...lines(assignment.note)));
    return cell;
  }

  #forWhom({ whole_class: whole, learners }) {
    if (whole) return this.#say.whole_class;
    const names = this.#results.rows.filter(({ uid }) => learners.includes(uid)).map(({ name }) => name);
    if (!names.length) return this.#say.nobody_now;
    return names.length > NAMES_MAX ? fill(this.#say.some_count, { count: names.length }) : names.join(', ');
  }
}
