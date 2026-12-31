// Step 4 of Build with AI: the page's color. A card is filled with the tone this visitor's own theme
// gives that color; under the mouse it lifts, says what the color is good for, and puts the page and
// the whole screen in it.
import { el, icon } from './editor-fields.js';

export class AiColorStep {
  #choices;
  #cards = new Map();
  key = 'color';

  constructor({ doc, registry, say, choices }) {
    this.#choices = choices;
    const field = registry.page_fields.find(({ id }) => id === 'accent');
    const moods = registry.ai.moods || {};
    for (const { value, label } of field.options) {
      const peek = (on) => () => choices.peek(on ? { accent: value } : {});
      this.#cards.set(value, el(doc, 'button', {
        type: 'button', class: `ocs__hub-card ocs__hub-card--color ocs__accent--${value}`, 'data-color': value, 'aria-pressed': 'false',
        onclick: () => { choices.set({ accent: value }); this.shown(); }, onmouseenter: peek(true), onmouseleave: peek(false), onfocus: peek(true), onblur: peek(false),
      }, icon(doc, 'fa-circle-check'), el(doc, 'strong', { class: 'ocs__hub-card-title' }, label), el(doc, 'p', null, moods[value] || '')));
    }
    this.element = el(doc, 'div', { class: 'ui-builder-ai-colors', role: 'group', 'aria-label': say('ai_color') }, [...this.#cards.values()]);
  }

  shown() {
    const picked = this.#choices.values.accent || this.#choices.accent;
    for (const [value, card] of this.#cards) {
      card.classList.toggle('ocs__hub-card--selected', value === picked);
      card.setAttribute('aria-pressed', String(value === picked));
    }
  }
}
