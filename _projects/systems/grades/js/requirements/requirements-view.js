// The Requirements section of /submissions (teachers and admins): create, edit and delete
// "complete any N lessons of a unit" requirements, and read each student's progress.
// Requests go through RequirementsApi; text and HTML come from requirements-format.js and
// requirements-render.js. This module only wires them to the include's elements.
import {
  createUnitLabel, formatProgress, mergeStudents, requirementBody, requirementTitle,
} from "./requirements-format.js";
import {
  renderProgressTable, renderRequirementList, renderSearchResults, renderStudentChips, renderUnitOptions,
} from "./requirements-render.js";

const SEARCH_DELAY_MS = 250;
const SEARCH_MIN_LENGTH = 2;

/**
 * @param {{ root: HTMLElement, api: import("./requirements-api.js").RequirementsApi,
 *           escapeHtml: (value: unknown) => string, baseUrl: string,
 *           primaryTopics?: string[], unitNames?: Record<string, Record<string, string>> }} options
 *   primaryTopics and unitNames are Topics' topics_primary.yml and topics_units.yml, to name units.
 * @returns {Promise<void>} once the list has loaded (or its error is shown)
 */
export function mountRequirements({ root, api, escapeHtml, baseUrl, primaryTopics = [], unitNames = {} }) {
  const unitLabel = createUnitLabel({ primaryTopics, unitNames });
  const title = (requirement) => requirementTitle(requirement, unitLabel);
  const $ = (id) => root.querySelector(`#${id}`);
  const form = $("requirement-form");
  const unit = $("requirement-unit");
  const count = $("requirement-count");
  const due = $("requirement-due");
  const search = $("requirement-student-search");
  const results = $("requirement-student-results");
  const chips = $("requirement-students");
  const formStatus = $("requirement-form-status");
  const listError = $("requirements-error");
  const progressPanel = $("requirement-progress-panel");

  const state = {
    requirements: [], units: [], unitsLoaded: false, pendingUnit: "", students: [], found: { groups: [], people: [] },
    editingId: null, selectedId: null, filter: "all", progress: [],
  };
  let searchTimer = null;
  let searchNumber = 0;

  const showError = (element, error) => {
    element.textContent = error ? String(error.message || error) : "";
    element.hidden = !error;
  };

  function drawStudents() {
    chips.innerHTML = renderStudentChips(state.students, escapeHtml);
  }

  function drawList() {
    $("requirements-list").innerHTML = renderRequirementList(state.requirements, state.selectedId, escapeHtml, unitLabel);
  }

  function drawProgress() {
    const requirement = state.requirements.find((item) => item.id === state.selectedId);
    progressPanel.hidden = !requirement;
    if (!requirement) return;
    const formatted = formatProgress(state.progress, state.filter);
    $("requirement-progress-title").textContent = title(requirement);
    $("requirement-progress-summary").textContent =
      `${formatted.counts.met} of ${formatted.counts.total} met · ${formatted.counts.short} short`;
    $("requirement-progress").innerHTML = renderProgressTable(formatted, baseUrl, escapeHtml);
    root.querySelectorAll("[data-progress-filter]").forEach((button) => {
      const pressed = button.dataset.progressFilter === state.filter;
      button.setAttribute("aria-pressed", String(pressed));
      button.classList.toggle("fill", pressed);
    });
  }

  // Units are read once: they change only when the Pages sync runs.
  async function loadUnits() {
    unit.innerHTML = '<option value="">Loading units…</option>';
    unit.disabled = true;
    try {
      state.units = await api.units();
      state.unitsLoaded = true;
      drawUnits(state.pendingUnit);
    } catch (error) {
      unit.innerHTML = '<option value="">Units could not load</option>';
      showError(formStatus, error);
    }
  }

  // An Edit while units are still loading keeps its unit until they arrive.
  function drawUnits(selected = "") {
    state.pendingUnit = selected;
    if (!state.unitsLoaded) return;
    unit.innerHTML = renderUnitOptions(state.units, selected, escapeHtml, unitLabel);
    unit.disabled = !state.units.length;
  }

  async function loadList() {
    try {
      state.requirements = await api.list();
      showError(listError, null);
    } catch (error) {
      state.requirements = [];
      showError(listError, error);
    }
    if (!state.requirements.some((item) => item.id === state.selectedId)) state.selectedId = null;
    drawList();
    drawProgress();
  }

  async function select(id) {
    state.selectedId = id;
    state.progress = [];
    drawList();
    drawProgress();
    $("requirement-progress").innerHTML = '<p class="ocs__description">Loading progress…</p>';
    try {
      state.progress = await api.progress(id);
      if (state.selectedId === id) drawProgress();
    } catch (error) {
      $("requirement-progress").innerHTML = "";
      showError(listError, error);
    }
  }

  function resetForm() {
    state.editingId = null;
    state.students = [];
    form.reset();
    $("requirement-form-title").textContent = "New requirement";
    $("requirement-submit").textContent = "Create requirement";
    $("requirement-cancel").hidden = true;
    drawStudents();
    drawUnits();
  }

  function startEdit(id) {
    const requirement = state.requirements.find((item) => item.id === id);
    if (!requirement) return;
    state.editingId = id;
    state.students = mergeStudents([], requirement.students);
    count.value = requirement.requiredCount;
    due.value = requirement.dueDate || "";
    $("requirement-form-title").textContent = `Edit: ${title(requirement)}`;
    $("requirement-submit").textContent = "Save changes";
    $("requirement-cancel").hidden = false;
    showError(formStatus, null);
    drawStudents();
    drawUnits(requirement.unit);
    form.scrollIntoView?.({ block: "start" });
  }

  async function save(event) {
    event.preventDefault();
    const chosenUnit = state.units.find((item) => item.unit === unit.value);
    const { body, error } = requirementBody({
      unit: unit.value, requiredCount: count.value, dueDate: due.value,
      students: state.students, lessonCount: chosenUnit?.lessonCount,
    });
    if (error) {
      showError(formStatus, error);
      return;
    }
    const submit = $("requirement-submit");
    submit.disabled = true;
    try {
      const saved = state.editingId ? await api.update(state.editingId, body) : await api.create(body);
      showError(formStatus, null);
      resetForm();
      await loadList();
      await select(saved.id);
    } catch (failure) {
      showError(formStatus, failure);
    } finally {
      submit.disabled = false;
    }
  }

  async function remove(id) {
    const requirement = state.requirements.find((item) => item.id === id);
    if (!requirement || !globalThis.confirm?.(`Delete "${title(requirement)}"? Students keep their work.`)) return;
    try {
      await api.remove(id);
      if (state.editingId === id) resetForm();
      await loadList();
    } catch (error) {
      showError(listError, error);
    }
  }

  async function runSearch(text) {
    const number = ++searchNumber;
    const [groups, people] = await Promise.allSettled([api.searchGroups(text), api.searchPeople(text)]);
    if (number !== searchNumber) return; // a newer search is on its way
    state.found = {
      groups: groups.status === "fulfilled" ? groups.value : [],
      people: people.status === "fulfilled" ? people.value : [],
    };
    results.innerHTML = renderSearchResults(state.found, escapeHtml);
    results.hidden = false;
    search.setAttribute("aria-expanded", "true");
  }

  function closeResults() {
    results.hidden = true;
    search.setAttribute("aria-expanded", "false");
  }

  function addFromResults(target) {
    const groupId = target.closest("[data-add-group]")?.dataset.addGroup;
    const personId = target.closest("[data-add-person]")?.dataset.addPerson;
    const group = state.found.groups.find((item) => String(item.id) === groupId);
    const person = state.found.people.find((item) => String(item.id) === personId);
    const added = group ? group.members : person ? [person] : [];
    if (!added.length) return;
    state.students = mergeStudents(state.students, added);
    drawStudents();
    search.value = "";
    closeResults();
    search.focus();
  }

  form.addEventListener("submit", save);
  $("requirement-cancel").addEventListener("click", resetForm);
  search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const text = search.value.trim();
    if (text.length < SEARCH_MIN_LENGTH) {
      closeResults();
      return;
    }
    searchTimer = setTimeout(() => runSearch(text), SEARCH_DELAY_MS);
  });
  search.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeResults();
    if (event.key === "Enter") event.preventDefault(); // Enter never submits the form from the search box
    if (event.key === "ArrowDown" && !results.hidden) {
      event.preventDefault();
      results.querySelector('[role="option"]')?.focus();
    }
  });
  results.addEventListener("click", (event) => addFromResults(event.target));
  // Keyboard: arrows move between options, Enter or Space adds one, Escape goes back to the search box.
  results.addEventListener("keydown", (event) => {
    const options = [...results.querySelectorAll('[role="option"]')];
    const index = options.indexOf(event.target);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = index + (event.key === "ArrowDown" ? 1 : -1);
      (next < 0 ? search : options[Math.min(next, options.length - 1)])?.focus();
    } else if ((event.key === "Enter" || event.key === " ") && index >= 0) {
      event.preventDefault();
      addFromResults(event.target);
    } else if (event.key === "Escape") {
      closeResults();
      search.focus();
    }
  });
  chips.addEventListener("click", (event) => {
    const id = event.target.closest("[data-remove-student]")?.dataset.removeStudent;
    if (id === undefined) return;
    state.students = state.students.filter((student) => String(student.id) !== id);
    drawStudents();
  });
  $("requirements-list").addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.dataset.selectRequirement) select(target.dataset.selectRequirement);
    if (target.dataset.editRequirement) startEdit(target.dataset.editRequirement);
    if (target.dataset.deleteRequirement) remove(target.dataset.deleteRequirement);
  });
  root.querySelectorAll("[data-progress-filter]").forEach((button) => button.addEventListener("click", () => {
    state.filter = button.dataset.progressFilter;
    drawProgress();
  }));

  resetForm();
  loadUnits();
  return loadList();
}
