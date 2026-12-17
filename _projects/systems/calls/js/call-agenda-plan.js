// The agenda before Start (CallAgenda): each section's minutes in a number box the team can change,
// its hint under it, the total, and Start. A box outside 1 to the most minutes allowed (the panel's
// max_minutes, Spring's calls.agenda.max-minutes) is refused at the box, and nothing is sent.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

const WHOLE = /^\d+$/;

/** const plan = new CallAgendaPlan({...}); card.append(plan.element); plan.onStart = (sections, button) => ... */
export class CallAgendaPlan {
  static #made = 0;

  constructor({ sections = [], minutes = null, maxMinutes = 30, words = {}, motion = null, onStart = () => {} }) {
    this.words = words;
    this.motion = motion;
    this.maxMinutes = maxMinutes;
    this.onStart = onStart;
    this.failures = new Map(); // input -> clear()
    this.element = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'agenda-plan' } });
    const grid = CallDom.el('div', 'ocs__grid--col2');
    this.boxes = sections.map((section, at) => {
      CallAgendaPlan.#made += 1;
      const id = `ocs-call-agenda-${CallAgendaPlan.#made}`;
      const field = CallDom.el('div', 'ocs__field');
      const input = CallDom.el('input', 'ocs__input', {
        attrs: {
          id, type: 'number', min: '1', max: String(maxMinutes), step: '1', inputmode: 'numeric',
          value: String(minutes?.[at] ?? section.minutes), 'aria-describedby': `${id}-hint`,
        },
      });
      input.value = String(minutes?.[at] ?? section.minutes);
      field.append(CallDom.el('label', 'ocs__label', { text: section.label, attrs: { for: id } }), input, CallDom.el('small', '', { text: section.hint ?? '', attrs: { id: `${id}-hint` } }));
      grid.appendChild(field);
      return { key: section.key, field, input };
    });
    this.total = CallDom.el('p', 'ocs__text', { attrs: { 'data-call': 'agenda-total' } });
    this.startButton = CallDom.button(words.start, 'ocs__btn small accent', { hook: 'agenda-start' });
    this.element.append(grid, this.total, CallDom.links(this.startButton));
    this.onInput = (event) => this.changed(event.target);
    this.onClick = () => this.start();
    this.boxes.forEach(({ input }) => input.addEventListener('input', this.onInput));
    this.startButton.addEventListener('click', this.onClick);
    this.sum();
  }

  changed(input) {
    this.failures.get(input)?.();
    this.failures.delete(input);
    this.sum();
  }

  sum() {
    const minutes = this.boxes.reduce((total, { input }) => total + (WHOLE.test(input.value) ? Number(input.value) : 0), 0);
    this.total.textContent = CallModel.format(this.words.in_all, { minutes });
  }

  /** [{key, minutes}] as typed, or null after marking every box that isn't a whole 1..max. */
  sections() {
    let fine = true;
    const sections = this.boxes.map(({ key, field, input }) => {
      const value = String(input.value).trim();
      const minutes = WHOLE.test(value) ? Number(value) : NaN;
      if (!(minutes >= 1 && minutes <= this.maxMinutes)) {
        fine = false;
        this.failures.get(input)?.();
        const message = CallModel.format(this.words.bad_minutes, { max: this.maxMinutes });
        if (this.motion?.Feedback) this.failures.set(input, this.motion.Feedback.failed(field, { message, field: input }));
      }
      return { key, minutes };
    });
    return fine ? sections : null;
  }

  start() {
    const sections = this.sections();
    if (sections) this.onStart(sections, this.startButton);
  }

  destroy() {
    this.boxes.forEach(({ input }) => input.removeEventListener('input', this.onInput));
    this.startButton.removeEventListener('click', this.onClick);
    this.element.remove();
  }
}
