import assert from "node:assert/strict";
import test from "node:test";

import {
  activeFilterChips, classesInOrder, clearedFilters, describeLessons, emptyFilters, filterLessons, filterSubmissions, filtersForView,
  matchesActivity, matchingCreators, readFilterState, removeFilter, searchUnitTree, sortSubmissions, toggleLesson,
  toggleUnit, unitTree, writeFilterState,
} from "../js/submissions/dashboard-filters.js";
import { RANK_LIMIT, dashboardStats, lessonCounts, renderAnalytics, renderRankList } from "../js/submissions/dashboard-analytics.js";
import { queuePosition, renderDetailBody } from "../js/submissions/submission-detail.js";
import { renderIncomingTable } from "../js/submissions/dashboard-incoming.js";

// The Topics rule: "1.15 …" or "Unit 2 Quiz" names the unit.
const unitOf = (title) => {
  const match = title.match(/^(\d+)\.\d+\s/) || title.match(/\bunit\s+(\d+)\b/i);
  return match ? Number(match[1]) : null;
};
const primaryTopics = ["Python", "Java", "SASS"];
const lessons = describeLessons([
  { id: 1, name: "1.15 Strings", topics: ["Java", "Strings"], creatorUids: ["psai"], weeks: { csa: 12 }, points: 4 },
  { id: 2, name: "1.02 Variables", topics: ["Java"], creatorUids: ["tristan"], points: 4 },
  { id: 3, name: "2.07 while Loops", topics: ["Java", "Loops"], creatorUids: ["psai"], teamTeach: true, points: 2 },
  { id: 4, name: "Iterations", topics: ["Python", "Loops"], creatorUids: ["tristan"], points: 1 },
  { id: 5, name: "Buttons", topics: ["SASS"], creatorUids: [] },
  { id: 6, name: "Retro", topics: ["Agile"] },
], { primaryTopics, unitOf });
const ids = (rows) => rows.map((row) => row.id);
const state = (overrides = {}) => ({ ...emptyFilters(), ...overrides });
const statusOf = (submission) => (submission.grade != null ? "graded" : submission.isLate ? "late" : "pending");

test("lessons get their first primary topic and Topics unit", () => {
  assert.deepEqual(lessons.map((lesson) => [lesson.primaryTopic, lesson.unitKey]), [
    ["java", "java:1"], ["java", "java:1"], ["java", "java:2"], ["python", null], ["sass", null], [null, null],
  ]);
});

test("topics combine with OR by default and AND on request, across primary topics and categories", () => {
  assert.deepEqual(ids(filterLessons(lessons, state({ topics: ["java", "python"] }))), [1, 2, 3, 4]);
  assert.deepEqual(ids(filterLessons(lessons, state({ topics: ["java"], categories: ["loops"], match: "and" }))), [3]);
  assert.deepEqual(ids(filterLessons(lessons, state({ categories: ["loops"] }))), [3, 4]);
});

test("created by, team-taught and course week narrow lessons", () => {
  assert.deepEqual(ids(filterLessons(lessons, state({ creator: "psai" }))), [1, 3]);
  assert.deepEqual(ids(filterLessons(lessons, state({ teamTeach: "yes" }))), [3]);
  assert.deepEqual(ids(filterLessons(lessons, state({ week: "csa:12" }))), [1]);
});

test("picking units and single lessons shows exactly those lessons", () => {
  assert.deepEqual(ids(filterLessons(lessons, state({ units: ["java:1"] }))), [1, 2]);
  assert.deepEqual(ids(filterLessons(lessons, state({ units: ["java:2"], lessons: ["4"] }))), [3, 4]);
});

test("the unit tree groups each topic's units and keeps unit-less lessons loose", () => {
  const tree = unitTree(lessons, { primaryTopics, unitNames: { java: { 1: "Using Objects and Methods" } } });
  assert.deepEqual(tree.map((group) => group.label), ["Python", "Java", "SASS", "Other"]);
  const java = tree.find((group) => group.key === "java");
  assert.deepEqual(java.units.map((unit) => [unit.key, unit.name, ids(unit.lessons)]),
    [["java:1", "Using Objects and Methods", [2, 1]], ["java:2", "", [3]]]);
  assert.deepEqual(ids(tree.find((group) => group.key === "python").loose), [4]);
  assert.deepEqual(unitTree(lessons, { primaryTopics, topics: ["sass"] }).map((group) => group.key), ["sass"]);
});

test("a unit picks all its lessons; unchecking one lesson keeps the others", () => {
  const unitIds = ["1", "2"];
  const picked = toggleUnit(state({ lessons: ["2", "4"] }), "java:1", true, unitIds);
  assert.deepEqual([picked.units, picked.lessons], [["java:1"], ["4"]]);
  const lessonOne = lessons.find((lesson) => lesson.id === 1);
  const narrowed = toggleLesson(picked, lessonOne, false, unitIds);
  assert.deepEqual([narrowed.units, narrowed.lessons], [[], ["4", "2"]]);
  assert.deepEqual(toggleLesson(narrowed, lessons[3], false).lessons, ["2"]);
});

test("filter state round-trips through the URL and keeps the page's other parameters", () => {
  const original = state({
    query: "ana", status: "pending", topics: ["java"], match: "and", units: ["java:1"], lessons: ["4"], creator: "psai",
    source: "MANUAL", view: "lessons",
  });
  const query = writeFilterState(original, "?keep=1&topic=old");
  assert.match(query, /keep=1/);
  assert.doesNotMatch(query, /old/);
  assert.deepEqual(readFilterState(`?${query}`), original);
  assert.equal(writeFilterState(emptyFilters()), "");
});

test("clearing filters keeps the tab and sort; chips remove one filter each", () => {
  const busy = state({ topics: ["java"], creator: "psai", view: "lessons", sort: "student" });
  assert.deepEqual(clearedFilters(busy), state({ view: "lessons", sort: "student" }));
  const chips = activeFilterChips(busy, { topics: new Map([["java", "Java"]]) });
  assert.deepEqual(chips.map((chip) => chip.label), ["Java", "Created by psai"]);
  assert.deepEqual(removeFilter(busy, chips[1]).creator, "");
  assert.deepEqual(removeFilter(busy, chips[0]).topics, []);
});

const submissions = [
  { id: 10, assignmentId: 1, assignmentName: "1.15 Strings", submitterName: "Ana", submitterUid: "ana", submitterCourseCodes: ["CSA"], grade: 4, qualityScore: 5, grading: { source: "MANUAL", manualOverride: true } },
  { id: 11, assignmentId: 1, assignmentName: "1.15 Strings", submitterName: "Ben", submitterUid: "ben", submitterCourseCodes: [], isLate: true },
  { id: 12, assignmentId: 3, assignmentName: "2.07 while Loops", submitterName: "Casey", submitterUid: "casey", submitterCourseCodes: ["CSA"], grade: 1, qualityScore: 2, grading: { source: "AI", closed: true } },
  { id: 13, assignmentId: 4, assignmentName: "Iterations", submitterName: "Dee", submitterUid: "dee", submitterCourseCodes: ["CSP"] },
];
const allLessons = new Set(lessons.map((lesson) => String(lesson.id)));

test("submission filters: search, status, course, quality, grade source and final", () => {
  const pick = (overrides) => ids(filterSubmissions(submissions, allLessons, state(overrides), statusOf));
  assert.deepEqual(pick({ query: "loops" }), [12]);
  assert.deepEqual(pick({ query: "BEN" }), [11]);
  assert.deepEqual(pick({ status: "late" }), [11]);
  assert.deepEqual(pick({ course: "__unassigned__" }), [11]);
  assert.deepEqual(pick({ quality: "none" }), [11, 13]);
  assert.deepEqual(pick({ source: "MANUAL" }), [10]);
  assert.deepEqual(pick({ source: "NONE" }), [11, 13]);
  assert.deepEqual(pick({ final: "final" }), [12]);
  assert.deepEqual(ids(filterSubmissions(submissions, new Set(["4"]), state(), statusOf)), [13]);
  assert.deepEqual(ids(filterSubmissions(submissions, allLessons, state({ status: "late" }), statusOf, { withStatus: false })), [10, 11, 12, 13]);
});

test("needs-grading-first puts pending, then late, then graded work on top", () => {
  assert.deepEqual(ids(sortSubmissions(submissions, "pending-first", statusOf)), [13, 11, 10, 12]);
  assert.deepEqual(ids(sortSubmissions(submissions, "quality", statusOf)).slice(0, 2), [10, 12]);
});

test("newest-submitted-first sorts by the latest submit time, unknown times last", () => {
  const dated = [
    { id: 1, assignmentName: "A", submittedAt: "2026-12-01T09:00:00" },
    { id: 2, assignmentName: "B" },
    { id: 3, assignmentName: "C", submittedAt: "2026-12-03T09:00:00" },
  ];
  assert.deepEqual(ids(sortSubmissions(dated, "newest", statusOf)), [3, 1, 2]);
});

test("Incoming rows show when the work was last submitted, and quality moves to the View modal", () => {
  const helpers = {
    escapeHtml: (value) => String(value), lessonLink: () => "lesson", pointsFor: () => 4, getStatusBadge: () => "",
  };
  const rows = [
    { id: 1, submitterName: "Ana", qualityScore: 5, submittedAt: "2026-12-01T14:30:00" },
    { id: 2, submitterName: "Ben", qualityScore: 3 },
  ];
  const table = renderIncomingTable(rows, helpers);
  assert.match(table, /<th>Submitted<\/th>/);
  assert.doesNotMatch(table, /Quality/);
  assert.match(table, /<time datetime="2026-12-01T14:30:00">[^<]*2026[^<]*<\/time>/);
  assert.match(table, /<td>—<\/td>/);

  const detail = renderDetailBody(rows[0], {
    ...helpers, renderContent: () => "", renderAiSummary: () => "", renderQualityScore: (submission) => `${submission.qualityScore}/5`,
    points: 4, position: { previous: null, next: null },
  });
  assert.match(detail, /Quality: 5\/5/);
  assert.match(detail, /Submitted <time datetime="2026-12-01T14:30:00">/);
});

test("a Spring that doesn't send submittedAt yet shows a dash and sorts by lesson", () => {
  const helpers = {
    escapeHtml: (value) => String(value), lessonLink: () => "lesson", pointsFor: () => 4, getStatusBadge: () => "",
  };
  const undated = [
    { id: 1, assignmentName: "B", submitterName: "Ana" },
    { id: 2, assignmentName: "A", submitterName: "Ben", submittedAt: null },
    { id: 3, assignmentName: "C", submitterName: "Cy", submittedAt: "not a date" },
  ];
  assert.deepEqual(ids(sortSubmissions(undated, "newest", statusOf)), [2, 1, 3]);
  const table = renderIncomingTable(undated, helpers);
  assert.equal(table.match(/<td>—<\/td>/g).length, 3);
  assert.doesNotMatch(table, /<time/);
  const detail = renderDetailBody(undated[0], {
    ...helpers, renderContent: () => "", renderAiSummary: () => "", renderQualityScore: () => "—",
    points: 4, position: { previous: null, next: null },
  });
  assert.match(detail, /Submitted —/);
});

test("analytics count the filtered work, grade averages and each creator's lessons", () => {
  const pointsFor = (submission) => lessons.find((lesson) => lesson.id === submission.assignmentId)?.points ?? null;
  const stats = dashboardStats(lessons, submissions, { getFilterStatus: statusOf, pointsFor });
  assert.deepEqual(
    [stats.lessons, stats.submissions, stats.pending, stats.late, stats.graded, stats.averagePercent, stats.overrides, stats.aiGraded],
    [6, 4, 1, 1, 2, 75, 1, 1]);
  assert.deepEqual(stats.byCreator.map((row) => [row.key, row.lessons, row.submissions]), [["psai", 2, 3], ["tristan", 2, 1]]);
  // Late work is still waiting to be graded, so it needs attention too.
  assert.deepEqual(stats.needsAttention.map((row) => row.lesson.id), [1, 4]);
  assert.equal(stats.gradedPercent, 50);
  // 4/4 = 100% and 1/2 = 50%.
  assert.deepEqual(stats.gradeBands.map((band) => band.count), [1, 0, 0, 0, 1]);
  assert.deepEqual(lessonCounts(submissions, statusOf).get("1"), { submissions: 2, pending: 0, late: 1, graded: 1 });
});

test("the View modal walks the filtered queue and keeps final grades read-only", () => {
  assert.deepEqual(queuePosition(["10", "11", "12"], 11), { index: 1, previous: "10", next: "12" });
  assert.deepEqual(queuePosition(["10"], "10"), { index: 0, previous: null, next: null });

  const helpers = {
    escapeHtml: (value) => String(value), renderContent: () => "content", renderAiSummary: () => "summary",
    renderQualityScore: () => "", getStatusBadge: () => "", lessonLink: () => "lesson",
    points: 4, position: { previous: null, next: "11" },
  };
  const open = renderDetailBody(submissions[0], helpers);
  assert.match(open, /data-detail-action="save-next"/);
  assert.match(open, /data-detail-action="clear">Use AI grade/);
  assert.match(open, /data-detail-action="previous" disabled/);
  const final = renderDetailBody(submissions[2], helpers);
  assert.doesNotMatch(final, /save-next|data-detail-action="ai"/);
  assert.match(final, /grade is final/);
  assert.match(final, /readonly/);
});

test("each tab uses its own filters: submission filters on Incoming, activity on Lessons and Analytics", () => {
  const busy = state({ status: "graded", quality: "5", course: "CSA", activity: "none", creator: "psai", hiddenClasses: ["CSH"] });
  const incoming = filtersForView({ ...busy, view: "incoming" });
  assert.deepEqual([incoming.status, incoming.quality, incoming.activity, incoming.creator], ["graded", "5", "", "psai"]);
  const lessonTab = filtersForView({ ...busy, view: "lessons" });
  assert.deepEqual([lessonTab.status, lessonTab.quality, lessonTab.course, lessonTab.activity, lessonTab.hiddenClasses],
    ["", "", "", "none", ["CSH"]]);
  assert.deepEqual(activeFilterChips({ ...busy, view: "lessons" }).map((chip) => chip.label),
    ["Hiding CSH", "Created by psai", "No submissions yet"]);
});

test("activity sorts lessons into needs grading, no submissions and all graded", () => {
  const counts = (submissions, pending, late) => ({ submissions, pending, late, graded: submissions - pending - late });
  assert.equal(matchesActivity(counts(2, 0, 1), "pending"), true);
  assert.equal(matchesActivity(counts(0, 0, 0), "none"), true);
  assert.equal(matchesActivity(counts(3, 0, 0), "graded"), true);
  assert.equal(matchesActivity(counts(0, 0, 0), "graded"), false);
  assert.equal(matchesActivity(counts(1, 1, 0), ""), true);
});

test("every class shows by default; a lesson hides only when all of its classes are hidden", () => {
  const withClasses = describeLessons([
    { id: 1, name: "A", courseCodes: ["CSA"] },
    { id: 2, name: "B", courseCodes: ["CSP"] },
    { id: 3, name: "C", courseCodes: ["CSSE", "CSP", "CSA", "CSH"] },
    { id: 4, name: "D", courseCodes: [] },
  ]);
  assert.deepEqual(emptyFilters().hiddenClasses, []);
  assert.deepEqual(ids(filterLessons(withClasses, state())), [1, 2, 3, 4]);
  assert.deepEqual(ids(filterLessons(withClasses, state({ hiddenClasses: ["CSA"] }))), [2, 3]);
  assert.deepEqual(ids(filterLessons(withClasses, state({ hiddenClasses: ["CSSE", "CSA", "CSH"] }))), [2, 3]);
  assert.deepEqual(ids(filterLessons(withClasses, state({ hiddenClasses: ["CSSE", "CSP", "CSA", "CSH"] }))), []);
  // Removing the chip shows the class again.
  assert.deepEqual(removeFilter(state({ hiddenClasses: ["CSA", "CSH"] }), { key: "hiddenClasses", value: "CSA" }).hiddenClasses, ["CSH"]);
});

test("classes list as CSSE, CSP, CSA, CSH, then any other class", () => {
  assert.deepEqual(classesInOrder(["CSH", "CSA", "DS2", "CSSE", "CSP", "CSA"]), ["CSSE", "CSP", "CSA", "CSH", "DS2"]);
});

test("hidden classes round-trip through the URL and default to none", () => {
  const query = writeFilterState(state({ hiddenClasses: ["CSP", "CSH"] }));
  assert.equal(query, "hideclass=CSP&hideclass=CSH");
  assert.deepEqual(readFilterState(`?${query.toLowerCase()}`).hiddenClasses, ["CSP", "CSH"]);
  assert.equal(writeFilterState(state()), "");
});

test("Analytics uses no filters, so no chips show there", () => {
  const busy = state({ status: "graded", topics: ["java"], creator: "psai", activity: "none", view: "analytics", sort: "student" });
  assert.deepEqual(filtersForView(busy), state({ view: "analytics", sort: "student" }));
  assert.deepEqual(activeFilterChips(busy), []);
  // The filters stay in the state, so the other tabs keep them.
  assert.deepEqual(filtersForView({ ...busy, view: "lessons" }).topics, ["java"]);
});

test("the unit picker's search keeps matching topics, units and lessons", () => {
  const tree = unitTree(lessons, { primaryTopics, unitNames: { java: { 1: "Using Objects" } } });
  const titles = (groups) => groups.map((group) => [group.key,
    ...group.units.map((unit) => `${unit.key}:${ids(unit.lessons)}`), ...ids(group.loose)]);
  assert.deepEqual(titles(searchUnitTree(tree, "while")), [["java", "java:2:3"]]);
  assert.deepEqual(titles(searchUnitTree(tree, "objects")), [["java", "java:1:2,1"]]);
  assert.deepEqual(titles(searchUnitTree(tree, "PYTHON")), [["python", 4]]);
  assert.deepEqual(searchUnitTree(tree, "nothing here"), []);
  assert.equal(searchUnitTree(tree, "  "), tree);
});

test("the Created by search matches part of a name and puts the busiest creator first", () => {
  const creators = [{ uid: "psai", count: 2 }, { uid: "tristan", count: 9 }, { uid: "sai-k", count: 2 }];
  assert.deepEqual(matchingCreators(creators, "").map((row) => row.uid), ["tristan", "psai", "sai-k"]);
  assert.deepEqual(matchingCreators(creators, "SAI").map((row) => row.uid), ["psai", "sai-k"]);
});

test("Analytics lists show the top rows, then all of them or a search's matches", () => {
  const many = describeLessons(Array.from({ length: 12 }, (_, index) => ({
    id: index + 1, name: `Lesson ${index + 1}`, creatorUids: [`creator${index + 1}`],
  })));
  const work = many.map((lesson) => ({ assignmentId: lesson.id }));
  const stats = dashboardStats(many, work, { getFilterStatus: () => "pending", pointsFor: () => null });
  const helpers = { escapeHtml: (value) => String(value), topicLabel: (key) => key };
  const rows = (html) => (html.match(/data-creator=/g) || []).length;

  assert.equal(rows(renderRankList(stats, "creators", helpers)), RANK_LIMIT);
  assert.match(renderRankList(stats, "creators", helpers), /data-analytics-more="creators" aria-expanded="false">Show all 12/);
  assert.equal(rows(renderRankList(stats, "creators", helpers, { expanded: true })), 12);
  assert.equal(rows(renderRankList(stats, "creators", helpers, { query: "creator1" })), 4);
  assert.match(renderRankList(stats, "creators", helpers, { query: "zzz" }), /Nothing matches/);

  const page = renderAnalytics(stats, helpers);
  assert.match(page, /data-analytics-filter="creators"/);
  assert.match(page, /Needs grading <b>\(12\)<\/b>/);
  // Lessons without a primary topic can't be picked by a topic filter, so that row is not a button.
  assert.doesNotMatch(page, /data-analytics-topic="other"/);
});
