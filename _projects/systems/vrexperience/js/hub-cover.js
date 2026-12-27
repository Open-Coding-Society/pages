// Covers the hub while nobody can say for long who is signed in: on a shared computer the names may be the last person's.
// Nothing is erased, so what somebody typed is there again when the cover goes.
import { problem } from './dom.js';

export class HubCover {
  #root;
  #text;
  #label;
  #tryAgain;
  #hidden = []; // what this hid, and nothing that was hidden already
  #notice = null;
  #focused = null;

  /** `label` is the word on the button that calls `tryAgain`. */
  constructor({ root, text, label, tryAgain }) {
    this.#root = root;
    this.#text = text;
    this.#label = label;
    this.#tryAgain = tryAgain;
  }

  get isOn() { return this.#notice !== null; }

  /**
   * An open dialog lies over the page and lets nothing under it be pressed, so it is covered from the inside, and the message
   * and its button are in it. When the dialog closes, they move to the page.
   */
  show() {
    const { activeElement: focused } = document;
    const wasInside = this.#root.contains(focused);
    if (!this.isOn) this.#focused = wasInside ? focused : null;
    const dialogs = [...this.#root.querySelectorAll('dialog')].filter(({ open }) => open);
    this.#notice?.remove();
    [this.#root, ...dialogs].flatMap((host) => [...host.children]).filter((child) => !child.hidden && !dialogs.includes(child)).forEach((child) => {
      child.hidden = true;
      this.#hidden.push(child);
    });
    this.#notice = problem(this.#text, this.#tryAgain, this.#label);
    const host = dialogs.at(-1) ?? this.#root;
    host.append(this.#notice);
    if (dialogs.length) host.addEventListener('close', this.#onClose);
    if (wasInside) this.#notice.querySelector('button').focus();
  }

  #onClose = () => {
    if (!this.isOn) return;
    this.show();
    this.#notice.querySelector('button').focus();
  };

  clear() {
    this.#notice?.remove();
    this.#hidden.forEach((element) => { element.hidden = false; });
    this.#focused?.focus();
    this.#notice = null;
    this.#hidden = [];
    this.#focused = null;
  }
}
