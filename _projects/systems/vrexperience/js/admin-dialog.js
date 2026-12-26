// The hub's dialogs: they ask for values, save them and say what went wrong.
import { make } from './dom.js';
import { pill } from './progress-parts.js';

const TITLE_ID = 'vr-hub-dialog-title';

function control(field) {
  const id = `vr-hub-field-${field.name}`;
  const shared = {
    id, name: field.name, required: Boolean(field.required), className: 'ocs__input', 'aria-describedby': field.hint ? `${id}-hint` : null,
  };
  const choice = (option) => (option.options
    ? make('optgroup', { label: option.label }, ...option.options.map(choice))
    : make('option', { value: option.value }, option.label));
  if (field.options) {
    const select = make('select', { ...shared, onchange: () => field.onChange?.(select.value) }, ...field.options.map(choice));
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

  /** Closes every open dialog: what it asked about is no longer on screen. Its names go at once, not a moment later. */
  closeAll() {
    [...this.#open].forEach((dialog) => {
      dialog.close();
      dialog.remove();
    });
  }

  /**
   * Opens a dialog with one field for each of `fields` ({name, label, hint, value, required, type, min, max, maxLength,
   * lines, options, onChange}) and resolves when it closes. An option can be a group of them: {label, options}. A
   * field can bring its own `control` instead, with an `element` and a `value`. `save(values)` runs on submit: the
   * dialog stays open and shows the reason when that fails. `saved(values)` runs once it has closed. When the server
   * refused a save and the dialog is then left, the page behind it is loaded again, because it may be out of date.
   */
  open({ title, text, fields = [], saveLabel = this.#words.save, save, saved, wide = false }) {
    const problem = make('p', { className: 'ocs__text', role: 'alert' });
    const controls = fields.map((field) => field.control ?? control(field));
    const submit = make('button', { type: 'submit', className: 'ocs__btn medium accent fill' }, saveLabel);
    const close = make('button', { type: 'button', className: 'ocs__btn medium' }, this.#words.cancel);
    const form = make('form', { className: 'ocs__stack' },
      text ? make('p', { className: 'ocs__text' }, text) : null,
      ...fields.map((field, index) => (field.control ? field.control.element : labelled(field, controls[index]))),
      problem,
      make('div', { className: 'ocs__modal-actions' }, close, submit));
    const dialog = make('dialog', { className: `ocs__modal-card${wide ? ' ocs__modal-card--wide' : ''}`, 'aria-labelledby': TITLE_ID },
      make('div', { className: 'ocs__modal-header' }, make('h3', { className: 'ocs__modal-title', id: TITLE_ID }, title),
        this.#note && pill(this.#note, 'warn')),
      form);

    let saving = false;
    let refusal = null; // the server's last refusal, until the page behind has been told
    const tellPage = () => {
      const error = refusal;
      refusal = null;
      if (error) this.#run(() => { throw error; });
    };

    return new Promise((resolve) => {
      close.addEventListener('click', () => dialog.close());
      // Here, before a shortcut of the whole site can take the key.
      dialog.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.isComposing) return; // while composing, Escape belongs to the keyboard
        event.preventDefault();
        event.stopPropagation();
        const { target } = event;
        if (target?.type === 'search' && target.value) { // first the search, and what was chosen stays
          target.value = '';
          target.oninput?.();
        } else dialog.close();
      }, { capture: true });
      dialog.addEventListener('close', () => {
        this.#open.delete(dialog);
        dialog.remove();
        if (!saving) tellPage();
        resolve();
      });
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (saving) return;
        submit.disabled = true;
        problem.textContent = '';
        saving = true;
        try {
          const values = Object.fromEntries(controls.map((element, index) => [fields[index].name, element.value]));
          await save(values);
          refusal = null; // saving loads the page behind it again anyway
          dialog.close();
          saved?.(values);
        } catch (error) {
          problem.textContent = error.message;
          if (error.status !== undefined) refusal = error; // it came from a request, not from a check in the dialog
          if (!dialog.isConnected) tellPage(); // left while it was saving
        } finally {
          saving = false;
          submit.disabled = false;
        }
      });
      this.#host.append(dialog);
      this.#open.add(dialog);
      dialog.showModal();
    });
  }
}
