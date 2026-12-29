// The Incoming tab's "Download CSV": every submission the filters show, not only the open page.
import { gradeSourceLabel, isFinal } from "./grading.js";

const HEADINGS = ["Student", "User ID", "Student courses", "Lesson", "Status", "Grade", "Points",
  "Grade source", "Final", "Quality", "Submitted"];

// The start of a formula, even after spaces; \uff1d and the rest are the full-width = + - @.
const FORMULA = /^[\t\r\n]|^\s*[=+\-@\uff1d\uff0b\uff0d\uff20]/;

/**
 * One CSV cell. Names are typed by users, so text a spreadsheet would run as a formula gets a leading '.
 * Every cell is quoted: a spreadsheet whose separator is ; would split an unquoted "x;=1+1".
 */
export function csvCell(value) {
  let text = String(value ?? "");
  if (typeof value !== "number" && FORMULA.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * @param {object[]} submissions the filtered submissions, in the order shown
 * @param {{ getFilterStatus: (submission) => string, pointsFor: (submission) => number|null }} helpers
 */
export function submissionsCsv(submissions, { getFilterStatus, pointsFor }) {
  const rows = submissions.map((submission) => [
    submission.submitterName || "Unknown",
    submission.submitterUid,
    (submission.submitterCourseCodes || []).join(" "),
    submission.assignmentName,
    getFilterStatus(submission),
    submission.grade,
    pointsFor(submission),
    gradeSourceLabel(submission),
    isFinal(submission) ? "yes" : "no",
    submission.qualityScore,
    submission.submittedAt,
  ]);
  return [HEADINGS, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Saves the text as a file. The byte order mark makes Excel read accented names correctly. */
export function downloadCsv(csv, fileName) {
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
