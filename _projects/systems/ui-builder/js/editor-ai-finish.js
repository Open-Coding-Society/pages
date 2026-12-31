// "Finish your page": the list over the settings of a page AI wrote. It has what only the person knows (the
// blanks, with a box for each), the lines nobody told the AI, or that nothing could look for them, and
// what the page is better with.
// Everything is read from the page again on each change (ai-notes.js), so an item leaves when it
// is dealt with, wherever that happened, and the list leaves with the last one.
import { AiNotes } from './ai-notes.js';
import { el, icon, iconButton } from './editor-fields.js';

export class AiFinishCard {
  #deps;
  #lines = [];
  #hidden = false;
  #unchecked = false; // the AI wrote it, but its second look at what it made up failed
  #drawn = '';
  #inputs = [];

  // root: the settings pane; the list goes in at its top. actions: page() the page now, fill(page),
  // select(nodeId), edit(nodeId, field) to change a line, add(blockType),
  // done() when nothing is left. save({lines, hidden, unchecked}) keeps the notes; kept: what it kept before.
  constructor({ root, doc, say, actions, save, kept = null }) {
    this.#deps = { doc, say, actions, save };
    if (kept) { this.#lines = kept.lines; this.#hidden = kept.hidden; this.#unchecked = kept.unchecked; }
    this.element = el(doc, 'section', { class: 'ocs__stack ui-builder-ai-finish', 'aria-labelledby': 'ui-ai-finish-title', hidden: true });
    root.insertBefore(this.element, root.firstChild);
  }

  // The notes of one answer: {guesses, unproven, unchecked}. A change with AI adds to what is there.
  add(notes) {
    const page = this.#deps.actions.page();
    const kept = AiNotes.remaining(page, this.#lines);
    const fresh = AiNotes.lines(page, notes).filter((line) => !kept.some((one) => one.nodeId === line.nodeId && one.text === line.text));
    this.#lines = [...kept, ...fresh];
    this.#unchecked = this.#unchecked || notes.unchecked === true;
    this.#hidden = false;
    this.keep();
    this.update();
  }

  get blanks() { return AiNotes.blanks(this.#deps.actions.page()); }

  update() {
    const page = this.#deps.actions.page();
    const lines = AiNotes.remaining(page, this.#lines);
    if (lines.length !== this.#lines.length) { this.#lines = lines; this.keep(); }
    const blanks = this.#hidden ? [] : AiNotes.blanks(page);
    const ideas = this.#hidden ? [] : AiNotes.ideas(page);
    const show = this.#hidden ? { blanks: [], lines: [], ideas: [], unchecked: false } : { blanks, lines, ideas, unchecked: this.#unchecked };
    const drawn = JSON.stringify(show);
    if (drawn === this.#drawn) return; // typing in a box survives a change somewhere else
    const had = this.#drawn && !this.element.hidden;
    this.#drawn = drawn;
    const left = blanks.length + (this.#hidden ? 0 : lines.length + ideas.length + (this.#unchecked ? 1 : 0));
    const inside = this.element.contains(this.#deps.doc.activeElement);
    const typed = new Map(this.#inputs.map(({ text, input }) => [text, input.value]));
    this.element.hidden = !left;
    this.element.replaceChildren(...(left ? this.#draw(show) : []));
    this.#inputs.forEach(({ text, input }) => { input.value = typed.get(text) || ''; });
    if (inside && left) this.title.focus();
    if (had && !left && !this.#hidden) this.#deps.actions.done();
  }

  // Also called once a new page has an address to keep them under.
  keep() {
    this.#deps.save({ lines: this.#lines, hidden: this.#hidden, unchecked: this.#unchecked });
  }

  #hide() {
    this.#hidden = true;
    this.keep();
    this.update();
  }

  // "room" → "Room"; "$15" → "$15 (a guess)", so a price the AI thought up isn't taken for a name.
  static #label(text, say) {
    return AiNotes.isGuess(text) ? say('ai_blank_guess', { text }) : text.charAt(0).toUpperCase() + text.slice(1);
  }

  #part(title, help, ...content) {
    const { doc } = this.#deps;
    return el(doc, 'div', { class: 'ocs__stack ui-builder-ai-part' }, el(doc, 'h3', { class: 'ocs__label' }, title), help ? el(doc, 'small', { class: 'ui-builder-note' }, help) : null, ...content);
  }

  #draw({ blanks, lines, ideas, unchecked }) {
    const { doc, say, actions } = this.#deps;
    this.title = el(doc, 'h2', { class: 'ocs__section-title', id: 'ui-ai-finish-title', tabindex: '-1' }, icon(doc, 'fa-list-check'), ' ', say('ai_finish'));
    const hide = iconButton(doc, { name: 'fa-xmark', label: say('ai_finish_hide'), onclick: () => this.#hide() });
    this.#inputs = blanks.map(({ nodeId, text }, index) => {
      const input = el(doc, 'input', { class: 'ocs__input', id: `ui-ai-blank-${index}`, autocomplete: 'off', maxlength: 200 });
      input.addEventListener('focus', () => actions.select(nodeId));
      return { text, input };
    });
    const form = el(doc, 'form', { class: 'ocs__stack' },
      el(doc, 'div', { class: 'ui-builder-ai-blanks' }, this.#inputs.map(({ text, input }) => el(doc, 'div', { class: 'ocs__field' }, el(doc, 'label', { class: 'ocs__label', for: input.id }, AiFinishCard.#label(text, say)), input))),
      el(doc, 'div', { class: 'ocs__links' }, el(doc, 'button', { type: 'submit', class: 'ocs__btn small accent fill' }, say('ai_blanks_fill'))));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = Object.fromEntries(this.#inputs.map(({ text, input }) => [text, input.value]));
      const next = AiNotes.fill(actions.page(), values);
      if (next !== actions.page()) actions.fill(next);
      else this.#inputs[0].input.focus();
    });
    const list = el(doc, 'ul', { class: 'ui-builder-ai-lines' }, lines.map((line) => el(doc, 'li', null,
      el(doc, 'button', { type: 'button', class: 'ui-builder-ai-line', onclick: () => actions.edit(line.nodeId, AiNotes.fieldOf(actions.page(), line)) }, line.text.replace(/ \| /g, ', ')),
      iconButton(doc, { name: 'fa-check', label: say('ai_line_right', { line: line.text }), onclick: () => {
        this.#lines = this.#lines.filter((one) => one !== line);
        this.keep();
        this.update();
      } }))));
    const add = { picture: ['ai_idea_picture', 'fa-image', 'image'], link: ['ai_idea_link', 'fa-link', 'buttons'] };
    return [
      el(doc, 'div', { class: 'ui-builder-ai-head' }, this.title, hide),
      ...[blanks.length ? this.#part(say('ai_blanks'), say('ai_blanks_help'), form) : null,
        unchecked ? this.#part(say('ai_unchecked'), say('ai_unchecked_help'), el(doc, 'div', { class: 'ocs__links' }, el(doc, 'button', { type: 'button', class: 'ocs__btn ocs__btn--icon small', onclick: () => {
          this.#unchecked = false;
          this.keep();
          this.update();
        } }, icon(doc, 'fa-check'), say('ai_unchecked_done')))) : null,
        lines.length ? this.#part(say('ai_lines'), say('ai_lines_help'), list) : null,
        ideas.length ? this.#part(say('ai_ideas'), '', el(doc, 'div', { class: 'ocs__links' }, ideas.map((idea) => el(doc, 'button', { type: 'button', class: 'ocs__btn ocs__btn--icon small', onclick: () => actions.add(add[idea][2]) }, icon(doc, add[idea][1]), say(add[idea][0]))))) : null].filter(Boolean),
    ];
  }
}
