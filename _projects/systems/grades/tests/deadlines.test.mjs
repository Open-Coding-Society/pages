// Upcoming deadlines on the Grades landing page: which date counts and what is listed.
// Run: node --test _projects/systems/grades/tests/deadlines.test.mjs
import assert from "node:assert/strict";
import test from "node:test";

import {
  addDays, buildDeadlines, dueDateFor, dueLabel, groupUpcoming, normalizeContentUrl, parseDueDate,
  studentCoursesOf, todayIso, upcoming, weekFriday,
} from "../js/overview/deadlines.js";

const WEEKS = {
  14: { monday: "2026-12-07", friday: "2026-12-11" },
  15: { monday: "2026-12-14", friday: "2026-12-18" },
  16: { monday: "2026-12-21", friday: "2026-12-25", skip_week: true },
  17: { monday: "2027-01-04", friday: "2027-01-08" },
};

test("reads Spring's MM/DD/YYYY and ISO dates, and rejects anything else", () => {
  assert.equal(parseDueDate("12/9/2026"), "2026-12-09");
  assert.equal(parseDueDate(" 01/08/2027 "), "2027-01-08");
  assert.equal(parseDueDate("2026-12-11"), "2026-12-11");
  assert.equal(parseDueDate("2026-12-11T23:59:00"), "2026-12-11");
  for (const bad of [null, "", "soon", "02/30/2026", "13/01/2026", "12-11-2026"]) assert.equal(parseDueDate(bad), null, bad);
});

test("a week's Friday, except for weeks off or missing", () => {
  assert.equal(weekFriday(WEEKS, 14), "2026-12-11");
  assert.equal(weekFriday(WEEKS, "15"), "2026-12-18");
  assert.equal(weekFriday(WEEKS, 16), null);
  assert.equal(weekFriday(WEEKS, 99), null);
  assert.equal(weekFriday(undefined, 14), null);
  assert.equal(weekFriday({ 3: { friday: "2026-09-04", skipWeek: true } }, 3), null, "the calendar card's spelling too");
});

test("lesson addresses compare by path, with or without origin, baseurl or trailing slash", () => {
  assert.equal(normalizeContentUrl("/csa/frq/arrays/"), "/csa/frq/arrays");
  assert.equal(normalizeContentUrl("https://pages.opencodingsociety.com/csa/frq/arrays?x=1#y"), "/csa/frq/arrays");
  assert.equal(normalizeContentUrl("/pages/csa/frq/arrays", "/pages"), "/csa/frq/arrays");
  assert.equal(normalizeContentUrl("/pagesx/csa", "/pages"), "/pagesx/csa");
  assert.equal(normalizeContentUrl(""), "");
  assert.equal(normalizeContentUrl("/"), "/");
});

test("only the courses the student takes count; unknown enrollment means every course", () => {
  const entry = { courseCodes: ["CSA", "CSP"] };
  assert.deepEqual(studentCoursesOf(entry, ["csa"]), ["csa"]);
  assert.deepEqual(studentCoursesOf(entry, ["CSSE"]), []);
  assert.deepEqual(studentCoursesOf(entry, null), ["csa", "csp"]);
});

test("a date the teacher set beats the course week's Friday", () => {
  const entry = { weeks: { csa: 14 } };
  assert.deepEqual(dueDateFor(entry, { dueDate: "12/15/2026" }, ["csa"], WEEKS),
    { date: "2026-12-15", source: "set", week: null, course: null });
  assert.deepEqual(dueDateFor(entry, { dueDate: "not a date" }, ["csa"], WEEKS),
    { date: "2026-12-11", source: "week", week: 14, course: "csa" });
});

test("with two of the student's courses, the earlier Friday wins; weeks off and other courses are skipped", () => {
  const entry = { weeks: { csa: 15, csp: 14, csse: 16 } };
  assert.equal(dueDateFor(entry, null, ["csa", "csp"], WEEKS).date, "2026-12-11");
  assert.equal(dueDateFor(entry, null, ["csa"], WEEKS).date, "2026-12-18");
  assert.equal(dueDateFor(entry, null, ["csse"], WEEKS), null);
  assert.equal(dueDateFor({ weeks: { csa: "week 3" } }, null, ["csa"], WEEKS), null);
  assert.equal(dueDateFor({}, null, ["csa"], WEEKS), null);
});

const MANIFEST = [
  { contentUrl: "/csa/frq/1", title: "FRQ 1", courseCodes: ["CSA"], weeks: { csa: 14 } },
  { contentUrl: "/csa/frq/2", title: "FRQ 2", courseCodes: ["CSA"], weeks: { csa: 15 } },
  { contentUrl: "/csp/big-idea", title: "Big Idea", courseCodes: ["CSP"], weeks: { csp: 14 } },
  { contentUrl: "/csa/no-week", title: "No week", courseCodes: ["CSA"], weeks: {} },
  { contentUrl: "/csa/set", title: "Set date", courseCodes: ["CSA"], weeks: {} },
];
const ASSIGNMENTS = [
  { id: 1, name: "FRQ 1 (renamed)", contentUrl: "https://pages.example/pages/csa/frq/1/" },
  { id: 5, name: "Set date", contentUrl: "/pages/csa/set", dueDate: "12/10/2026" },
];

test("builds the student's deadlines with submitted status matched by assignment id or lesson address", () => {
  const items = buildDeadlines({
    manifest: MANIFEST,
    assignments: ASSIGNMENTS,
    submissions: [{ assignmentId: 1 }, { assignmentId: 99, assignmentContentUrl: "/pages/csa/frq/2" }],
    courses: ["csa"],
    schoolWeeks: WEEKS,
    baseurl: "/pages",
  });
  assert.deepEqual(items.map((item) => [item.title, item.due.date, item.due.source, item.submitted]), [
    ["FRQ 1", "2026-12-11", "week", true],
    ["FRQ 2", "2026-12-18", "week", true],
    ["Set date", "2026-12-10", "set", false],
  ]);
  assert.deepEqual(items[0].courses, ["csa"]);
});

test("lists upcoming work only: past deadlines are dropped and both window ends count", () => {
  const items = [
    { title: "B", due: { date: "2026-12-11" } },
    { title: "Past", due: { date: "2026-12-09" } },
    { title: "A", due: { date: "2026-12-11" } },
    { title: "Today", due: { date: "2026-12-10" } },
    { title: "Edge", due: { date: "2026-12-24" } },
    { title: "Too far", due: { date: "2026-12-25" } },
  ];
  assert.deepEqual(upcoming(items, "2026-12-10", 14).map((item) => item.title), ["Today", "A", "B", "Edge"]);
});

test("groups into this week (through Sunday), next week and later, leaving out empty groups", () => {
  const today = "2026-12-10"; // a Thursday
  const items = ["2026-12-11", "2026-12-13", "2026-12-14", "2026-12-20", "2026-12-21"]
    .map((date) => ({ title: date, due: { date } }));
  assert.deepEqual(groupUpcoming(items, today).map((group) => [group.key, group.items.map((item) => item.title)]), [
    ["this_week", ["2026-12-11", "2026-12-13"]],
    ["next_week", ["2026-12-14", "2026-12-20"]],
    ["later", ["2026-12-21"]],
  ]);
  assert.deepEqual(groupUpcoming(items.slice(4), today).map((group) => group.key), ["later"]);
  // On a Sunday, "this week" is just today.
  assert.deepEqual(groupUpcoming([{ title: "x", due: { date: "2026-12-14" } }], "2026-12-13").map((group) => group.key), ["next_week"]);
});

test("labels today, tomorrow and later days", () => {
  assert.equal(dueLabel("2026-12-10", "2026-12-10"), "Today");
  assert.equal(dueLabel("2026-12-11", "2026-12-10", { tomorrow: "Mañana" }), "Mañana");
  assert.equal(dueLabel("2026-12-18", "2026-12-10"), "Fri, Dec 18");
});

test("day arithmetic crosses months and years, and today is the local day", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(todayIso(new Date(2026, 11, 10, 23, 30)), "2026-12-10");
});
