// The hub's dialogs: they ask for values, save them and say what went wrong.
import { fill, make } from './dom.js';
import { pill } from './progress-parts.js';

const TITLE_ID = 'vr-hub-dialog-title';

/** `onChoice` runs after another option is chosen: a list box can start with nothing chosen, and then there is nothing to save. */
function control(field, onChoice) {
  const id = `vr-hub-field-${field.name}`;
  const shared = {
    id, name: field.name, required: Boolean(field.required), className: 'ocs__input', 'aria-describedby': field.hint ? `${id}-hint` : null,
  };
  const choice = (option) => (option.options
    ? make('optgroup', { label: option.label }, ...option.options.map(choice))
    : make('option', { value: option.value }, option.label));
  if (field.options) {
    const select = make('select', { ...shared, onchange: () => { field.onChange?.(select.value); onChoice(); } }, ...field.options.map(choice));
    select.value = field.value ?? select.value;
    return select;
  }
  if (field.lines) return make('textarea', { ...shared, rows: field.lines, maxLength: field.maxLength, value: field.value ?? '' });
  return make('input', {
    ...shared, type: field.type ?? 'text', min: field.min, max: field.max, maxLength: field.maxLength, value: field.value ?? '',
  });
}

const labelled = (field, input) => make('div', { className: 'ocs__field' },
  make('label', { className: 'ocs__label', htmlFor: input.id }, field.label), input,
  field.hint ? make('small', { id: `${input.id}-hint` }, field.hint) : null);

/** One open dialog. AdminDialogs.open() says what `options` are, and `onEnd(wasSaved)` runs when it is gone. */
class Dialog {
  #options;
  #words;
  #run;
  #onEnd;
  #controls;
  #atFirst; // what the fields said when it opened
  #fields;
  #reason = make('p', { className: 'ocs__text', role: 'alert' });
  #buttons = make('div', { className: 'ocs__modal-actions' });
  #cancel;
  #submit;
  #back = null; // takes away the question that is in place of the buttons
  #agreed = null; // the values whose question was answered with yes
  #saving = false;
  #refusal = null; // the server's last refusal, until the page behind has been told
  #isOver = false;
  #isMoved = false; // it is over because the visitor went somewhere else

  constructor({ options, words, note, run, onEnd }) {
    const { title, text, fields = [], wide = false, look = 'accent fill' } = options;
    this.#options = { ...options, fields };
    this.#words = words;
    this.#run = run;
    this.#onEnd = onEnd;
    this.#controls = fields.map((field) => field.control ?? control(field, () => this.#allow()));
    this.#submit = make('button', { type: 'submit', className: `ocs__btn ${look}` });
    this.#cancel = this.#button(words.cancel, () => this.leave());
    this.#buttons.append(this.#cancel, this.#submit);
    this.#fields = make('div', { className: 'ocs__stack' }, text ? make('p', { className: 'ocs__text' }, text) : null,
      ...fields.map((field, index) => (field.control ? field.control.element : labelled(field, this.#controls[index]))));
    // The foot comes last in the form: it stays in sight there. The reason stands in it with the buttons, because
    // under a long form nobody would see why nothing happened.
    const form = make('form', { className: 'ocs__stack' }, this.#fields, make('div', { className: 'ocs__modal-foot' }, this.#reason, this.#buttons));
    this.element = make('dialog', { className: `ocs__modal-card ocs__modal-card--pinned${wide ? ' ocs__modal-card--wide' : ''}`, 'aria-labelledby': TITLE_ID },
      make('div', { className: 'ocs__modal-header' }, make('h3', { className: 'ocs__modal-title', id: TITLE_ID }, title), note && pill(note, 'warn')),
      form);
    fields.forEach(({ control }) => control?.listen?.(() => this.#allow()));
    this.#atFirst = JSON.stringify(this.#values());
    this.#allow();

    // Here, before a shortcut of the whole site can take the key.
    this.element.addEventListener('keydown', (event) => this.#escape(event), { capture: true });
    this.element.addEventListener('cancel', (event) => { // the Back gesture of a phone
      event.preventDefault();
      this.leave();
    });
    this.element.addEventListener('close', () => this.#end());
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.#send();
    });
  }

  /** Cancel, or Escape. Typed work isn't dropped without a word. A save on its way stops before its next request. */
  leave() {
    if (this.#back) this.#back();
    else if (this.#saving || JSON.stringify(this.#values()) === this.#atFirst) this.#end();
    else this.#ask({ text: this.#words.unsaved, no: this.#words.keep, yes: this.#words.drop, onYes: () => this.#end() });
  }

  /** What it asked about is no longer on screen. The reason of a refusal was about that too, so it doesn't come along. */
  moved() {
    this.#isMoved = true;
    this.#end();
  }

  #button(text, onClick, look = '') {
    return make('button', { type: 'button', className: `ocs__btn ${look}`.trim(), onclick: onClick }, text);
  }

  #values() {
    return Object.fromEntries(this.#controls.map((element, index) => [this.#options.fields[index].name, element.value]));
  }

  /** False while a list box has nothing chosen. */
  #isReady() {
    return !this.#options.fields.some(({ options }, index) => options && this.#controls[index].value === '');
  }

  #allow() {
    this.#submit.disabled = this.#saving || !this.#isReady();
    this.#submit.textContent = this.#saveLabel();
  }

  /** What the button says now. In a long form the number of students that are chosen is out of sight. */
  #saveLabel() {
    const { saveLabel = this.#words.save } = this.#options;
    return typeof saveLabel === 'function' ? saveLabel(this.#values()) : saveLabel;
  }

  #escape(event) {
    if (event.key !== 'Escape' || event.isComposing) return; // while composing, Escape belongs to the keyboard
    event.preventDefault();
    event.stopPropagation();
    const { target } = event;
    if (target?.type === 'search' && target.value && !this.#back) { // first the search, and what was chosen stays
      target.value = '';
      target.oninput?.();
    } else this.leave();
  }

  /** A question in place of the buttons. The fields rest meanwhile, so the answer is about what the question says. */
  #ask({ text, no, yes, onYes, look = '' }) {
    const was = document.activeElement;
    this.#back = () => {
      this.#back = null;
      this.#reason.textContent = '';
      this.#fields.inert = false;
      this.#buttons.replaceChildren(this.#cancel, this.#submit);
      was?.focus();
    };
    this.#reason.textContent = text;
    this.#fields.inert = true;
    const stay = this.#button(no, () => this.#back());
    this.#buttons.replaceChildren(stay, this.#button(yes, () => {
      this.#back();
      onYes();
    }, look));
    stay.focus();
  }

  #send() {
    if (this.#saving || this.#back || !this.#isReady()) return;
    const { question } = this.#options;
    const values = this.#values();
    const key = JSON.stringify(values);
    const text = key === this.#agreed ? null : question?.(values);
    if (!text) {
      this.#save(values);
      return;
    }
    this.#ask({ text, no: this.#words.go_back, yes: this.#saveLabel(), look: 'alert-red', onYes: () => {
      this.#agreed = key; // trying again after a failure isn't another question
      this.#save(values);
    } });
  }

  async #save(values) {
    const { save, saved } = this.#options;
    this.#saving = true;
    this.#allow();
    this.#reason.textContent = '';
    try {
      await save(values, { isOpen: () => !this.#isOver });
      this.#refusal = null; // saving loads the page behind it again anyway
      this.#end(true);
      saved?.(values, (message) => this.#about(message), this.#isMoved);
    } catch (error) {
      this.#reason.textContent = error.message;
      if (error.status !== undefined) this.#refusal = error; // it came from a request, not from a check in the dialog
      if (this.#isOver) this.#tellPage(true); // left while it was saving
    } finally {
      this.#saving = false;
      this.#allow();
    }
  }

  /** Its names go at once: a browser says a moment later that a dialog closed. */
  #end(wasSaved = false) {
    if (this.#isOver) return;
    this.#isOver = true;
    this.element.close();
    this.element.remove();
    if (!this.#saving) this.#tellPage();
    this.#onEnd(wasSaved);
  }

  /** Over another place, a message says what it is about. */
  #about(message) {
    return this.#isMoved ? fill(this.#words.about, { title: this.#options.title, message }) : message;
  }

  /** After a refusal the page behind may be out of date. `isNews`: the reason hasn't been seen, because the dialog had gone. */
  #tellPage(isNews = false) {
    const error = this.#refusal;
    this.#refusal = null;
    if (!error) return;
    const done = this.#options.left?.(this.#isMoved); // a part was saved before it was refused
    if (done) this.#run(() => {}, this.#about(done), { stays: true });
    else if (isNews || !this.#isMoved) this.#run(() => { throw new Error(this.#about(error.message)); });
  }
}

/**
 * `host` is the element dialogs open in, and `run` is the one of js/hub-actions.js. `note` is on every dialog: the sample
 * says there that it is one, because a dialog lies over the banner that says it.
 */
export class AdminDialogs {
  #host;
  #run;
  #words;
  #note;
  #open = new Set();

  constructor({ host, run, words, note = null }) {
    this.#host = host;
    this.#run = run;
    this.#words = words.editing;
    this.#note = note;
  }

  /** Closes every open dialog, because the visitor went somewhere else. */
  closeAll() {
    [...this.#open].forEach((dialog) => dialog.moved());
  }

  /**
   * Opens a dialog and resolves when it is gone, with true when it was saved. Its options:
   * - title, text, wide, look (classes for the save button) and saveLabel, or a function that makes it from the values
   * - fields: {name, label, hint, value, required, type, min, max, maxLength, lines, options, onChange} for each. An option
   *   can be a group of them: {label, options}. A list box on an option with the value '' has nothing chosen yet, and
   *   the dialog can't be saved then. A field can bring its own `control`, with an `element` and a `value`.
   * - question(values): what to ask before saving, or null.
   * - save(values, {isOpen}): runs on submit. When it fails, the dialog stays open and shows the reason. One that sends
   *   several requests stops when isOpen() is false.
   * - saved(values, about, isMoved): runs once it has closed. about(message) says what a message is about when the visitor
   *   went somewhere else meanwhile, which isMoved says too.
   * - left(isMoved): what to say when it is left after a refusal, if a part of it was saved. Otherwise the reason is said.
   */
  open(options) {
    return new Promise((resolve) => {
      const dialog = new Dialog({
        options, words: this.#words, note: this.#note, run: this.#run,
        onEnd: (wasSaved) => {
          this.#open.delete(dialog);
          resolve(wasSaved);
        },
      });
      this.#host.append(dialog.element);
      this.#open.add(dialog);
      dialog.element.showModal();
    });
  }
}
