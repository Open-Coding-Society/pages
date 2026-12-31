// Step 1 of Build with AI: what the page is for. Every kind of page people make here is a tile, theirs
// first; the box finds one by any word for it, and words no kind knows are a kind of their own.
import { AiKinds } from './ai-kinds.js';
import { PageLooks } from './page-looks.js';
import { el, icon } from './editor-fields.js';

export class AiKindStep {
  #deps;
  #tiles = new Map();
  key = 'kind';

  // choices: an AiChoices. onPick(): a kind was picked, so go on.
  constructor({ doc, registry, say, choices, onPick }) {
    this.#deps = { doc, registry, say, choices, onPick };
    this.search = el(doc, 'input', { class: 'ocs__input ui-builder-ai-search', id: 'ui-ai-kind', type: 'search', autocomplete: 'off', placeholder: say('ai_kind_example'), maxlength: 60 });
    this.grid = el(doc, 'div', { class: 'ui-builder-ai-kinds', role: 'group', 'aria-label': say('ai_kind_search') });
    for (const kind of [...AiKinds.list(registry), AiKinds.find(registry, AiKinds.OTHER)]) this.#tiles.set(kind.key, this.#tile(kind));
    this.element = el(doc, 'div', { class: 'ocs__stack' }, el(doc, 'div', { class: 'ocs__field' }, el(doc, 'label', { class: 'ocs__label', for: 'ui-ai-kind' }, say('ai_kind_search')), this.search), this.grid);
    this.search.value = choices.values.other;
    this.search.addEventListener('input', () => this.#filter());
    this.search.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const [first] = this.#found();
      if (this.search.value.trim() && first) this.#pick(first);
    });
    this.order([]);
  }

  #tile(kind) {
    const { doc, registry, choices } = this.#deps;
    const look = PageLooks.list(registry).find(({ key }) => key === kind.look);
    const peek = (on) => () => choices.peek(on ? { kind: kind.key } : {});
    const label = el(doc, 'strong', { class: 'ocs__hub-card-title' }, kind.label);
    const button = el(doc, 'button', {
      type: 'button', class: `ocs__hub-card ui-builder-ai-tile ocs__accent--${look ? look.accent : 'theme'}`, 'data-kind': kind.key,
      onclick: () => this.#pick(kind.key), onmouseenter: peek(true), onmouseleave: peek(false), onfocus: peek(true), onblur: peek(false),
    }, icon(doc, kind.icon), label, el(doc, 'p', null, kind.help));
    return { kind, button, label };
  }

  #found() {
    const kinds = AiKinds.list(this.#deps.registry, this.courses);
    const found = AiKinds.search(kinds, this.search.value).map(({ key }) => key);
    // Words that name no kind exactly may still be a kind of their own.
    return this.search.value.trim() ? [...found, AiKinds.OTHER] : found;
  }

  #filter() {
    const { say } = this.#deps;
    const words = this.search.value.trim();
    const other = this.#tiles.get(AiKinds.OTHER);
    other.label.textContent = words ? say('ai_kind_other', { words }) : other.kind.label;
    const found = this.#found();
    this.grid.replaceChildren(...found.map((key) => this.#tiles.get(key).button));
    if (!words) this.grid.append(other.button);
  }

  // courses: the codes of the person's classes; what those make comes first.
  order(courses) {
    this.courses = courses;
    this.#filter();
  }

  #pick(kind) {
    const { choices, onPick } = this.#deps;
    choices.peek();
    choices.set({ kind, other: kind === AiKinds.OTHER ? this.search.value.trim() : '', ...(kind === choices.values.kind ? {} : { parts: null, look: '', accent: '' }) });
    onPick();
  }

  shown() {
    const { kind, other } = this.#deps.choices.values;
    if (other && !this.search.value) { this.search.value = other; this.#filter(); }
    for (const [key, { button }] of this.#tiles) button.classList.toggle('ocs__hub-card--selected', key === kind);
  }
}
