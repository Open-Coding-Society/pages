// Covers the hub while nobody can say for long who is signed in: on a shared computer the names may be the last person's.
// Nothing is erased, so what somebody typed is there again when the cover goes.
import { problem } from './dom.js';

export class HubCover {
  #root;
  #text;
  #label;
  #tryAgain;
  #hidden = []; // what this hid, and nothing that was hidden already
  #notices = [];
  #focused = null;

  /** `label` is the word on the button that calls `tryAgain`. */
  constructor({ root, text, label, tryAgain }) {
    this.#root = root;
    this.#text = text;
    this.#label = label;
    this.#tryAgain = tryAgain;
  }

  get isOn() { return this.#notices.length > 0; }

  /** An open dialog lies over the page and lets nothing under it be pressed, so it is covered from the inside too. */
  show() {
    const { activeElement: focused } = document;
    const wasInside = this.#root.contains(focused);
    if (!this.isOn) this.#focused = wasInside ? focused : null;
    const dialogs = [...this.#root.querySelectorAll('dialog')].filter(({ open }) => open);
    this.#notices.forEach((notice) => notice.remove());
    this.#notices = [this.#root, ...dialogs].map((host) => {
      [...host.children].filter((child) => !child.hidden && !dialogs.includes(child)).forEach((child) => {
        child.hidden = true;
        this.#hidden.push(child);
      });
      const notice = problem(this.#text, this.#tryAgain, this.#label);
      host.append(notice);
      return notice;
    });
    if (wasInside) this.#notices.at(-1).querySelector('button').focus();
  }

  clear() {
    this.#notices.forEach((notice) => notice.remove());
    this.#hidden.forEach((element) => { element.hidden = false; });
    this.#focused?.focus();
    this.#notices = [];
    this.#hidden = [];
    this.#focused = null;
  }
}
