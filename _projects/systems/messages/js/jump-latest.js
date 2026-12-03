// "Jump to latest": a button over the foot of the conversation, shown once you scroll up
// more than a screen's worth. It says when new messages came while you were up there.

/**
 * The Jump to latest button of a scrolling message log.
 */
export class JumpToLatest {
  /** How far from the bottom, in pixels, before the button shows. */
  static THRESHOLD = 320;

  #log;
  #button;
  #hasNew = false;

  /**
   * @param {object} options
   * @param {HTMLElement} options.log the scrolling log
   * @param {HTMLButtonElement} options.button the button (hidden until it's needed)
   */
  constructor({ log, button }) {
    this.#log = log;
    this.#button = button;
    log.addEventListener('scroll', this.#update, { passive: true });
    button.addEventListener('click', () => this.jump());
    this.#update();
  }

  /** @returns {boolean} whether the log is far enough up to offer the button */
  isAway() {
    const log = this.#log;
    return log.scrollHeight - log.scrollTop - log.clientHeight > JumpToLatest.THRESHOLD;
  }

  /** The log's messages changed: new ones while you're up the log light the button. */
  noteChange() {
    if (this.isAway()) this.#hasNew = true;
    this.#update();
  }

  /** Scrolls to the newest message. */
  jump() {
    const log = this.#log;
    if (typeof log.scrollTo === 'function') log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
    else log.scrollTop = log.scrollHeight;
    this.#hasNew = false;
    this.#update();
  }

  /** Hides the button and forgets new messages (another conversation opened). */
  reset() {
    this.#hasNew = false;
    this.#button.hidden = true;
  }

  #update = () => {
    const away = this.isAway();
    if (!away) this.#hasNew = false;
    this.#button.hidden = !away;
    this.#button.classList.toggle('has-new', this.#hasNew);
  };
}
