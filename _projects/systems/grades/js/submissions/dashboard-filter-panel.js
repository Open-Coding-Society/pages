// The Teacher Dashboard filter bar: search, status, created by, topic pills with OR/AND,
// the "Units & lessons" picker, Advanced filters and the active-filter chips. The picker and
// Advanced filters open as popovers over the page, so opening them never moves the tables.
// It owns no filter state: it draws the dashboard's state and reports each change through setState.
// Analytics uses no filters, so the bar is hidden there.
import {
  UNASSIGNED_COURSE, activeFilterChips, clearedFilters, filtersForView, isLessonSelected, removeFilter, searchUnitTree,
  toggleLesson, toggleUnit, unitLabel,
} from "./dashboard-filters.js";
import { createCreatorPicker } from "./dashboard-creator-picker.js";

const STATUSES = [["", "All"], ["pending", "Pending"], ["late", "Late"], ["graded", "Graded"]];
const SEARCH_PLACEHOLDERS = { incoming: "Search student or lesson" };
const ADVANCED_FILTERS = ["course", "quality", "source", "final", "activity", "teamTeach", "week"];
// What the count beside each creator's name means on each tab.
const CREATOR_NOUNS = { incoming: "submissions", lessons: "lessons" };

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
  // The picker's own search; it narrows the list without filtering the dashboard.
  let unitQuery = "";
  const creatorPicker = createCreatorPicker({
    input: element("creator-filter-creator"),
    list: element("creator-filter-creator-list"),
    escapeHtml,
    onPick: (uid) => setState({ ...getState(), creator: uid }),
  });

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

  function unitTreeHtml(state, fullTree) {
    if (!fullTree.length) return '<p class="ocs__description">No lessons match the other filters.</p>';
    const tree = searchUnitTree(fullTree, unitQuery);
    if (!tree.length) return '<p class="ocs__description">No unit or lesson matches that search.</p>';
    const searching = Boolean(unitQuery.trim());
    // Each topic is its own disclosure, closed until opened, so the picker stays short however
    // many lessons there are. With a single topic shown (one topic checked), or while searching,
    // they start open.
    return tree.map((group) => {
      const groupLessons = [...group.units.flatMap((unit) => unit.lessons), ...group.loose];
      const picked = groupLessons.filter((lesson) => isLessonSelected(state, lesson)).length;
      const parts = [
        group.units.length ? `${group.units.length} unit${group.units.length === 1 ? "" : "s"}` : "",
        `${groupLessons.length} lesson${groupLessons.length === 1 ? "" : "s"}`,
        picked ? `${picked} picked` : "",
      ].filter(Boolean).join(", ");
      const open = openGroups.has(group.key) || tree.length === 1 || searching;
      return `
      <details data-group-key="${text(group.key)}"${open ? " open" : ""}>
        <summary><strong>${text(group.label)}</strong> · ${text(parts)}</summary>
        <ul class="ocs__tree">
          ${group.units.map((unit) => {
            const picked = unit.lessons.filter((lesson) => isLessonSelected(state, lesson)).length;
            const label = unitLabel(unit);
            return `<li class="ocs__tree-item">
              <label><input type="checkbox" data-unit="${text(unit.key)}" data-focus-key="unit:${text(unit.key)}"
                ${state.units.includes(unit.key) ? "checked" : ""}
                ${picked && !state.units.includes(unit.key) ? "data-partial" : ""}> ${text(label)}</label>
              <details data-unit-key="${text(unit.key)}"${openUnits.has(unit.key) || searching ? " open" : ""}>
                <summary aria-label="Lessons in ${text(label)}">${unit.lessons.length} lesson${unit.lessons.length === 1 ? "" : "s"}${picked ? `, ${picked} picked` : ""}</summary>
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
    return ADVANCED_FILTERS.filter((key) => filters[key]).length + filters.categories.length + filters.hiddenClasses.length;
  }

  // Controls marked data-views="incoming" (or "lessons") show only on those tabs; Analytics
  // has no filters, so the whole bar hides there.
  function showControlsFor(view) {
    const form = element("creator-filters");
    form.hidden = view === "analytics";
    if (form.hidden) closePopovers();
    form.querySelectorAll("[data-views]").forEach((control) => {
      control.hidden = !control.dataset.views.split(" ").includes(view);
    });
  }

  function popovers() {
    return [...element("creator-filters").querySelectorAll("details[data-popover]")];
  }

  function closePopovers(except = null) {
    popovers().forEach((popover) => { if (popover !== except) popover.open = false; });
  }

  /**
   * Draws the panel for the dashboard's current state.
   * @param {{ state, topics, categories, classes, tree, creators, courses, hasUnassigned, weeks, statusCounts, labels }} next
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

    creatorPicker.render({ creators: next.creators, selected: state.creator, noun: CREATOR_NOUNS[state.view] || "lessons" });
    element("creator-filter-course").innerHTML = options(
      [...next.courses.map((code) => ({ value: code, label: code })),
        ...(next.hasUnassigned ? [{ value: UNASSIGNED_COURSE, label: "No course" }] : [])],
      state.course, "Any student course");
    element("creator-filter-week").innerHTML = options(next.weeks, state.week, "Any course week");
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

    // Every class starts checked; unchecking one hides lessons that are only for hidden classes.
    replaceKeepingFocus(element("creator-filter-classes"), next.classes.map(({ key, count }) =>
      checkboxPill("data-lesson-class", key, key, count, !state.hiddenClasses.includes(key))).join(""));

    replaceKeepingFocus(element("creator-filter-unit-tree"), unitTreeHtml(state, next.tree));
    markPartialUnits();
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

  // A unit with only some lessons picked shows a dash rather than an empty box.
  function markPartialUnits() {
    element("creator-filter-unit-tree").querySelectorAll("[data-partial]").forEach((box) => { box.indeterminate = true; });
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
    if (target.dataset.unitSearch != null) return;
    if (target.dataset.filter) setState({ ...state, [target.dataset.filter]: target.value });
    else if (target.dataset.topic) setState({ ...state, topics: list("topics", target.dataset.topic) });
    else if (target.dataset.category) setState({ ...state, categories: list("categories", target.dataset.category) });
    else if (target.dataset.lessonClass) {
      const code = target.dataset.lessonClass;
      setState({ ...state, hiddenClasses: target.checked
        ? state.hiddenClasses.filter((hidden) => hidden !== code)
        : [...new Set([...state.hiddenClasses, code])] });
    }
    else if (target.dataset.unit) {
      setState(toggleUnit(state, target.dataset.unit, target.checked, unitLessonIds(target.dataset.unit)));
    } else if (target.dataset.lesson) {
      const lesson = lessonById(target.dataset.lesson);
      if (lesson) setState(toggleLesson(state, lesson, target.checked, lesson.unitKey ? unitLessonIds(lesson.unitKey) : []));
    }
  }

  // Each popover's footer: Done closes it, Clear resets only the filters inside it.
  function onPopoverAction(button) {
    const state = getState();
    const popover = button.closest("details[data-popover]");
    if (button.dataset.popoverAction === "done") {
      popover.open = false;
      popover.querySelector("summary").focus();
    } else if (popover.dataset.popover === "units") {
      setState({ ...state, units: [], lessons: [] });
    } else {
      setState({ ...state, ...Object.fromEntries(ADVANCED_FILTERS.map((key) => [key, ""])), categories: [], hiddenClasses: [] });
    }
  }

  function onClick(event) {
    const state = getState();
    const status = event.target.closest("[data-status]");
    const match = event.target.closest("[data-topic-match]");
    const chip = event.target.closest("[data-remove-filter]");
    const popoverAction = event.target.closest("[data-popover-action]");
    if (popoverAction) onPopoverAction(popoverAction);
    else if (status) setState({ ...state, status: status.dataset.status });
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
    element("creator-filter-unit-search").addEventListener("input", (event) => {
      unitQuery = event.target.value;
      replaceKeepingFocus(element("creator-filter-unit-tree"), unitTreeHtml(getState(), context.tree));
      markPartialUnits();
    });
    creatorPicker.bind();
    // A popover closes on Escape (back to its button) and when the teacher clicks elsewhere.
    form.addEventListener("keydown", (event) => {
      const popover = event.key === "Escape" ? event.target.closest?.("details[data-popover]") : null;
      if (!popover?.open) return;
      event.preventDefault();
      popover.open = false;
      popover.querySelector("summary").focus();
    });
    // The path is fixed when the click starts, so a control the click redrew still counts as inside.
    document.addEventListener("click", (event) => {
      const inside = event.composedPath().find((node) => node.matches?.("details[data-popover]")) || null;
      closePopovers(inside);
    });
    // "toggle" does not bubble, so it is caught on the way down to remember which topics and units are open.
    form.addEventListener("toggle", (event) => {
      if (event.target.dataset?.popover != null) {
        // One popover at a time; a picker opens with its search ready.
        if (event.target.open) {
          closePopovers(event.target);
          event.target.querySelector("[data-popover-focus]")?.focus();
        }
        return;
      }
      const { unitKey, groupKey } = event.target.dataset || {};
      const set = unitKey ? openUnits : groupKey ? openGroups : null;
      if (!set) return;
      if (event.target.open) set.add(unitKey || groupKey);
      else set.delete(unitKey || groupKey);
    }, true);
  }

  return { bind, render };
}
