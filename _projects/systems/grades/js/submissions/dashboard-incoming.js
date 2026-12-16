// The Incoming tab: one compact row per submission. Content, feedback, AI summary and every
// grading action live behind the row's View button (submission-detail.js).
import { gradePills } from "./grading.js";

export const PAGE_SIZE = 25;

/** The page of rows to show, with the page clamped to the rows there are. */
export function pageOf(rows, page, pageSize = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  return { rows: rows.slice((current - 1) * pageSize, current * pageSize), page: current, totalPages };
}

/** "3 / 4", "— / 4" before a grade, or the bare grade when the points are unknown. */
export function gradeText(submission, points) {
  const grade = submission.grade ?? "—";
  return points != null ? `${grade} / ${points}` : String(grade);
}

const SUBMITTED_FORMAT = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});

/**
 * When the latest version was submitted, as a <time> element, or "—" when Spring doesn't know
 * (submissions from before the grading history recorded submit times).
 */
export function submittedAtHtml(submission, escapeHtml) {
  const when = submission.submittedAt ? new Date(submission.submittedAt) : null;
  if (!when || Number.isNaN(when.getTime())) return "—";
  return `<time datetime="${escapeHtml(String(submission.submittedAt))}">${escapeHtml(SUBMITTED_FORMAT.format(when))}</time>`;
}

/**
 * @param {object[]} rows the submissions on this page
 * @param {{ escapeHtml: Function, lessonLink: (submission) => string, pointsFor: (submission) => number|null,
 *           getStatusBadge: Function }} helpers
 */
export function renderIncomingTable(rows, { escapeHtml, lessonLink, pointsFor, getStatusBadge }) {
  const text = (value) => escapeHtml(String(value ?? ""));
  if (!rows.length) return '<p class="ocs__description">No submissions match these filters.</p>';

  return `
    <table class="ocs__table ocs__table--list">
      <thead><tr><th>Student</th><th>Lesson</th><th>Status</th><th>Grade</th><th>Submitted</th><th aria-label="Actions"></th></tr></thead>
      <tbody>${rows.map((submission) => {
        const pills = gradePills(submission, escapeHtml);
        return `<tr>
          <td>${text(submission.submitterName || "Unknown")}<br><small>${text(submission.submitterUid)}</small></td>
          <td>${lessonLink(submission)}</td>
          <td>${getStatusBadge(submission)}</td>
          <td>${text(gradeText(submission, pointsFor(submission)))}${pills ? `<br>${pills}` : ""}</td>
          <td>${submittedAtHtml(submission, escapeHtml)}</td>
          <td><button type="button" class="ocs__btn small accent" data-view-submission="${text(submission.id)}"
            aria-label="View the submission from ${text(submission.submitterName || "this student")} for ${text(submission.assignmentName || "this lesson")}">View</button></td>
        </tr>`;
      }).join("")}</tbody>
    </table>`;
}

export function renderPagination({ page, totalPages }, total) {
  if (totalPages <= 1) return "";
  return `
    <button type="button" class="ocs__btn medium" data-page="previous" ${page === 1 ? "disabled" : ""}>Previous</button>
    <span>Page ${page} of ${totalPages} · ${total} results</span>
    <button type="button" class="ocs__btn medium" data-page="next" ${page === totalPages ? "disabled" : ""}>Next</button>`;
}
