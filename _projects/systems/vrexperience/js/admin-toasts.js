// What happened to a change, said in one message: the shared ocs__toasts region, with news in one list and
// errors in the other.
import { button, make } from './dom.js';

const STAYS_MS = 8000;

export class AdminToasts {
  #news = make('ol', { role: 'status' });
  #errors = make('ol', { role: 'alert' });
  #open = false;
  #clearing;
  #onClose;
  #words;

  /** `onClose` runs when a message goes while its close button has the focus, which needs a new place then. */
  constructor({ words, onClose }) {
    this.#words = words.editing;
    this.#onClose = onClose;
    this.element = make('section', { className: 'ocs__toasts', popover: 'manual', 'aria-label': this.#words.messages }, this.#news, this.#errors);
  }

  /** Shows one message in place of the last one. An error stays, and so does news with `stays`. */
  say(text, { error = false, stays = error } = {}) {
    this.clear();
    if (!this.element.isConnected) return; // signed out meanwhile
    // Open first: a screen reader announces only what is added to a list that is already on the page.
    this.element.showPopover();
    this.#open = true;
    const close = button(this.#words.close, '', () => this.clear(), this.#words.this_message);
    close.classList.add('ocs__banner-close');
    (error ? this.#errors : this.#news).append(
      make('li', { className: 'ocs__banner ocs__banner--toast' }, make('p', { className: 'ocs__banner-text' }, text), close));
    if (!stays) this.#clearing = setTimeout(() => this.clear(), STAYS_MS);
  }

  /** Takes away what is shown, or with `news` only what would go by itself soon. */
  clear({ news = false } = {}) {
    if (news && !this.#clearing) return;
    clearTimeout(this.#clearing);
    this.#clearing = null;
    const hadFocus = this.element.contains(document.activeElement);
    this.#news.replaceChildren();
    this.#errors.replaceChildren();
    if (this.#open && this.element.isConnected) this.element.hidePopover();
    this.#open = false;
    if (hadFocus) this.#onClose();
  }
}
