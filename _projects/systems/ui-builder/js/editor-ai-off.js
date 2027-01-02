// Says that nothing can write a page for this person now (AiWriters.nobody), with a link to where they
// can save their own AI key.
import { el } from './editor-fields.js';

export class AiOffNote {
  // also: what still works without the AI, in the words of the screen it is on.
  constructor({ doc, say, keyUrl, also = '' }) {
    this.say = say;
    this.why = el(doc, 'strong', null, say('ai_off'));
    this.also = el(doc, 'span', { hidden: !also }, `${also} `);
    this.element = el(doc, 'div', { class: 'ocs__callout ui-builder-ai-off', role: 'status', hidden: true }, this.why, ' ', this.also, el(doc, 'a', { href: keyUrl }, say('ai_key_link')));
  }

  // writers: an AiWriters, or null when nobody says.
  show(writers) {
    if (writers) this.why.textContent = this.say(writers.offKey);
    this.element.hidden = !(writers && writers.nobody);
  }
}
