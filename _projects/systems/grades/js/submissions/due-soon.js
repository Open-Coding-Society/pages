// "Due soon" above My Submissions: what the signed-in student's courses have due in the next two
// weeks, and what is overdue and not handed in (Spring's GET /api/assignments/upcoming).
import { assignmentPageUrl } from "./creator-dashboard.js";

const DAY_FORMAT = { weekday: "short", month: "short", day: "numeric" };
const DAY_MS = 24 * 60 * 60 * 1000;

/** "Today", "Tomorrow", "Fri, Jan 15 · in 5 days" or "Mon, Jan 4 · 1 day late". dueDate is YYYY-MM-DD. */
export function dueLabel(dueDate, now = new Date()) {
  const [year, month, day] = dueDate.split("-").map(Number);
  // UTC on both sides, so a clock change in between can't make a day 23 hours
  const days = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY_MS);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  const date = new Date(year, month - 1, day).toLocaleDateString(undefined, DAY_FORMAT);
  return days > 0 ? `${date} · in ${days} days` : `${date} · ${-days} day${days === -1 ? "" : "s"} late`;
}

function pill(assignment) {
  if (assignment.submitted) return '<span class="ocs__status-pill ocs__status-pill--good">Submitted</span>';
  return assignment.overdue
    ? '<span class="ocs__status-pill ocs__status-pill--bad">Overdue</span>'
    : '<span class="ocs__status-pill ocs__status-pill--warn">Not submitted</span>';
}

export function renderDueSoon(assignments, { escapeHtml, baseUrl = "", now }) {
  const left = assignments.filter((assignment) => !assignment.submitted).length;
  const rows = assignments.map((assignment) => {
    const name = escapeHtml(assignment.name);
    const url = assignmentPageUrl(baseUrl, assignment.contentUrl);
    return `<tr>
      <td>${url ? `<a href="${escapeHtml(url)}">${name}</a>` : name}</td>
      <td>${escapeHtml((assignment.courses || []).join(", "))}</td>
      <td>${escapeHtml(dueLabel(assignment.dueDate, now))}</td>
      <td>${pill(assignment)}</td>
    </tr>`;
  }).join("");
  return `
    <h2 class="ocs__section-title">Due soon</h2>
    <p class="ocs__text">${left ? `${left} to hand in` : "Everything due soon is handed in."}</p>
    <div class="ocs__table-wrap"><table class="ocs__table ocs__table--list">
      <thead><tr><th>Assignment</th><th>Course</th><th>Due</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

/**
 * Fills the section, or leaves it hidden: with nothing due, and when the list can't be read (an
 * older Spring has no such route), since My Submissions below works without it.
 */
export async function mountDueSoon({ root, javaURI, fetchOptions, escapeHtml, baseUrl }) {
  try {
    const response = await fetch(`${javaURI}/api/assignments/upcoming?days=14`, fetchOptions);
    const assignments = response.ok ? await response.json() : [];
    if (!Array.isArray(assignments) || !assignments.length) return;
    root.innerHTML = renderDueSoon(assignments, { escapeHtml, baseUrl });
    root.hidden = false;
  } catch (error) {
    console.warn("Due soon could not load:", error);
  }
}
