// Teacher Dashboard numbers: per-lesson counts and the Analytics tab. Pure, apart from the
// HTML string the renderer returns.
import { gradeSource } from "./dashboard-filters.js";

const NEEDS_ATTENTION_LIMIT = 5;

function emptyCounts() {
  return { submissions: 0, pending: 0, late: 0, graded: 0 };
}

function count(counts, status) {
  counts.submissions += 1;
  if (status in counts) counts[status] += 1;
}

/** Map of lesson id → { submissions, pending, late, graded }. */
export function lessonCounts(submissions, getFilterStatus) {
  const counts = new Map();
  for (const submission of submissions) {
    const id = String(submission.assignmentId);
    if (!counts.has(id)) counts.set(id, emptyCounts());
    count(counts.get(id), getFilterStatus(submission));
  }
  return counts;
}

export const countsFor = (counts, lesson) => counts.get(String(lesson.id)) || emptyCounts();

/** Graded share of a lesson's submissions as a whole percent, or null with none. */
export function gradedPercent({ submissions, graded }) {
  return submissions ? Math.round((graded / submissions) * 100) : null;
}

/**
 * Totals for the Analytics tab.
 * @param {object[]} lessons the filtered lessons
 * @param {object[]} submissions their filtered submissions
 * @param {{ getFilterStatus: Function, pointsFor: (submission) => number|null }} helpers
 */
export function dashboardStats(lessons, submissions, { getFilterStatus, pointsFor }) {
  const totals = emptyCounts();
  const percents = [];
  let overrides = 0;
  let aiGraded = 0;
  for (const submission of submissions) {
    count(totals, getFilterStatus(submission));
    const points = pointsFor(submission);
    if (submission.grade != null && points > 0) percents.push((Number(submission.grade) / points) * 100);
    const source = gradeSource(submission);
    if (source === "MANUAL") overrides += 1;
    else if (source === "AI" && submission.grade != null) aiGraded += 1;
  }

  const perLesson = lessonCounts(submissions, getFilterStatus);
  const byTopic = new Map();
  const byCreator = new Map();
  for (const lesson of lessons) {
    const lessonTotals = countsFor(perLesson, lesson);
    const groups = [[byTopic, lesson.primaryTopic || "other"],
      ...(lesson.creatorUids || []).map((uid) => [byCreator, uid])];
    for (const [map, key] of groups) {
      if (!map.has(key)) map.set(key, { key, lessons: 0, ...emptyCounts() });
      const row = map.get(key);
      row.lessons += 1;
      Object.keys(emptyCounts()).forEach((field) => { row[field] += lessonTotals[field]; });
    }
  }
  const bySize = (left, right) => right.submissions - left.submissions || right.lessons - left.lessons
    || String(left.key).localeCompare(String(right.key));

  return {
    lessons: lessons.length,
    ...totals,
    averagePercent: percents.length ? Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length) : null,
    overrides,
    aiGraded,
    byTopic: [...byTopic.values()].sort(bySize),
    byCreator: [...byCreator.values()].sort(bySize),
    needsAttention: lessons.map((lesson) => ({ lesson, ...countsFor(perLesson, lesson) }))
      .filter((row) => row.pending > 0)
      .sort((left, right) => right.pending - left.pending || String(left.lesson.name).localeCompare(String(right.lesson.name)))
      .slice(0, NEEDS_ATTENTION_LIMIT),
  };
}

function statTile(value, label) {
  return `<div class="ocs__stat"><span class="ocs__stat-value">${value}</span><span class="ocs__stat-label">${label}</span></div>`;
}

function breakdownTable(caption, firstColumn, rows, firstCell) {
  if (!rows.length) return "";
  return `
    <section class="ocs__stack">
      <h3 class="ocs__section-title">${caption}</h3>
      <div class="ocs__table-wrap"><table class="ocs__table ocs__table--list">
        <thead><tr><th>${firstColumn}</th><th>Lessons</th><th>Submissions</th><th>Pending</th><th>Graded</th></tr></thead>
        <tbody>${rows.map((row) => `<tr><td>${firstCell(row)}</td><td>${row.lessons}</td><td>${row.submissions}</td>`
          + `<td>${row.pending}</td><td>${row.graded}</td></tr>`).join("")}</tbody>
      </table></div>
    </section>`;
}

/**
 * The Analytics tab. Creator names are buttons that filter the dashboard to that person's lessons.
 * @param {ReturnType<typeof dashboardStats>} stats
 * @param {{ escapeHtml: Function, topicLabel: (key: string) => string }} helpers
 */
export function renderAnalytics(stats, { escapeHtml, topicLabel }) {
  const text = (value) => escapeHtml(String(value ?? ""));
  const tiles = [
    statTile(stats.lessons, "Lessons"),
    statTile(stats.submissions, "Submissions"),
    statTile(stats.pending, "Pending"),
    statTile(stats.late, "Late"),
    statTile(stats.graded, "Graded"),
    statTile(stats.averagePercent == null ? "—" : `${stats.averagePercent}%`, "Average grade"),
    statTile(stats.overrides, "Instructor grades"),
    statTile(stats.aiGraded, "AI grades"),
  ].join("");
  const attention = stats.needsAttention.length ? `
    <section class="ocs__stack">
      <h3 class="ocs__section-title">Needs grading</h3>
      <ul class="ocs__tree">${stats.needsAttention.map((row) => `
        <li class="ocs__tree-item"><button type="button" class="ocs__btn small" data-show-lesson="${text(row.lesson.id)}">`
          + `${text(row.lesson.name || "Untitled assignment")} · ${row.pending} pending</button></li>`).join("")}
      </ul>
    </section>` : "";

  return `
    <div class="ocs__stats">${tiles}</div>
    ${attention}
    ${breakdownTable("By topic", "Topic", stats.byTopic, (row) => text(topicLabel(row.key)))}
    ${breakdownTable("By creator", "Created by", stats.byCreator,
      (row) => `<button type="button" class="ocs__btn small" data-creator="${text(row.key)}">${text(row.key)}</button>`)}`;
}
