// The Grades landing page overview and View Grades, end to end on the Messages fake DOM
// with Spring, Flask and the assignment manifest answered by a fake fetch.
// Run: node --test _projects/systems/grades/tests/overview_pages.test.mjs
import assert from "node:assert/strict";
import test from "node:test";

import { installFakeDom } from "../../messages/tests/fake-dom.mjs";
import { startGradesLanding } from "../js/overview/grades-landing.js";
import { startViewGrades } from "../js/overview/view-grades.js";

// The keys the modules read, as in data/grades_overview.yml (test_grades_hub.rb checks that file).
const SETTINGS = {
  days_ahead: 14,
  soon_days: 7,
  recent_count: 5,
  text: {
    signed_out: "Sign in to see your deadlines and grades.", sign_in: "Sign in", error: "Could not load your grades:",
    stats: { overall: "Overall", graded: "Graded", awaiting: "Awaiting a grade", due_soon: "Due in {days} days" },
    upcoming: {
      empty: "Nothing due in the next {days} days.", error: "Could not load upcoming work:",
      groups: { this_week: "This week", next_week: "Next week", later: "Later" },
      today: "Today", tomorrow: "Tomorrow", week: "Week", set_by_teacher: "Date set by teacher",
      submitted: "Submitted", not_submitted: "Not submitted yet",
    },
    recent: { empty: "No graded work yet." },
    courses: { empty: "Course totals appear once work is graded.", graded: "graded" },
    gradebook: {
      all_courses: "All", awaiting: "Awaiting a grade", no_feedback: "No feedback yet", history: "History",
      request_review: "Request review", total: "Total", empty: "No submissions yet.", empty_course: "None here.",
    },
  },
};

const WEEKS = {
  13: { friday: "2026-12-04" },
  14: { friday: "2026-12-11" },
  15: { friday: "2026-12-18" },
};
const MANIFEST = [
  { contentUrl: "/csa/a/", title: "FRQ A", courseCodes: ["CSA"], weeks: { csa: 14 } },
  { contentUrl: "/csa/b/", title: "FRQ B", courseCodes: ["CSA"], weeks: { csa: 15 } },
  { contentUrl: "/csa/old/", title: "Old lesson", courseCodes: ["CSA"], weeks: { csa: 13 } },
  { contentUrl: "/csp/c/", title: "CSP lesson", courseCodes: ["CSP"], weeks: { csp: 14 } },
];
const ASSIGNMENTS = [
  { id: 1, name: "FRQ A", contentUrl: "/pages/csa/a/", points: 1 },
  { id: 2, name: "FRQ B", contentUrl: "/pages/csa/b/", points: 1 },
  { id: 3, name: "CSP lesson", contentUrl: "/pages/csp/c/", points: 2 },
];
const SUBMISSIONS = [
  { id: 21, assignmentId: 1, submitterId: 7, assignmentName: "FRQ A", assignmentContentUrl: "/pages/csa/a/",
    assignmentCourseCodes: ["CSA"], grade: 0.9, feedback: "Nice <b>work</b>", grading: { source: "AI", gradedAt: "2026-12-08T10:00:00" } },
  { id: 22, assignmentId: 3, submitterId: 7, assignmentName: "CSP lesson", assignmentContentUrl: "/pages/csp/c/",
    assignmentCourseCodes: ["CSP"], grade: 1, grading: { source: "MANUAL", closed: true, gradedAt: "2026-12-01T10:00:00" } },
  { id: 23, assignmentId: 2, submitterId: 8, assignmentName: "FRQ B", assignmentCourseCodes: ["CSA"], grade: 0.1 },
];

const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function answer(overrides = {}) {
  const routes = {
    "/api/assignment-submission-view/user-info": json(200, { username: "student", isAdmin: false }),
    "/api/person/uid/student": json(200, { id: 7 }),
    "/api/assignment-submission-view/list": json(200, SUBMISSIONS),
    "/api/assignments/debug": json(200, ASSIGNMENTS),
    "/api/user/class": json(200, { class: ["CSA"] }),
    "manifest.json": json(200, MANIFEST),
    ...overrides,
  };
  globalThis.fetch = async (url) => {
    const route = Object.keys(routes).find((path) => String(url).includes(path));
    if (!route) throw new Error(`unexpected fetch ${url}`);
    return routes[route];
  };
}

function hooked(document, tag, hooks) {
  const root = document.createElement(tag);
  for (const name of hooks) {
    const node = document.createElement(name === "table" ? "table" : "div");
    node.setAttribute("data-hook", name);
    if (name === "body") node.hidden = true;
    if (name === "table") node.append(document.createElement("tbody"), document.createElement("tfoot"));
    root.append(node);
  }
  return root;
}

const hook = (root, name) => root.querySelector(`[data-hook="${name}"]`);
const texts = (nodes) => nodes.map((node) => node.textContent);
const startOptions = { javaURI: "https://spring", pythonURI: "https://flask", fetchOptions: {}, baseurl: "/pages" };

test("the landing page shows stats, upcoming work in the student's courses, recent grades and course totals", async () => {
  const { document } = installFakeDom();
  answer();
  const root = hooked(document, "section", ["status", "body", "stats", "upcoming", "recent", "courses"]);
  await startGradesLanding(root, {
    ...startOptions, manifestUrl: "/pages/assets/data/manifest.json", settings: SETTINGS, schoolWeeks: WEEKS, today: "2026-12-10",
  });

  assert.equal(hook(root, "status").hidden, true);
  assert.equal(hook(root, "body").hidden, false);
  assert.deepEqual(texts(root.querySelectorAll(".ocs__stat-value")), ["63%", "2", "0", "1"]);
  assert.equal(root.querySelectorAll(".ocs__stat-label")[3].textContent, "Due in 7 days");

  const upcoming = hook(root, "upcoming");
  assert.deepEqual(texts(upcoming.querySelectorAll(".ocs__section-title")), ["This week", "Next week"]);
  assert.deepEqual(texts(upcoming.querySelectorAll(".ocs__nav-card-title")), ["FRQ A", "FRQ B"], "no past or other-course work");
  const [first, second] = upcoming.querySelectorAll(".ocs__nav-card");
  assert.equal(first.getAttribute("href"), "/pages/csa/a/");
  assert.equal(first.querySelector(".ocs__nav-card-kicker").textContent, "Tomorrow · Week 14");
  assert.ok(first.textContent.includes("Submitted"));
  assert.ok(second.textContent.includes("Not submitted yet"), "another student's submission does not count");

  const recent = hook(root, "recent").querySelectorAll(".ocs__bar-row");
  assert.deepEqual(texts(recent.map((row) => row.querySelector(".ocs__bar-name"))), ["FRQ A", "CSP lesson"]);
  assert.equal(recent[0].getAttribute("href"), "/pages/csa/a/");
  assert.ok(recent[1].textContent.includes("Final"));

  assert.deepEqual(texts(hook(root, "courses").querySelectorAll(".ocs__bar-name")), ["CSP", "CSA"]);
});

test("signed out, the landing page offers a sign-in link and keeps the panels hidden", async () => {
  const { document } = installFakeDom();
  answer({ "/api/assignment-submission-view/user-info": json(401, {}) });
  const root = hooked(document, "section", ["status", "body", "stats", "upcoming", "recent", "courses"]);
  await startGradesLanding(root, { ...startOptions, manifestUrl: "manifest.json", settings: SETTINGS, schoolWeeks: WEEKS });
  assert.equal(hook(root, "body").hidden, true);
  assert.equal(hook(root, "status").querySelector("a").getAttribute("href"), "/pages/login");
});

test("without the assignment list only Coming up and the Due soon tile are affected", async () => {
  const { document } = installFakeDom();
  answer({ "manifest.json": json(404, {}), "/api/user/class": json(500, {}) });
  const warn = console.warn;
  const error = console.error;
  console.warn = () => {};
  console.error = () => {};
  try {
    const root = hooked(document, "section", ["status", "body", "stats", "upcoming", "recent", "courses"]);
    await startGradesLanding(root, { ...startOptions, manifestUrl: "manifest.json", settings: SETTINGS, schoolWeeks: WEEKS });
    assert.equal(root.querySelectorAll(".ocs__stat").length, 3);
    assert.ok(hook(root, "upcoming").textContent.startsWith("Could not load upcoming work: Assignment list: HTTP 404"));
    assert.equal(hook(root, "recent").querySelectorAll(".ocs__bar-row").length, 2);
  } finally {
    console.warn = warn;
    console.error = error;
  }
});

test("View Grades lists the student's grades with a Total, and the course filter narrows both", async () => {
  const { document } = installFakeDom();
  answer();
  const root = hooked(document, "section", ["status", "body", "stats", "filter", "table"]);
  await startViewGrades(root, { ...startOptions, settings: SETTINGS });

  const table = hook(root, "table");
  const rows = () => table.querySelector("tbody").querySelectorAll("tr");
  assert.equal(rows().length, 2, "another student's submission is left out");
  assert.ok(rows()[1].textContent.includes("0.9/1"));
  assert.ok(rows()[1].textContent.includes("Nice <b>work</b>"), "feedback stays text");
  assert.ok(rows()[0].textContent.includes("Request review"), "a final grade can be petitioned");
  assert.ok(!rows()[1].textContent.includes("Request review"), "an open AI grade cannot");
  assert.ok(table.querySelector("tfoot").textContent.includes("1.9/3"));

  const buttons = hook(root, "filter").querySelectorAll("button");
  assert.deepEqual(texts(buttons), ["All", "CSP", "CSA"]);
  buttons[2].click();
  assert.equal(rows().length, 1);
  assert.ok(table.querySelector("tfoot").textContent.includes("0.9/1"));
  assert.equal(hook(root, "filter").querySelectorAll("button")[2].getAttribute("aria-pressed"), "true");
  assert.deepEqual(texts(root.querySelectorAll(".ocs__stat-value")), ["90%", "1", "0"]);
});
