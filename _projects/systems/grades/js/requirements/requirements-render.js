// HTML for the Requirements section, as strings: pure, so node tests can check the escaping.
// Every value from Spring (names, uids, units, lesson titles and URLs) goes through escapeHtml,
// because student names and lesson titles are typed by people. Markup is OCS syntax only.
import { dateLabel, requirementTitle } from "./requirements-format.js";

/**
 * A lesson's page on this site. contentUrl is Spring's canonical page path ("csa/lesson"), so it is
 * always joined under baseUrl: a value like "javascript:..." becomes a harmless path, not a script.
 */
export function lessonHref(baseUrl, contentUrl) {
  const path = String(contentUrl ?? "").replace(/^\/+/, "");
  return `${baseUrl || ""}/${path}`;
}

/** The unit choices, "Java Unit 2 · Selection and Iteration (14 lessons)"; `unitLabel` names a key. */
export function renderUnitOptions(units, selected, escapeHtml, unitLabel = String) {
  if (!units.length) return '<option value="">No units with lessons</option>';
  return '<option value="">Choose a unit</option>' + units.map(({ unit, lessonCount }) => `
    <option value="${escapeHtml(unit)}" data-lesson-count="${Number(lessonCount) || 0}"${unit === selected ? " selected" : ""}>
      ${escapeHtml(unitLabel(unit))} (${Number(lessonCount) || 0} ${lessonCount === 1 ? "lesson" : "lessons"})
    </option>`).join("");
}

/** The chosen students, each with a remove button. */
export function renderStudentChips(students, escapeHtml) {
  if (!students.length) return '<p class="ocs__description">No students chosen yet.</p>';
  return students.map((student) => `
    <button type="button" class="ocs__btn small pill" data-remove-student="${escapeHtml(student.id)}"
      title="Remove ${escapeHtml(student.name)}" aria-label="Remove ${escapeHtml(student.name)}">
      ${escapeHtml(student.name)} <i class="fa-solid fa-xmark" aria-hidden="true"></i>
    </button>`).join("");
}

/** Search results: whole groups (class periods) first, then single people. */
export function renderSearchResults({ groups = [], people = [] }, escapeHtml) {
  const groupItems = groups.map((group) => `
    <li class="ocs__menu-item" role="option" tabindex="-1" data-add-group="${escapeHtml(group.id)}" aria-selected="false">
      <i class="fa-solid fa-users ocs__menu-icon" aria-hidden="true"></i>
      <strong class="ocs__menu-name">${escapeHtml(group.name)}${group.period ? ` · Period ${escapeHtml(group.period)}` : ""}</strong>
      <em class="ocs__menu-hint">Add all ${group.members.length}</em>
    </li>`);
  const personItems = people.map((person) => `
    <li class="ocs__menu-item" role="option" tabindex="-1" data-add-person="${escapeHtml(person.id)}" aria-selected="false">
      <i class="fa-solid fa-user ocs__menu-icon" aria-hidden="true"></i>
      <strong class="ocs__menu-name">${escapeHtml(person.name)}</strong>
      <em class="ocs__menu-hint">${escapeHtml(person.uid)}</em>
    </li>`);
  const items = [...groupItems, ...personItems];
  return items.length ? items.join("") : '<li class="ocs__menu-foot" role="presentation">No students or groups match.</li>';
}

/** The requirement list: each one selects its progress, with Edit and Delete. */
export function renderRequirementList(requirements, selectedId, escapeHtml, unitLabel = String) {
  if (!requirements.length) {
    return '<p class="ocs__description">No requirements yet. Create one above.</p>';
  }
  return `<ul class="ocs__stack" role="list">${requirements.map((requirement) => {
    const selected = requirement.id === selectedId;
    const due = requirement.dueDate ? ` · due ${escapeHtml(dateLabel(requirement.dueDate))}` : "";
    return `
    <li class="ocs__links">
      <button type="button" class="ocs__btn medium${selected ? " accent fill" : ""}" data-select-requirement="${escapeHtml(requirement.id)}"
        aria-pressed="${selected}">${escapeHtml(requirementTitle(requirement, unitLabel))}</button>
      <span class="ocs__description">${requirement.studentCount} ${requirement.studentCount === 1 ? "student" : "students"}${due}</span>
      <button type="button" class="ocs__btn small" data-edit-requirement="${escapeHtml(requirement.id)}">
        <i class="fa-solid fa-pen" aria-hidden="true"></i> Edit</button>
      <button type="button" class="ocs__btn small" data-delete-requirement="${escapeHtml(requirement.id)}">
        <i class="fa-solid fa-trash" aria-hidden="true"></i> Delete</button>
    </li>`;
  }).join("")}</ul>`;
}

function renderLessons(row, baseUrl, escapeHtml) {
  if (!row.lessons.length) return '<span class="ocs__description">None yet</span>';
  const items = row.lessons.map((lesson) => `
        <li><a href="${escapeHtml(lessonHref(baseUrl, lesson.contentUrl))}">${escapeHtml(lesson.name || lesson.contentUrl)}</a>
          ${lesson.firstSubmittedAt ? `<span class="ocs__description">${escapeHtml(dateLabel(lesson.firstSubmittedAt))}</span>` : ""}
          ${lesson.late ? '<b class="ocs__status-pill ocs__status-pill--warn">Late</b>' : ""}</li>`).join("");
  return `
      <details>
        <summary>${row.lessons.length} ${row.lessons.length === 1 ? "lesson" : "lessons"}</summary>
        <ul>${items}</ul>
      </details>`;
}

/** The progress table from formatProgress(): student, "x of N", status pill, late marker, lessons. */
export function renderProgressTable(formatted, baseUrl, escapeHtml) {
  if (!formatted.counts.total) return '<p class="ocs__description">No students are assigned this requirement.</p>';
  if (!formatted.rows.length) return '<p class="ocs__description">Every student has met this requirement.</p>';
  const rows = formatted.rows.map((row) => `
    <tr>
      <td><strong>${escapeHtml(row.name || row.uid)}</strong><br><span class="ocs__description">${escapeHtml(row.uid)}</span></td>
      <td>${escapeHtml(row.label)}</td>
      <td>${row.status === "met"
        ? '<b class="ocs__status-pill ocs__status-pill--good">Met</b>'
        : `<b class="ocs__status-pill ocs__status-pill--bad">Not met</b> <span class="ocs__description">${row.shortBy} short</span>`}
        ${row.lateCount ? `<b class="ocs__status-pill ocs__status-pill--warn">${row.lateCount} late</b>` : ""}</td>
      <td>${renderLessons(row, baseUrl, escapeHtml)}</td>
    </tr>`).join("");
  return `
  <div class="ocs__table-wrap">
    <table class="ocs__table">
      <thead><tr><th scope="col">Student</th><th scope="col">Lessons</th><th scope="col">Status</th><th scope="col">Lessons that counted</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}
