// The overview at the top of the Grades landing page (/grades/): stats, Coming up,
// Recent grades and By course. index.md writes the empty panels and calls
// startGradesLanding with the addresses from config.js.

import { buildDeadlines, dueLabel, groupUpcoming, todayIso, upcoming } from "./deadlines.js";
import { coursePill, el, fill, lessonHref, spaced } from "./dom.js";
import {
  assignmentsById, byCourse, formatPercent, formatScore, gradeRows, mySubmissions, recentGrades, totals,
} from "./grade-summary.js";
import { SignedOutError, loadCourses, loadGrades, loadManifest } from "./grades-data.js";
import { renderProblem } from "./problem-view.js";
import { renderStats } from "./stats-view.js";

function deadlineCard(item, { today, text, baseurl }) {
  const when = [dueLabel(item.due.date, today, text)];
  when.push(item.due.source === "set" ? text.set_by_teacher : `${text.week} ${item.due.week}`);
  const status = item.submitted
    ? el("small", { className: "ocs__status-pill ocs__status-pill--good", text: text.submitted })
    : el("small", { className: "ocs__status-pill ocs__status-pill--neutral", text: text.not_submitted });
  return el("a", { className: "ocs__nav-card ocs__nav-card--compact", attrs: { href: lessonHref(item.url, baseurl) } }, [
    el("small", { className: "ocs__nav-card-kicker", text: when.join(" · ") }),
    el("strong", { className: "ocs__nav-card-title", text: item.title }),
    el("p", {}, spaced([...item.courses.map(coursePill), status])),
  ]);
}

/** Coming up, grouped into this week, next week and later. `items` are already in the window. */
export function renderUpcoming(container, items, { today, settings, baseurl }) {
  const text = settings.text.upcoming;
  if (!items.length) {
    container.replaceChildren(el("p", { className: "ocs__description", text: fill(text.empty, { days: settings.days_ahead }) }));
    return;
  }
  container.replaceChildren(...groupUpcoming(items, today).map((group) => el("section", { className: "ocs__stack" }, [
    el("h4", { className: "ocs__section-title", text: text.groups[group.key] }),
    ...group.items.map((item) => deadlineCard(item, { today, text, baseurl })),
  ])));
}

function barRow(tag, { name, value, meta, percent, attrs = {} }) {
  return el(tag, { className: "ocs__bar-row", attrs }, [
    el("strong", { className: "ocs__bar-name", text: name }),
    el("b", { className: "ocs__bar-value", text: value }),
    el("em", { className: "ocs__bar-meta", text: meta }),
    percent == null ? null : el("progress", {
      className: "ocs__progress", attrs: { max: 100, value: Math.max(0, Math.min(100, Math.round(percent))), "aria-label": value },
    }),
  ]);
}

/** The newest grades, each linking to its lesson. */
export function renderRecent(container, rows, { settings, baseurl }) {
  const text = settings.text.recent;
  if (!rows.length) {
    container.replaceChildren(el("p", { className: "ocs__description", text: text.empty }));
    return;
  }
  container.replaceChildren(el("ul", { className: "ocs__bar-list" }, rows.map((row) => {
    const meta = [formatScore(row.grade, row.points), row.source, row.final ? "Final" : "", row.courses.join(", ").toUpperCase()]
      .filter(Boolean).join(" · ");
    const href = lessonHref(row.url, baseurl);
    return el("li", {}, [barRow(href ? "a" : "p", {
      name: row.title, value: formatPercent(row.percent), meta, percent: row.percent, attrs: { href },
    })]);
  })));
}

/** Points earned over points possible in each course. */
export function renderCourses(container, summaries, { settings }) {
  const text = settings.text.courses;
  if (!summaries.length) {
    container.replaceChildren(el("p", { className: "ocs__description", text: text.empty }));
    return;
  }
  container.replaceChildren(el("ul", { className: "ocs__bar-list" }, summaries.map((summary) => el("li", {}, [barRow("p", {
    name: summary.course.toUpperCase(),
    value: formatPercent(summary.percent),
    meta: `${summary.graded} ${text.graded}`,
    percent: summary.percent,
  })]))));
}

/**
 * Loads and fills the overview. Spring problems replace the panels with a callout; a missing
 * assignment list only affects Coming up and the Due soon tile.
 */
export async function startGradesLanding(root, {
  javaURI, pythonURI, fetchOptions, manifestUrl, baseurl, settings, schoolWeeks, today = todayIso(),
}) {
  const hook = (name) => root.querySelector(`[data-hook="${name}"]`);
  const status = hook("status");
  const [grades, courses, manifest] = await Promise.allSettled([
    loadGrades({ javaURI, fetchOptions }),
    loadCourses({ pythonURI, fetchOptions }),
    loadManifest(manifestUrl),
  ]);
  if (grades.status === "rejected") {
    if (!(grades.reason instanceof SignedOutError)) console.error("Grades overview:", grades.reason);
    renderProblem(status, grades.reason, { text: settings.text, baseurl });
    return;
  }

  const { personId, submissions, assignments } = grades.value;
  const mine = mySubmissions(submissions, personId);
  const rows = gradeRows(mine, assignmentsById(assignments));

  let deadlines = null;
  if (manifest.status === "fulfilled") {
    deadlines = buildDeadlines({
      manifest: manifest.value, assignments, submissions: mine, courses: courses.value, schoolWeeks, baseurl,
    });
  } else {
    console.error("Grades overview:", manifest.reason);
  }

  renderStats(hook("stats"), {
    totals: totals(rows),
    dueSoon: deadlines ? upcoming(deadlines, today, settings.soon_days).length : null,
  }, settings);
  if (deadlines) {
    renderUpcoming(hook("upcoming"), upcoming(deadlines, today, settings.days_ahead), { today, settings, baseurl });
  } else {
    hook("upcoming").replaceChildren(el("p", {
      className: "ocs__callout", text: `${settings.text.upcoming.error} ${manifest.reason.message}`,
    }));
  }
  renderRecent(hook("recent"), recentGrades(rows, settings.recent_count), { settings, baseurl });
  renderCourses(hook("courses"), byCourse(rows), { settings });

  status.hidden = true;
  hook("body").hidden = false;
}
