// Students: the chosen class as a table to search and sort, and one learner's summary in the details pane, with
// Previous and Next in the order the table shows. Under the table, a teacher changes what is assigned.
import { AdminTable } from './admin-table.js';
import { counted, scoreText, showTime, statusOf } from './assignment-words.js';
import { AssignmentsTable } from './assignments-table.js';
import { assignmentsOf, chosenClass, columnTitles, lastPlayed, learnerCounts } from './class-results.js';
import { fill, make, problem } from './dom.js';
import { SignedOutError } from './hub-data.js';
import { writeAddress } from './hub-router.js';
import { LearnerSummary } from './learner-summary.js';
import { classHint, heading, learnerLink, loading, resultCell, text } from './progress-parts.js';

// With more assignments than this, a column for each would scroll sideways between the side panes on a 1366 laptop.
const COLUMNS_MAX = 3;

export class StudentsView {
  #data;
  #words;
  #go;
  #showDetails;
  #actions;
  #turn = 0;
  #results = null; // the class on the page
  #table = null;
  #tableKey = ''; // what the table's columns are for
  #assignments = null; // the table under it
  #uid = null; // the learner in the details pane
  #summary;
  #previous;
  #next;
  #position = make('p', { className: 'ocs__text' });
  #details;

  element = make('div', { className: 'ocs__stack' });

  /** `actions` is js/hub-actions.js: with it, the class and its assignments can be changed. */
  constructor({ data, words, map = null, baseurl = '', go, showDetails, actions = null }) {
    this.#data = data;
    this.#words = words;
    this.#go = go;
    this.#showDetails = showDetails;
    this.#actions = actions;
    this.#summary = new LearnerSummary({ data, words, map, baseurl });
    const step = (label) => make('button', { type: 'button', className: 'ocs__btn small' }, label);
    this.#previous = step(words.students.previous);
    this.#next = step(words.students.next);
    // One element for every learner, so focus stays on Next while going through the class.
    this.#details = make('div', { className: 'ocs__stack' },
      make('div', { className: 'ocs__links' }, this.#previous, this.#next, this.#position), this.#summary.element);
  }

  async show({ classId = null, uid = null } = {}) {
    this.#turn += 1;
    const turn = this.#turn;
    const wanted = classId ?? this.#data.classId;
    if (!this.#results || String(this.#results.class.id) !== String(wanted)) this.#empty(loading(this.#words));
    try {
      const { classes } = await this.#data.classes();
      if (turn !== this.#turn) return;
      const chosen = chosenClass(classes, wanted);
      if (!chosen) {
        this.#empty(classHint(this.#words.today.no_class, this.#actions?.classes.newButton()));
        return;
      }
      this.#data.classId = chosen.id;
      const results = await this.#data.results(chosen.id);
      if (turn !== this.#turn) return;
      if (results !== this.#results) this.#draw(results);
      this.#choose(uid);
    } catch (error) {
      if (turn !== this.#turn || error instanceof SignedOutError) return;
      this.#empty(problem(error.message, () => this.show({ classId, uid }), this.#words.status.try_again));
    }
  }

  clear() {
    this.#turn += 1;
    this.#empty();
  }

  /** Forgets the class and its learner, with `instead` in the class's place. */
  #empty(...instead) {
    this.#results = null;
    this.#table = null;
    this.#assignments = null;
    this.element.replaceChildren(...instead);
    this.#choose(null);
  }

  // --- the table -----------------------------------------------------------------------------------------------------

  #draw(results) {
    const words = this.#words.students;
    const { class: { name }, assignments, rows } = results;
    this.#results = results;
    // A student who hasn't joined yet doesn't stop a teacher from changing what is assigned already.
    const managed = this.#actions && assignments.length ? this.#managed(results) : null;
    if (!rows.length) {
      this.#table = null;
      this.element.replaceChildren(...[
        heading('h2', name), classHint(this.#words.today.empty_class, this.#actions?.classes.addButton()), managed,
      ].filter(Boolean));
      return;
    }
    this.#fillTable(assignments, rows);
    this.element.replaceChildren(...[
      make('div', { className: 'ocs__card-header' }, heading('h2', name), this.#actions?.assignments.assignButton()),
      text(assignments.length ? `${counted(words.assignments, assignments.length)} ${words.pick}` : words.no_assignments),
      this.#table.element,
      text(words.last_played_about),
      managed,
    ].filter(Boolean));
  }

  #managed(results) {
    this.#assignments ??= new AssignmentsTable({ words: this.#words, editor: this.#actions.assignments });
    this.#assignments.show(results);
    return this.#assignments.element;
  }

  /** The table is kept while its columns are the same, so its search and its order stay after a change. */
  #fillTable(assignments, rows) {
    const words = this.#words.students;
    const counts = assignments.length > COLUMNS_MAX;
    const key = JSON.stringify(counts || assignments.map(({ id, title, due_at: due }) => [id, title, due]));
    if (!this.#table || key !== this.#tableKey) {
      this.#tableKey = key;
      this.#table = new AdminTable({
        label: words.label,
        empty: words.no_match,
        words: this.#words,
        columns: [
          // Two learners can have one name, so searching reads the user id too, and it shows when it is needed.
          { title: words.student, text: (row) => `${row.name} ${row.uid}`, show: (row) => this.#name(row) },
          ...(counts ? this.#countColumns() : this.#assignmentColumns(assignments)),
          { title: words.last_played, text: (row) => lastPlayed(row) ?? '', show: (row) => showTime(lastPlayed(row), words.never) },
        ],
        onDraw: () => this.#follow(),
      });
    }
    this.#table.show(rows);
  }

  #assignmentColumns(assignments) {
    const titles = columnTitles(assignments, this.#words);
    const { not_assigned: notAssigned } = this.#words.students;
    const resultOf = (row, id) => row.results.find((result) => result.assignment_id === id);
    return assignments.map(({ id }, index) => ({
      title: titles[index],
      text: (row) => {
        const result = resultOf(row, id);
        return result ? `${statusOf(result, this.#words).text} ${scoreText(result, this.#words)}` : notAssigned;
      },
      show: (row) => {
        const result = resultOf(row, id);
        return result ? resultCell(result, this.#words) : notAssigned;
      },
    }));
  }

  #countColumns() {
    const words = this.#words.students;
    const counts = (row) => learnerCounts(row.results);
    return [
      {
        title: words.finished,
        text: (row) => counts(row).finished,
        show: (row) => (row.results.length ? fill(words.finished_count, counts(row)) : words.not_assigned),
      },
      { title: words.overdue, text: (row) => counts(row).overdue },
      { title: words.low, text: (row) => counts(row).low },
    ];
  }

  #name(row) {
    const { class: { id }, rows } = this.#results;
    const link = learnerLink(id, row, {
      'data-uid': row.uid,
      // The address is already theirs, so pressing the name again after Back on a phone changes nothing by itself.
      onclick: (event) => {
        if (row.uid !== this.#uid) return;
        event.preventDefault();
        this.#showDetails(this.#details, row.name);
      },
    });
    const isShared = rows.filter(({ name }) => name === row.name).length > 1;
    return make('div', {}, link,
      ...(isShared ? [make('br'), make('small', {}, row.uid)] : []),
      ...(row.active === false ? [' ', make('b', { className: 'ocs__status-pill ocs__status-pill--neutral' }, this.#words.students.inactive)] : []));
  }

  // --- the learner ---------------------------------------------------------------------------------------------------

  /** Opens this learner beside the table, or nobody. Someone who isn't in the class gets a sentence and no request. */
  #choose(uid) {
    this.#uid = uid;
    const row = this.#results?.rows.find((candidate) => candidate.uid === uid);
    this.#follow();
    if (row) {
      this.#summary.show({
        uid, name: row.name, active: row.active, className: this.#results.class.name,
        assignments: assignmentsOf(row, this.#results.assignments),
      });
      this.#showDetails(this.#details, row.name);
      return;
    }
    this.#summary.clear();
    if (uid === null) this.#showDetails(null);
    else this.#showDetails(text(this.#words.students.not_in_class), this.#words.students.not_found);
  }

  /** Marks the open learner in the table, and points Previous and Next at their neighbours in its order. */
  #follow() {
    this.#table?.element.querySelectorAll('[data-uid]').forEach((link) => {
      if (link.dataset.uid === this.#uid) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    const words = this.#words.students;
    const shown = this.#uid === null ? [] : this.#table?.shown ?? [];
    const at = shown.findIndex(({ uid }) => uid === this.#uid);
    this.#point(this.#previous, words.previous, at > 0 ? shown[at - 1] : null);
    // A search can hide the open learner. Next then starts at the first one found.
    this.#point(this.#next, words.next, shown[at + 1] ?? null);
    this.#position.textContent = at < 0 ? '' : fill(words.position, { at: at + 1, total: shown.length });
  }

  /** With nobody to go to, the button stays where it is and keeps its focus, but does nothing. */
  #point(button, label, row) {
    button.setAttribute('aria-label', row ? `${label}: ${row.name}` : label);
    button.setAttribute('aria-disabled', String(!row));
    button.onclick = row ? () => this.#go(writeAddress({ tab: 'students', classId: this.#results.class.id, uid: row.uid })) : null;
  }
}
