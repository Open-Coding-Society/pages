/**
 * submission-analytics.js — the "Student Submission Analytics" file at the top of a code
 * submission's gist.
 *
 * It summarizes the student's last few school days of OCS Analytics (the rows that
 * ocs-analytics-tracker.js saves to Spring) so a teacher reading the gist has context.
 * It is reference only, not graded: the manifest marks the file as kind "context".
 *
 *   import { buildSubmissionAnalytics, ANALYTICS_FILE, ANALYTICS_KIND } from '/assets/js/submission-analytics.js';
 *   const { content, data } = await buildSubmissionAnalytics({ javaURI, fetchOptions, lessonPath });
 *   files[ANALYTICS_FILE] = { content };
 *
 * The pure helpers (dates, summary, formatting) are exported for tests; only
 * buildSubmissionAnalytics and its loaders touch the network or the page.
 */

/**
 * Gists list files by name, so the leading 0 puts this file first. Plain text, so the gist
 * shows it in the same monospace font as the code files instead of as a Markdown page.
 */
export const ANALYTICS_FILE = '0_submission_analytics.txt';

/** The manifest kind for files that are context for a reader, not work to grade. */
export const ANALYTICS_KIND = 'context';

/** How many school days the summary covers, ending today. */
export const SCHOOL_DAYS = 5;

/**
 * A tracker row's duration is the time since its previous save, and it only saves after a
 * click or key press. A tab left open for an hour then clicked once reports the whole hour,
 * so each row counts for at most this long.
 */
export const MAX_ROW_SECONDS = 300;

/** Stop looking for school days this far back (summer, long breaks). */
const MAX_LOOKBACK_DAYS = 60;

/** The script tag the submit layouts fill with _data/school_calendar.yml. */
export const SCHOOL_CALENDAR_ID = 'submissionSchoolCalendar';

// ---- Dates (local time, YYYY-MM-DD) ----

export function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return toIsoDate(new Date(y, m - 1, d + days));
}

/** The fallback when there is no school calendar: Monday to Friday. */
export function isWeekday(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return day !== 0 && day !== 6;
}

/**
 * The last `count` school days up to and including `today`, oldest first. Fewer when the
 * lookback runs out (for example at the start of the year).
 *
 * @param {string} today YYYY-MM-DD
 * @param {number} count
 * @param {(iso: string) => boolean} isSchoolDay
 * @returns {string[]}
 */
export function recentSchoolDays(today, count, isSchoolDay) {
  const days = [];
  for (let back = 0; back < MAX_LOOKBACK_DAYS && days.length < count; back += 1) {
    const day = addDays(today, -back);
    if (isSchoolDay(day)) days.unshift(day);
  }
  return days;
}

/**
 * When a tracker row started, as a Date. The tracker sends UTC times and Spring keeps them
 * without a zone, so a zoneless value is read as UTC. Jackson may also write the
 * LocalDateTime as an array [y, m, d, h, min, s].
 */
export function sessionStart(value) {
  if (Array.isArray(value)) {
    const [y, m, d, h = 0, min = 0, s = 0] = value;
    return new Date(Date.UTC(y, m - 1, d, h, min, s));
  }
  if (typeof value !== 'string' || !value) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const date = new Date(hasZone ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * A page address without its query, hash or trailing slash, so a lesson opened through
 * Courses (?context=course&course=csa), Topics or a plain link counts as one page.
 */
export function pagePath(url) {
  if (!url) return '';
  try {
    const path = new URL(url, 'http://localhost').pathname;
    return path.length > 1 ? path.replace(/\/+$/, '') : path;
  } catch {
    return '';
  }
}

// ---- Summary ----

/**
 * Totals per school day, and for this lesson across the whole window (weekends included,
 * since work on a lesson then still counts toward it).
 *
 * @param {Object[]} rows OCS Analytics rows from /api/ocs-analytics/user/range
 * @param {{ days: string[], today: string, lessonPath: string }} options
 */
export function summarizeAnalytics(rows, { days, today, lessonPath }) {
  const byDay = new Map(days.map((date) => [date, { date, seconds: 0, codeRuns: 0 }]));
  const lesson = { seconds: 0, maxScroll: 0 };
  const from = days[0] || today;
  const lessonKey = pagePath(lessonPath);

  for (const row of rows || []) {
    const start = sessionStart(row?.sessionStartTime);
    if (!start) continue;
    const date = toIsoDate(start);
    if (date < from || date > today) continue;

    const seconds = Math.min(Math.max(Number(row.sessionDurationSeconds) || 0, 0), MAX_ROW_SECONDS);
    const day = byDay.get(date);
    if (day) {
      day.seconds += seconds;
      day.codeRuns += Math.max(Number(row.codeExecutions) || 0, 0);
    }
    if (lessonKey && pagePath(row.pageUrl) === lessonKey) {
      lesson.seconds += seconds;
      lesson.maxScroll = Math.max(lesson.maxScroll, Math.min(Number(row.scrollDepthPercentage) || 0, 100));
    }
  }

  const dayList = [...byDay.values()];
  const total = dayList.reduce(
    (sum, day) => ({ seconds: sum.seconds + day.seconds, codeRuns: sum.codeRuns + day.codeRuns }),
    { seconds: 0, codeRuns: 0 },
  );
  return { from, to: today, days: dayList, total, lesson };
}

// ---- Formatting ----

/** 0 → "0m", 45 → "<1m", 2100 → "35m", 10260 → "2h 51m". */
export function formatDuration(seconds) {
  if (!seconds) return '0m';
  if (seconds < 60) return '<1m';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

function shortDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function codeRuns(count) {
  return `${count} code run${count === 1 ? '' : 's'}`;
}

const TITLE = 'ANALYTICS (NOT GRADED)';

/** One aligned row: label, time, detail. Columns line up in the gist's monospace font. */
function row(label, time, detail = '') {
  return `${label.padEnd(13)}${time.padEnd(8)}${detail}`.trimEnd();
}

/** The file's text: a title, one row per school day, a total, and this lesson last. */
export function formatAnalytics(summary) {
  const lines = [TITLE, `Last ${summary.days.length} school days, approximate`];
  for (const day of summary.days) {
    const active = day.seconds || day.codeRuns;
    lines.push(row(shortDate(day.date), formatDuration(day.seconds), active ? codeRuns(day.codeRuns) : ''));
  }
  lines.push(row('Total', formatDuration(summary.total.seconds), codeRuns(summary.total.codeRuns)));
  lines.push(summary.lesson.seconds
    ? row('This lesson', formatDuration(summary.lesson.seconds), `max scroll ${summary.lesson.maxScroll}%`)
    : row('This lesson', 'no activity recorded'));
  return `${lines.join('\n')}\n`;
}

/** The file when the analytics could not be read; the submission goes ahead without them. */
export function formatUnavailable(reason) {
  return `${TITLE}\nUnavailable: ${reason}\n`;
}

/**
 * The gist files and manifest with the analytics file added: listed first, and marked
 * "context" so a grader can tell it is not the student's work. Returns copies.
 *
 * @param {Object} files the runner files from readRunners()
 * @param {Object} manifest the submission manifest ({ kinds, runners })
 * @param {{ content: string, data: Object|null }} analytics from buildSubmissionAnalytics
 */
export function withSubmissionAnalytics(files, manifest, analytics) {
  return {
    files: { [ANALYTICS_FILE]: { content: analytics.content }, ...files },
    manifest: {
      ...manifest,
      kinds: { ...manifest.kinds, [ANALYTICS_FILE]: ANALYTICS_KIND },
      analytics: analytics.data,
    },
  };
}

// ---- Page and network ----

/**
 * The school calendar the layout wrote on the page, turned into the shape Courses'
 * calendar-model.js reads. null when the page has none.
 */
export function readSchoolCalendar(doc = document) {
  const text = doc.getElementById(SCHOOL_CALENDAR_ID)?.textContent;
  if (!text) return null;
  const raw = JSON.parse(text);
  if (!raw?.weeks) return null;
  const weeks = {};
  for (const [index, week] of Object.entries(raw.weeks)) {
    weeks[index] = {
      monday: week.monday,
      friday: week.friday,
      holidays: week.holidays,
      holidayAdjustment: week.holiday_adjustment,
      skipWeek: week.skip_week,
    };
  }
  return { schoolYear: raw.school_year || '', weeks };
}

/**
 * A school-day check from the school calendar, using Courses' calendar rules. Blogs works
 * without Courses, so when its calendar module or the calendar data is missing this falls
 * back to weekdays.
 */
async function loadSchoolDayCheck(doc) {
  const calendar = readSchoolCalendar(doc);
  if (!calendar) return isWeekday;
  try {
    const model = await import('./chat/calendar/calendar-model.js');
    const { weeks } = model.parseSchoolCalendar(calendar);
    return weeks.length ? (iso) => model.isSchoolDay(weeks, iso) : isWeekday;
  } catch (error) {
    console.warn('Submission analytics: school calendar unavailable, counting weekdays.', error);
    return isWeekday;
  }
}

/**
 * The signed-in student's analytics rows between two dates. Spring compares the dates with
 * the UTC times it stores, so the caller pads the range by a day on each side.
 */
async function fetchAnalyticsRows({ javaURI, fetchOptions, start, end }) {
  const url = `${javaURI}/api/ocs-analytics/user/range?start=${start}&end=${end}`;
  const res = await fetch(url, { ...fetchOptions, method: 'GET' });
  if (!res.ok) throw new Error(`OCS Analytics answered ${res.status}`);
  const rows = await res.json();
  if (!Array.isArray(rows)) throw new Error('OCS Analytics returned no list');
  return rows;
}

/** Ask the page's tracker to save now, so the last half minute before Submit is counted. */
async function flushTracker() {
  try {
    await window.OCSAnalytics?.submitAnalytics?.();
  } catch {
    // The tracker logs its own failures; the summary uses whatever Spring already has.
  }
}

/**
 * The analytics file for a code submission. Never throws: when anything fails the file
 * says the analytics were unavailable and `data` is null, so the submission still goes through.
 *
 * @param {Object} options
 * @param {string} options.javaURI
 * @param {Object} options.fetchOptions
 * @param {string} options.lessonPath the lesson's address (location.pathname)
 * @param {Date} [options.now]
 * @param {Document} [options.doc]
 * @returns {Promise<{ content: string, data: Object|null }>}
 */
export async function buildSubmissionAnalytics({ javaURI, fetchOptions, lessonPath, now = new Date(), doc = document }) {
  try {
    const today = toIsoDate(now);
    const isSchoolDay = await loadSchoolDayCheck(doc);
    const days = recentSchoolDays(today, SCHOOL_DAYS, isSchoolDay);
    await flushTracker();
    const rows = await fetchAnalyticsRows({
      javaURI,
      fetchOptions,
      start: addDays(days[0] || today, -1),
      end: addDays(today, 1),
    });
    const summary = summarizeAnalytics(rows, { days, today, lessonPath });
    return { content: formatAnalytics(summary), data: summary };
  } catch (error) {
    console.warn('Submission analytics unavailable:', error);
    return { content: formatUnavailable(error.message || 'unknown error'), data: null };
  }
}
