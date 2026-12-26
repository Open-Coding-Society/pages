// A teacher's Today for the chosen class: who needs a look, what is coming up and what is past due. A student is one
// click from their summary, and a mission is one click from who finished it and the buttons that change it. With
// `actions` (js/hub-actions.js), missions are assigned here too.
import { AssignmentDetails, classAssignment } from './assignment-details.js';
import { counted, showDue } from './assignment-words.js';
import { chosenClass, dueOrder, inactiveCount, needsLook } from './class-results.js';
import { fill, make, problem } from './dom.js';
import { SignedOutError } from './hub-data.js';
import { writeAddress } from './hub-router.js';
import {
  card, classHint, heading, learnerLink, listTable, loading, needPills, pageTitle, pill, pills, showAll, text, trying,
} from './progress-parts.js';

// More students than this push the due dates off the screen, so the rest wait for "Show all".
const LOOK_FIRST = 5;

export class TeacherToday {
  #data;
  #words;
  #actions;
  #details;
  #now;
  #allOf = null; // the class whose whole "Needs a look" is open. It stays open when the same class is drawn again
  #turn = 0;

  element = make('div', { className: 'ocs__stack ocs__stack--wide' });

  /** `actions` is js/hub-actions.js, which the page passes for a teacher. `now` is there for the tests; the page leaves it out. */
  constructor({ data, words, showDetails, actions = null, now = () => new Date() }) {
    this.#data = data;
    this.#words = words;
    this.#actions = actions;
    this.#now = now;
    this.#details = new AssignmentDetails({ words, showDetails, actions });
  }

  async show() {
    this.#turn += 1;
    const turn = this.#turn;
    this.#details.hold();
    this.element.replaceChildren(loading(this.#words));
    try {
      const { classes } = await this.#data.classes();
      if (turn !== this.#turn) return;
      const chosen = chosenClass(classes, this.#data.classId);
      if (!chosen) {
        this.element.replaceChildren(classHint(this.#words.today.no_class, this.#actions?.classes.newButton()));
        this.#details.again();
        return;
      }
      this.#data.classId = chosen.id; // so the other tabs show this class too
      const results = await this.#data.results(chosen.id);
      if (turn === this.#turn) this.#draw(results);
    } catch (error) {
      if (turn !== this.#turn || error instanceof SignedOutError) return;
      this.#details.clear();
      this.element.replaceChildren(problem(error.message, trying(this.element, () => this.show()), this.#words.status.try_again));
    }
  }

  clear() {
    this.#turn += 1;
    this.#allOf = null;
    this.#details.clear();
    this.element.replaceChildren();
  }

  #draw(results) {
    const { class: { id, name }, assignments, rows } = results;
    const words = this.#words.today;
    const title = pageTitle(name, { ofClass: true });
    if (!rows.length) {
      this.element.replaceChildren(title, classHint(words.empty_class, this.#actions?.classes.addButton()));
      this.#details.again();
      return;
    }
    const look = needsLook(rows);
    const inactive = inactiveCount(rows);
    const items = [...assignments].sort((a, b) => dueOrder(a) - dueOrder(b)).map((assignment) => classAssignment(assignment, results, this.#words));
    this.element.replaceChildren(...[
      make('div', { className: 'ocs__card-header' }, title,
        make('div', { className: 'ocs__links' },
          make('a', { className: 'ocs__btn small', href: writeAddress({ tab: 'students', classId: id }) }, words.all_students),
          assignments.length ? this.#actions?.assignments.assignButton() : null)), // else the hint below has the button
      look.length ? this.#needsLook(id, look) : null, // who to talk to comes before anything else
      ...this.#due(items),
      items.length && !look.length ? text(words.nobody_needs_look) : null,
      items.length && inactive ? text(counted(words.not_counted, inactive)) : null,
    ].filter(Boolean));
    this.#mark(this.#details.again(items));
  }

  /** Marks the mission whose details are beside the list. Where they take the list's place there is nothing to mark. */
  #mark(item) {
    const beside = this.element.offsetWidth > 0; // the stylesheet hides the list when both don't fit
    this.element.querySelectorAll('[data-assignment]').forEach((button) => {
      if (item && beside && button.dataset.assignment === String(item.id)) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  // Work that everyone has finished needs nothing from a teacher in a hurry, so it is only counted. What is past due is
  // the server's word: the rows with somebody overdue. An old date that nobody is late for isn't one of them, except when
  // nobody has the mission: then there is nobody who could be late, and an old date isn't coming up either.
  #due(items) {
    const words = this.#words.today;
    if (!items.length) return [classHint(words.no_assignments, this.#actions?.assignments.assignButton())];
    const isPast = ({ overdue, counts, due_at: due }) => overdue || (!counts.given && Boolean(due) && Date.parse(due) < this.#now().getTime());
    const open = items.filter(({ finished }) => !finished);
    const done = items.length - open.length;
    const parts = [
      this.#dueList(words.coming_up, open.filter((item) => !isPast(item))),
      this.#dueList(words.past_due, open.filter(isPast).reverse()), // the newest first
    ].filter(Boolean);
    if (!parts.length) return [card(heading('h3', words.coming_up), text(words.everything_done))];
    return done ? [...parts, text(counted(words.also_done, done))] : parts;
  }

  #dueList(title, items) {
    if (!items.length) return null;
    const words = this.#words.today;
    return card(heading('h3', title), listTable(title, [words.mission, words.finished], items.map((item) => this.#dueRow(item)),
      items.map(({ counts }) => (counts.given ? '' : 'vr-hub__quiet'))));
  }

  #dueRow(item) {
    const words = this.#words.today;
    const { given, finished, left, overdue } = item.counts;
    const mission = make('div', {},
      make('button', { type: 'button', className: 'vr-hub__press', 'data-assignment': item.id, onclick: () => { this.#details.open(item); this.#mark(item); } }, item.title),
      make('br'), make('small', {}, showDue(item.due_at, this.#words)));
    if (!given) return [mission, words.nobody_has_it];
    const count = fill(words.finished_count, { finished, given });
    return [mission, make('div', {}, count, make('br'),
      overdue ? pill(fill(words.overdue, { count: overdue }), 'bad') : make('small', {}, fill(words.left, { count: left })),
      make('progress', { className: 'ocs__progress', max: given, value: finished, 'aria-label': `${item.title}: ${count}` }))];
  }

  /** The ones with the most first, and only a few of them until somebody asks for all. */
  #needsLook(classId, found) {
    const words = this.#words.today;
    const table = listTable(words.needs_look, [words.student, words.why], found.map(({ row, overdue, low }) => [
      learnerLink(classId, row), pills(...needPills({ overdue, low }, this.#words)),
    ]));
    const more = [...table.querySelectorAll('tr')].slice(1 + LOOK_FIRST);
    const isLong = more.length > 1; // a button to show one more row would take that row's place
    return card(
      make('div', { className: 'ocs__card-header' }, heading('h3', words.needs_look), text(counted(words.students, found.length))),
      table,
      isLong ? showAll({
        count: found.length,
        words: this.#words,
        open: this.#allOf === classId,
        fold: (shut) => more.forEach((row) => { row.hidden = shut; }),
        onChange: (open) => { this.#allOf = open ? classId : null; },
      }) : null);
  }
}
