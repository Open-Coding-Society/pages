// A student's grades as rows and totals, for the Grades landing page and View Grades.
// Run: node --test _projects/systems/grades/tests/grade_summary.test.mjs
import assert from "node:assert/strict";
import test from "node:test";

import {
  assignmentsById, byCourse, coursesInOrder, formatPercent, formatScore, gradeRows, mySubmissions, recentGrades, totals,
} from "../js/overview/grade-summary.js";
import { rowsInCourse } from "../js/overview/view-grades.js";

const ASSIGNMENTS = assignmentsById([
  { id: 1, name: "FRQ 1", points: "1.0" },
  { id: 2, name: "FRQ 2", points: 4 },
  { id: 3, name: "No points", points: null },
]);

const graded = (id, assignmentId, grade, extra = {}) => ({
  id, assignmentId, submitterId: 7, grade, assignmentName: `Lesson ${assignmentId}`,
  assignmentCourseCodes: ["CSA"], ...extra,
});

test("keeps the viewer's own newest submission per assignment", () => {
  const list = [
    graded(10, 1, 0.5),
    graded(12, 1, 0.9),
    graded(11, 1, 0.7),
    graded(13, 2, 3, { submitterId: 8 }),
    graded(14, 2, null),
  ];
  assert.deepEqual(mySubmissions(list, 7).map((submission) => submission.id).sort(), [12, 14]);
  assert.equal(mySubmissions(list, null).length, 2, "without a person id nothing is dropped");
});

test("points come from the assignment id, so a renamed assignment keeps its total", () => {
  const [row] = gradeRows([graded(1, 2, 3, { assignmentName: "FRQ 2 – new name" })], ASSIGNMENTS);
  assert.equal(row.title, "FRQ 2 – new name");
  assert.equal(row.points, 4);
  assert.equal(row.percent, 75);
});

test("rows carry the grade's source and Final from grading.js, and courses in course order", () => {
  const [row] = gradeRows([graded(1, 1, 0.8, {
    assignmentCourseCodes: ["csa", "CSSE", "xyz"],
    grading: { source: "MANUAL", closed: true, gradedAt: "2026-12-01T10:00:00" },
  })], ASSIGNMENTS);
  assert.equal(row.source, "Instructor grade");
  assert.equal(row.final, true);
  assert.deepEqual(row.courses, ["csse", "csa", "xyz"]);
  assert.equal(row.gradedAt, "2026-12-01T10:00:00");
});

test("totals add points earned over points possible; ungraded rows wait and rows without points are left out", () => {
  const rows = gradeRows([
    graded(1, 1, 0.8),
    graded(2, 2, 3),
    graded(3, 3, 5),
    graded(4, 1, null),
  ], ASSIGNMENTS);
  const sum = totals(rows);
  assert.equal(sum.earned, 3.8);
  assert.equal(sum.possible, 5);
  assert.equal(Math.round(sum.percent), 76);
  assert.equal(sum.graded, 3);
  assert.equal(sum.awaitingGrade, 1);
  assert.equal(totals([]).percent, null);
});

test("by course lists each course with graded work, in course order", () => {
  const rows = gradeRows([
    graded(1, 1, 1, { assignmentCourseCodes: ["CSA"] }),
    graded(2, 2, 2, { assignmentCourseCodes: ["CSA", "CSP"] }),
    graded(3, 1, null, { assignmentCourseCodes: ["CSSE"] }),
  ], ASSIGNMENTS);
  assert.deepEqual(byCourse(rows).map((course) => [course.course, Math.round(course.percent)]), [["csp", 50], ["csa", 60]]);
  assert.equal(rowsInCourse(rows, "csp").length, 1);
  assert.equal(rowsInCourse(rows, "all").length, 3);
});

test("recent grades are the newest graded rows", () => {
  const rows = gradeRows([
    graded(1, 1, 1, { grading: { gradedAt: "2026-12-01T00:00:00" } }),
    graded(2, 1, 1, { grading: { gradedAt: "2026-12-05T00:00:00" } }),
    graded(3, 1, null),
    graded(4, 1, 1),
  ], ASSIGNMENTS);
  assert.deepEqual(recentGrades(rows, 2).map((row) => row.submission.id), [2, 1]);
});

test("formats scores and percents, with a dash when there is nothing to show", () => {
  assert.equal(formatScore(0.876, 1), "0.88/1");
  assert.equal(formatScore(null, 1), "—");
  assert.equal(formatPercent(87.6), "88%");
  assert.equal(formatPercent(null), "—");
  assert.deepEqual(coursesInOrder(["CSH", "csa"]), ["csa", "csh"]);
});
