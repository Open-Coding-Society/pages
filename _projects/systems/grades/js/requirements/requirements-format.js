// Pure helpers for the Requirements section: turn Spring's answers into what the page shows,
// and the form into the body Spring expects. No DOM, no I/O, so node tests cover all of it.

/** Progress filters: every student, or only those who have not met the requirement. */
export const PROGRESS_FILTERS = Object.freeze(["all", "not-met"]);

/** "Jan 15, 2027" for "2027-01-15" or "2027-01-15T09:30"; "" for no date. Read as written, never shifted by time zone. */
export function dateLabel(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(text ?? ""));
  if (!match) return "";
  const [, year, month, day] = match.map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });
}

/**
 * A function that names a unit key for people: "java:2" reads "Java Unit 2 · Selection and
 * Iteration". Keys are the Pages sync's (`<primary topic>:<number>`, the dashboard's `?unit=`);
 * names come from Topics' topics_primary.yml and topics_units.yml. Other text reads as it is.
 */
export function createUnitLabel({ primaryTopics = [], unitNames = {} } = {}) {
  const topicNames = new Map(primaryTopics.map((topic) => [String(topic).toLowerCase(), String(topic)]));
  return (key) => {
    const match = /^(.+):(\d+)$/.exec(String(key ?? ""));
    if (!match) return String(key ?? "");
    const [, topic, number] = match;
    const name = unitNames?.[topic]?.[number];
    return `${topicNames.get(topic) || topic} Unit ${number}${name ? ` · ${name}` : ""}`;
  };
}

/** "Java Unit 1 · Using Objects and Methods: any 3 of 15 lessons", with `unitLabel` naming the unit. */
export function requirementTitle({ unit, requiredCount, lessonCount }, unitLabel = String) {
  const known = Number.isInteger(lessonCount);
  const outOf = known ? ` of ${lessonCount}` : "";
  const noun = (known ? lessonCount : requiredCount) === 1 ? "lesson" : "lessons";
  return `${unitLabel(unit)}: any ${requiredCount}${outOf} ${noun}`;
}

/** How many more lessons the student needs; 0 once met. */
export function lessonsShort({ completedCount, requiredCount }) {
  return Math.max(0, requiredCount - completedCount);
}

/**
 * The progress table's rows and counts. Each row adds `label` ("2 of 3"), `status` ("met" or
 * "short"), `shortBy` and `lateCount`. `filter` is one of PROGRESS_FILTERS; counts are always
 * of the whole class, so the summary does not change with the filter.
 */
export function formatProgress(rows, filter = "all") {
  const formatted = (Array.isArray(rows) ? rows : []).map((row) => {
    const lessons = Array.isArray(row.lessons) ? row.lessons : [];
    return {
      ...row,
      lessons,
      label: `${row.completedCount} of ${row.requiredCount}`,
      status: row.met ? "met" : "short",
      shortBy: lessonsShort(row),
      lateCount: lessons.filter((lesson) => lesson.late).length,
    };
  });
  const met = formatted.filter((row) => row.status === "met").length;
  return {
    rows: filter === "not-met" ? formatted.filter((row) => row.status !== "met") : formatted,
    counts: { total: formatted.length, met, short: formatted.length - met },
  };
}

/** Adds people to the chosen students, once each, sorted by name. */
export function mergeStudents(current, added) {
  const byId = new Map();
  for (const student of [...(current || []), ...(added || [])]) {
    if (student && student.id != null && !byId.has(student.id)) byId.set(student.id, student);
  }
  return [...byId.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: "base" }));
}

/**
 * The POST/PUT body from the form's values, or the first problem, checked before asking Spring
 * (which checks again): { body } or { error }. `lessonCount` is the chosen unit's, when known.
 */
export function requirementBody({ unit, requiredCount, dueDate, students, lessonCount }) {
  if (!unit) return { error: "Choose a unit." };
  const count = Number(requiredCount);
  if (!Number.isInteger(count) || count < 1) return { error: "Required lessons must be a whole number of at least 1." };
  if (Number.isInteger(lessonCount) && count > lessonCount) {
    return { error: `This unit has only ${lessonCount} ${lessonCount === 1 ? "lesson" : "lessons"}.` };
  }
  const due = String(dueDate ?? "").trim();
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: "Use a due date like 2027-01-15." };
  if (!students?.length) return { error: "Add at least one student." };
  return {
    body: { unit, requiredCount: count, dueDate: due || null, studentIds: students.map((student) => student.id) },
  };
}
