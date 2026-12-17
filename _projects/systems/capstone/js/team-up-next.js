import { TeamCalendar } from './team-calendar.js';
import { TeamDates } from './team-records.js';

// The Team Room's Up next: an ocs__board of the team's calendar entries for the next 14 days
// (GET /api/calendar/events/range, kept to the group's name the way TeamCalendar reads them) and of
// the events whose room is this team's group (/events/upcoming.json, matched by room.group_id only,
// read only when the page was given the file's address, which it is only when the events system is
// built). Calendar entries have a date and no time, so they never get the now edge; an event whose
// times hold now does. Plan a call opens the calendar's Add flow with the team's group.

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// An event page on this site: a path, never another site's address or a script.
const SITE_PATH = /^\/(?!\/)[^\s\\]*$/;

const BLANK = '\u00a0'; // a non-breaking space: a line's height with nothing on it

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (name in values ? String(values[name]) : slot));

/** Up next: TeamUpNext.mount(slot, context) gives { update(state), destroy() }. */
export class TeamUpNext {
  static WINDOW_DAYS = 14;
  static MAX_ROWS = 6;

  #slot;
  #context;
  #started = false;
  #run = 0; // a newer load makes an older one's answer stale

  constructor(slot, context) {
    this.#slot = slot;
    this.#context = context;
  }

  static mount(slot, context) {
    return new TeamUpNext(slot, context);
  }

  /** The site's own file, read like any page on it. */
  static async read(url) {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`GET ${url} answered HTTP ${response.status}`);
    return response.json();
  }

  /**
   * The board's rows, soonest first: the team's calendar entries (by its group's name, as Spring
   * files them) and the events whose room is its group (by id), from today through end.
   */
  static rows({ calendar = [], events = [], groupName, groupId, today, end }) {
    const fromCalendar = TeamCalendar.upcoming(Array.isArray(calendar) ? calendar : [], groupName, today)
      .filter(entry => TeamCalendar.date(entry.date) <= end)
      .map(entry => ({ kind: 'calendar', date: TeamCalendar.date(entry.date), start: '', end: '', title: TeamCalendar.title(entry), url: '', teams: [] }));
    const fromEvents = (Array.isArray(events) ? events : [])
      .filter(entry => Number.isSafeInteger(entry?.room?.group_id) && entry.room.group_id === Number(groupId)
        && DATE.test(entry.date ?? '') && entry.date >= today && entry.date <= end)
      .map(entry => ({
        kind: 'event',
        date: entry.date,
        start: TIME.test(entry.start_time ?? '') ? entry.start_time : '',
        end: TIME.test(entry.end_time ?? '') ? entry.end_time : '',
        timeZone: typeof entry.timezone === 'string' ? entry.timezone : '',
        title: String(entry.title ?? ''),
        url: typeof entry.url === 'string' && SITE_PATH.test(entry.url) ? entry.url : '',
        teams: Array.isArray(entry.teams) ? entry.teams.filter(team => typeof team === 'string' && team.trim()) : [],
      }));
    return [...fromCalendar, ...fromEvents].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  }

  /** Whether a timed row holds now, read in the event's own time zone. A date-only row never does. */
  static isNow(row, now) {
    if (!row.start || !row.end) return false;
    try {
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: row.timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(now).map(part => [part.type, part.value]));
      const time = `${parts.hour}:${parts.minute}`;
      return `${parts.year}-${parts.month}-${parts.day}` === row.date && row.start <= time && time < row.end;
    } catch {
      return false; // an unknown time zone
    }
  }

  /** The calendar's Add flow with the team's group and, when calls are on, the team's call as its link. */
  static planUrl({ callLink, calendarUrl, baseurl = '', group, groupName, texts }) {
    const title = fill(texts.plan_title, { team: groupName });
    if (callLink) return callLink.forCalendar({ contextType: 'GROUP', contextKey: String(group.id) }, title, calendarUrl, baseurl);
    return `${calendarUrl}?title=${encodeURIComponent(title)}&groupId=${encodeURIComponent(group.id)}`;
  }

  update() {
    if (this.#started) return;
    this.#started = true;
    this.load();
  }

  destroy() {
    this.#run += 1;
    this.#slot.replaceChildren();
  }

  /** Reads the calendar (and the events file, when there is one) and draws the board. */
  async load() {
    const run = ++this.#run;
    const { now, timeZone } = this.#context;
    if (!this.#slot.querySelector('.ocs__board')) this.#showLoading();
    const today = TeamDates.today({ now: now(), timeZone });
    const end = TeamDates.addDays(today, TeamUpNext.WINDOW_DAYS);
    const [calendar, events] = await Promise.all([this.#calendar(today, end), this.#events()]);
    if (run !== this.#run) return;
    if (calendar === null) {
      this.#showFailed();
      return;
    }
    const { groupName, group } = this.#context;
    this.#showRows(TeamUpNext.rows({ calendar, events, groupName, groupId: group.id, today, end }));
  }

  // The window's entries this person may see; rows() keeps the team's. Not /events/filter: for a
  // signed-in person it keeps only entries made for them alone, and a team's entry never is.
  async #calendar(today, end) {
    const answer = await this.#context.api.request('GET', `/api/calendar/events/range?start=${today}&end=${end}`);
    if (answer.ok && Array.isArray(answer.data)) return answer.data;
    console.warn(`Team room: the team calendar answered HTTP ${answer.status}`);
    return null;
  }

  // The events file is a bonus: without it (or when it fails) the board shows the calendar alone.
  async #events() {
    const { upcomingUrl, readJson = TeamUpNext.read } = this.#context;
    if (!upcomingUrl) return [];
    try {
      const list = await readJson(upcomingUrl);
      return Array.isArray(list) ? list : [];
    } catch (error) {
      console.warn('Team room: the events file could not be read, so Up next shows the calendar only', error);
      return [];
    }
  }

  // Two flat rows at a row's size (a row that is itself the skeleton); the grammar shows them
  // only if loading passes 150ms, so a quick answer never flashes them.
  #showLoading() {
    const board = make('ol', 'ocs__board');
    board.setAttribute('aria-busy', 'true');
    board.setAttribute('aria-label', this.#context.texts.title ?? '');
    for (let index = 0; index < 2; index += 1) {
      const row = make('li', 'ocs__board-row ocs__skeleton');
      row.setAttribute('aria-hidden', 'true');
      // The cells a row lays out, blank: one line on a laptop, two on a phone, as a row has.
      row.append(make('span', 'ocs__board-time', BLANK), make('span', 'ocs__board-what', BLANK));
      board.appendChild(row);
    }
    this.#slot.replaceChildren(board);
  }

  #showFailed() {
    const { texts, motion } = this.#context;
    const board = make('ol', 'ocs__board');
    board.setAttribute('aria-label', texts.title ?? '');
    const row = make('li', 'ocs__board-row');
    const retry = make('button', 'ocs__btn small ocs__btn--press ocs__board-end', texts.retry);
    retry.setAttribute('type', 'button');
    retry.addEventListener('click', () => {
      motion.Feedback.pending(retry, texts.retrying);
      this.load();
    });
    row.append(make('b', 'ocs__board-what', texts.failed), retry);
    board.appendChild(row);
    this.#slot.replaceChildren(board, this.#plan());
  }

  #showRows(rows) {
    const { texts } = this.#context;
    const parts = [];
    if (!rows.length) {
      parts.push(make('p', '', texts.empty));
    } else {
      const board = make('ol', 'ocs__board');
      board.setAttribute('aria-label', texts.title ?? '');
      const now = this.#context.now();
      let next = false;
      rows.slice(0, TeamUpNext.MAX_ROWS).forEach(row => {
        const live = TeamUpNext.isNow(row, now);
        board.appendChild(this.#row(row, live, !live && !next));
        if (!live) next = true;
      });
      parts.push(board);
      if (rows.length > TeamUpNext.MAX_ROWS) parts.push(make('p', 'ocs__board-more', fill(texts.more, { count: rows.length - TeamUpNext.MAX_ROWS })));
    }
    parts.push(this.#plan());
    this.#slot.replaceChildren(...parts);
  }

  #row(row, live, next) {
    const { texts, baseurl = '', now, locale } = this.#context;
    const item = make('li', `ocs__board-row${live ? ' ocs__board-row--now' : ''}${next ? ' ocs__board-row--next' : ''}`);
    if (live) item.setAttribute('aria-current', 'true');
    const day = TeamDates.dateLabel(row.date, { now: now(), locale, timeZone: this.#context.timeZone, words: texts });
    const time = make('time', 'ocs__board-time', row.start ? `${day} ${TeamUpNext.#clock(row.start, locale)}` : day);
    time.setAttribute('datetime', row.start ? `${row.date}T${row.start}` : row.date);
    let what;
    if (row.url) {
      what = make('a', 'ocs__board-what', row.title);
      what.setAttribute('href', `${baseurl}${row.url}`);
    } else {
      what = make('b', 'ocs__board-what', row.title);
    }
    const where = row.kind === 'event'
      ? (row.teams.length ? `${texts.event} · ${row.teams.join(', ')}` : texts.event)
      : texts.calendar;
    item.append(time, what, make('em', 'ocs__board-where', where));
    if (live) item.appendChild(make('b', 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live ocs__board-end', texts.now));
    return item;
  }

  #plan() {
    const links = make('div', 'ocs__links');
    const plan = make('a', 'ocs__btn small ocs__btn--icon ocs__btn--press');
    const icon = make('i', 'fas fa-calendar-plus');
    icon.setAttribute('aria-hidden', 'true');
    plan.append(icon, document.createTextNode(` ${this.#context.texts.plan}`));
    plan.setAttribute('href', TeamUpNext.planUrl(this.#context));
    links.appendChild(plan);
    return links;
  }

  // "14:30" as the reader writes a time ("2:30 PM"), with no time zone moving it.
  static #clock(hhmm, locale) {
    const [hours, minutes] = hhmm.split(':').map(Number);
    return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' })
      .format(new Date(Date.UTC(2000, 0, 1, hours, minutes)));
  }
}
