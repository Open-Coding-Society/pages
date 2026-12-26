// The Calendar tab, for both roles: what is overdue first, then a month on wide screens or a dated list on phones, then
// what has no due date. School breaks have their name on their days. The month and the list are both on the page and CSS
// hides one of them with display: none, so only one is seen, read aloud and reached with the keyboard, and turning a
// phone needs no redraw.
//
// Overdue and late come from the server's `overdue` and `status`. The clock is only used to mark today.
import { AssignmentDetails, classAssignment, ownAssignment } from './assignment-details.js';
import { counted, isDayEnd, showDue } from './assignment-words.js';
import { dueOrder, inactiveCount } from './class-results.js';
import { button, fill, make, problem } from './dom.js';
import {
  addMonths, breakOn, breaksAhead, datedList, dayDate, localDay, monthOf, monthWeeks, openingMonth, schoolBreaks, splitByDue,
} from './due-weeks.js';
import { SignedOutError } from './hub-data.js';
import { heading, loading, pageTitle, pill, STACK, text, trying, WIDE } from './progress-parts.js';

const MONTH_ID = 'vr-hub-calendar-month';

const dayText = (day, options) => dayDate(day).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' });
/** The time something is due, or nothing for the end of the day, which is what a day alone means. */
function clockTime(time) {
  const at = new Date(time);
  return isDayEnd(at) ? '' : at.toLocaleTimeString(undefined, { timeStyle: 'short' });
}

export class CalendarView {
  #data;
  #words;
  #say;
  #breaks;
  #now;
  #turn = 0;
  #classId;
  #items = [];
  #month = null;
  #details;
  #title = pageTitle('');
  #notice = make('div');
  #body = make('div', { className: STACK });
  // These stay in place while the months change: the heading so that its new month is announced, the buttons so that
  // the one just used keeps the focus.
  #monthTitle = make('h3', { className: 'ocs__section-title', id: MONTH_ID, 'aria-live': 'polite' });
  #weeks = make('tbody');
  #monthPart;

  /**
   * `actions` is js/hub-actions.js, only for a teacher. `school` has the school weeks (js/due-weeks.js schoolBreaks), or is
   * null. `now` is there for the tests; the page leaves it out.
   */
  constructor({ data, words, map = null, baseurl = '', showDetails, actions = null, school = null, now = () => new Date() }) {
    this.#data = data;
    this.#words = words;
    this.#say = words.calendar;
    this.#details = new AssignmentDetails({ words, showDetails, map, baseurl, actions });
    this.#breaks = schoolBreaks(school);
    this.#now = now;
    this.#monthPart = this.#makeMonth();
    this.element = make('div', { className: `${STACK} vr-hub__tables` }, this.#title, this.#notice);
    this.#reset();
  }

  async show() {
    const { person, classId: chosen } = this.#data;
    const teacher = Boolean(person?.is_teacher || person?.is_admin);
    const classId = teacher ? chosen ?? null : null;
    this.#details.hold();
    this.#reset();
    const turn = this.#turn;
    if (classId !== this.#classId) this.#month = null; // the same class keeps the month that was being looked at
    this.#classId = classId;
    if (teacher && classId === null) {
      this.#notice.replaceChildren(text(this.#say.no_class));
      this.#details.again();
      return;
    }
    this.#notice.replaceChildren(loading(this.#words));
    let answer;
    try {
      answer = await (teacher ? this.#data.results(classId) : this.#data.mine());
    } catch (error) {
      if (turn !== this.#turn || error instanceof SignedOutError) return;
      this.#fail(error);
      this.#details.clear();
      return;
    }
    if (turn !== this.#turn) return; // another class was chosen, or the person signed out, while this was on its way
    if (teacher) this.#nameTitle(fill(this.#say.class_title, { name: answer.class.name }), true);
    this.#items = answer.assignments.map((assignment) => (
      teacher ? classAssignment(assignment, answer, this.#words) : ownAssignment(assignment, this.#words)));
    const inactive = teacher ? inactiveCount(answer.rows) : 0;
    this.#notice.replaceChildren(...[
      this.#items.length ? null : text(teacher ? this.#say.class_empty : this.#say.own_empty),
      this.#items.length && inactive ? text(counted(this.#words.today.not_counted, inactive)) : null,
    ].filter(Boolean));
    this.#draw();
    this.#details.again(this.#items);
  }

  clear() {
    this.#details.clear();
    this.#reset();
    this.#classId = undefined;
    this.#month = null;
  }

  /** Takes everything about a person or a class off the view, and drops answers still on their way. */
  #reset() {
    this.#turn += 1;
    this.#items = [];
    this.#nameTitle(this.#say.title);
    this.#notice.replaceChildren();
    this.#body.remove();
    this.#body.replaceChildren();
    this.#weeks.replaceChildren();
    this.#monthTitle.textContent = '';
  }

  #nameTitle(title, ofClass = false) {
    this.#title.textContent = title;
    this.#title.classList.toggle(WIDE, ofClass);
  }

  #fail(error) {
    this.#notice.replaceChildren(problem(error.message, trying(this.element, () => this.show()), this.#words.status.try_again));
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
    // Overdue work has its own list above, so the list by day leaves it out. The month shows every day as it is.
    const late = this.#items.filter((item) => item.overdue).sort((a, b) => dueOrder(b) - dueOrder(a));
    const { ahead, earlier } = datedList(splitByDue(this.#items.filter((item) => !item.overdue)).days, today);
    this.#body.append(...[
      this.#shortList(this.#say.overdue, late),
      this.#monthPart,
      make('div', { className: `${STACK} vr-hub__table--days` },
        this.#aheadList(ahead, today), this.#section(this.#say.earlier, earlier.flatMap((entry) => this.#day(entry)))),
      this.#shortList(this.#say.undated, undated),
    ].filter(Boolean));
    this.element.append(this.#body);
  }

  #makeMonth() {
    const say = this.#say;
    const move = (month) => {
      this.#month = month;
      this.#drawMonth();
    };
    // Any seven days in a row, from a Sunday, name the columns.
    const names = monthWeeks('2026-01')[0].map((day) => make('th', { scope: 'col', 'aria-label': dayText(day, { weekday: 'long' }) },
      dayText(day, { weekday: 'short' })));
    return make('section', { className: 'vr-hub__table--month', 'aria-labelledby': MONTH_ID },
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
    this.#monthTitle.textContent = dayText(`${this.#month}-01`, { month: 'long', year: 'numeric' });
    this.#weeks.replaceChildren(...monthWeeks(this.#month).map((week) => make('tr', {},
      ...week.map((day) => this.#cell(day, due.get(day), day === today)))));
  }

  #cell(day, items, isToday) {
    // A day of the month before or after says its month, so the numbers around the edge aren't mistaken for this month's.
    const outside = monthOf(day) !== this.#month;
    const number = dayText(day, outside ? { month: 'short', day: 'numeric' } : { day: 'numeric' });
    const off = breakOn(this.#breaks, day);
    return make('td', { 'aria-current': isToday ? 'date' : null, className: off ? 'vr-hub__cell--off' : '' },
      make('time', { dateTime: day }, number),
      ...(isToday ? [' ', pill(this.#say.today, 'good')] : []),
      ...(off ? [make('br'), make('small', {}, off.name ?? this.#say.no_school)] : []),
      items ? this.#rows(items, (item) => clockTime(item.due_at), { brief: true }) : null);
  }

  #section(title, parts) {
    return parts.length ? make('section', { className: STACK }, heading('h3', title), ...parts) : null;
  }

  /** From today on. A break has its own line, in front of the first thing due in it. */
  #aheadList(days, today) {
    const parts = [
      ...breaksAhead(this.#breaks, days, today).map((off) => ({ at: off.from < today ? today : off.from, show: () => [text(this.#breakText(off))] })),
      ...days.map((entry) => ({ at: entry.day, show: () => this.#day(entry) })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    return this.#section(this.#say.ahead, parts.flatMap(({ show }) => show()));
  }

  #day({ day, items }) {
    return [make('h4', {}, this.#dateText(day)), this.#rows(items, (item) => clockTime(item.due_at))];
  }

  /** "Sat, Dec 26", with the year only when it isn't this one. */
  #dateText(day) {
    const year = day.slice(0, 4) === this.#today().slice(0, 4) ? {} : { year: 'numeric' };
    return dayText(day, { weekday: 'short', month: 'short', day: 'numeric', ...year });
  }

  #breakText({ name, from, to }) {
    const { no_school: noSchool, break_day: one, break_days: many } = this.#say;
    return fill(from === to ? one : many, { name: name ?? noSchool, from: this.#dateText(from), to: this.#dateText(to) });
  }

  /** At most so tall, and then it scrolls: a long list of overdue work would push the month off the screen. */
  #shortList(title, items) {
    if (!items.length) return null;
    return this.#section(title, [this.#rows(items, (item) => (item.due_at ? showDue(item.due_at, this.#words) : ''), { scrolls: true })]);
  }

  /**
   * Assignments as buttons. `when(item)` is what the place it stands in doesn't say yet: the time, or the whole date.
   * `brief` is for a day of the month. A cell is too narrow for a class's count in a pill, so there it is plain text,
   * which can wrap, and only what is overdue is a pill.
   */
  #rows(items, when, { brief = false, scrolls = false } = {}) {
    return make('ul', { className: `ocs__bar-list${scrolls ? ' ocs__bar-list--scroll' : ''}` }, ...items.map((item) => {
      const plain = brief && item.counts && !item.overdue;
      return make('li', {}, make('button', {
        type: 'button',
        className: 'ocs__bar-row',
        // Somebody moving from button to button doesn't hear the column or the heading, so the name has the date in it.
        'aria-label': [item.title, item.status, item.extra, showDue(item.due_at, this.#words)].filter(Boolean).join(', '),
        onclick: () => this.#details.open(item),
      },
      make('strong', {}, item.title), // no ocs__bar-name, which would cut a long title short
      plain ? null : make('div', {}, pill(item.status, item.tone, { wrap: brief })), // a pill by itself is stretched beside two lines
      make('em', { className: 'ocs__bar-meta' }, [when(item), plain ? item.status : item.extra].filter(Boolean).join(', '))));
    }));
  }
}
