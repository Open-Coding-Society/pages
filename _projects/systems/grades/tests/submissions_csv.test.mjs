// The Teacher Dashboard's Download CSV button (submissions-csv.js).
import assert from "node:assert/strict";
import test from "node:test";

import { csvCell, submissionsCsv } from "../js/submissions/submissions-csv.js";
import { loadDashboard } from "./creator_dashboard.test.mjs";

const helpers = { getFilterStatus: (submission) => (submission.grade != null ? "graded" : "pending"), pointsFor: () => 4 };

test("a name can't run as a formula, and numbers stay as they are", () => {
  for (const start of ["=", "+", "-", "@", "\t", "\r", "\n", "\uff1d", "\uff0b", "\uff0d", "\uff20", "  =", "\u00a0@"]) {
    assert.equal(csvCell(`${start}1`), `"'${start}1"`);
  }
  assert.equal(csvCell(-1), '"-1"');
  assert.equal(csvCell(0), '"0"');
  assert.equal(csvCell(" Ana"), '" Ana"');
  assert.equal(csvCell(null), '""');
});

test("every cell is quoted, so no separator, quote or line break can split one", () => {
  assert.equal(csvCell("x;=1+1"), '"x;=1+1"');
  assert.equal(csvCell('Ana "A", B'), '"Ana ""A"", B"');
  assert.equal(csvCell("two\nlines"), '"two\nlines"');
});

test("a graded and an ungraded submission", () => {
  const csv = submissionsCsv([
    { submitterName: "Ana", submitterUid: "ana", submitterCourseCodes: ["CSA", "CSP"], assignmentName: "Loops", grade: 0,
      grading: { source: "MANUAL", closed: true }, qualityScore: 3, submittedAt: "2026-12-01T10:00:00Z" },
    { submitterUid: "ben", assignmentName: "Loops" },
  ], helpers);
  assert.deepEqual(csv.replaceAll('"', "").split("\r\n"), [
    "Student,User ID,Student courses,Lesson,Status,Grade,Points,Grade source,Final,Quality,Submitted",
    "Ana,ana,CSA CSP,Loops,graded,0,4,Instructor grade,yes,3,2026-12-01T10:00:00Z",
    "Unknown,ben,,Loops,pending,,4,,no,,",
    "",
  ]);
});

test("the button saves every filtered submission, not only the open page", async () => {
  const submissions = Array.from({ length: 30 }, (_, index) => (
    { id: index, assignmentId: 7, assignmentName: "Loops", submitterName: `Student ${index}`, grade: index < 28 ? 1 : null }));
  const elements = await loadDashboard({ isTeacher: true, assignments: [{ id: 7, name: "Loops", points: 4 }], submissions });
  const saved = [];
  const link = { click() { saved.push(this.download); }, remove() {} };
  document.createElement = () => link;
  document.body = { appendChild() {} };
  const { createObjectURL, revokeObjectURL } = URL;
  let blob;
  URL.createObjectURL = (value) => { blob = value; return "blob:csv"; };
  URL.revokeObjectURL = () => {};
  try {
    const press = async () => {
      elements.get("creator-export-csv").listeners.click();
      return (await blob.text()).trim().split("\r\n").length - 1;
    };
    assert.equal(await press(), 30);
    elements.get("creator-filters").listeners.click({
      target: { closest: (selector) => (selector === "[data-status]" ? { dataset: { status: "graded" } } : null) },
    });
    assert.equal(await press(), 28);
    assert.deepEqual(saved, ["submissions.csv", "submissions.csv"]);
  } finally {
    Object.assign(URL, { createObjectURL, revokeObjectURL });
  }
});

test("with nothing to save the button is off", async () => {
  const elements = await loadDashboard({ isTeacher: true, assignments: [] });
  assert.equal(elements.get("creator-export-csv").disabled, true);
});
