// Teacher Dashboard (/submissions#created-assignments): teachers see every lesson, creators and
// graders see the lessons they own. Three tabs: Incoming submissions and Lessons share one filter
// bar; Analytics always covers every lesson, and its rows open the other tabs. This module loads
// the data, owns the filter state and wires the parts: dashboard-filters.js (pure filtering),
// dashboard-filter-panel.js (the bar, with dashboard-creator-picker.js), dashboard-incoming.js,
// dashboard-lessons.js, dashboard-analytics.js (tab bodies), submission-detail.js (View modal) and
// similarity.js (teachers' Check similarity modal).
import {
  aiRegradeCandidates, applyGradingState, clearManualCandidates, clearManualGrade,
  formatBatchSummary, hasManualOverride, isFinal, requestAiRegrade, runBatchGradingAction,
} from "./grading.js";
import {
  CLASS_ORDER, UNASSIGNED_COURSE, VIEWS, classesInOrder, clearedFilters, describeLessons, filterLessons, filterSubmissions, filtersForView,
  matchesActivity, readFilterState, sortSubmissions, unitTree, weekKeys, writeFilterState,
} from "./dashboard-filters.js";
import { countsFor, dashboardStats, lessonCounts, renderAnalytics, renderRankList } from "./dashboard-analytics.js";
import { lessonKicker, renderLessonsTable } from "./dashboard-lessons.js";
import { pageOf, renderIncomingTable, renderPagination } from "./dashboard-incoming.js";
import { createFilterPanel } from "./dashboard-filter-panel.js";
import { createSubmissionDetail } from "./submission-detail.js";
import { SimilarityCheck } from "./similarity.js";
import { downloadCsv, submissionsCsv } from "./submissions-csv.js";

// "More categories" in Advanced lists a non-primary category once this many lessons share it.
const MIN_CATEGORY_LESSONS = 2;

export function assignmentPageUrl(baseUrl, contentUrl) {
  if (!contentUrl) return "";
  const normalizedBase = String(baseUrl || "").replace(/\/$/, "");
  const contentPath = String(contentUrl);
  const normalizedPath = contentPath.replace(/^\/+|\/+$/g, "");
  const hasTrailingSlash = contentPath.endsWith("/");
  return `${normalizedBase}/${normalizedPath}${normalizedPath.endsWith(".html") || !hasTrailingSlash ? "" : "/"}`;
}

function normalizedContentUrl(contentUrl) {
  return String(contentUrl || "").replace(/^\/+|\/+$/g, "");
}

// Jekyll gives posts a categories array; a page may set a single string.
function topicList(topics) {
  const values = Array.isArray(topics) ? topics : String(topics || "").split(/[\s,]+/);
  return [...new Set(values.map((topic) => String(topic).trim()).filter(Boolean))];
}

// Frontmatter course weeks, such as { csa: 12 }; courses without a week are left out.
function courseWeeks(weeks) {
  return Object.fromEntries(Object.entries(weeks && typeof weeks === "object" ? weeks : {})
    .filter(([, week]) => week != null && Number.isFinite(Number(week)))
    .map(([course, week]) => [String(course).toLowerCase(), Number(week)]));
}

// Uppercase class codes in CLASS_ORDER, the order every list on the dashboard shows them in.
function classCodes(codes) {
  return classesInOrder((Array.isArray(codes) ? codes : []).map((code) => String(code).trim().toUpperCase()).filter(Boolean));
}

export function withFrontmatterCourses(assignments, manifest) {
  const entriesByUrl = new Map();
  for (const entry of Array.isArray(manifest) ? manifest : []) {
    const url = normalizedContentUrl(entry?.contentUrl);
    if (url) entriesByUrl.set(url, entry);
  }
  return assignments.map((assignment) => {
    const entry = entriesByUrl.get(normalizedContentUrl(assignment.contentUrl));
    const codes = classCodes(entry?.courseCodes);
    return {
      ...assignment,
      // Frontmatter is authoritative for the visible label; Spring remains authoritative for access.
      courseCodes: codes.length ? codes : classCodes(assignment.courseCodes),
      // Topics are the lesson's frontmatter categories, the same field the Topics page filters on.
      topics: topicList(entry?.topics),
      // The frontmatter title names the unit ("1.15 …"); Spring's name may differ.
      title: entry?.title || assignment.name || "",
      weeks: courseWeeks(entry?.weeks),
    };
  });
}

export function assignmentsWithTopic(assignments, topic) {
  return topic ? assignments.filter((assignment) => (assignment.topics || []).includes(topic)) : assignments;
}

export { aiRegradeCandidates };

export function filterCreatorSubmissions(submissions, filters, getFilterStatus) {
  const { course = "", assignmentId = "", student = "", status = "", topicAssignmentIds = null } = filters;
  const studentQuery = student.trim().toLowerCase();

  return submissions.filter((submission) => {
    const memberships = submission.submitterCourseCodes || [];
    const courseMatches = !course
      || (course === UNASSIGNED_COURSE ? memberships.length === 0 : memberships.includes(course));
    const assignmentMatches = !assignmentId || String(submission.assignmentId) === assignmentId;
    const topicMatches = !topicAssignmentIds || topicAssignmentIds.has(String(submission.assignmentId));
    const studentText = `${submission.submitterName || ""} ${submission.submitterUid || ""}`.toLowerCase();
    const studentMatches = !studentQuery || studentText.includes(studentQuery);
    const statusMatches = !status || getFilterStatus(submission) === status;
    return courseMatches && assignmentMatches && topicMatches && studentMatches && statusMatches;
  }).sort((left, right) => {
    const assignmentOrder = String(left.assignmentName || "").localeCompare(String(right.assignmentName || ""));
    return assignmentOrder || String(left.submitterName || "").localeCompare(String(right.submitterName || ""));
  });
}

/** Lessons per value, as [{ key, count }] sorted by count then name. */
function tally(values) {
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  return [...counts].map(([key, count]) => ({ key, count }))
    .sort((left, right) => right.count - left.count || String(left.key).localeCompare(String(right.key), undefined, { numeric: true }));
}

export function createCreatorDashboard(options) {
  const {
    managedAssignmentsUrl, managedSubmissionsUrl, javaURI, courseManifestUrl, fetchOptions, baseUrl,
    renderContent, renderAiSummary, renderQualityScore, getStatusBadge, getFilterStatus, escapeHtml,
    // Opens a team-taught lesson's Lesson Summary (lesson-feedback-teacher.js); teachers only.
    openLessonSummary = null,
    // From Topics: its primary topics, unit names and unitOf(title), so units match the Topics page.
    // The page passes loadUnitOf, which imports Topics' model; tests may pass unitOf directly.
    primaryTopics = [], unitNames = {}, unitOf = () => null, loadUnitOf = async () => unitOf,
  } = options;

  let lessons = [];
  let submissions = [];
  let teacherView = false;
  let state = readFilterState(globalThis.location?.search || "");
  let currentPage = 1;
  let shown = { lessons: [], scoped: [], incoming: [] };
  // Analytics lists' "Show all" and search, by list key; page-only, not in the URL.
  const analyticsViews = {};
  let analyticsStats = null;
  // Lowercase category → its frontmatter spelling, for pills and chips.
  let categoryLabels = new Map();
  const topicLabels = new Map(primaryTopics.map((topic) => [String(topic).toLowerCase(), String(topic)]));

  const element = (id) => document.getElementById(id);
  const text = (value, fallback = "") => escapeHtml(String(value ?? fallback));
  const topicLabel = (key) => (key === "other" ? "Other" : topicLabels.get(key) || key);
  const lessonById = (id) => lessons.find((lesson) => String(lesson.id) === String(id));
  const submissionFor = (id) => submissions.find((submission) => String(submission.id) === String(id));
  const pointsFor = (submission) => lessonById(submission.assignmentId)?.points ?? null;
  const showsLessonFeedback = () => teacherView && Boolean(openLessonSummary);

  function lessonLink(lesson) {
    const name = text(lesson?.name, "Untitled assignment");
    const url = assignmentPageUrl(baseUrl, lesson?.contentUrl);
    return url ? `<a href="${text(url)}" target="_blank" rel="noopener">${name}</a>` : `<strong>${name}</strong>`;
  }

  function submissionLessonLink(submission) {
    const lesson = lessonById(submission.assignmentId);
    // "Java · Unit 2 · CSSE, CSP": the classes say who the lesson is for.
    const kicker = lesson
      ? [lessonKicker(lesson, topicLabel), (lesson.courseCodes || []).join(", ")].filter(Boolean).join(" · ")
      : "";
    return lessonLink({ name: submission.assignmentName, contentUrl: submission.assignmentContentUrl })
      + (kicker ? `<br><small>${text(kicker)}</small>` : "");
  }

  const detail = createSubmissionDetail({
    javaURI, fetchOptions, escapeHtml, renderContent, renderAiSummary, renderQualityScore, getStatusBadge,
    submissionFor, pointsFor, lessonLink: submissionLessonLink, onChanged: () => render(),
  });
  const panel = createFilterPanel({ escapeHtml, getState: () => state, setState });
  // Teachers and admins only: a scan reads every student's work.
  const similarity = new SimilarityCheck({ javaURI, fetchOptions, escapeHtml });

  function setState(next) {
    state = next;
    currentPage = 1;
    render();
  }

  // Lessons and submissions the open tab shows, using only the filters that tab uses
  // (filtersForView). On Incoming, search matches students and lesson names and `scoped` leaves
  // the status filter out so the status pills can count every status. On Lessons, search matches
  // lesson names only and every submission of the shown lessons counts. Analytics has no filters.
  function filterAll(filters = filtersForView(state)) {
    const query = filters.query.trim().toLowerCase();
    const incomingView = filters.view === "incoming";
    let shownLessons = filterLessons(lessons, filters);
    if (!incomingView && query) {
      shownLessons = shownLessons.filter((lesson) =>
        `${lesson.name || ""} ${lesson.title || ""}`.toLowerCase().includes(query));
    }
    const idsOf = (rows) => new Set(rows.map((lesson) => String(lesson.id)));
    let scoped = filterSubmissions(submissions, idsOf(shownLessons), incomingView ? filters : { ...filters, query: "" },
      getFilterStatus, { withStatus: false });
    if (!incomingView && filters.activity) {
      const counts = lessonCounts(scoped, getFilterStatus);
      shownLessons = shownLessons.filter((lesson) => matchesActivity(countsFor(counts, lesson), filters.activity));
      const kept = idsOf(shownLessons);
      scoped = scoped.filter((submission) => kept.has(String(submission.assignmentId)));
    }
    const incoming = sortSubmissions(
      filters.status ? scoped.filter((submission) => getFilterStatus(submission) === filters.status) : scoped,
      state.sort, getFilterStatus);
    return { lessons: shownLessons, scoped, incoming };
  }

  // Every creator with what choosing them would show on the open tab: submissions on Incoming,
  // lessons on Lessons. The counts use the other filters, so they match the rows that appear.
  function creatorOptions() {
    const counts = new Map(lessons.flatMap((lesson) => lesson.creatorUids || []).map((uid) => [uid, 0]));
    const facet = filterAll({ ...filtersForView(state), creator: "" });
    const add = (uids) => (uids || []).forEach((uid) => counts.set(uid, counts.get(uid) + 1));
    if (state.view === "incoming") {
      const byId = new Map(lessons.map((lesson) => [String(lesson.id), lesson]));
      facet.incoming.forEach((submission) => add(byId.get(String(submission.assignmentId))?.creatorUids));
    } else {
      facet.lessons.forEach((lesson) => add(lesson.creatorUids));
    }
    return [...counts].map(([uid, count]) => ({ uid, count }));
  }

  function panelContext() {
    // Topic counts ignore the topic and lesson picks, so every pill shows what it would add.
    const filters = filtersForView(state);
    const facetLessons = filterLessons(lessons, { ...filters, topics: [], categories: [], units: [], lessons: [] });
    const topicTally = tally(facetLessons.flatMap((lesson) => lesson.topicKeys));
    const topics = [...topicLabels.keys()].map((key) => ({ key, label: topicLabel(key), count: topicTally.find((row) => row.key === key)?.count || 0 }))
      .filter((topic) => topic.count || state.topics.includes(topic.key));
    const categories = topicTally.filter((row) => !topicLabels.has(row.key)
      && (row.count >= MIN_CATEGORY_LESSONS || state.categories.includes(row.key)))
      .map((row) => ({ ...row, label: categoryLabels.get(row.key) || row.key }));
    // The four classes always show; a lesson for another class adds it after them.
    const classLessons = filterLessons(lessons, { ...filters, hiddenClasses: [] });
    const classes = classesInOrder([...CLASS_ORDER, ...lessons.flatMap((lesson) => lesson.courseCodes || [])])
      .map((key) => ({ key, count: classLessons.filter((lesson) => (lesson.courseCodes || []).includes(key)).length }));
    const treeLessons = filterLessons(lessons, { ...filters, units: [], lessons: [] });
    const tree = unitTree(treeLessons, { primaryTopics, unitNames, topics: state.topics });
    const units = new Map(tree.flatMap((group) => group.units.map((unit) => [unit.key, `${group.label} Unit ${unit.unit}`])));
    const courses = [...new Set(submissions.flatMap((submission) => submission.submitterCourseCodes || []))].sort();
    const statusCounts = { "": shown.scoped.length, pending: 0, late: 0, graded: 0 };
    shown.scoped.forEach((submission) => { statusCounts[getFilterStatus(submission)] += 1; });

    return {
      state,
      topics,
      categories,
      classes,
      tree,
      creators: state.view === "analytics" ? [] : creatorOptions(),
      courses,
      hasUnassigned: submissions.some((submission) => !(submission.submitterCourseCodes || []).length),
      weeks: tally(lessons.flatMap(weekKeys)).map(({ key }) => key)
        .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
        .map((key) => { const [course, week] = key.split(":"); return { value: key, label: `${course.toUpperCase()} week ${week}` }; }),
      statusCounts,
      labels: {
        topics: new Map([...topicLabels, ...categoryLabels]),
        units,
        lessons: new Map(lessons.map((lesson) => [String(lesson.id), lesson.name || `Lesson ${lesson.id}`])),
      },
    };
  }

  // Each tab's count uses that tab's own filters, so it doesn't change with the open tab.
  function renderTabs() {
    const rowsOf = (view) => (state.view === view ? shown : filterAll(filtersForView({ ...state, view })));
    const counts = { incoming: rowsOf("incoming").incoming.length, lessons: rowsOf("lessons").lessons.length };
    VIEWS.forEach((view) => {
      const tab = element(`creator-tab-${view}`);
      const selected = state.view === view;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      tab.classList.toggle("active", selected);
      element(`creator-panel-${view}`).hidden = !selected;
      const count = element(`creator-tab-count-${view}`);
      if (count) count.textContent = view in counts ? `(${counts[view]})` : "";
    });
  }

  function renderIncoming() {
    const pageRows = pageOf(shown.incoming, currentPage);
    currentPage = pageRows.page;
    const late = shown.incoming.filter((submission) => getFilterStatus(submission) === "late").length;
    const pending = shown.incoming.filter((submission) => getFilterStatus(submission) === "pending").length;
    element("creator-results-summary").textContent =
      `${shown.incoming.length} submission${shown.incoming.length === 1 ? "" : "s"} · ${pending} pending · ${late} late`;
      const aiBtn = element("creator-bulk-ai-regrade");
      const clearBtn = element("creator-bulk-clear-manual");
      const aiCount = aiRegradeCandidates(shown.incoming).length;
      const clearCount = clearManualCandidates(shown.incoming).length;
      if (aiBtn && !batchRunning) aiBtn.textContent = `Re-run AI grading (${aiCount})`;
      if (clearBtn && !batchRunning) clearBtn.textContent = `Use AI grade (${clearCount})`;
      element("creator-export-csv").disabled = !shown.incoming.length;
      element("creator-sort").value = state.sort;
    element("creator-submissions-container").innerHTML = renderIncomingTable(pageRows.rows, {
      escapeHtml, lessonLink: submissionLessonLink, pointsFor, getStatusBadge,
    });
    element("creator-pagination").innerHTML = renderPagination(pageRows, shown.incoming.length);
  }

  function renderLessons() {
    element("created-assignments-container").innerHTML = renderLessonsTable(shown.lessons, lessonCounts(shown.scoped, getFilterStatus), {
      escapeHtml,
      lessonLink,
      topicLabel,
      showLessonFeedback: showsLessonFeedback(),
      showSimilarity: teacherView,
      emptyMessage: !lessons.length && !teacherView
        ? "You are not listed as the creator of any assignments yet."
        : lessons.length ? "No lessons match these filters." : "No assignments exist yet.",
    });
  }

  const analyticsHelpers = { escapeHtml, topicLabel };

  function renderAnalyticsTab() {
    analyticsStats = dashboardStats(shown.lessons, shown.scoped, { getFilterStatus, pointsFor });
    element("creator-analytics-container").innerHTML = renderAnalytics(analyticsStats, analyticsHelpers, analyticsViews);
  }

  // Redraws one Analytics list after its search or "Show all" changes, leaving its search box
  // (and the keyboard focus in it) alone.
  function renderAnalyticsList(key) {
    const list = element("creator-analytics-container").querySelector(`[data-analytics-list="${key}"]`);
    if (list && analyticsStats) list.innerHTML = renderRankList(analyticsStats, key, analyticsHelpers, analyticsViews[key]);
  }

  function onAnalyticsInput(event) {
    const key = event.target.dataset?.analyticsFilter;
    if (!key) return;
    analyticsViews[key] = { ...analyticsViews[key], query: event.target.value };
    renderAnalyticsList(key);
  }

  function writeUrl() {
    const { location, history } = globalThis;
    if (!location || !history?.replaceState) return;
    const query = writeFilterState(state, location.search);
    history.replaceState(history.state, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
  }

  function render() {
    shown = filterAll();
    panel.render(panelContext());
    renderTabs();
    if (state.view === "incoming") renderIncoming();
    else if (state.view === "lessons") renderLessons();
    else renderAnalyticsTab();
    writeUrl();
  }

  let batchRunning = false;
  let batchCancelled = false;
  let lastFailedBatch = null; // { mode: "ai" | "clear", items: Submission[] }

  function setBatchControls({ running, failedCount = 0 }) {
    batchRunning = running;
    element("creator-bulk-ai-regrade").disabled = running;
    element("creator-bulk-clear-manual").disabled = running;
    element("creator-bulk-stop").hidden = !running;
    const retryBtn = element("creator-bulk-retry");
    retryBtn.hidden = running || failedCount === 0;
    retryBtn.textContent = `Retry failed (${failedCount})`;
    element("creator-bulk-progress").hidden = !running;
  }

  async function runCreatorBatch(mode, explicitItems = null) {
    if (batchRunning) return;
    const status = element("creator-bulk-ai-status");
    const progress = element("creator-bulk-progress");

    const isAi = mode === "ai";
    const candidates = explicitItems
      || (isAi ? aiRegradeCandidates(shown.incoming) : clearManualCandidates(shown.incoming));

    if (!candidates.length) {
      status.textContent = isAi
        ? "Nothing to re-grade: every filtered submission is final or has an instructor grade."
        : "No filtered submissions have a manual instructor grade to clear.";
      return;
    }

    const noun = `submission${candidates.length === 1 ? "" : "s"}`;
    const prompt = isAi
      ? `Re-run AI grading on ${candidates.length} filtered ${noun}? Instructor grades and closed assignments are skipped.`
      : `Remove manual instructor grades on ${candidates.length} filtered ${noun} so AI grading applies? Closed assignments are skipped.`;
    if (!window.confirm(prompt)) return;

    batchCancelled = false;
    lastFailedBatch = null;
    progress.max = candidates.length;
    progress.value = 0;
    setBatchControls({ running: true });

    const verb = isAi ? "AI re-graded" : "Cleared manual grade for";
    const activeLabel = isAi ? "Re-grading" : "Clearing manual grade";

    const result = await runBatchGradingAction({
      items: candidates,
      isCancelled: () => batchCancelled,
      onProgress: (step, total) => {
        progress.value = step;
        status.textContent = `${activeLabel} ${step} of ${total}…`;
      },
      runItem: (submission) => (isAi
        ? requestAiRegrade({ javaURI, fetchOptions, submissionId: submission.id, batch: true })
        : clearManualGrade({
          javaURI,
          fetchOptions,
          submissionId: submission.id,
          revision: submission.grading?.revision,
        })),
    });

    if (result.failed.length) {
      lastFailedBatch = { mode, items: result.failed.map((entry) => entry.submission) };
    }
    setBatchControls({ running: false, failedCount: result.failed.length });
    render();
    status.textContent = formatBatchSummary({ verb, ...result });
  }

  // Shortcuts in the Lessons and Analytics tabs: a lesson's count opens its submissions, a
  // creator's name or a topic shows those lessons. Analytics uses no filters, so its shortcuts
  // start from cleared filters; the Lessons tab keeps the teacher's other filters.
  function onShortcut(event, { fromAnalytics = false } = {}) {
    const closest = (selector) => event.target.closest(selector);
    const summary = closest("[data-lesson-summary]");
    const similar = closest("[data-check-similarity]");
    const showLesson = closest("[data-show-lesson]");
    const creator = closest("[data-creator]");
    const topic = closest("[data-analytics-topic]");
    const more = closest("[data-analytics-more]");
    const base = fromAnalytics ? clearedFilters(state) : state;
    if (summary) {
      const lesson = lessonById(summary.dataset.lessonSummary);
      if (lesson && openLessonSummary) openLessonSummary(lesson);
    } else if (similar) {
      const lesson = lessonById(similar.dataset.checkSimilarity);
      if (lesson && teacherView) similarity.open(lesson);
    } else if (showLesson) {
      setState({ ...base, lessons: [showLesson.dataset.showLesson], units: [], status: "", view: "incoming" });
    } else if (creator) {
      setState({ ...base, creator: creator.dataset.creator, view: "lessons" });
    } else if (topic) {
      setState({ ...base, topics: [topic.dataset.analyticsTopic], view: "lessons" });
    } else if (closest("[data-show-waiting]")) {
      setState({ ...base, sort: "pending-first", view: "incoming" });
    } else if (more) {
      const key = more.dataset.analyticsMore;
      analyticsViews[key] = { ...analyticsViews[key], expanded: !analyticsViews[key]?.expanded };
      renderAnalyticsList(key);
      element("creator-analytics-container").querySelector(`[data-analytics-more="${key}"]`)?.focus();
    }
  }

  function selectTab(view) {
    state = { ...state, view };
    render();
    element(`creator-tab-${view}`).focus();
  }

  function bindInteractions() {
    panel.bind();
    element("creator-tabs").addEventListener("click", (event) => {
      const tab = event.target.closest("[data-dashboard-view]");
      if (tab) selectTab(tab.dataset.dashboardView);
    });
    // Arrow keys move between tabs, as in any tab list.
    element("creator-tabs").addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      selectTab(VIEWS[(VIEWS.indexOf(state.view) + step + VIEWS.length) % VIEWS.length]);
    });
    element("creator-bulk-ai-regrade").addEventListener("click", () => runCreatorBatch("ai"));
    element("creator-bulk-clear-manual").addEventListener("click", () => runCreatorBatch("clear"));
    element("creator-bulk-stop").addEventListener("click", () => {
      batchCancelled = true;
      element("creator-bulk-ai-status").textContent = "Stopping after the current request…";
    });
    element("creator-bulk-retry").addEventListener("click", () => {
      if (lastFailedBatch) runCreatorBatch(lastFailedBatch.mode, lastFailedBatch.items);
    });
    
    element("creator-export-csv").addEventListener("click", () => {
      downloadCsv(submissionsCsv(shown.incoming, { getFilterStatus, pointsFor }), "submissions.csv");
    });
    element("creator-submissions-container").addEventListener("click", (event) => {
      const view = event.target.closest("[data-view-submission]");
      if (view) detail.open(view.dataset.viewSubmission, shown.incoming.map((submission) => String(submission.id)));
    });
    element("creator-pagination").addEventListener("click", (event) => {
      const button = event.target.closest("[data-page]");
      if (!button || button.disabled) return;
      currentPage += button.dataset.page === "next" ? 1 : -1;
      render();
      element("creator-tabs").scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    });
    element("created-assignments-container").addEventListener("click", onShortcut);
    element("creator-analytics-container").addEventListener("click", (event) => onShortcut(event, { fromAnalytics: true }));
    element("creator-analytics-container").addEventListener("input", onAnalyticsInput);
    detail.bind();
    similarity.bind();
  }

  // Teachers manage every lesson, so the in-page heading names the teacher dashboard rather
  // than "yours". The sidebar label is static ("Teacher Dashboard"), so it never changes late.
  function showTeacherLabels() {
    element("creator-workspace-title").textContent = "All lessons";
    element("creator-workspace-description").textContent =
      "Grade incoming submissions, review every lesson and see how the class is doing.";
  }

  /**
   * @param {string} currentUsername
   * @param {{ isTeacher?: boolean }} options teachers and admins see every assignment,
   *        matching what Spring's /managed endpoints return for them
   */
  async function load(currentUsername, { isTeacher = false } = {}) {
    teacherView = isTeacher;
    if (teacherView) showTeacherLabels();
    try {
      const [assignmentsResponse, submissionsResponse, manifestResponse, titleUnit] = await Promise.all([
        fetch(managedAssignmentsUrl, fetchOptions),
        fetch(managedSubmissionsUrl, fetchOptions),
        fetch(courseManifestUrl, { cache: "no-store" }).catch(() => null),
        loadUnitOf(),
      ]);
      if (!assignmentsResponse.ok) {
        throw new Error(`Could not load managed assignments (HTTP ${assignmentsResponse.status})`);
      }
      if (!submissionsResponse.ok) {
        throw new Error(`Could not load managed submissions (HTTP ${submissionsResponse.status})`);
      }

      const assignmentData = await assignmentsResponse.json();
      const submissionData = await submissionsResponse.json();
      const manifest = manifestResponse?.ok ? await manifestResponse.json().catch(() => []) : [];
      const owned = withFrontmatterCourses(Array.isArray(assignmentData) ? assignmentData : [], manifest)
        .filter((assignment) => teacherView || (
          currentUsername
          && Array.isArray(assignment.creatorUids)
          && assignment.creatorUids.includes(currentUsername)))
        .sort((left, right) => String(left.name || "").localeCompare(String(right.name || ""), undefined, { numeric: true }));
      lessons = describeLessons(owned, { primaryTopics, unitOf: titleUnit });
      categoryLabels = new Map(lessons.flatMap((lesson) => lesson.topics.map((topic) => [topic.toLowerCase(), topic])));
      const ownedIds = new Set(lessons.map((lesson) => String(lesson.id)));
      submissions = (Array.isArray(submissionData) ? submissionData : []).filter((submission) =>
        ownedIds.has(String(submission.assignmentId)));

      const pending = submissions.filter((submission) => getFilterStatus(submission) === "pending").length;
      element("creator-dashboard-summary").textContent = `${lessons.length} ${teacherView ? "lessons" : "owned"}`
        + ` · ${submissions.length} submission${submissions.length === 1 ? "" : "s"} · ${pending} pending`;
      bindInteractions();
      render();
      element("created-assignments-content").hidden = false;
    } catch (error) {
      const errorElement = element("created-assignments-error");
      errorElement.textContent = error.message || "Unable to load creator submissions.";
      errorElement.hidden = false;
    } finally {
      element("created-assignments-loading").hidden = true;
    }
  }

  return { load };
}
