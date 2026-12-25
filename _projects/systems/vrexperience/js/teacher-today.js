// A teacher's Today for the chosen class: what is due, and who needs a look, each one click from their summary.
// With `actions` (js/hub-actions.js), missions are assigned and changed here too.
import { counted, showDue } from './assignment-words.js';
import { assignmentCounts, chosenClass, dueOrder, needsLook } from './class-results.js';
import { fill, make, problem } from './dom.js';
import { SignedOutError } from './hub-data.js';
import { writeAddress } from './hub-router.js';
import { card, classHint, heading, learnerLink, listTable, loading, text } from './progress-parts.js';

export class TeacherToday {
  #data;
  #words;
  #actions;
  #results = null;
  #turn = 0;

  element = make('div', { className: 'ocs__stack ocs__stack--wide' });

  constructor({ data, words, actions = null }) {
    this.#data = data;
    this.#words = words;
    this.#actions = actions;
  }

  async show() {
    this.#turn += 1;
    const turn = this.#turn;
    this.element.replaceChildren(loading(this.#words));
    try {
      const { classes } = await this.#data.classes();
      if (turn !== this.#turn) return;
      const chosen = chosenClass(classes, this.#data.classId);
      if (!chosen) {
        this.element.replaceChildren(classHint(this.#words.today.no_class, this.#actions?.classes.newButton()));
        return;
      }
      this.#data.classId = chosen.id; // so the other tabs show this class too
      const results = await this.#data.results(chosen.id);
      if (turn === this.#turn) this.#draw(results);
    } catch (error) {
      if (turn !== this.#turn || error instanceof SignedOutError) return;
      this.element.replaceChildren(problem(error.message, () => this.show(), this.#words.status.try_again));
    }
  }

  clear() {
    this.#turn += 1;
    this.#results = null;
    this.element.replaceChildren();
  }

  #draw(results) {
    const { class: { id, name }, assignments, rows } = results;
    const words = this.#words.today;
    this.#results = results;
    if (!rows.length) {
      this.element.replaceChildren(heading('h2', name), classHint(words.empty_class, this.#actions?.classes.addButton()));
      return;
    }
    this.element.replaceChildren(
      make('div', { className: 'ocs__card-header' }, heading('h2', name),
        make('div', { className: 'ocs__links' },
          make('a', { className: 'ocs__btn small', href: writeAddress({ tab: 'students', classId: id }) }, words.all_students),
          assignments.length ? this.#actions?.assignments.assignButton() : null)), // else the hint below has the button
      this.#due(assignments, rows),
      ...(assignments.length ? [this.#needsLook(id, rows)] : []),
    );
  }

  // Work that everyone has finished needs nothing from a teacher in a hurry, so it is only counted.
  #due(assignments, rows) {
    const words = this.#words.today;
    if (!assignments.length) return classHint(words.no_assignments, this.#actions?.assignments.assignButton());
    const counts = [...assignments].sort((a, b) => dueOrder(a) - dueOrder(b))
      .map((assignment) => ({ assignment, ...assignmentCounts(assignment.id, rows) }));
    const open = counts.filter(({ given, left }) => left || !given);
    const done = counts.length - open.length;
    return card(heading('h3', words.due),
      open.length ? listTable(words.due, [words.mission, words.finished, ...(this.#actions ? [words.change] : [])], open.map((line) => [
        ...this.#dueRow(line), ...(this.#actions ? [this.#actions.assignments.editButtons(line.assignment, this.#results)] : []),
      ])) : null,
      done ? text(open.length ? counted(words.also_done, done) : words.everything_done) : null);
  }

  #dueRow({ assignment, given, finished, left, overdue }) {
    const words = this.#words.today;
    const mission = make('div', {}, make('strong', {}, assignment.title), make('br'), make('small', {}, showDue(assignment.due_at, this.#words)));
    if (!given) return [mission, words.nobody_has_it];
    const count = fill(words.finished_count, { finished, given });
    return [mission, make('div', {}, count, make('br'), make('small', {}, fill(words.left, { count: left })),
      overdue ? make('small', {}, `, ${fill(words.overdue, { count: overdue })}`) : null,
      make('progress', { className: 'ocs__progress', max: given, value: finished, 'aria-label': `${assignment.title}: ${count}` }))];
  }

  #needsLook(classId, rows) {
    const words = this.#words.today;
    const found = needsLook(rows);
    if (!found.length) return card(heading('h3', words.needs_look), text(words.nobody_needs_look));
    return card(
      make('div', { className: 'ocs__card-header' }, heading('h3', words.needs_look), text(counted(words.students, found.length))),
      listTable(words.needs_look, [words.student, words.why], found.map(({ row, overdue, low }) => [
        learnerLink(classId, row),
        [overdue ? fill(words.overdue, { count: overdue }) : null, low ? fill(words.low, { count: low }) : null].filter(Boolean).join(', '),
      ])));
  }
}
