// Step 3 of Build with AI: a look for the page. Each one is the person's own page drawn in it, and a
// card under the mouse scrolls its page and puts that look on the big one beside the steps.
import { AiPreview } from './editor-ai-preview.js';
import { AiSample } from './ai-sample.js';
import { el, icon } from './editor-fields.js';
import { PageLooks } from './page-looks.js';

export class AiLookStep {
  #deps;
  #cards = new Map();
  key = 'look';

  // draw: what AiPreview needs. sample(choices): the page to draw. onSay(words): what the look under the
  // mouse is like, or '' when the mouse left.
  constructor({ doc, registry, say, choices, draw, sample, onSay = () => {} }) {
    this.#deps = { registry, choices, sample };
    for (const look of PageLooks.list(registry)) {
      const preview = new AiPreview({ ...draw, className: 'ui-builder-ai-page--card' });
      const button = el(doc, 'button', { type: 'button', class: 'ui-builder-ai-cover', 'aria-pressed': 'false', onclick: () => { choices.set({ look: look.key, accent: '' }); choices.peek(); this.shown(); } }, look.label);
      const over = (on) => () => { choices.peek(on ? { look: look.key } : {}); preview.look(on ? this.#lastSection() : ''); onSay(on ? look.help : ''); };
      const card = el(doc, 'div', { class: `ocs__hub-card ui-builder-ai-look ocs__accent--${look.accent}`, 'data-look': look.key, onmouseenter: over(true), onmouseleave: over(false) },
        preview.element, icon(doc, 'fa-circle-check'), button);
      button.addEventListener('focus', over(true));
      button.addEventListener('blur', over(false));
      this.#cards.set(look.key, { look, card, button, preview });
    }
    this.element = el(doc, 'div', { class: 'ui-builder-ai-looks', role: 'group', 'aria-label': say('ai_look') }, [...this.#cards.values()].map(({ card }) => card));
  }

  #lastSection() { return AiSample.sectionOf(this.#deps.choices.parts[this.#deps.choices.parts.length - 1]); }

  shown() {
    const { choices, sample } = this.#deps;
    const { values, kind, parts, kindLabel } = choices;
    for (const [key, { look, card, button, preview }] of this.#cards) {
      preview.show(sample({ values, kind, parts, kindLabel, look: key, accent: look.accent }));
      card.classList.toggle('ocs__hub-card--selected', key === choices.look);
      button.setAttribute('aria-pressed', String(key === choices.look));
    }
  }

  destroy() { for (const { preview } of this.#cards.values()) preview.destroy(); }
}
