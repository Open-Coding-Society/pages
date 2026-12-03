// The Teacher Dashboard filter bar: search, status, created by, topic pills with OR/AND,
// the "Units & lessons" picker, Advanced filters and the active-filter chips.
// It owns no state: it draws the dashboard's state and reports each change through setState.
import {
  UNASSIGNED_COURSE, activeFilterChips, clearedFilters, filtersForView, isLessonSelected, removeFilter, toggleLesson,
  toggleUnit,
} from "./dashboard-filters.js";

const STATUSES = [["", "All"], ["pending", "Pending"], ["late", "Late"], ["graded", "Graded"]];
const SEARCH_PLACEHOLDERS = { incoming: "Search student or lesson" };
const ADVANCED_FILTERS = ["course", "quality", "source", "final", "lessonCourse", "activity", "teamTeach", "week"];

/**
 * Replaces a container's markup and puts focus back on the control that had it, matched by
 * data-focus-key, so keyboard users keep their place when the filters redraw.
 */
function replaceKeepingFocus(container, html) {
  const active = document.activeElement;
  const key = active && container.contains(active) ? active.dataset?.focusKey : null;
  container.innerHTML = html;
  if (key) container.querySelector(`[data-focus-key="${CSS.escape(key)}"]`)?.focus();
}

/**
 * @param {{ escapeHtml: Function, getState: () => object, setState: (next: object) => void }} options
 */
export function createFilterPanel({ escapeHtml, getState, setState }) {
  const element = (id) => document.getElementById(id);
  const text = (value) => escapeHtml(String(value ?? ""));
  // Disclosures the teacher opened, kept open across redraws.
  const openUnits = new Set();
  const openGroups = new Set();
  let context = { tree: [], labels: {} };

  function pill(attributes, label, selected) {
    return `<button type="button" class="ocs__btn small pill accent${selected ? " fill" : ""}" ${attributes}
      aria-pressed="${selected}">${text(label)}</button>`;
  }

  function checkboxPill(attribute, key, label, count, checked) {
    return `<label class="ocs__btn small pill accent${checked ? " fill" : ""}">`
      + `<input type="checkbox" ${attribute}="${text(key)}" data-focus-key="${attribute}:${text(key)}" ${checked ? "checked" : ""}>`
      + ` ${text(label)} (${count})</label>`;
  }

  function options(list, selected, emptyLabel) {
    const values = list.some((option) => option.value === selected) || !selected
      ? list : [...list, { value: selected, label: selected }];
    return `<option value="">${text(emptyLabel)}</option>`
      + values.map((option) => `<option value="${text(option.value)}"${option.value === selected ? " selected" : ""}>${text(option.label)}</option>`).join("");
  }

  function lessonCheckbox(state, lesson) {
    return `<li class="ocs__tree-item"><label><input type="checkbox" data-lesson="${text(lesson.id)}"
      data-focus-key="lesson:${text(lesson.id)}" ${isLessonSelected(state, lesson) ? "checked" : ""}>
      ${text(lesson.title || lesson.name || "Untitled assignment")}</label></li>`;
  }

  function unitTreeHtml(state, tree) {
    if (!tree.length) return '<p class="ocs__description">No lessons match the other filters.</p>';
    // Each topic is its own disclosure, closed until opened, so the picker stays short however
    // many lessons there are. With a single topic shown (one topic checked) it starts open.
    return tree.map((group) => {
      const groupLessons = [...group.units.flatMap((unit) => unit.lessons), ...group.loose];
      const picked = groupLessons.filter((lesson) => isLessonSelected(state, lesson)).length;
      const parts = [
        group.units.length ? `${group.units.length} unit${group.units.length === 1 ? "" : "s"}` : "",
        `${groupLessons.length} lesson${groupLessons.length === 1 ? "" : "s"}`,
        picked ? `${picked} picked` : "",
      ].filter(Boolean).join(", ");
      const open = openGroups.has(group.key) || tree.length === 1;
      return `
      <details data-group-key="${text(group.key)}"${open ? " open" : ""}>
        <summary><strong>${text(group.label)}</strong> · ${text(parts)}</summary>
        <ul class="ocs__tree">
          ${group.units.map((unit) => {
            const picked = unit.lessons.filter((lesson) => isLessonSelected(state, lesson)).length;
            const label = `Unit ${unit.unit}${unit.name ? ` · ${unit.name}` : ""}`;
            return `<li class="ocs__tree-item">
              <label><input type="checkbox" data-unit="${text(unit.key)}" data-focus-key="unit:${text(unit.key)}"
                ${state.units.includes(unit.key) ? "checked" : ""}
                ${picked && !state.units.includes(unit.key) ? "data-partial" : ""}> ${text(label)}</label>
              <details data-unit-key="${text(unit.key)}"${openUnits.has(unit.key) ? " open" : ""}>
                <summary aria-label="Lessons in ${text(label)}">${unit.lessons.length} lessons${picked ? `, ${picked} picked` : ""}</summary>
                <ul class="ocs__tree">${unit.lessons.map((lesson) => lessonCheckbox(state, lesson)).join("")}</ul>
              </details>
            </li>`;
          }).join("")}
          ${group.loose.map((lesson) => lessonCheckbox(state, lesson)).join("")}
        </ul>
      </details>`;
    }).join("");
  }

  // Counts only the advanced filters the open tab uses.
  function advancedCount(state) {
    const filters = filtersForView(state);
    return ADVANCED_FILTERS.filter((key) => filters[key]).length + filters.categories.length;
  }

  // Controls marked data-views="incoming" (or "lessons analytics") show only on those tabs.
  function showControlsFor(view) {
    element("creator-filters").querySelectorAll("[data-views]").forEach((control) => {
      control.hidden = !control.dataset.views.split(" ").includes(view);
    });
  }

  /**
   * Draws the panel for the dashboard's current state.
   * @param {{ state, topics, categories, tree, creators, courses, hasUnassigned, weeks, statusCounts, labels }} next
   */
  function render(next) {
    context = next;
    const { state } = next;

    showControlsFor(state.view);
    const search = element("creator-filter-search");
    if (document.activeElement !== search) search.value = state.query;
    search.placeholder = SEARCH_PLACEHOLDERS[state.view] || "Search lessons";
    search.setAttribute("aria-label", search.placeholder);

    replaceKeepingFocus(element("creator-filter-status"), STATUSES.map(([value, label]) =>
      pill(`data-status="${value}" data-focus-key="status:${value}"`, `${label} (${next.statusCounts[value] ?? 0})`, state.status === value)).join(""));

    element("creator-filter-creator").innerHTML = options(
      next.creators.map(({ uid, count }) => ({ value: uid, label: `${uid} (${count} lesson${count === 1 ? "" : "s"})` })),
      state.creator, "Created by anyone");
    element("creator-filter-course").innerHTML = options(
      [...next.courses.map((code) => ({ value: code, label: code })),
        ...(next.hasUnassigned ? [{ value: UNASSIGNED_COURSE, label: "No course" }] : [])],
      state.course, "Any student course");
    element("creator-filter-week").innerHTML = options(next.weeks, state.week, "Any course week");
    element("creator-filter-lessonCourse").innerHTML = options(
      next.lessonCourses.map((code) => ({ value: code, label: code })), state.lessonCourse, "Any lesson course");
    ["quality", "source", "final", "teamTeach", "activity"].forEach((key) => { element(`creator-filter-${key}`).value = state[key]; });

    document.querySelectorAll("[data-topic-match]").forEach((button) => {
      const selected = button.value === state.match;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("fill", selected);
    });
    replaceKeepingFocus(element("creator-filter-topics"), next.topics.length
      ? next.topics.map(({ key, label, count }) => checkboxPill("data-topic", key, label, count, state.topics.includes(key))).join("")
      : '<span class="ocs__description">No topics on these lessons.</span>');
    replaceKeepingFocus(element("creator-filter-categories"), next.categories.length
      ? next.categories.map(({ key, label, count }) => checkboxPill("data-category", key, label, count, state.categories.includes(key))).join("")
      : '<span class="ocs__description">No other categories.</span>');

    replaceKeepingFocus(element("creator-filter-unit-tree"), unitTreeHtml(state, next.tree));
    element("creator-filter-unit-tree").querySelectorAll("[data-partial]").forEach((box) => { box.indeterminate = true; });
    const picked = state.units.length + state.lessons.length;
    element("creator-units-count").textContent = picked ? `(${picked} picked)` : "";
    const advanced = advancedCount(state);
    element("creator-advanced-count").textContent = advanced ? `(${advanced})` : "";

    const chips = activeFilterChips(state, next.labels);
    replaceKeepingFocus(element("creator-active-filters"), chips.map((chip, index) =>
      `<button type="button" class="ocs__btn small pill" data-remove-filter="${index}" data-focus-key="chip:${index}"
        aria-label="Remove filter ${text(chip.label)}">${text(chip.label)} ×</button>`).join(""));
    element("creator-active-filters").hidden = chips.length === 0;
  }

  function unitLessonIds(key) {
    for (const group of context.tree) {
      const unit = group.units.find((candidate) => candidate.key === key);
      if (unit) return unit.lessons.map((lesson) => String(lesson.id));
    }
    return [];
  }

  function lessonById(id) {
    for (const group of context.tree) {
      const lessons = [...group.units.flatMap((unit) => unit.lessons), ...group.loose];
      const lesson = lessons.find((candidate) => String(candidate.id) === id);
      if (lesson) return lesson;
    }
    return null;
  }

  function onChange(event) {
    const target = event.target;
    const state = getState();
    const list = (key, value) => (target.checked
      ? [...new Set([...state[key], value])]
      : state[key].filter((current) => current !== value));
    if (target.dataset.filter) setState({ ...state, [target.dataset.filter]: target.value });
    else if (target.dataset.topic) setState({ ...state, topics: list("topics", target.dataset.topic) });
    else if (target.dataset.category) setState({ ...state, categories: list("categories", target.dataset.category) });
    else if (target.dataset.unit) {
      setState(toggleUnit(state, target.dataset.unit, target.checked, unitLessonIds(target.dataset.unit)));
    } else if (target.dataset.lesson) {
      const lesson = lessonById(target.dataset.lesson);
      if (lesson) setState(toggleLesson(state, lesson, target.checked, lesson.unitKey ? unitLessonIds(lesson.unitKey) : []));
    }
  }

  function onClick(event) {
    const state = getState();
    const status = event.target.closest("[data-status]");
    const match = event.target.closest("[data-topic-match]");
    const chip = event.target.closest("[data-remove-filter]");
    if (status) setState({ ...state, status: status.dataset.status });
    else if (match) setState({ ...state, match: match.value });
    else if (chip) {
      const removed = activeFilterChips(state, context.labels)[Number(chip.dataset.removeFilter)];
      if (removed) setState(removeFilter(state, removed));
    } else if (event.target.closest("[data-clear-filters]")) setState(clearedFilters(state));
  }

  function bind() {
    const form = element("creator-filters");
    form.addEventListener("submit", (event) => event.preventDefault());
    form.addEventListener("change", onChange);
    form.addEventListener("click", onClick);
    element("creator-filter-search").addEventListener("input", (event) => setState({ ...getState(), query: event.target.value }));
    // "toggle" does not bubble, so it is caught on the way down to remember which topics and units are open.
    form.addEventListener("toggle", (event) => {
      const { unitKey, groupKey } = event.target.dataset || {};
      const set = unitKey ? openUnits : groupKey ? openGroups : null;
      if (!set) return;
      if (event.target.open) set.add(unitKey || groupKey);
      else set.delete(unitKey || groupKey);
    }, true);
  }

  return { bind, render };
}
