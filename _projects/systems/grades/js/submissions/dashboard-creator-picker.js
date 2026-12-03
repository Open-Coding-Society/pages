// The Teacher Dashboard's "Created by" search box: a combobox that suggests lesson creators
// as the teacher types, each with a count from the open tab (submissions on Incoming, lessons
// on Lessons). It replaces a <select> that listed every creator in one long column.
// It owns no filter state: picking or clearing a creator goes through onPick.
import { matchingCreators } from "./dashboard-filters.js";

// Suggestions shown at once; the search narrows the rest.
const SUGGESTION_LIMIT = 50;

/**
 * @param {{ input: HTMLInputElement, list: HTMLElement, escapeHtml: Function,
 *           onPick: (uid: string) => void }} options
 */
export function createCreatorPicker({ input, list, escapeHtml, onPick }) {
  const text = (value) => escapeHtml(String(value ?? ""));
  let creators = [];
  let selected = "";
  let noun = "lessons";
  let shown = [];
  let highlighted = -1;

  const isOpen = () => !list.hidden;

  function close() {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    highlighted = -1;
  }

  function drawList() {
    shown = matchingCreators(creators, input.value === selected ? "" : input.value);
    const visible = shown.slice(0, SUGGESTION_LIMIT);
    highlighted = Math.min(highlighted, visible.length - 1);
    const hidden = shown.length - visible.length;
    list.innerHTML = visible.length
      ? visible.map(({ uid, count }, index) => `
        <li role="option" id="creator-option-${index}" class="ocs__menu-item" data-creator-option="${text(uid)}"
          aria-selected="${index === highlighted}">
          <i class="fa-solid fa-user ocs__menu-icon" aria-hidden="true"></i>
          <strong class="ocs__menu-name">${text(uid)}${uid === selected ? " ✓" : ""}</strong>
          <em class="ocs__menu-hint">${count} ${count === 1 ? noun.replace(/s$/, "") : noun}</em>
        </li>`).join("")
        + (hidden ? `<li class="ocs__menu-foot" role="presentation">${hidden} more: keep typing to narrow</li>` : "")
      : '<li class="ocs__menu-foot" role="presentation">No creator matches that search.</li>';
    if (highlighted >= 0) input.setAttribute("aria-activedescendant", `creator-option-${highlighted}`);
    else input.removeAttribute("aria-activedescendant");
  }

  function open() {
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    drawList();
  }

  function pick(uid) {
    close();
    input.value = uid;
    onPick(uid);
  }

  function move(step) {
    const count = Math.min(shown.length, SUGGESTION_LIMIT);
    if (!count) return;
    highlighted = (highlighted + step + count) % count;
    drawList();
    list.querySelector(`#creator-option-${highlighted}`)?.scrollIntoView?.({ block: "nearest" });
  }

  function onKeydown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen()) open();
      move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter") {
      // Enter never submits the filter form; it picks the highlighted (or only) creator.
      event.preventDefault();
      const choice = shown[highlighted] || (shown.length === 1 ? shown[0] : null);
      if (isOpen() && choice) pick(choice.uid);
    } else if (event.key === "Escape" && isOpen()) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  function onInput() {
    highlighted = -1;
    // Emptying the box (typing or the search field's ×) clears the filter straight away.
    if (!input.value && selected) onPick("");
    open();
  }

  function bind() {
    input.addEventListener("focus", open);
    input.addEventListener("input", onInput);
    input.addEventListener("keydown", onKeydown);
    // A leftover half-typed name goes back to the chosen creator, so the box never shows a
    // filter that is not applied.
    input.addEventListener("blur", () => {
      close();
      input.value = selected;
    });
    // mousedown, not click: picking must happen before the input's blur closes the list.
    list.addEventListener("mousedown", (event) => {
      const option = event.target.closest("[data-creator-option]");
      event.preventDefault();
      if (option) pick(option.dataset.creatorOption);
    });
  }

  /**
   * @param {{ creators: { uid: string, count: number }[], selected: string, noun: string }} next
   */
  function render(next) {
    creators = next.creators;
    selected = next.selected;
    noun = next.noun;
    if (document.activeElement !== input) input.value = selected;
    if (isOpen()) drawList();
  }

  return { bind, render, close };
}
