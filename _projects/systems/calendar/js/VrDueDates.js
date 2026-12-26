// ============================================
// VrDueDates.js
// RESPONSIBILITY: Read the due dates of OCS VR assignments and turn them into
// calendar events that can only be looked at.
// It does NOT: change anything on Spring or vr-backend.
//
// vr-backend is asked only when the VR hub (/vrexperience/) left its mark in this
// browser. The mark says that somebody is signed in to VR, never who. VR accounts are
// separate from OCS accounts, and a shared computer can have one person signed in to
// each, so the dates show only when both have the same user ID. Done and overdue are
// the server's own words; this computer's clock is never asked.
// ============================================

const SIGNED_IN = 'vr-hub-signed-in';
const TIME_LIMIT_MS = 10_000; // for all requests of one load together
const SOURCE_ID = 'vr-due-dates';
const PHONE = '(max-width: 600px)';

/** The reader's own day (YYYY-MM-DD) for a time from the server, or null without a readable one. */
export function localDay(time) {
  const at = new Date(time ?? NaN);
  if (Number.isNaN(at.getTime())) return null;
  const two = (number) => String(number).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

const isFinished = ({ status }) => status === 'done' || status === 'late';

/** What a student reads about their own assignment, or '' when there is nothing to say yet. */
function ownState(assignment) {
  if (assignment.overdue) return 'overdue';
  return isFinished(assignment) ? 'done' : '';
}

/** What a teacher reads about a class's assignment. Accounts that are switched off can't play, so they don't count. */
function classState(assignmentId, rows) {
  const results = rows.filter(({ active }) => active !== false).flatMap((row) => row.results)
    .filter((result) => result.assignment_id === assignmentId);
  const overdue = results.filter((result) => result.overdue).length;
  if (overdue) return `overdue for ${overdue}`;
  return results.length && results.every(isFinished) ? 'done' : '';
}

/**
 * An assignment as a FullCalendar event. Its url makes it a link to the hub, which has the details. `className` is null
 * where it goes without saying: a cell is narrow, and the mission says more.
 * The state comes first in the title, because a month cell cuts off the end. The colours are the theme's
 * own, set here because Calendar's Sass is closed to additions (tests/ocs_grammar_guard.test.mjs).
 */
function toEvent(assignment, className, state, hubUrl) {
  return {
    id: `vr-${assignment.id}`,
    title: `VR${state && ` ${state}`}: ${assignment.title}${className ? ` (${className})` : ''}`,
    start: localDay(assignment.due_at),
    allDay: true,
    editable: false,
    url: hubUrl,
    backgroundColor: 'var(--bg-2)',
    borderColor: 'var(--pref-accent-color)',
    textColor: 'var(--text)',
    extendedProps: { isVrDueDate: true },
  };
}

/** The events of the person `me` is, who /api/id said is signed in to VR. */
async function readEvents(me, ask, hubUrl) {
  let events;
  if (me.is_teacher || me.is_admin) {
    const { classes } = await ask('/api/vr/classes'); // an Admin gets everybody's
    const own = classes.filter(({ owner, assignments }) => owner?.uid === me.uid && assignments > 0);
    const results = await Promise.all(own.map(({ id }) => ask(`/api/vr/classes/${id}/results`)));
    events = results.flatMap(({ class: { name }, assignments, rows }) => assignments
      .map((assignment) => toEvent(assignment, own.length > 1 ? name : null, classState(assignment.id, rows), hubUrl)));
  } else {
    const { assignments } = await ask('/api/vr/assignments');
    events = assignments.map((assignment) => toEvent(assignment, null, ownState(assignment), hubUrl));
  }
  return events.filter(({ start }) => start !== null);
}

/** A user ID to compare: the two servers can keep the same one with other capitals. '' when there is none. */
const plainUid = (person) => String(person?.uid ?? '').trim().toLowerCase();

/**
 * The VR events that belong on the calendar with these filters. They have no OCS source, type or group,
 * so choosing one of those leaves them out.
 * @param {object[]} events - from toEvent
 * @param {object} filters - the page's getCalendarEventFilterValues()
 * @param {string} filterMode - 'my-groups', 'all' or 'group'
 * @returns {object[]}
 */
export function filterVrDueDates(events, { query, source, type, group, start, end }, filterMode) {
  if (filterMode === 'group' || source !== 'all' || type || group) return [];
  return events.filter((event) => (!start || event.start >= start) && (!end || event.start <= end)
    && event.title.toLowerCase().includes(query));
}

/** The VR due dates of the person at this calendar: a student's own, or those of a teacher's classes. */
export class VrDueDates {
  #options;
  #events = [];
  #load = null; // the AbortController of the newest load
  #redraw = () => {};

  /**
   * @param {object} options
   * @param {object} options.fetchOptions - the site's own (api/config.js), which send the sign-in cookies
   * @param {string} options.javaURI - Spring, which knows whose OCS events the page shows
   * @param {string} options.hubUrl - where an event leads
   * @param {number} [options.timeLimit] - milliseconds
   */
  constructor({ fetchOptions, javaURI, hubUrl, timeLimit = TIME_LIMIT_MS }) {
    this.#options = { fetchOptions, javaURI, hubUrl, timeLimit };
  }

  /**
   * Calls `redraw` whenever the dates change, and starts again when somebody signs in to or out of VR in another
   * tab, or when the browser brings this page back from its memory, perhaps for the next person.
   * @param {Function} redraw
   */
  watch(redraw) {
    this.#redraw = redraw;
    window.addEventListener('storage', ({ key }) => {
      if (key === SIGNED_IN || key === null) this.reload(); // null: all site data was cleared
    });
    window.addEventListener('pageshow', ({ persisted }) => {
      if (persisted) this.reload();
    });
  }

  /**
   * Takes the dates away at once, then loads them for whoever is here now. Answers to an earlier load that are
   * still on their way are dropped. Never rejects: any failure means no VR dates.
   */
  async reload() {
    this.#load?.abort();
    this.#show([]);
    const load = new AbortController();
    this.#load = load;
    const timer = setTimeout(() => load.abort(), this.#options.timeLimit);
    try {
      const events = await this.#read(load.signal);
      if (!load.signal.aborted) this.#show(events);
    } catch (error) {
      if (!load.signal.aborted) console.warn('VR due dates are not shown:', error);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Replaces the VR dates on this FullCalendar, if it is drawn yet, with those that match the page's filters. */
  drawOn(calendar, filters, filterMode) {
    calendar?.getEventSourceById(SOURCE_ID)?.remove();
    const events = filterVrDueDates(this.#events, filters, filterMode);
    if (!events.length) return;
    calendar?.addEventSource({ id: SOURCE_ID, events });
    // On a phone the month's height follows its width, and the last weeks are cut off with no way to scroll to them.
    if (window.matchMedia?.(PHONE).matches) calendar?.setOption('contentHeight', 'auto');
  }

  #show(events) {
    if (!events.length && !this.#events.length) return;
    this.#events = events;
    this.#redraw();
  }

  /** Nothing is sent without the hub's mark, and nothing to vr-backend unless somebody is signed in to OCS. */
  async #read(signal) {
    if (localStorage.getItem(SIGNED_IN) !== '1') return [];
    const { fetchOptions, javaURI, hubUrl } = this.#options;
    // no-store: names and scores aren't left in the cache of a shared computer.
    const get = async (url) => {
      const response = await fetch(url, { ...fetchOptions, cache: 'no-store', signal });
      signal.throwIfAborted(); // a late 401 says nothing about who is signed in now
      return response;
    };

    // Asked every time: the page never notices when another person signs in to OCS in another tab.
    const person = await get(`${javaURI}/api/person/get`);
    const ocsUid = person.ok ? plainUid(await person.json()) : '';
    if (!ocsUid) return [];

    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    const server = local ? 'http://localhost:8587' : 'https://vr-backend.opencodingsociety.com';
    const ask = async (path) => {
      const response = await get(`${server}${path}`);
      if (response.status === 401 || response.status === 403) localStorage.removeItem(SIGNED_IN);
      if (!response.ok) throw new Error(`${path} answered ${response.status}`);
      return response.json();
    };
    const me = await ask('/api/id');
    return plainUid(me) === ocsUid ? readEvents(me, ask, hubUrl) : [];
  }
}
