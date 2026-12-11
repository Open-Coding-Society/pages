// The Lessons tab: one compact row per lesson with its submission counts.
// Buttons in a row carry data attributes the dashboard handles:
// data-show-lesson (open Incoming for that lesson), data-creator (filter by creator),
// data-lesson-summary (teachers' Lesson Summary for team-taught lessons) and
// data-check-similarity (teachers' similarity check, similarity.js).
import { countsFor, gradedPercent } from "./dashboard-analytics.js";

/** "Java · Unit 2" for the small line under a lesson's name. */
export function lessonKicker(lesson, topicLabel) {
  const parts = [];
  if (lesson.primaryTopic) parts.push(topicLabel(lesson.primaryTopic));
  if (lesson.unit != null) parts.push(`Unit ${lesson.unit}`);
  return parts.join(" · ");
}

/**
 * @param {object[]} lessons
 * @param {Map<string, object>} counts from lessonCounts()
 * @param {{ escapeHtml: Function, lessonLink: (lesson) => string, topicLabel: (key) => string,
 *           showLessonFeedback: boolean, showSimilarity?: boolean, emptyMessage: string }} helpers
 */
export function renderLessonsTable(lessons, counts, {
  escapeHtml, lessonLink, topicLabel, showLessonFeedback, showSimilarity = false, emptyMessage,
}) {
  const text = (value) => escapeHtml(String(value ?? ""));
  if (!lessons.length) return `<p class="ocs__description">${text(emptyMessage)}</p>`;

  const rows = lessons.map((lesson) => {
    const totals = countsFor(counts, lesson);
    const percent = gradedPercent(totals);
    const kicker = lessonKicker(lesson, topicLabel);
    const creators = (lesson.creatorUids || []).map((uid) =>
      `<button type="button" class="ocs__btn small" data-creator="${text(uid)}" title="Show lessons ${text(uid)} created">${text(uid)}</button>`)
      .join(" ") || "—";
    const feedback = lesson.teamTeach
      ? `<button type="button" class="ocs__btn small" data-lesson-summary="${text(lesson.id)}">Lesson Summary</button>`
      : "—";
    return `<tr>
      <td>${lessonLink(lesson)}${kicker ? `<br><small>${text(kicker)}</small>` : ""}</td>
      <td>${text((lesson.courseCodes || []).join(" · ") || "—")}</td>
      <td>${text(lesson.dueDate || "—")}</td>
      <td><button type="button" class="ocs__btn small" data-show-lesson="${text(lesson.id)}"
        aria-label="Show ${totals.submissions} submissions for ${text(lesson.name || "this lesson")}">${totals.submissions}</button></td>
      <td>${totals.pending}</td>
      <td>${percent == null ? "—" : `<progress class="ocs__progress" max="100" value="${percent}">${percent}%</progress> ${percent}%`}</td>
      <td>${creators}</td>
      ${showLessonFeedback ? `<td>${feedback}</td>` : ""}
      ${showSimilarity ? `<td><button type="button" class="ocs__btn small" data-check-similarity="${text(lesson.id)}"
        aria-label="Check similarity of ${text(lesson.name || "this lesson")}">Check similarity</button></td>` : ""}
    </tr>`;
  }).join("");

  return `
    <table class="ocs__table ocs__table--list">
      <thead><tr>
        <th>Lesson</th><th>Courses</th><th>Due</th><th>Submissions</th><th>Pending</th><th>Graded</th><th>Created by</th>
        ${showLessonFeedback ? "<th>Lesson feedback</th>" : ""}
        ${showSimilarity ? "<th>Similarity</th>" : ""}
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}
