// A student's grades as rows and totals, for the Grades landing page and View Grades.
// Pure: no fetches and no DOM. Points come from the assignment with the submission's
// assignmentId, never from a matching name, so a renamed assignment keeps its total.

import { gradeSourceLabel, isFinal } from "../submissions/grading.js";

/** Courses always read CSSE, CSP, CSA, CSH, like the rest of Grades. */
export const COURSE_ORDER = ["csse", "csp", "csa", "csh"];

const finite = (value) => (value == null || value === "" ? null : Number.isFinite(Number(value)) ? Number(value) : null);

export function coursesInOrder(codes) {
  const set = new Set((codes || []).map((code) => String(code).trim().toLowerCase()));
  return [...COURSE_ORDER.filter((code) => set.has(code)), ...[...set].filter((code) => code && !COURSE_ORDER.includes(code)).sort()];
}

/**
 * The viewer's own submissions, one per assignment (the newest). Staff get every submission
 * from the list endpoint, so rows that belong to someone else are dropped.
 */
export function mySubmissions(list, personId) {
  const newest = new Map();
  for (const submission of list || []) {
    if (personId != null && submission.submitterId !== personId) continue;
    const key = submission.assignmentId ?? `name:${submission.assignmentName}`;
    const kept = newest.get(key);
    if (!kept || Number(submission.id) > Number(kept.id)) newest.set(key, submission);
  }
  return [...newest.values()];
}

export function assignmentsById(assignments) {
  return new Map((assignments || []).map((assignment) => [String(assignment.id), assignment]));
}

/** One row per submission: title, link, courses, grade, points, percent and where the grade came from. */
export function gradeRows(submissions, byId) {
  return submissions.map((submission) => {
    const assignment = byId.get(String(submission.assignmentId));
    const grade = finite(submission.grade);
    const points = finite(assignment?.points);
    return {
      submission,
      title: submission.assignmentName || assignment?.name || "Untitled assignment",
      url: submission.assignmentContentUrl || assignment?.contentUrl || "",
      courses: coursesInOrder(submission.assignmentCourseCodes),
      grade,
      points,
      percent: grade != null && points > 0 ? (grade / points) * 100 : null,
      source: gradeSourceLabel(submission),
      final: isFinal(submission),
      feedback: submission.feedback || "",
      gradedAt: submission.grading?.gradedAt || null,
    };
  });
}

/** Earned and possible points over graded rows that have a total, plus counts. */
export function totals(rows) {
  const graded = rows.filter((row) => row.grade != null);
  const counted = graded.filter((row) => row.points > 0);
  const earned = counted.reduce((sum, row) => sum + row.grade, 0);
  const possible = counted.reduce((sum, row) => sum + row.points, 0);
  return {
    earned,
    possible,
    percent: possible > 0 ? (earned / possible) * 100 : null,
    graded: graded.length,
    awaitingGrade: rows.length - graded.length,
    final: rows.filter((row) => row.final).length,
  };
}

/** Totals per course, in course order; a row in two courses counts in both. */
export function byCourse(rows) {
  const courses = coursesInOrder(rows.flatMap((row) => row.courses));
  return courses
    .map((course) => ({ course, ...totals(rows.filter((row) => row.courses.includes(course))) }))
    .filter((summary) => summary.graded > 0);
}

/** The most recently graded rows, newest first. */
export function recentGrades(rows, count) {
  const time = (row) => Date.parse(row.gradedAt) || 0;
  return rows
    .filter((row) => row.grade != null)
    .sort((a, b) => time(b) - time(a) || Number(b.submission.id) - Number(a.submission.id))
    .slice(0, count);
}

/** "88%", or "—" when there is nothing to divide by. */
export function formatPercent(percent) {
  return percent == null ? "—" : `${Math.round(percent)}%`;
}

/** "0.88/1", "—" while ungraded. */
export function formatScore(grade, points) {
  if (grade == null) return "—";
  const rounded = Math.round(grade * 100) / 100;
  return points != null ? `${rounded}/${points}` : String(rounded);
}
