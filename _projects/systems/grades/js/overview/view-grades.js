// View Grades (/student/view-grades): the stats row, a course filter and one table row per
// assignment, with a Total that is points earned over points possible. pages/view-grades.md
// writes the empty page and calls startViewGrades with the addresses from config.js.

import { canPetition, gradePills, showGradingHistory } from "../submissions/grading.js";
import { coursePill, el, escapeHtml, lessonHref, spaced } from "./dom.js";
import {
  assignmentsById, coursesInOrder, formatPercent, formatScore, gradeRows, mySubmissions, totals,
} from "./grade-summary.js";
import { SignedOutError, loadGrades } from "./grades-data.js";
import { renderProblem } from "./problem-view.js";
import { renderStats } from "./stats-view.js";

/** Rows in one course, or every row for "all". */
export function rowsInCourse(rows, course) {
  return course === "all" ? rows : rows.filter((row) => row.courses.includes(course));
}

function scoreCell(row, text) {
  if (row.grade == null) return el("td", {}, [el("em", { text: text.awaiting })]);
  return el("td", {}, [
    el("strong", { text: formatScore(row.grade, row.points) }),
    row.percent == null ? null : el("small", { text: ` (${formatPercent(row.percent)})` }),
  ]);
}

function feedbackCell(row, text) {
  if (!row.feedback) return el("td", {}, [el("em", { text: text.no_feedback })]);
  if (row.feedback.length <= 140) return el("td", { text: row.feedback });
  return el("td", {}, [el("details", {}, [
    el("summary", { text: `${row.feedback.slice(0, 120).trimEnd()}…` }),
    el("p", { className: "ocs__description", text: row.feedback }),
  ])]);
}

function detailsCell(row, { text, baseurl, onHistory }) {
  const history = el("button", { className: "ocs__btn small", text: text.history, attrs: { type: "button" } });
  history.addEventListener("click", () => onHistory(row));
  const review = canPetition(row.submission)
    ? el("a", { className: "ocs__btn small", text: text.request_review, attrs: { href: `${baseurl}/submissions#my-submissions` } })
    : null;
  return el("td", {}, [el("div", { className: "ocs__links" }, [history, review])]);
}

function tableRow(row, options) {
  const { text, baseurl } = options;
  const href = lessonHref(row.url, baseurl);
  const source = el("td");
  source.innerHTML = gradePills(row.submission, escapeHtml); // gradePills escapes its own text
  return el("tr", {}, [
    el("td", {}, [href ? el("a", { text: row.title, attrs: { href } }) : el("strong", { text: row.title })]),
    el("td", {}, spaced(row.courses.map(coursePill))),
    scoreCell(row, text),
    source,
    feedbackCell(row, text),
    detailsCell(row, options),
  ]);
}

/** The table body and its Total row for the rows shown. */
export function renderTable(table, rows, options) {
  const { text } = options;
  const body = table.querySelector("tbody");
  const foot = table.querySelector("tfoot");
  if (!rows.length) {
    body.replaceChildren(el("tr", {}, [el("td", { text: options.emptyText, attrs: { colspan: 6 } })]));
    foot.replaceChildren();
    return;
  }
  body.replaceChildren(...rows.map((row) => tableRow(row, options)));
  const sum = totals(rows);
  foot.replaceChildren(el("tr", {}, [
    el("th", { text: text.total, attrs: { scope: "row" } }),
    el("td"),
    el("td", {}, [
      el("strong", { text: sum.possible > 0 ? formatScore(sum.earned, Math.round(sum.possible * 100) / 100) : "—" }),
      sum.percent == null ? null : el("small", { text: ` (${formatPercent(sum.percent)})` }),
    ]),
    el("td", { attrs: { colspan: 3 } }),
  ]));
}

/** All, then each course that has a submission, as pressed/unpressed buttons. */
function renderFilter(container, courses, selected, { text, onSelect }) {
  const button = (value, label) => {
    const pressed = value === selected;
    const node = el("button", {
      className: pressed ? "ocs__btn small pill accent fill" : "ocs__btn small pill",
      text: label,
      attrs: { type: "button", "aria-pressed": String(pressed) },
    });
    node.addEventListener("click", () => onSelect(value));
    return node;
  };
  container.replaceChildren(button("all", text.all_courses), ...courses.map((course) => button(course, course.toUpperCase())));
  container.hidden = courses.length < 2;
}

export async function startViewGrades(root, { javaURI, fetchOptions, baseurl, settings }) {
  const hook = (name) => root.querySelector(`[data-hook="${name}"]`);
  const text = settings.text.gradebook;
  let grades;
  try {
    grades = await loadGrades({ javaURI, fetchOptions });
  } catch (error) {
    if (!(error instanceof SignedOutError)) console.error("View Grades:", error);
    renderProblem(hook("status"), error, { text: settings.text, baseurl });
    return;
  }

  const rows = gradeRows(mySubmissions(grades.submissions, grades.personId), assignmentsById(grades.assignments))
    .sort((a, b) => Number(b.submission.id) - Number(a.submission.id));
  const courses = coursesInOrder(rows.flatMap((row) => row.courses));
  const onHistory = (row) => showGradingHistory({
    javaURI, fetchOptions, submissionId: row.submission.id, title: row.title, points: row.points, escapeHtml, petitions: true,
  });

  const show = (course) => {
    const shown = rowsInCourse(rows, course);
    renderFilter(hook("filter"), courses, course, { text, onSelect: show });
    renderStats(hook("stats"), { totals: totals(shown) }, settings);
    renderTable(hook("table"), shown, {
      text, baseurl, onHistory, emptyText: course === "all" ? text.empty : text.empty_course,
    });
  };
  show("all");
  hook("status").hidden = true;
  hook("body").hidden = false;
}
