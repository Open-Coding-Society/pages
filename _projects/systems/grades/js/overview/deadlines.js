// Upcoming deadlines for the Grades landing page. Pure: no fetches and no DOM.
//
// Dates are ISO day strings ("2026-12-11") so comparing them never shifts with time zones.
// A due date is Spring's dueDate when a teacher set one; otherwise it is the Friday of the
// lesson's course week from _data/school_calendar.yml, the day the calendar says assessments
// are due. Only upcoming work is listed: past deadlines are dropped, because missing and
// required work belongs to the course requirements feature, not to this list.

const DAY_MS = 24 * 60 * 60 * 1000;

/** An ISO day string for a real calendar day, or null (rejects 02/30 and the like). */
function isoDay(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? date.toISOString().slice(0, 10) : null;
}

/** Today in the visitor's own time zone, as an ISO day string. */
export function todayIso(now = new Date()) {
  return isoDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addDays(iso, days) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Reads Spring's MM/DD/YYYY or an ISO date; anything else is null. */
export function parseDueDate(text) {
  const value = String(text ?? "").trim();
  let match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) return isoDay(Number(match[3]), Number(match[1]), Number(match[2]));
  match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (match) return isoDay(Number(match[1]), Number(match[2]), Number(match[3]));
  return null;
}

/** The Friday of a school week, or null for a missing week or a week off. */
export function weekFriday(schoolWeeks, week) {
  const entry = schoolWeeks?.[String(week)];
  if (!entry || entry.skip_week || entry.skipWeek) return null;
  return parseDueDate(entry.friday);
}

/**
 * A lesson address reduced to its path, so the manifest's page URL and the URL Spring stored
 * (sometimes absolute, sometimes with the baseurl) compare equal.
 */
export function normalizeContentUrl(url, baseurl = "") {
  const text = String(url ?? "").trim();
  if (!text) return "";
  let path;
  try {
    path = new URL(text, "https://pages.invalid").pathname;
  } catch {
    return "";
  }
  const base = String(baseurl || "").replace(/\/+$/, "");
  if (base && (path === base || path.startsWith(`${base}/`))) path = path.slice(base.length);
  return path.replace(/\/+$/, "") || "/";
}

const lower = (value) => String(value ?? "").trim().toLowerCase();

/** The course names (lowercase) of a manifest entry that the student takes; all of them when courses are unknown. */
export function studentCoursesOf(entry, studentCourses) {
  const codes = (entry?.courseCodes || []).map(lower).filter(Boolean);
  if (!studentCourses) return codes;
  const taken = new Set(studentCourses.map(lower));
  return codes.filter((code) => taken.has(code));
}

/**
 * When a lesson is due for this student: Spring's date wins; otherwise the earliest
 * week-Friday among the student's courses. Returns { date, source, week, course } or null.
 */
export function dueDateFor(entry, springAssignment, courses, schoolWeeks) {
  const set = parseDueDate(springAssignment?.dueDate);
  if (set) return { date: set, source: "set", week: null, course: null };
  let best = null;
  for (const [course, week] of Object.entries(entry?.weeks || {})) {
    if (!courses.includes(lower(course))) continue;
    const number = Number(week);
    if (!Number.isInteger(number)) continue;
    const date = weekFriday(schoolWeeks, number);
    if (date && (!best || date < best.date)) best = { date, source: "week", week: number, course: lower(course) };
  }
  return best;
}

/**
 * Every assignment in the student's courses that has a due date, with whether they have
 * submitted it. `courses` is null when enrollment could not be loaded: then every course counts.
 */
export function buildDeadlines({ manifest, assignments, submissions, courses, schoolWeeks, baseurl = "" }) {
  const springByUrl = new Map();
  for (const assignment of assignments || []) {
    const key = normalizeContentUrl(assignment.contentUrl, baseurl);
    if (key) springByUrl.set(key, assignment);
  }
  const submittedIds = new Set((submissions || []).map((submission) => String(submission.assignmentId)));
  const submittedUrls = new Set((submissions || []).map((submission) => normalizeContentUrl(submission.assignmentContentUrl, baseurl)));

  const items = [];
  for (const entry of manifest || []) {
    const mine = studentCoursesOf(entry, courses);
    if (!mine.length) continue;
    const url = normalizeContentUrl(entry.contentUrl, baseurl);
    const spring = springByUrl.get(url);
    const due = dueDateFor(entry, spring, mine, schoolWeeks);
    if (!due) continue;
    items.push({
      title: entry.title || spring?.name || url,
      url: entry.contentUrl,
      courses: mine,
      due,
      submitted: (spring && submittedIds.has(String(spring.id))) || submittedUrls.has(url),
    });
  }
  return items;
}

/** Items due from today through `daysAhead` days from now, soonest first. Past items are dropped. */
export function upcoming(items, today, daysAhead) {
  const last = addDays(today, daysAhead);
  return items
    .filter((item) => item.due.date >= today && item.due.date <= last)
    .sort((a, b) => a.due.date.localeCompare(b.due.date) || a.title.localeCompare(b.title));
}

/** Splits sorted items into this week (through Sunday), next week, and later; empty groups are left out. */
export function groupUpcoming(items, today) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const endOfThisWeek = addDays(today, (7 - weekday) % 7);
  const endOfNextWeek = addDays(endOfThisWeek, 7);
  const groups = [
    { key: "this_week", items: items.filter((item) => item.due.date <= endOfThisWeek) },
    { key: "next_week", items: items.filter((item) => item.due.date > endOfThisWeek && item.due.date <= endOfNextWeek) },
    { key: "later", items: items.filter((item) => item.due.date > endOfNextWeek) },
  ];
  return groups.filter((group) => group.items.length);
}

/** "Today", "Tomorrow" or a short date such as "Fri, Dec 11". */
export function dueLabel(date, today, text = {}) {
  if (date === today) return text.today || "Today";
  if (date === addDays(today, 1)) return text.tomorrow || "Tomorrow";
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
  });
}
