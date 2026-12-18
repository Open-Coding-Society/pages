/**
 * A Team Room section that waits to mount until its slot scrolls near the screen, so a page's first
 * screen asks Spring only for what it shows. It stands in for the section's own { update, destroy }:
 * it keeps the newest state and hands it over the moment the section mounts. It also mounts by itself
 * a few seconds after the first screen, one section at a time, so nothing stays empty for find in
 * page or a screen reader, and the reads are spread out instead of all at once.
 */
export class LazySection {
  static MARGIN = '200px'; // mount a little before the slot arrives
  static SETTLE_MS = 4000; // the first lazy section mounts by itself this long after the page starts
  static STAGGER_MS = 750; // and each next one this much later

  /**
   * @param {Function} mount () => the section's { update(state), destroy() }.
   * @param {Function|null} IntersectionObserver The browser's; without one the section mounts at once.
   * @param {{setTimeout, clearTimeout}|null} timers When given, the section also mounts after SETTLE_MS.
   * @param {number} order This section's place among the lazy ones, to stagger them.
   */
  static mount(slot, mount, IntersectionObserver, timers = null, order = 0) {
    return new LazySection(slot, mount, IntersectionObserver, timers, order);
  }

  #mount;
  #instance = null;
  #state = null;
  #watch = null;
  #timers = null;
  #timer = null;
  #destroyed = false;

  constructor(slot, mount, IntersectionObserver, timers = null, order = 0) {
    this.#mount = mount;
    if (typeof IntersectionObserver !== 'function') {
      this.#instance = mount();
      return;
    }
    this.#watch = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) this.#show();
    }, { rootMargin: LazySection.MARGIN });
    this.#watch.observe(slot);
    if (typeof timers?.setTimeout === 'function') {
      this.#timers = timers;
      this.#timer = timers.setTimeout(() => this.#show(), LazySection.SETTLE_MS + order * LazySection.STAGGER_MS);
    }
  }

  /** Whether the section has mounted. */
  get mounted() {
    return this.#instance !== null;
  }

  update(state) {
    this.#state = state;
    this.#instance?.update(state);
  }

  destroy() {
    this.#destroyed = true;
    this.#stopTimer();
    this.#watch?.disconnect();
    this.#watch = null;
    this.#instance?.destroy?.();
    this.#instance = null;
  }

  #stopTimer() {
    if (this.#timer !== null) this.#timers.clearTimeout(this.#timer);
    this.#timer = null;
  }

  #show() {
    this.#stopTimer();
    this.#watch?.disconnect();
    this.#watch = null;
    if (this.#destroyed || this.#instance) return;
    this.#instance = this.#mount();
    if (this.#state) this.#instance.update(this.#state);
  }
}
