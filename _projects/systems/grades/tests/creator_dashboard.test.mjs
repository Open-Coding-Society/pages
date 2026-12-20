import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  aiRegradeCandidates, assignmentPageUrl, assignmentsWithTopic, createCreatorDashboard, filterCreatorSubmissions,
  withFrontmatterCourses,
} from "../js/submissions/creator-dashboard.js";
import { gradeSourceLabel, parseGradeInput } from "../js/submissions/grading.js";

const submissions = [
  { assignmentId: 1, assignmentName: "Ground 0", submitterName: "Ana", submitterUid: "ana", submitterCourseCodes: ["CSA", "CSP"], status: "pending" },
  { assignmentId: 1, assignmentName: "Ground 0", submitterName: "Ben", submitterUid: "ben-2026", submitterCourseCodes: ["CSSE"], status: "graded" },
  { assignmentId: 2, assignmentName: "Pilot", submitterName: "Casey", submitterUid: "casey", submitterCourseCodes: [], status: "late" },
];
const statusOf = (submission) => submission.status;

test("canonical assignment links keep .html posts and slash directory permalinks", () => {
  assert.equal(assignmentPageUrl("/AAApages", "/sprint1/challenge/"), "/AAApages/sprint1/challenge/");
  assert.equal(assignmentPageUrl("", "2026/07/27/lesson.html"), "/2026/07/27/lesson.html");
  assert.equal(assignmentPageUrl("", null), "");
});

test("student-course filtering uses memberships and supports multiple courses", () => {
  assert.deepEqual(
    filterCreatorSubmissions(submissions, { course: "CSP" }, statusOf).map((row) => row.submitterUid),
    ["ana"],
  );
  assert.deepEqual(
    filterCreatorSubmissions(submissions, { course: "CSA" }, statusOf).map((row) => row.submitterUid),
    ["ana"],
  );
  assert.deepEqual(
    filterCreatorSubmissions(submissions, { course: "__unassigned__" }, statusOf).map((row) => row.submitterUid),
    ["casey"],
  );
});

test("assignment, student UID, and status filters combine", () => {
  const filtered = filterCreatorSubmissions(
    submissions,
    { assignmentId: "1", student: "BEN-2026", status: "graded" },
    statusOf,
  );
  assert.deepEqual(filtered.map((row) => row.submitterUid), ["ben-2026"]);
});

test("frontmatter courses appear immediately without Spring synchronization", () => {
  const assignments = [
    { contentUrl: "sprint1/challenge", courseCodes: [] },
    { contentUrl: "csa/legacy", courseCodes: ["CSA"] },
  ];
  const manifest = [{ contentUrl: "/sprint1/challenge/", courseCodes: ["csh", "csa", "csse", "csp"] }];
  assert.deepEqual(withFrontmatterCourses(assignments, manifest).map((assignment) => assignment.courseCodes), [
    ["CSSE", "CSP", "CSA", "CSH"], ["CSA"],
  ]);
});

test("Incoming names each lesson's classes, and unchecking a class hides its lessons on both tabs", async () => {
  const elements = await loadDashboard({
    isTeacher: true,
    assignments: [
      { id: 7, name: "Loops", contentUrl: "/loops/" },
      { id: 8, name: "Arrays", contentUrl: "/arrays/" },
    ],
    manifest: [
      { contentUrl: "/loops/", courseCodes: ["csh", "csp", "csse"] },
      { contentUrl: "/arrays/", courseCodes: ["csa"] },
    ],
    submissions: [
      { id: 1, assignmentId: 7, assignmentName: "Loops", submitterName: "Ana" },
      { id: 2, assignmentId: 8, assignmentName: "Arrays", submitterName: "Ben" },
    ],
  });
  const incoming = () => elements.get("creator-submissions-container").innerHTML;
  assert.match(incoming(), /Loops<\/strong><br><small>CSSE, CSP, CSH<\/small>/);
  // All four classes start checked, in order.
  assert.match(elements.get("creator-filter-classes").innerHTML,
    /data-lesson-class="CSSE"[^>]*checked[\s\S]*"CSP"[^>]*checked[\s\S]*"CSA"[^>]*checked[\s\S]*"CSH"[^>]*checked/);

  elements.get("creator-filters").listeners.change({ target: { dataset: { lessonClass: "CSA" }, checked: false } });
  assert.match(incoming(), /Ana/);
  assert.doesNotMatch(incoming(), /Ben/);
  assert.doesNotMatch(elements.get("creator-filter-classes").innerHTML, /data-lesson-class="CSA"[^>]*checked/);

  openTab(elements, "lessons");
  assert.match(elements.get("created-assignments-container").innerHTML, /Loops/);
  assert.doesNotMatch(elements.get("created-assignments-container").innerHTML, /Arrays/);
  assert.match(elements.get("created-assignments-container").innerHTML, /CSSE · CSP · CSH/);
});

test("frontmatter categories become topics, from an array or a page's string", () => {
  const assignments = [
    { contentUrl: "csa/arrays", courseCodes: ["CSA"] },
    { contentUrl: "csp/loops", courseCodes: [] },
    { contentUrl: "unlisted", courseCodes: [] },
  ];
  const manifest = [
    { contentUrl: "/csa/arrays", courseCodes: ["csa"], topics: ["Java", "Arrays", "Java"] },
    { contentUrl: "csp/loops/", courseCodes: [], topics: "Python Loops" },
  ];
  assert.deepEqual(withFrontmatterCourses(assignments, manifest).map((assignment) => assignment.topics), [
    ["Java", "Arrays"], ["Python", "Loops"], [],
  ]);
});

test("the topic filter narrows lessons and their submissions", () => {
  const lessons = [{ id: 1, topics: ["Java"] }, { id: 2, topics: ["Python"] }];
  assert.deepEqual(assignmentsWithTopic(lessons, "Java").map((lesson) => lesson.id), [1]);
  assert.equal(assignmentsWithTopic(lessons, "").length, 2);
  const topicAssignmentIds = new Set(assignmentsWithTopic(lessons, "Python").map((lesson) => String(lesson.id)));
  assert.deepEqual(
    filterCreatorSubmissions(submissions, { topicAssignmentIds }, statusOf).map((row) => row.submitterUid),
    ["casey"],
  );
});

test("bulk AI re-grade skips closed assignments and instructor grades", () => {
  const rows = [
    { id: 1, grading: { closed: false, manualOverride: false } },
    { id: 2, grading: { closed: true, manualOverride: false } },
    { id: 3, grading: { closed: false, manualOverride: true } },
    { id: 4 },
  ];
  assert.deepEqual(aiRegradeCandidates(rows).map((row) => row.id), [1, 4]);
});

test("creator grades must be within the assignment's points", () => {
  assert.deepEqual(parseGradeInput("3.5", 4), { grade: 3.5 });
  assert.deepEqual(parseGradeInput("0", 4), { grade: 0 });
  assert.ok(parseGradeInput("5", 4).error);
  assert.ok(parseGradeInput("-1", 4).error);
  assert.ok(parseGradeInput("", 4).error);
  assert.ok(parseGradeInput("abc", null).error);
  assert.deepEqual(parseGradeInput("12", null), { grade: 12 });
});

test("grade source comes from Spring's grading state, not from guessing at feedback", () => {
  assert.equal(gradeSourceLabel({ grade: null, grading: { source: "NONE" } }), "");
  assert.equal(gradeSourceLabel({ grade: 4, grading: { source: "MANUAL" } }), "Instructor grade");
  assert.equal(gradeSourceLabel({ grade: 3, grading: { source: "AI" } }), "AI grade");
  // Identical feedback and AI summary used to be read as "AI"; the state is now explicit.
  assert.equal(gradeSourceLabel({ grade: 3, feedback: "x", aiSummary: "x" }), "");
});

// Just enough DOM for load(): every id resolves to a stub that records its markup and listeners,
// and the section's two sidebar links (side column and phone menu) are plain stubs.
function stubElement(id) {
  const classes = new Set();
  return {
    id, innerHTML: "", value: "", textContent: "", hidden: true, tabIndex: 0, listeners: {}, attributes: {},
    classList: {
      add: (name) => classes.add(name), remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name), toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
    },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    querySelectorAll: () => [],
    querySelector: () => null,
    contains: () => false,
    focus() {},
    scrollIntoView() {},
  };
}

export async function loadDashboard({ isTeacher, assignments, submissions = [], openLessonSummary, manifest = [], topics = {} }) {
  const elements = new Map();
  const sidebarLinks = [{ textContent: "Teacher Dashboard" }, { textContent: "Teacher Dashboard" }];
  globalThis.document = {
    addEventListener() {},
    querySelectorAll(selector) {
      return selector === '[data-sidebar-section="created-assignments"]' ? sidebarLinks : [];
    },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, stubElement(id));
      return elements.get(id);
    },
  };
  globalThis.window = { matchMedia: () => ({ matches: true }), confirm: () => true };
  const json = (body) => ({ ok: true, json: async () => body });
  globalThis.fetch = async (url) => {
    if (String(url) === "manifest") return json(manifest);
    return json(String(url).includes("assignments") ? assignments : submissions);
  };
  const dashboard = createCreatorDashboard({
    javaURI: "https://spring.test",
    managedAssignmentsUrl: "assignments", managedSubmissionsUrl: "submissions", courseManifestUrl: "manifest",
    escapeHtml: (value) => String(value), openLessonSummary,
    getFilterStatus: (submission) => (submission.grade != null ? "graded" : submission.isLate ? "late" : "pending"),
    getStatusBadge: () => "", renderQualityScore: () => "", renderContent: () => "", renderAiSummary: () => "",
    ...topics,
  });
  await dashboard.load("mort", { isTeacher });
  assert.equal(document.getElementById("created-assignments-error").textContent, "", "the dashboard loaded without an error");
  elements.sidebarLinks = sidebarLinks;
  return elements;
}

/** Clicks a dashboard tab, as the tab list's click handler sees it. */
export function openTab(elements, view) {
  elements.get("creator-tabs").listeners.click({
    target: { closest: (selector) => (selector === "[data-dashboard-view]" ? { dataset: { dashboardView: view } } : null) },
  });
}

test("the sidebar names the Teacher Dashboard before any script runs, and the dashboard leaves it alone", async () => {
  const sidebar = readFileSync(new URL("../data/grades_sidebar.yml", import.meta.url), "utf8");
  assert.match(sidebar, /section: created-assignments\n\s+title: Teacher Dashboard/);
  const teacher = await loadDashboard({ isTeacher: true, assignments: [] });
  assert.deepEqual(teacher.sidebarLinks.map((link) => link.textContent), ["Teacher Dashboard", "Teacher Dashboard"]);
  assert.equal(teacher.get("creator-workspace-title").textContent, "All lessons");
});

test("incoming submissions open first; lessons and analytics are their own tabs", async () => {
  const elements = await loadDashboard({
    isTeacher: true,
    assignments: [{ id: 7, name: "Loops", points: 4 }],
    submissions: [{ id: 1, assignmentId: 7, assignmentName: "Loops", submitterName: "Ana" }],
  });
  assert.equal(elements.get("creator-panel-incoming").hidden, false);
  assert.equal(elements.get("creator-panel-lessons").hidden, true);
  assert.match(elements.get("creator-submissions-container").innerHTML, /data-view-submission="1"[^>]*>View</);
  assert.doesNotMatch(elements.get("creator-submissions-container").innerHTML, /textarea|Feedback/);

  openTab(elements, "analytics");
  assert.equal(elements.get("creator-panel-analytics").hidden, false);
  assert.match(elements.get("creator-analytics-container").innerHTML, /ocs__stat-value">1</);
});

test("teachers get a Lesson Summary for team-taught lessons only", async () => {
  const opened = [];
  const elements = await loadDashboard({
    isTeacher: true,
    assignments: [{ id: 7, name: "1.02 Variables", teamTeach: true }, { id: 8, name: "Loops", teamTeach: false }],
    openLessonSummary: (assignment) => opened.push(assignment.id),
  });
  openTab(elements, "lessons");
  const container = elements.get("created-assignments-container");

  assert.match(container.innerHTML, /<th>Lesson feedback<\/th>/);
  assert.match(container.innerHTML, /data-lesson-summary="7">Lesson Summary</);
  assert.doesNotMatch(container.innerHTML, /data-lesson-summary="8"/);

  const button = { dataset: { lessonSummary: "7" } };
  container.listeners.click({ target: { closest: (selector) => (selector === "[data-lesson-summary]" ? button : null) } });
  assert.deepEqual(opened, [7]);
});

test("the teaching team's dashboard has no Lesson Summary", async () => {
  const elements = await loadDashboard({
    isTeacher: false,
    assignments: [{ id: 7, name: "1.02 Variables", teamTeach: true, creatorUids: ["mort"] }],
    openLessonSummary: () => assert.fail("only teachers open the summary"),
  });
  openTab(elements, "lessons");

  assert.doesNotMatch(elements.get("created-assignments-container").innerHTML, /Lesson feedback|data-lesson-summary/);
});

test("Re-run AI grading uses the school-first endpoint for all three items and a single retry", async () => {
  const elements = await loadDashboard({
    isTeacher: true,
    assignments: [{ id: 7, name: "Loops", points: 4 }],
    submissions: [1, 2, 3].map((id) => ({ id, assignmentId: 7, assignmentName: "Loops", submitterName: `Student ${id}` })),
  });
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push(`${options.method} ${new URL(url).pathname}`);
    if (requests.length === 2) return { ok: false, status: 502, json: async () => ({ outcome: "AI_FAILED" }) };
    return { ok: true, status: 200, json: async () => ({ outcome: "AI_GRADE_APPLIED", grading: { source: "AI" } }) };
  };
  await elements.get("creator-bulk-ai-regrade").listeners.click();
  elements.get("creator-bulk-retry").listeners.click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(requests.slice(0, 3).sort(), [1, 2, 3].map((id) => `POST /api/submissions/ai-grade/batch/${id}`));
  assert.deepEqual(requests.slice(3), [requests[1]]);
});

test("teachers get Check similarity on every lesson, and a click opens the similarity modal", async () => {
  const elements = await loadDashboard({
    isTeacher: true,
    assignments: [{ id: 7, name: "Loops" }, { id: 8, name: "Arrays" }],
  });
  openTab(elements, "lessons");
  const container = elements.get("created-assignments-container");
  assert.match(container.innerHTML, /<th>Similarity<\/th>/);
  assert.match(container.innerHTML, /data-check-similarity="7"[\s\S]*>Check similarity</);
  assert.match(container.innerHTML, /data-check-similarity="8"/);

  const posted = [];
  globalThis.fetch = async (url, options) => {
    posted.push({ url, method: options?.method });
    return { status: 403, ok: false, json: async () => ({ code: "NOT_PERMITTED", error: "Only teachers and admins can check similarity." }) };
  };
  const button = { dataset: { checkSimilarity: "7" } };
  container.listeners.click({ target: { closest: (selector) => (selector === "[data-check-similarity]" ? button : null) } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(posted.length, 1);
  assert.match(posted[0].url, /\/api\/assignments\/7\/similarity\/scan$/);
  assert.equal(posted[0].method, "POST");
  assert.equal(elements.get("creator-similarity").classList.contains("hidden"), false);
  assert.equal(elements.get("creator-similarity-title").textContent, "Loops");
  assert.match(elements.get("creator-similarity-body").innerHTML, /ocs__callout">Only teachers and admins can check similarity\.</);
});

test("creators and graders who aren't teachers never see Check similarity", async () => {
  const elements = await loadDashboard({
    isTeacher: false,
    assignments: [{ id: 7, name: "Loops", creatorUids: ["mort"] }],
  });
  openTab(elements, "lessons");
  const container = elements.get("created-assignments-container");
  assert.match(container.innerHTML, /Loops/);
  assert.doesNotMatch(container.innerHTML, /Similarity|data-check-similarity/);
});

test("a creator's name in the Lessons tab shows the lessons that person made", async () => {
  const elements = await loadDashboard({
    isTeacher: true,
    assignments: [
      { id: 7, name: "Variables", creatorUids: ["psai"] },
      { id: 8, name: "Loops", creatorUids: ["tristan"] },
    ],
  });
  openTab(elements, "lessons");
  const container = elements.get("created-assignments-container");
  const creator = { dataset: { creator: "tristan" } };
  container.listeners.click({ target: { closest: (selector) => (selector === "[data-creator]" ? creator : null) } });

  assert.match(container.innerHTML, /Loops/);
  assert.doesNotMatch(container.innerHTML, /Variables/);
});

test("frontmatter titles give lessons their Topics unit", async () => {
  const elements = await loadDashboard({
    isTeacher: true,
    assignments: [{ id: 7, name: "Strings", contentUrl: "/java/strings/" }],
    manifest: [{ contentUrl: "/java/strings/", title: "1.15 String Manipulation", topics: ["Java"], weeks: { csa: 12 } }],
    topics: { primaryTopics: ["Java"], unitOf: (title) => Number(title.match(/^(\d+)\./)?.[1] ?? NaN) || null },
  });
  openTab(elements, "lessons");
  assert.match(elements.get("created-assignments-container").innerHTML, /Java · Unit 1/);
  assert.match(elements.get("creator-filter-unit-tree").innerHTML, /data-unit="java:1"/);
  assert.match(elements.get("creator-filter-week").innerHTML, /value="csa:12"/);
});

test("every element id the dashboard scripts look up is in the dashboard markup", () => {
  const markup = readFileSync(new URL("../_includes/submissions/creator-dashboard.html", import.meta.url), "utf8");
  const scripts = ["creator-dashboard.js", "dashboard-filter-panel.js", "submission-detail.js", "similarity.js"]
    .map((name) => readFileSync(new URL(`../js/submissions/${name}`, import.meta.url), "utf8")).join("\n");
  const ids = new Set([...scripts.matchAll(/(?:element|getElementById)\("([\w-]+)"\)/g)].map((match) => match[1]));
  ["incoming", "lessons", "analytics"].forEach((view) => ids.add(`creator-tab-${view}`).add(`creator-panel-${view}`));
  ["quality", "source", "final", "teamTeach"].forEach((key) => ids.add(`creator-filter-${key}`));
  // A modal the grading helpers create themselves, not part of the dashboard markup.
  ids.delete("grading-history-modal");
  // The View modal's body renders its own grade and feedback fields.
  const missing = [...ids].filter((id) => !markup.includes(`id="${id}"`) && !scripts.includes(`id="${id}"`));
  assert.deepEqual(missing, []);
});

test("the Lessons tab ignores Incoming's status filter and searches lesson names only", async () => {
  const elements = await loadDashboard({
    isTeacher: true,
    assignments: [{ id: 7, name: "Loops" }, { id: 8, name: "Variables" }],
    submissions: [{ id: 1, assignmentId: 7, assignmentName: "Loops", submitterName: "Ana", grade: 1 }],
  });
  const filters = elements.get("creator-filters");
  filters.listeners.click({ target: { closest: (selector) => (selector === "[data-status]" ? { dataset: { status: "pending" } } : null) } });
  assert.doesNotMatch(elements.get("creator-submissions-container").innerHTML, /data-view-submission/);

  openTab(elements, "lessons");
  const lessons = () => elements.get("created-assignments-container").innerHTML;
  assert.match(lessons(), /Loops/);
  assert.match(lessons(), /Variables/);
  elements.get("creator-filter-search").listeners.input({ target: { value: "ana" } });
  assert.match(lessons(), /No lessons match/);
  elements.get("creator-filter-search").listeners.input({ target: { value: "var" } });
  assert.match(lessons(), /Variables/);
  assert.doesNotMatch(lessons(), /Loops/);
});

/** Clicks a button carrying `attribute`, as the container's click handler sees it. */
function clickData(container, attribute, dataset) {
  container.listeners.click({ target: { closest: (selector) => (selector === `[${attribute}]` ? { dataset } : null) } });
}

const creatorLessons = [
  { id: 7, name: "Variables", creatorUids: ["psai"], contentUrl: "/java/variables/" },
  { id: 8, name: "Loops", creatorUids: ["psai"], contentUrl: "/java/loops/" },
  { id: 9, name: "Lists", creatorUids: ["tristan"], contentUrl: "/python/lists/" },
];
const creatorSubmissions = [
  { id: 1, assignmentId: 7, assignmentName: "Variables", submitterName: "Ana" },
  { id: 2, assignmentId: 9, assignmentName: "Lists", submitterName: "Ben" },
  { id: 3, assignmentId: 9, assignmentName: "Lists", submitterName: "Cy" },
  { id: 4, assignmentId: 9, assignmentName: "Lists", submitterName: "Dee" },
];

test("the Created by search counts submissions on Incoming and lessons on Lessons", async () => {
  const elements = await loadDashboard({ isTeacher: true, assignments: creatorLessons, submissions: creatorSubmissions });
  const input = elements.get("creator-filter-creator");
  const list = elements.get("creator-filter-creator-list");
  input.listeners.focus();
  assert.equal(list.hidden, false);
  assert.match(list.innerHTML, /tristan[\s\S]*3 submissions[\s\S]*psai[\s\S]*1 submission</);

  input.value = "psa";
  input.listeners.input();
  assert.doesNotMatch(list.innerHTML, /tristan/);
  input.listeners.keydown({ key: "Enter", preventDefault() {}, stopPropagation() {} });
  assert.equal(list.hidden, true);
  assert.doesNotMatch(elements.get("creator-submissions-container").innerHTML, /Ben/);
  assert.match(elements.get("creator-submissions-container").innerHTML, /Ana/);

  openTab(elements, "lessons");
  input.value = "";
  input.listeners.input();
  assert.match(list.innerHTML, /psai[\s\S]*2 lessons[\s\S]*tristan[\s\S]*1 lesson</);
  assert.match(elements.get("created-assignments-container").innerHTML, /Lists/, "emptying the box clears the filter");
});

test("Analytics hides the filter bar, covers every lesson and its rows open the other tabs", async () => {
  const elements = await loadDashboard({
    isTeacher: true, assignments: creatorLessons, submissions: creatorSubmissions,
    manifest: creatorLessons.map((lesson) => ({ contentUrl: lesson.contentUrl, topics: [lesson.contentUrl.split("/")[1]] })),
    topics: { primaryTopics: ["Java", "Python"] },
  });
  const filters = elements.get("creator-filters");
  clickData(filters, "data-status", { status: "graded" });
  assert.equal(elements.get("creator-tab-count-incoming").textContent, "(0)");

  openTab(elements, "analytics");
  const analytics = elements.get("creator-analytics-container");
  assert.equal(filters.hidden, true);
  assert.match(analytics.innerHTML, /ocs__stat-value">4</, "the status filter does not reach Analytics");
  assert.equal(elements.get("creator-tab-count-incoming").textContent, "(0)", "other tabs keep their own counts");

  clickData(analytics, "data-analytics-topic", { analyticsTopic: "python" });
  assert.equal(filters.hidden, false);
  assert.equal(elements.get("creator-panel-lessons").hidden, false);
  assert.match(elements.get("created-assignments-container").innerHTML, /Lists/);
  assert.doesNotMatch(elements.get("created-assignments-container").innerHTML, /Variables/);

  openTab(elements, "analytics");
  clickData(analytics, "data-show-lesson", { showLesson: "9" });
  const incoming = elements.get("creator-submissions-container").innerHTML;
  assert.match(incoming, /Ben/, "starting from Analytics clears the earlier status filter");
  assert.doesNotMatch(incoming, /Ana/);
});
