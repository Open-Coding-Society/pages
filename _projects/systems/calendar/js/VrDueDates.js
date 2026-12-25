// ============================================
// VrDueDates.js
// RESPONSIBILITY: Read the due dates of OCS VR assignments and turn them into
// calendar events that can only be looked at.
// It does NOT: talk to Spring, change anything on vr-backend, or touch the DOM.
//
// VR accounts are separate from OCS accounts, so vr-backend is asked only when the VR
// hub (/vrexperience/) left its mark in this browser. The mark says that somebody is
// signed in to VR, never who. Done and overdue are the server's own words; this
// computer's clock is never asked.
// ============================================

const SIGNED_IN = 'vr-hub-signed-in';
const TIME_LIMIT_MS = 10_000; // for all requests together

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
 * An assignment as a FullCalendar event. Its url makes it a link to the hub, which has the details.
 * The state comes first in the title, because a month cell cuts off the end. The colours are the theme's
 * own, set here because Calendar's Sass is closed to additions (tests/ocs_grammar_guard.test.mjs).
 */
function toEvent(assignment, className, state, hubUrl) {
  return {
    id: `vr-${assignment.id}`,
    title: `VR${state && ` ${state}`}: ${assignment.title} (${className})`,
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

async function readEvents(ask, hubUrl) {
  const me = await ask('/api/id');
  let events;
  if (me.is_teacher || me.is_admin) {
    const { classes } = await ask('/api/vr/classes'); // an Admin gets everybody's
    const own = classes.filter(({ owner, assignments }) => owner?.uid === me.uid && assignments > 0);
    const results = await Promise.all(own.map(({ id }) => ask(`/api/vr/classes/${id}/results`)));
    events = results.flatMap(({ class: { name }, assignments, rows }) => assignments
      .map((assignment) => toEvent(assignment, name, classState(assignment.id, rows), hubUrl)));
  } else {
    const { assignments } = await ask('/api/vr/assignments');
    events = assignments.map((assignment) => toEvent(assignment, assignment.class_name, ownState(assignment), hubUrl));
  }
  return events.filter(({ start }) => start !== null);
}

/**
 * The due dates of whoever is signed in to VR in this browser: a student's own, or those of a teacher's classes.
 * Never rejects. Without the hub's mark nothing is sent, and any failure means no VR events.
 * @param {object} options
 * @param {object} options.fetchOptions - the site's own (api/config.js), which send the sign-in cookie
 * @param {string} options.hubUrl - where an event leads
 * @param {number} [options.timeLimit] - milliseconds
 * @returns {Promise<object[]>} FullCalendar events
 */
export async function loadVrDueDates({ fetchOptions, hubUrl, timeLimit = TIME_LIMIT_MS }) {
  try {
    if (localStorage.getItem(SIGNED_IN) !== '1') return [];
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    const server = local ? 'http://localhost:8587' : 'https://vr-backend.opencodingsociety.com';
    const signal = AbortSignal.timeout(timeLimit);
    const ask = async (path) => {
      // no-store: names and scores aren't left in the cache of a shared computer.
      const response = await fetch(`${server}${path}`, { ...fetchOptions, cache: 'no-store', signal });
      if (response.status === 401 || response.status === 403) localStorage.removeItem(SIGNED_IN);
      if (!response.ok) throw new Error(`${path} answered ${response.status}`);
      return response.json();
    };
    return await readEvents(ask, hubUrl);
  } catch (error) {
    console.warn('VR due dates are not shown:', error);
    return [];
  }
}

/**
 * The VR events that belong on the calendar with these filters. They have no OCS source, type or group,
 * so choosing one of those leaves them out.
 * @param {object[]} events - from loadVrDueDates
 * @param {object} filters - the page's getCalendarEventFilterValues()
 * @param {string} filterMode - 'my-groups', 'all' or 'group'
 * @returns {object[]}
 */
export function filterVrDueDates(events, { query, source, type, group, start, end }, filterMode) {
  if (filterMode === 'group' || source !== 'all' || type || group) return [];
  return events.filter((event) => (!start || event.start >= start) && (!end || event.start <= end)
    && event.title.toLowerCase().includes(query));
}
