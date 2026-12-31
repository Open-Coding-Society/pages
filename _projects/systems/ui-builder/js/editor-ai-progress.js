// While the AI writes: the steps with a mark for each, and a Cancel button. The step under way is also said once for screen readers. Used by the composer on
// the start screen and by Change with AI.
import { el, icon } from './editor-fields.js';

const LOOKS = { done: ['fa-circle-check'], now: ['fa-circle-notch', 'fa-spin'], next: ['fa-ellipsis'] };

export class AiProgress {
  #doc;
  #marks = new Map();
  #said;

  // steps: [{key, label}] in order. wait: about how long it takes.
  constructor({ doc, say, steps, wait, onCancel }) {
    this.#doc = doc;
    this.steps = steps;
    this.#said = el(doc, 'output', { class: 'ocs__sr-only', 'aria-live': 'polite' });
    const list = el(doc, 'ol', { class: 'ui-builder-ai-steps' }, steps.map(({ key, label }) => {
      const mark = el(doc, 'b', { 'aria-hidden': 'true' });
      this.#marks.set(key, mark);
      return el(doc, 'li', null, mark, label);
    }));
    this.cancel = el(doc, 'button', { type: 'button', class: 'ocs__btn small', onclick: onCancel }, say('cancel'));
    this.element = el(doc, 'div', { class: 'ocs__stack ui-builder-ai-progress' }, list,
      el(doc, 'div', { class: 'ocs__links' }, this.cancel, el(doc, 'small', { class: 'ui-builder-note' }, wait)),
      this.#said);
    this.step(steps[0].key);
  }

  step(key) {
    const at = this.steps.findIndex((one) => one.key === key);
    if (at < 0) return;
    this.steps.forEach((one, index) => {
      const look = index < at ? 'done' : index === at ? 'now' : 'next';
      const [name, motion] = LOOKS[look];
      const mark = icon(this.#doc, name);
      if (motion) mark.className += ` ${motion}`;
      this.#marks.get(one.key).replaceChildren(mark);
      this.#marks.get(one.key).parentNode.setAttribute('data-step', look);
    });
    this.#said.textContent = this.steps[at].label;
  }
}
