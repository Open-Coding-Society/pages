// Teacher Dashboard numbers: per-lesson counts and the Analytics tab. Pure, apart from the
// HTML strings the renderers return. Analytics always covers every lesson the viewer manages;
// its rows are shortcuts into the Incoming and Lessons tabs.
import { gradeSource } from "./dashboard-filters.js";

// Rows a list shows before "Show all"; longer lists also get their own search box.
export const RANK_LIMIT = 5;
// Grade bands for the distribution, highest first: [label, lowest percent in the band].
const GRADE_BANDS = [["90–100%", 90], ["80–89%", 80], ["70–79%", 70], ["60–69%", 60], ["Below 60%", -Infinity]];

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
 * @param {object[]} lessons the lessons to count
 * @param {object[]} submissions their submissions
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
  // Most work waiting first, then most submissions, so the rows to act on lead.
  const byWork = (left, right) => (right.pending + right.late) - (left.pending + left.late)
    || right.submissions - left.submissions || right.lessons - left.lessons
    || String(left.key).localeCompare(String(right.key));

  return {
    lessons: lessons.length,
    ...totals,
    gradedPercent: gradedPercent(totals),
    averagePercent: percents.length ? Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length) : null,
    overrides,
    aiGraded,
    gradeBands: GRADE_BANDS.map(([label, lowest], index) => ({
      label,
      count: percents.filter((percent) => percent >= lowest && (index === 0 || percent < GRADE_BANDS[index - 1][1])).length,
    })),
    byTopic: [...byTopic.values()].sort(byWork),
    byCreator: [...byCreator.values()].sort(byWork),
    needsAttention: lessons.map((lesson) => ({ key: lesson.name || "", lesson, ...countsFor(perLesson, lesson) }))
      .filter((row) => row.pending + row.late > 0)
      .sort(byWork),
  };
}

const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

function statTile(value, label) {
  return `<div class="ocs__stat"><b class="ocs__stat-value">${value}</b><b class="ocs__stat-label">${label}</b></div>`;
}

// One row: a name, a line of detail, the number that matters and a bar of the graded share.
function rankRow({ name, meta, value, graded, total, action }) {
  const bar = total > 0
    ? `<progress class="ocs__progress" max="${total}" value="${graded}" aria-label="${graded} of ${total} graded"></progress>`
    : "";
  const inner = `<strong class="teacher-dashboard__rank-name">${name}</strong>
    <b class="teacher-dashboard__rank-value">${value}</b>
    <em class="teacher-dashboard__rank-meta">${meta}</em>${bar}`;
  return action
    ? `<li><button type="button" class="teacher-dashboard__rank-row" ${action}>${inner}</button></li>`
    : `<li><div class="teacher-dashboard__rank-row">${inner}</div></li>`;
}

// The rows of each list, with the text its search box matches.
function listRows(stats, key, { escapeHtml, topicLabel }) {
  const text = (value) => escapeHtml(String(value ?? ""));
  const counts = (row) => `${plural(row.lessons, "lesson")} · ${plural(row.submissions, "submission")}`;
  const toGrade = (row) => (row.pending + row.late ? `${row.pending + row.late} to grade` : "All graded");
  if (key === "attention") {
    return stats.needsAttention.map((row) => ({
      search: row.lesson.name,
      html: rankRow({
        name: text(row.lesson.name || "Untitled assignment"),
        meta: text([row.pending && `${row.pending} pending`, row.late && `${row.late} late`, `${row.graded} graded`]
          .filter(Boolean).join(" · ")),
        value: `${row.pending + row.late} to grade`,
        graded: row.graded, total: row.submissions,
        action: `data-show-lesson="${text(row.lesson.id)}" title="Open these submissions in Incoming"`,
      }),
    }));
  }
  if (key === "topics") {
    return stats.byTopic.map((row) => ({
      search: topicLabel(row.key),
      html: rankRow({
        name: text(topicLabel(row.key)), meta: counts(row), value: toGrade(row), graded: row.graded, total: row.submissions,
        // "Other" is lessons without a primary topic, which no topic filter can pick.
        action: row.key === "other" ? "" : `data-analytics-topic="${text(row.key)}" title="Show these lessons"`,
      }),
    }));
  }
  return stats.byCreator.map((row) => ({
    search: row.key,
    html: rankRow({
      name: text(row.key), meta: counts(row), value: toGrade(row), graded: row.graded, total: row.submissions,
      action: `data-creator="${text(row.key)}" title="Show the lessons ${text(row.key)} created"`,
    }),
  }));
}

/**
 * One list's rows: the first RANK_LIMIT unless expanded, or every row matching its search.
 * @param {{ expanded: boolean, query: string }} view
 */
export function renderRankList(stats, key, helpers, { expanded = false, query = "" } = {}) {
  const rows = listRows(stats, key, helpers);
  const wanted = query.trim().toLowerCase();
  const matches = wanted ? rows.filter((row) => String(row.search).toLowerCase().includes(wanted)) : rows;
  const shown = wanted || expanded ? matches : matches.slice(0, RANK_LIMIT);
  const list = shown.length
    ? `<ul class="teacher-dashboard__rank${expanded || wanted ? " teacher-dashboard__rank--scroll" : ""}">${shown.map((row) => row.html).join("")}</ul>`
    : `<p class="ocs__description">${wanted ? "Nothing matches that search." : "Nothing to show yet."}</p>`;
  const more = !wanted && rows.length > RANK_LIMIT
    ? `<button type="button" class="ocs__btn small" data-analytics-more="${key}" aria-expanded="${expanded}">`
      + `${expanded ? "Show fewer" : `Show all ${rows.length}`}</button>`
    : "";
  return list + more;
}

const LISTS = {
  attention: { title: "Needs grading", search: "Find a lesson", empty: "Nothing is waiting to be graded." },
  topics: { title: "By topic", search: "Find a topic", empty: "" },
  creators: { title: "By creator", search: "Find a creator", empty: "" },
};

function listCard(stats, key, helpers, view) {
  const { title, search, empty } = LISTS[key];
  const total = listRows(stats, key, helpers).length;
  if (!total && !empty) return "";
  const searchBox = total > RANK_LIMIT
    ? `<input class="ocs__input" type="search" data-analytics-filter="${key}" placeholder="${search}"
        aria-label="${search}" autocomplete="off" value="${helpers.escapeHtml(view.query || "")}">`
    : "";
  return `
    <section class="ocs__card ocs__stack teacher-dashboard__analytics-card${key === "attention" ? " teacher-dashboard__analytics-card--wide" : ""}">
      <header class="teacher-dashboard__analytics-head">
        <h3 class="ocs__section-title">${title} <b>(${total})</b></h3>${searchBox}
      </header>
      <div class="ocs__stack" data-analytics-list="${key}">
        ${total ? renderRankList(stats, key, helpers, view) : `<p class="ocs__description">${empty}</p>`}
      </div>
    </section>`;
}

function progressCard(stats) {
  const waiting = stats.pending + stats.late;
  const percent = stats.gradedPercent;
  return `
    <section class="ocs__card ocs__stack teacher-dashboard__analytics-card">
      <h3 class="ocs__section-title">Grading progress</h3>
      <p class="teacher-dashboard__headline"><b>${percent == null ? "—" : `${percent}%`}</b> of submissions graded</p>
      <progress class="ocs__progress" max="${Math.max(stats.submissions, 1)}" value="${stats.graded}"
        aria-label="${stats.graded} of ${stats.submissions} submissions graded"></progress>
      <ul class="teacher-dashboard__legend">
        <li><b>${stats.graded}</b> graded</li>
        <li><b>${stats.pending}</b> pending</li>
        <li><b>${stats.late}</b> late</li>
      </ul>
      ${waiting ? `<button type="button" class="ocs__btn small accent" data-show-waiting>Grade the ${plural(waiting, "waiting submission")}</button>` : ""}
    </section>`;
}

function gradeCard(stats) {
  const graded = stats.gradeBands.reduce((sum, band) => sum + band.count, 0);
  const largest = Math.max(1, ...stats.gradeBands.map((band) => band.count));
  return `
    <section class="ocs__card ocs__stack teacher-dashboard__analytics-card">
      <h3 class="ocs__section-title">Grade spread</h3>
      <p class="teacher-dashboard__headline"><b>${stats.averagePercent == null ? "—" : `${stats.averagePercent}%`}</b> average grade</p>
      ${graded ? `<ul class="teacher-dashboard__rank">${stats.gradeBands.map((band) => rankRow({
        name: band.label, meta: "", value: plural(band.count, "submission"), graded: band.count, total: largest,
      })).join("")}</ul>` : '<p class="ocs__description">No graded submissions yet.</p>'}
      <p class="ocs__description">${plural(stats.overrides, "instructor grade")} · ${plural(stats.aiGraded, "AI grade")}</p>
    </section>`;
}

/**
 * The Analytics tab: totals, then cards. Rows are buttons: a lesson opens its submissions,
 * a topic or a creator shows those lessons.
 * @param {ReturnType<typeof dashboardStats>} stats
 * @param {{ escapeHtml: Function, topicLabel: (key: string) => string }} helpers
 * @param {Record<string, { expanded: boolean, query: string }>} views each list's Show all and search
 */
export function renderAnalytics(stats, helpers, views = {}) {
  const tiles = [
    statTile(stats.lessons, "Lessons"),
    statTile(stats.submissions, "Submissions"),
    statTile(stats.pending + stats.late, "To grade"),
    statTile(stats.late, "Late"),
    statTile(stats.graded, "Graded"),
  ].join("");
  if (!stats.lessons) return `<div class="ocs__stats">${tiles}</div><p class="ocs__description">No lessons to report on yet.</p>`;
  return `
    <div class="ocs__stats">${tiles}</div>
    <div class="teacher-dashboard__analytics">
      ${progressCard(stats)}
      ${gradeCard(stats)}
      ${listCard(stats, "attention", helpers, views.attention || {})}
      ${listCard(stats, "topics", helpers, views.topics || {})}
      ${listCard(stats, "creators", helpers, views.creators || {})}
    </div>`;
}
