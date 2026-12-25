// The Calendar tab, for both roles: a month on wide screens, a dated list on phones, and under both what is overdue
// and what has no due date. The month and the list are both on the page and CSS hides one of them with display: none,
// so only one is seen, read aloud and reached with the keyboard, and turning a phone needs no redraw.
//
// Overdue and late come from the server's `overdue` and `status`. The clock is only used to mark today.
import { isFinished, scoreText, showDue, showTime, statusOf } from './assignment-words.js';
import { assignmentCounts } from './class-results.js';
import { button, fill, lines, make, problem } from './dom.js';
import { addMonths, datedList, dayDate, localDay, monthOf, monthWeeks, openingMonth, splitByDue } from './due-weeks.js';
import { SignedOutError } from './hub-data.js';
import { heading, learnerLink, listTable, loading, statusPill, text } from './progress-parts.js';

const MONTH_ID = 'vr-hub-calendar-month';

const showDay = (day, options) => dayDate(day).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' });
const clockTime = (time) => new Date(time).toLocaleTimeString(undefined, { timeStyle: 'short' });

export class CalendarView {
  #data;
  #words;
  #say;
  #showDetails;
  #actions;
  #now;
  #turn = 0;
  #classId;
  #results = null; // a teacher's class, as the server sent it
  #items = [];
  #month = null;
  #details = null;
  #openId = null; // the assignment they are about
  // Focus goes here when the button that had it is taken away.
  #title = make('h2', { className: 'ocs__section-title', tabIndex: -1 });
  #notice = make('div');
  #body = make('div', { className: 'ocs__stack' });
  // These stay in place while the months change: the heading so that its new month is announced, the buttons so that
  // the one just used keeps the focus.
  #monthTitle = make('h3', { className: 'ocs__section-title', id: MONTH_ID, 'aria-live': 'polite' });
  #weeks = make('tbody');
  #monthPart;

  /** `actions` is js/hub-actions.js, only for a teacher. `now` is there for the tests; the page leaves it out. */
  constructor({ data, words, showDetails, actions = null, now = () => new Date() }) {
    this.#data = data;
    this.#words = words;
    this.#say = words.calendar;
    this.#showDetails = showDetails;
    this.#actions = actions;
    this.#now = now;
    this.#monthPart = this.#makeMonth();
    this.element = make('div', { className: 'ocs__stack vr-hub__calendar' }, this.#title, this.#notice);
    this.#reset();
  }

  async show() {
    const { person, classId: chosen } = this.#data;
    const teacher = Boolean(person?.is_teacher || person?.is_admin);
    const classId = teacher ? chosen ?? null : null;
    // Details are still open here only after a change in the same place, and then they are drawn again.
    const openId = classId === this.#classId && this.#details?.isConnected ? this.#openId : null;
    this.#reset({ keepPane: openId !== null });
    const turn = this.#turn;
    if (classId !== this.#classId) this.#month = null; // the same class keeps the month that was being looked at
    this.#classId = classId;
    if (teacher && classId === null) {
      this.#notice.replaceChildren(text(this.#say.no_class));
      return;
    }
    this.#notice.replaceChildren(loading(this.#words));
    let answer;
    try {
      answer = await (teacher ? this.#data.results(classId) : this.#data.mine());
    } catch (error) {
      if (turn !== this.#turn || error instanceof SignedOutError) return;
      this.#fail(error);
      if (openId !== null) this.#showDetails(null);
      return;
    }
    if (turn !== this.#turn) return; // another class was chosen, or the person signed out, while this was on its way
    this.#results = teacher ? answer : null;
    if (teacher) this.#title.textContent = fill(this.#say.class_title, { name: answer.class.name });
    this.#items = answer.assignments.map((assignment) => (teacher ? this.#classItem(assignment, answer) : this.#ownItem(assignment)));
    this.#notice.replaceChildren(...(this.#items.length ? [] : [text(teacher ? this.#say.class_empty : this.#say.own_empty)]));
    this.#draw();
    if (openId === null) return;
    const item = this.#items.find(({ id }) => id === openId);
    if (item) this.#open(item);
    else this.#showDetails(null);
  }

  clear() {
    this.#reset();
    this.#classId = undefined;
    this.#month = null;
  }

  /** Takes everything about a person or a class off the page, the open details too, and drops answers still on their way. */
  #reset({ keepPane = false } = {}) {
    this.#turn += 1;
    this.#results = null;
    this.#items = [];
    this.#title.textContent = this.#say.title;
    this.#notice.replaceChildren();
    this.#body.remove();
    this.#body.replaceChildren();
    this.#weeks.replaceChildren();
    this.#monthTitle.textContent = '';
    // The pane may hold another view's details by now, and those aren't ours to close.
    const ours = this.#details?.isConnected;
    this.#details?.replaceChildren();
    this.#details = null;
    this.#openId = null;
    if (ours && !keepPane) this.#showDetails(null);
  }

  #fail(error) {
    this.#notice.replaceChildren(problem(error.message, () => {
      this.#title.focus();
      this.show();
    }, this.#words.status.try_again));
  }

  // ── What each role sees of an assignment: {status, pill, extra, overdue, finished} beside the server's own fields ──

  #classItem(assignment, { class: { id, name }, rows }) {
    const { given, finished, left, overdue } = assignmentCounts(assignment.id, rows);
    const everyone = given > 0 && left === 0;
    return {
      ...assignment,
      class_name: name,
      learners: rows.map((row) => ({ classId: id, row, result: row.results.find((result) => result.assignment_id === assignment.id) }))
        .filter(({ row, result }) => result && row.active !== false), // the same learners as the count
      status: given ? fill(this.#say.finished, { finished, given }) : this.#say.nobody,
      pill: (overdue && 'bad') || (everyone && 'good') || 'neutral',
      extra: overdue ? fill(this.#say.students_overdue, { count: overdue }) : '',
      overdue: overdue > 0,
      finished: everyone,
    };
  }

  #ownItem(assignment) {
    const { text: status, pill } = statusOf(assignment, this.#words);
    return { ...assignment, status, pill, extra: '', finished: isFinished(assignment), score: scoreText(assignment, this.#words) };
  }

  // ── Drawing ──

  #today() {
    return localDay(this.#now());
  }

  #draw() {
    const today = this.#today();
    const { days, undated } = splitByDue(this.#items);
    this.#month ??= openingMonth(splitByDue(this.#items.filter((item) => !item.finished)).days, today);
    this.#drawMonth();
    const { ahead, earlier } = datedList(days, today);
    this.#body.append(
      this.#monthPart,
      make('div', { className: 'ocs__stack vr-hub__calendar-list' },
        this.#dayList(this.#say.ahead, ahead), this.#dayList(this.#say.earlier, earlier)),
      ...[
        this.#shortList(this.#say.overdue, this.#items.filter((item) => item.overdue)),
        this.#shortList(this.#say.undated, undated),
      ].filter(Boolean),
    );
    this.element.append(this.#body);
  }

  #makeMonth() {
    const say = this.#say;
    const move = (month) => {
      this.#month = month;
      this.#drawMonth();
    };
    // Any seven days in a row, from a Sunday, name the columns.
    const names = monthWeeks('2026-01')[0].map((day) => make('th', { scope: 'col', 'aria-label': showDay(day, { weekday: 'long' }) },
      showDay(day, { weekday: 'short' })));
    return make('section', { className: 'vr-hub__calendar-month', 'aria-labelledby': MONTH_ID },
      make('div', { className: 'ocs__card-header' }, this.#monthTitle, make('div', { className: 'ocs__links' },
        button(say.previous, '', () => move(addMonths(this.#month, -1)), say.month),
        button(say.today, '', () => move(monthOf(this.#today())), say.today_about),
        button(say.next, '', () => move(addMonths(this.#month, 1)), say.month))),
      make('div', { className: 'ocs__table-wrap' }, make('table', { className: 'ocs__table', 'aria-labelledby': MONTH_ID },
        make('thead', {}, make('tr', {}, ...names)), this.#weeks)));
  }

  #drawMonth() {
    const today = this.#today();
    const due = new Map(splitByDue(this.#items).days.map(({ day, items }) => [day, items]));
    this.#monthTitle.textContent = showDay(`${this.#month}-01`, { month: 'long', year: 'numeric' });
    this.#weeks.replaceChildren(...monthWeeks(this.#month).map((week) => make('tr', {},
      ...week.map((day) => this.#cell(day, due.get(day), day === today)))));
  }

  #cell(day, items, isToday) {
    // A day of the month before or after says its month, so the numbers around the edge aren't mistaken for this month's.
    const outside = monthOf(day) !== this.#month;
    const number = showDay(day, outside ? { month: 'short', day: 'numeric' } : { day: 'numeric' });
    return make('td', { 'aria-current': isToday ? 'date' : null },
      make('time', { dateTime: day }, number),
      isToday ? make('b', { className: 'ocs__status-pill ocs__status-pill--good' }, this.#say.today) : null,
      items ? this.#rows(items, (item) => clockTime(item.due_at)) : null);
  }

  #dayList(title, days) {
    if (!days.length) return null;
    return make('section', { className: 'ocs__stack' }, heading('h3', title),
      ...days.flatMap(({ day, items }) => [
        make('h4', {}, showDay(day, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })),
        this.#rows(items, (item) => clockTime(item.due_at)),
      ]));
  }

  #shortList(title, items) {
    if (!items.length) return null;
    return make('section', {}, heading('h3', title), this.#rows(items, (item) => (item.due_at ? showDue(item.due_at, this.#words) : '')));
  }

  /** Assignments as buttons. `when(item)` is what the place it stands in doesn't say yet: the time, or the whole date. */
  #rows(items, when) {
    return make('ul', { className: 'ocs__bar-list' }, ...items.map((item) => make('li', {}, make('button', {
      type: 'button',
      className: 'ocs__bar-row',
      // Somebody moving from button to button doesn't hear the column or the heading, so the name has the date in it.
      'aria-label': [item.title, item.status, item.extra, showDue(item.due_at, this.#words)].filter(Boolean).join(', '),
      onclick: () => this.#open(item),
    },
    make('strong', { className: 'ocs__bar-name' }, item.title),
    this.#pill(item),
    make('em', { className: 'ocs__bar-meta' }, [when(item), item.extra].filter(Boolean).join(', '))))));
  }

  // ── Details ──

  #open(item) {
    const { facts, any_score: any, at_least: atLeast, no_score: noScore, who, student } = this.#say;
    const rows = [
      [facts.mission, item.title],
      [facts.class, item.class_name],
      [facts.due, showTime(item.due_at, this.#words.status.no_due)],
      [facts.needed, item.min_score > 0 ? fill(atLeast, { score: item.min_score }) : any],
      item.note ? [facts.note, ...lines(item.note)] : null,
      [facts.status, this.#pill(item), item.extra ? ` ${item.extra}` : ''],
      item.learners ? null : [facts.score, item.score || noScore],
    ].filter(Boolean);
    this.#details = make('div', { className: 'ocs__stack' },
      make('div', { className: 'ocs__table-wrap' }, make('table', { className: 'ocs__table ocs__table--list', 'aria-label': item.title },
        make('tbody', {}, ...rows.map(([name, ...value]) => make('tr', {},
          make('th', { scope: 'row' }, name), make('td', {}, ...value)))))),
      this.#actions?.assignments.editButtons(this.#results.assignments.find(({ id }) => id === item.id), this.#results),
      item.learners?.length ? make('section', {}, heading('h3', who),
        listTable(who, [student, facts.status, facts.score], item.learners.map(({ classId, row, result }) => [
          learnerLink(classId, row), statusPill(result, this.#words), scoreText(result, this.#words),
        ]))) : null);
    this.#openId = item.id;
    this.#showDetails(this.#details, item.title);
  }

  #pill({ pill, status }) {
    return make('b', { className: `ocs__status-pill ocs__status-pill--${pill}` }, status);
  }
}
