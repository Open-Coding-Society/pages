// The View modal of the Teacher Dashboard: a submission's content, AI summary and quality,
// with grading (Save, Save & next, AI re-grade, Use AI grade, History). It walks a queue of
// submission ids, the filtered Incoming list when it was opened, so Save & next keeps going
// through the same list even after a graded row leaves a "Pending" filter.
import {
  applyGradingState, clearManualGrade, gradePills, hasManualOverride, isFinal, parseGradeInput, requestAiRegrade,
  saveManualGrade, showGradingHistory,
} from "./grading.js";
import { gradeText, submittedAtHtml } from "./dashboard-incoming.js";

const MODAL_ID = "creator-submission-detail";
const DONE_MESSAGES = {
  save: "Grade saved.",
  ai: "The AI graded it again.",
  clear: "The AI grade applies again.",
};

/** Where `id` sits in `queue`, and its neighbours (null at either end). */
export function queuePosition(queue, id) {
  const index = queue.indexOf(String(id));
  return {
    index,
    previous: index > 0 ? queue[index - 1] : null,
    next: index >= 0 && index < queue.length - 1 ? queue[index + 1] : null,
  };
}

/**
 * The modal body for one submission.
 * @param {object} submission
 * @param {{ escapeHtml, renderContent, renderAiSummary, renderQualityScore, getStatusBadge,
 *           lessonLink, points: number|null, position: ReturnType<typeof queuePosition> }} helpers
 */
export function renderDetailBody(submission, helpers) {
  const { escapeHtml, renderContent, renderAiSummary, renderQualityScore, getStatusBadge, lessonLink, points, position } = helpers;
  const text = (value) => escapeHtml(String(value ?? ""));
  const final = isFinal(submission);
  const pills = gradePills(submission, escapeHtml);
  const readOnly = final ? "readonly" : "";
  const range = points != null ? `0–${text(points)}` : "points";
  const button = (action, label, extra = "") =>
    `<button type="button" class="ocs__btn medium ${extra}" data-detail-action="${action}">${label}</button>`;
  const grading = final ? "" : [
    hasManualOverride(submission) ? button("clear", "Use AI grade") : "",
    button("ai", "AI re-grade"),
    button("save", "Save"),
    `<button type="submit" class="ocs__btn medium accent fill" data-detail-action="save-next">Save &amp; next</button>`,
  ].join("");

  return `
    <p class="ocs__links">${getStatusBadge(submission)} ${pills} <span>Quality: ${renderQualityScore(submission)}</span></p>
    <p>${lessonLink(submission)} · ${text(gradeText(submission, points))}
      · ${text((submission.submitterCourseCodes || []).join(" · ") || "No course")}
      · Submitted ${submittedAtHtml(submission, escapeHtml)}</p>
    <section class="ocs__stack">
      <h4 class="ocs__section-title">Submission</h4>
      <div>${renderContent(submission.content)}</div>
      ${submission.comment ? `<p><strong>Comment:</strong> ${text(submission.comment)}</p>` : ""}
    </section>
    <section class="ocs__stack">
      <h4 class="ocs__section-title">AI summary</h4>
      <p>${renderAiSummary(submission)}</p>
    </section>
    <form class="ocs__stack" data-detail-form>
      ${final ? '<p class="ocs__callout">The assignment is closed, so this grade is final.</p>' : ""}
      <div class="ocs__field">
        <label class="ocs__label" for="creator-detail-grade">Grade (${range})</label>
        <input class="ocs__input" id="creator-detail-grade" type="number" min="0" step="0.01"
          ${points != null ? `max="${text(points)}"` : ""} value="${text(submission.grade ?? "")}" ${readOnly}>
      </div>
      <div class="ocs__field">
        <label class="ocs__label" for="creator-detail-feedback">Feedback</label>
        <textarea class="ocs__input" id="creator-detail-feedback" rows="4" ${readOnly}>${text(submission.feedback ?? "")}</textarea>
      </div>
      <small role="status" aria-live="polite" data-detail-status></small>
      <div class="ocs__modal-actions ocs__links">
        <button type="button" class="ocs__btn medium" data-detail-action="previous" ${position.previous ? "" : "disabled"}>Previous</button>
        <button type="button" class="ocs__btn medium" data-detail-action="next" ${position.next ? "" : "disabled"}>Next</button>
        ${button("history", "History")}
        ${grading}
      </div>
    </form>`;
}

/**
 * @param {{ javaURI, fetchOptions, escapeHtml, renderContent, renderAiSummary, renderQualityScore, getStatusBadge,
 *           submissionFor: (id) => object, pointsFor: (submission) => number|null,
 *           lessonLink: (submission) => string, onChanged: () => void }} options
 */
export function createSubmissionDetail(options) {
  const { javaURI, fetchOptions, escapeHtml, submissionFor, pointsFor, onChanged } = options;
  let queue = [];
  let currentId = null;
  let opener = null;
  let busy = false;

  const modal = () => document.getElementById(MODAL_ID);
  const isOpen = () => !modal().classList.contains("hidden");

  function setStatus(message) {
    const status = modal().querySelector("[data-detail-status]");
    if (status) status.textContent = message;
  }

  // Previous and Next stay disabled at either end of the queue.
  function setBusy(value) {
    busy = value;
    const { previous, next } = queuePosition(queue, currentId);
    modal().querySelectorAll("[data-detail-action]").forEach((control) => {
      const action = control.dataset.detailAction;
      control.disabled = value || (action === "previous" && !previous) || (action === "next" && !next);
    });
  }

  function render(id, message = "") {
    const submission = submissionFor(id);
    if (!submission) return close();
    currentId = String(id);
    const position = queuePosition(queue, currentId);
    document.getElementById("creator-detail-title").textContent =
      `${submission.submitterName || "Unknown student"} · ${submission.assignmentName || "Untitled assignment"}`;
    document.getElementById("creator-detail-position").textContent =
      position.index >= 0 ? `Submission ${position.index + 1} of ${queue.length}` : "Submission";
    document.getElementById("creator-detail-body").innerHTML = renderDetailBody(submission, {
      ...options, points: pointsFor(submission), position,
    });
    setStatus(message);
    const grade = document.getElementById("creator-detail-grade");
    (grade && !grade.readOnly ? grade : modal().querySelector("[data-close-detail]")).focus();
  }

  function open(id, ids) {
    queue = ids.map(String);
    opener = document.activeElement;
    modal().classList.remove("hidden");
    modal().setAttribute("aria-hidden", "false");
    render(id);
  }

  function close() {
    modal().classList.add("hidden");
    modal().setAttribute("aria-hidden", "true");
    currentId = null;
    opener?.focus?.();
  }

  function gradingRequest(action, submission) {
    if (action === "ai") return () => requestAiRegrade({ javaURI, fetchOptions, submissionId: submission.id });
    if (action === "clear") {
      return () => clearManualGrade({ javaURI, fetchOptions, submissionId: submission.id, revision: submission.grading?.revision });
    }
    const { grade, error } = parseGradeInput(document.getElementById("creator-detail-grade").value, pointsFor(submission));
    if (error) {
      setStatus(error);
      return null;
    }
    return () => saveManualGrade({
      javaURI,
      fetchOptions,
      submissionId: submission.id,
      grade,
      feedback: document.getElementById("creator-detail-feedback").value,
      revision: submission.grading?.revision,
    });
  }

  async function run(action) {
    const submission = submissionFor(currentId);
    if (!submission || busy) return;
    const { previous, next } = queuePosition(queue, currentId);
    if (action === "previous" || action === "next") {
      const target = action === "previous" ? previous : next;
      if (target) render(target);
      return;
    }
    if (action === "history") {
      showGradingHistory({
        javaURI, fetchOptions, escapeHtml, submissionId: submission.id, points: pointsFor(submission),
        title: `${submission.submitterName || "Submission"} · ${submission.assignmentName || ""}`,
      });
      return;
    }
    if (isFinal(submission)) return;

    const request = gradingRequest(action, submission);
    if (!request) return;
    setBusy(true);
    setStatus("Working…");
    try {
      const result = await request();
      if (!result.ok) {
        // The old revision stays, so a stale save keeps failing until the page is reloaded.
        setStatus(result.message);
        return;
      }
      applyGradingState(submission, result.grading);
      onChanged();
      if (action === "save-next") {
        if (next) render(next, "Saved the previous grade.");
        else render(currentId, "Grade saved. That was the last submission in this list.");
      } else {
        render(currentId, DONE_MESSAGES[action]);
      }
    } catch (error) {
      setStatus(`Could not save grade: ${error.message}`);
    } finally {
      setBusy(false);
    }
  }

  function bind() {
    const root = modal();
    root.addEventListener("click", (event) => {
      if (event.target === root || event.target.closest("[data-close-detail]")) {
        close();
        return;
      }
      const control = event.target.closest('[data-detail-action]:not([type="submit"])');
      if (control && !control.disabled) run(control.dataset.detailAction);
    });
    // Enter in the grade field, or the Save & next button, submits the form.
    root.addEventListener("submit", (event) => {
      event.preventDefault();
      run("save-next");
    });
    // Capture phase, so this runs before the history modal's own Escape handler:
    // one Escape closes only the top modal.
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !isOpen()) return;
      const history = document.getElementById("grading-history-modal");
      if (history && !history.classList.contains("hidden")) return;
      close();
    }, true);
  }

  return { bind, open, close };
}
