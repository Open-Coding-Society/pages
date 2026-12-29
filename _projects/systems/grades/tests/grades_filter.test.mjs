// Search, status filter and CSV download on /student/view-grades (js/view-grades/grades-filter.js).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { bindGradesFilter, csvCell, gradesCsv, matchesGrade } from "../js/view-grades/grades-filter.js";

const loops = ["Loops", "3/4", "Good use of for", "Graded"];
const arrays = ["Arrays", "—", "No feedback yet", "Pending Review"];

const rowOf = (cells) => ({ cells: cells.map((textContent) => ({ textContent: ` ${textContent}\n` })), hidden: false });

function controlsStub() {
  const parts = {};
  for (const name of ["search", "status", "download", "count"]) {
    parts[name] = { value: "", listeners: {}, addEventListener(type, listener) { this.listeners[type] = listener; } };
  }
  return { hidden: true, parts, querySelector: (selector) => parts[selector.match(/data-grades-(\w+)/)[1]] };
}

test("search reads the assignment and the feedback, and joins the status filter", () => {
  assert.equal(matchesGrade(loops, { query: " LOOP " }), true);
  assert.equal(matchesGrade(loops, { query: "use of" }), true);
  assert.equal(matchesGrade(loops, { query: "3/4" }), false);
  assert.equal(matchesGrade(loops, { query: "loop", status: "Late" }), false);
  assert.equal(matchesGrade(arrays, { status: "Pending Review" }), true);
});

test("the CSV quotes every cell and can't run feedback as a formula", () => {
  assert.equal(gradesCsv([["Loops", "3/4", 'Say "why",\nplease', "Graded"]]),
    '"Assignment","Grade","Feedback","Status"\r\n"Loops","3/4","Say ""why"",\nplease","Graded"\r\n');
  for (const start of ["=", "+", "-", "@", "\t", "\r", "\n", "\uff1d", "\uff0b", "\uff0d", "\uff20", "  =", "\u00a0@"]) {
    assert.equal(csvCell(`${start}1`), `"'${start}1"`);
  }
  assert.equal(csvCell("x;=1+1"), '"x;=1+1"');
  assert.equal(csvCell("—"), '"—"');
});

test("the controls appear, hide the other rows and count the shown ones", () => {
  const controls = controlsStub();
  const rows = [rowOf(loops), rowOf(arrays)];
  bindGradesFilter(controls, rows);
  const { search, status, download, count } = controls.parts;
  assert.equal(controls.hidden, false);
  assert.equal(count.textContent, "2 of 2 submissions");

  status.value = "Graded";
  status.listeners.change();
  assert.deepEqual(rows.map((row) => row.hidden), [false, true]);
  assert.equal(count.textContent, "1 of 2 submissions");

  search.value = "arrays";
  search.listeners.input();
  assert.deepEqual(rows.map((row) => row.hidden), [true, true]);
  assert.equal(download.disabled, true);

  status.value = "";
  status.listeners.change();
  assert.deepEqual(rows.map((row) => row.hidden), [true, false]);
  assert.equal(download.disabled, false);
});

test("the page's status choices are the labels its badges show", () => {
  const page = readFileSync(new URL("../pages/view-grades.md", import.meta.url), "utf8");
  const select = page.match(/<select[^>]*data-grades-status[\s\S]*?<\/select>/)[0];
  const choices = [...select.matchAll(/<option>([^<]+)</g)].map((match) => match[1]).sort();
  const badges = [...page.matchAll(/class="status-badge [\w-]+">([^<]+)</g)].map((match) => match[1]).sort();
  assert.deepEqual(choices, badges);
  assert.match(page, /bindGradesFilter\(document\.getElementById\('gradesControls'\), \[\.\.\.tableBody\.rows\]\)/);
});
