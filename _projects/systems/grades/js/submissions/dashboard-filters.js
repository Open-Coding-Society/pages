// Teacher Dashboard filter state. Pure functions only, no DOM.
// Lesson filters (topics, units, lessons, creator, classes, team-taught, week) choose
// lessons on the Incoming and Lessons tabs. Submission filters (status, student course, quality,
// grade source, final) only apply on Incoming; "activity" (needs grading, no submissions, all
// graded) only on Lessons. Analytics always shows the whole class, so it uses no filters.
// See filtersForView. The state round-trips through the URL query, like Topics.
import { isFinal } from "./grading.js";

export const UNASSIGNED_COURSE = "__unassigned__";
export const DEFAULT_SORT = "pending-first";
export const DEFAULT_VIEW = "incoming";
export const VIEWS = ["incoming", "lessons", "analytics"];
// The classes a lesson can be for, in the order the dashboard lists them.
export const CLASS_ORDER = ["CSSE", "CSP", "CSA", "CSH"];

// Classes are stored as the ones unchecked, so every class shows until the teacher hides one.
const LIST_PARAMS = { topic: "topics", category: "categories", unit: "units", lesson: "lessons", hideclass: "hiddenClasses" };
const VALUE_PARAMS = {
  q: "query", status: "status", creator: "creator", course: "course", quality: "quality",
  source: "source", final: "final", team: "teamTeach", week: "week", sort: "sort", view: "view",
  activity: "activity",
};
// Filters that only mean something on one kind of tab.
export const SUBMISSION_FILTERS = ["status", "course", "quality", "source", "final"];
export const LESSON_TAB_FILTERS = ["activity"];
const STATUS_ORDER = { pending: 0, late: 1, graded: 2 };

const lower = (value) => String(value ?? "").trim().toLowerCase();
const byText = (left, right) => String(left ?? "").localeCompare(String(right ?? ""), undefined, { numeric: true });

export function emptyFilters() {
  return {
    query: "", status: "", topics: [], categories: [], match: "or", units: [], lessons: [], creator: "",
    course: "", quality: "", source: "", final: "", teamTeach: "", week: "", sort: DEFAULT_SORT, view: DEFAULT_VIEW,
    hiddenClasses: [], activity: "",
  };
}

/**
 * The filters the open tab uses: Incoming drops "activity", Lessons drops the submission filters
 * and Analytics drops them all. Hidden filters stay in the state, so switching back restores them.
 */
export function filtersForView(state) {
  if (state.view === "analytics") return { ...emptyFilters(), sort: state.sort, view: state.view };
  const unused = state.view === "incoming" ? LESSON_TAB_FILTERS : SUBMISSION_FILTERS;
  return { ...state, ...Object.fromEntries(unused.map((key) => [key, ""])) };
}

/** Whether a lesson's counts match the Lessons tab's activity filter. */
export function matchesActivity({ submissions, pending, late }, activity) {
  if (activity === "pending") return pending + late > 0;
  if (activity === "none") return submissions === 0;
  if (activity === "graded") return submissions > 0 && pending + late === 0;
  return true;
}

/** Clearing filters keeps the open tab and the sort. */
export function clearedFilters(state) {
  return { ...emptyFilters(), sort: state.sort, view: state.view };
}

export function readFilterState(search) {
  const params = new URLSearchParams(search);
  const state = emptyFilters();
  for (const [param, key] of Object.entries(LIST_PARAMS)) {
    state[key] = [...new Set(params.getAll(param).map((value) => value.trim()).filter(Boolean))];
  }
  for (const [param, key] of Object.entries(VALUE_PARAMS)) state[key] = params.get(param) || state[key];
  state.topics = state.topics.map(lower);
  state.categories = state.categories.map(lower);
  state.hiddenClasses = state.hiddenClasses.map((code) => code.toUpperCase());
  state.match = params.get("match") === "and" ? "and" : "or";
  if (!VIEWS.includes(state.view)) state.view = DEFAULT_VIEW;
  return state;
}

/** Writes the non-default filters into `search`, keeping the page's other query parameters. */
export function writeFilterState(state, search = "") {
  const params = new URLSearchParams(search);
  [...Object.keys(LIST_PARAMS), ...Object.keys(VALUE_PARAMS), "match"].forEach((param) => params.delete(param));
  for (const [param, key] of Object.entries(LIST_PARAMS)) state[key].forEach((value) => params.append(param, value));
  for (const [param, key] of Object.entries(VALUE_PARAMS)) {
    const value = state[key];
    if (value && !(key === "sort" && value === DEFAULT_SORT) && !(key === "view" && value === DEFAULT_VIEW)) {
      params.set(param, value);
    }
  }
  if (state.match === "and") params.set("match", "and");
  return params.toString();
}

/** Class codes in CLASS_ORDER, then any other code alphabetically, without repeats. */
export function classesInOrder(codes) {
  const rank = (code) => (CLASS_ORDER.includes(code) ? CLASS_ORDER.indexOf(code) : CLASS_ORDER.length);
  return [...new Set(codes)].sort((left, right) => rank(left) - rank(right) || byText(left, right));
}

/**
 * A lesson shows while any of its classes is checked. Once a class is hidden, lessons for no
 * class hide too, since none of their classes is checked.
 */
export function classesMatch(lesson, hiddenClasses = []) {
  if (!hiddenClasses.length) return true;
  return (lesson.courseCodes || []).some((code) => !hiddenClasses.includes(code));
}

export const unitKey = (topic, unit) => `${topic}:${unit}`;

/**
 * Adds what the filters read to each lesson: lowercase topic keys, the first primary
 * topic it has (in Topics order), and its unit from the title ("1.15 …", "Unit 2 Quiz").
 */
export function describeLessons(assignments, { primaryTopics = [], unitOf = () => null } = {}) {
  const primary = primaryTopics.map(lower);
  return assignments.map((assignment) => {
    const topicKeys = (assignment.topics || []).map(lower);
    const primaryTopic = primary.find((topic) => topicKeys.includes(topic)) || null;
    const unit = unitOf(String(assignment.title || assignment.name || ""));
    return {
      ...assignment,
      topicKeys,
      primaryTopic,
      unit,
      unitKey: primaryTopic && unit != null ? unitKey(primaryTopic, unit) : null,
    };
  });
}

// OR accepts a lesson with any checked topic or category; AND needs every one (as on Topics).
export function topicsMatch(lesson, { topics = [], categories = [], match = "or" }) {
  const wanted = [...topics, ...categories];
  if (!wanted.length) return true;
  const has = (topic) => lesson.topicKeys.includes(topic);
  return match === "and" ? wanted.every(has) : wanted.some(has);
}

export function isLessonSelected(state, lesson) {
  return state.lessons.includes(String(lesson.id)) || (lesson.unitKey != null && state.units.includes(lesson.unitKey));
}

/** Lessons that pass every lesson filter. */
export function filterLessons(lessons, state) {
  const picking = state.units.length > 0 || state.lessons.length > 0;
  return lessons.filter((lesson) =>
    topicsMatch(lesson, state)
    && (!picking || isLessonSelected(state, lesson))
    && (!state.creator || (lesson.creatorUids || []).includes(state.creator))
    && classesMatch(lesson, state.hiddenClasses)
    && (!state.teamTeach || (state.teamTeach === "yes") === Boolean(lesson.teamTeach))
    && (!state.week || weekKeys(lesson).includes(state.week)));
}

/** "csa:12" for each course week a lesson declares in its frontmatter. */
export function weekKeys(lesson) {
  return Object.entries(lesson.weeks || {}).map(([course, week]) => `${lower(course)}:${week}`);
}

export function gradeSource(submission) {
  const source = submission?.grading?.source;
  if (source === "MANUAL" || source === "AI") return source;
  return submission?.grade == null ? "NONE" : "AI";
}

/**
 * Submissions of the chosen lessons that pass the submission filters.
 * `withStatus: false` leaves the status filter out, for counts that show every status.
 */
export function filterSubmissions(submissions, lessonIds, state, getFilterStatus, { withStatus = true } = {}) {
  const query = lower(state.query);
  return submissions.filter((submission) => {
    const memberships = submission.submitterCourseCodes || [];
    const text = lower(`${submission.submitterName || ""} ${submission.submitterUid || ""} ${submission.assignmentName || ""}`);
    const quality = submission.qualityScore ? String(submission.qualityScore) : "none";
    return lessonIds.has(String(submission.assignmentId))
      && (!query || text.includes(query))
      && (!withStatus || !state.status || getFilterStatus(submission) === state.status)
      && (!state.course || (state.course === UNASSIGNED_COURSE ? memberships.length === 0 : memberships.includes(state.course)))
      && (!state.quality || quality === state.quality)
      && (!state.source || gradeSource(submission) === state.source)
      && (!state.final || (state.final === "final") === isFinal(submission));
  });
}

function submittedTime(submission) {
  const time = submission.submittedAt ? Date.parse(submission.submittedAt) : NaN;
  return Number.isNaN(time) ? -Infinity : time;
}

export function sortSubmissions(rows, sort, getFilterStatus) {
  const lesson = (left, right) => byText(left.assignmentName, right.assignmentName);
  const student = (left, right) => byText(left.submitterName, right.submitterName);
  const comparators = {
    "pending-first": (left, right) => (STATUS_ORDER[getFilterStatus(left)] ?? 3) - (STATUS_ORDER[getFilterStatus(right)] ?? 3)
      || lesson(left, right) || student(left, right),
    lesson: (left, right) => lesson(left, right) || student(left, right),
    student: (left, right) => student(left, right) || lesson(left, right),
    quality: (left, right) => (right.qualityScore || 0) - (left.qualityScore || 0) || lesson(left, right),
    // Unknown submit times (older submissions) go last.
    newest: (left, right) => submittedTime(right) - submittedTime(left) || lesson(left, right),
  };
  return [...rows].sort(comparators[sort] || comparators[DEFAULT_SORT]);
}

/**
 * Units of the shown topics, each with its lessons, for the "Units & lessons" picker.
 * Lessons without a unit sit loose under their topic; lessons without a primary topic
 * go under "Other" when no topic is checked. Empty topics are left out.
 */
export function unitTree(lessons, { primaryTopics = [], unitNames = {}, topics = [] } = {}) {
  const labels = new Map(primaryTopics.map((topic) => [lower(topic), String(topic)]));
  const checked = [...labels.keys()].filter((topic) => topics.includes(topic));
  const order = checked.length ? checked : [...labels.keys(), null];
  const sortLessons = (members) => members.sort((left, right) => byText(left.title || left.name, right.title || right.name));

  return order.map((topic) => {
    const members = lessons.filter((lesson) => lesson.primaryTopic === topic);
    const units = new Map();
    for (const lesson of members.filter((member) => member.unit != null)) {
      if (!units.has(lesson.unit)) units.set(lesson.unit, []);
      units.get(lesson.unit).push(lesson);
    }
    return {
      key: topic ?? "other",
      label: topic ? labels.get(topic) : "Other",
      units: [...units].sort(([left], [right]) => left - right).map(([unit, unitLessons]) => ({
        key: unitKey(topic, unit),
        unit,
        name: unitNames?.[topic]?.[unit] || "",
        lessons: sortLessons(unitLessons),
      })),
      loose: sortLessons(members.filter((member) => member.unit == null)),
    };
  }).filter((group) => group.units.length || group.loose.length);
}

/** "Unit 2 · Using Objects" as the picker and its search show it. */
export function unitLabel(unit) {
  return `Unit ${unit.unit}${unit.name ? ` · ${unit.name}` : ""}`;
}

/**
 * The unit tree narrowed to a search: a topic or unit whose name matches keeps all its lessons,
 * otherwise only matching lessons stay. Topics and units left empty are dropped.
 */
export function searchUnitTree(tree, query) {
  const wanted = lower(query);
  if (!wanted) return tree;
  const has = (value) => lower(value).includes(wanted);
  const lessonMatches = (lesson) => has(lesson.title || lesson.name);
  return tree.map((group) => {
    if (has(group.label)) return group;
    return {
      ...group,
      units: group.units
        .map((unit) => (has(unitLabel(unit)) ? unit : { ...unit, lessons: unit.lessons.filter(lessonMatches) }))
        .filter((unit) => unit.lessons.length),
      loose: group.loose.filter(lessonMatches),
    };
  }).filter((group) => group.units.length || group.loose.length);
}

/**
 * Creators whose uid contains the search, busiest first, for the "Created by" search box.
 * @param {{ uid: string, count: number }[]} creators
 */
export function matchingCreators(creators, query) {
  const wanted = lower(query);
  return creators.filter((creator) => !wanted || lower(creator.uid).includes(wanted))
    .sort((left, right) => right.count - left.count || byText(left.uid, right.uid));
}

/** Checking a unit picks all of its lessons, so lessons picked one by one inside it are dropped. */
export function toggleUnit(state, key, checked, unitLessonIds) {
  const ids = unitLessonIds.map(String);
  return {
    ...state,
    units: checked ? [...new Set([...state.units, key])] : state.units.filter((unit) => unit !== key),
    lessons: state.lessons.filter((id) => !ids.includes(id)),
  };
}

/** Unchecking one lesson of a checked unit keeps the unit's other lessons picked. */
export function toggleLesson(state, lesson, checked, unitLessonIds = []) {
  const id = String(lesson.id);
  if (checked) return { ...state, lessons: [...new Set([...state.lessons, id])] };
  if (lesson.unitKey && state.units.includes(lesson.unitKey)) {
    return {
      ...state,
      units: state.units.filter((unit) => unit !== lesson.unitKey),
      lessons: [...new Set([...state.lessons, ...unitLessonIds.map(String).filter((other) => other !== id)])],
    };
  }
  return { ...state, lessons: state.lessons.filter((other) => other !== id) };
}

const SINGLE_FILTERS = {
  query: (value) => `“${value}”`,
  status: (value) => `Status: ${value}`,
  creator: (value) => `Created by ${value}`,
  course: (value) => (value === UNASSIGNED_COURSE ? "No course" : `Course: ${value}`),
  quality: (value) => (value === "none" ? "Quality: not scored" : `Quality: ${value}/5`),
  source: (value) => ({ AI: "AI grade", MANUAL: "Instructor grade", NONE: "Ungraded" }[value] || value),
  final: (value) => (value === "final" ? "Final" : "Open"),
  teamTeach: (value) => (value === "yes" ? "Team-taught" : "Not team-taught"),
  week: (value) => { const [course, week] = value.split(":"); return `${course.toUpperCase()} week ${week}`; },
  activity: (value) => ({ pending: "Needs grading", none: "No submissions yet", graded: "All graded" }[value] || value),
};

/**
 * One removable chip per filter the open tab uses.
 * @param {{ topics?: Map<string,string>, units?: Map<string,string>, lessons?: Map<string,string> }} labels
 */
export function activeFilterChips(fullState, labels = {}) {
  const state = filtersForView(fullState);
  const chips = [];
  state.topics.forEach((value) => chips.push({ key: "topics", value, label: labels.topics?.get(value) || value }));
  state.categories.forEach((value) => chips.push({ key: "categories", value, label: labels.topics?.get(value) || value }));
  state.units.forEach((value) => chips.push({ key: "units", value, label: labels.units?.get(value) || value }));
  state.lessons.forEach((value) => chips.push({ key: "lessons", value, label: labels.lessons?.get(value) || `Lesson ${value}` }));
  state.hiddenClasses.forEach((value) => chips.push({ key: "hiddenClasses", value, label: `Hiding ${value}` }));
  for (const [key, label] of Object.entries(SINGLE_FILTERS)) {
    if (state[key]) chips.push({ key, value: state[key], label: label(state[key]) });
  }
  return chips;
}

export function removeFilter(state, { key, value }) {
  if (Array.isArray(state[key])) return { ...state, [key]: state[key].filter((current) => current !== value) };
  return { ...state, [key]: "" };
}
