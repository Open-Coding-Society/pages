// A message log that is scrolled to its newest message stays there while something in it grows.
// Reaction chips and link cards arrive after the message they belong to, and an image after the
// scroll to the bottom that already happened, so without this the newest message ends up half
// behind the composer.

/**
 * Keeps a scrolling log at its foot while the rows in it change size.
 */
export class StayAtBottom {
  /** How far from the bottom, in pixels, still counts as being at the bottom. */
  static NEAR = 40;

  #log;
  #observer;
  // How tall the log's content was when it was last looked at. A row that grows leaves scrollTop
  // where it was, so this and scrollTop say whether the log was at its foot before the growth,
  // and a person scrolling up shows as a bigger gap. A scroll event can't tell: one may be
  // delivered after the row has grown, and would take the grown content for a log scrolled up.
  #height = 0;

  /**
   * @param {HTMLElement} log the scrolling log
   * @param {object} [options]
   * @param {Function|null} [options.Observer] the ResizeObserver to use; null where the browser has none
   */
  constructor(log, { Observer = globalThis.ResizeObserver ?? null } = {}) {
    this.#log = log;
    this.#observer = Observer ? new Observer(() => this.#follow()) : null;
  }

  /** @returns {boolean} whether the log is scrolled to its foot */
  static isNear(log) {
    return log.scrollHeight - log.scrollTop - log.clientHeight < StayAtBottom.NEAR;
  }

  /** Follows a row: when it grows while the log is at its foot, the log scrolls down with it. */
  watch(row) {
    this.#height = this.#log.scrollHeight;
    this.#observer?.observe(row);
  }

  /** Another conversation opened: forgets the rows, and starts at the foot again. */
  reset() {
    this.#observer?.disconnect();
    this.#height = 0;
  }

  destroy() {
    this.reset();
  }

  #follow() {
    const log = this.#log;
    const wasAtBottom = this.#height - log.scrollTop - log.clientHeight < StayAtBottom.NEAR;
    if (wasAtBottom) log.scrollTop = log.scrollHeight;
    this.#height = log.scrollHeight;
  }
}
