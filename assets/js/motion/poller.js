// The one polling loop for live surfaces (a room's live state, a TV's feed and pass, the quiz).
// It polls at once, then every intervalMs plus 0..jitterMs, so a hundred TVs don't arrive in step.
// It stops while the tab is hidden and polls once when it comes back. A busy server (429, 5xx) or
// no network doubles the wait up to maxMs, a Retry-After is honoured, and a success goes back to
// intervalMs. at() asks for one extra poll at a server time (a feed's pollAgainAt): one per time, however
// many feeds name it, since the server lets one extra poll through and answers the next with 429.

const BUSY = (status) => status === 0 || status === 429 || status >= 500;

export class Poller {
  #fetchOnce;
  #intervalMs;
  #jitterMs;
  #maxMs;
  #timers;
  #document;
  #random;
  #waitMs;
  #timer = null;
  #extras = new Map(); // due time (ms) -> its timer
  #lastExtraDue = -Infinity;
  #running = false;
  #onVisibility = () => this.#visibilityChanged();

  constructor(fetchOnce, { intervalMs, jitterMs = 0, maxMs = 60000, timers = globalThis, document = globalThis.document, random = Math.random } = {}) {
    if (typeof fetchOnce !== 'function') throw new Error('Poller needs a function that polls once');
    if (!(intervalMs > 0)) throw new Error('Poller needs intervalMs above 0');
    this.#fetchOnce = fetchOnce;
    this.#intervalMs = intervalMs;
    this.#jitterMs = Math.max(0, jitterMs);
    this.#maxMs = Math.max(intervalMs, maxMs);
    this.#timers = timers;
    this.#document = document;
    this.#random = random;
    this.#waitMs = intervalMs;
  }

  start() {
    if (this.#running) return;
    this.#running = true;
    this.#document?.addEventListener?.('visibilitychange', this.#onVisibility);
    this.#poll();
  }

  stop() {
    this.#running = false;
    this.#clear();
    this.#extras.forEach((timer) => this.#timers.clearTimeout(timer));
    this.#extras.clear();
    this.#document?.removeEventListener?.('visibilitychange', this.#onVisibility);
  }

  // One extra poll at the server time `serverTimeIso` (offset from SyncedBeat.offset); the
  // regular polls keep their own times.
  at(serverTimeIso, offset = 0) {
    const due = Date.parse(serverTimeIso);
    if (!this.#running || Number.isNaN(due)) return;
    // Every feed before that time names it, and so can the extra poll's own answer when it lands early.
    if (this.#extras.has(due) || due <= this.#lastExtraDue) return;
    const wait = Math.max(0, due - (this.#now() + (Number(offset) || 0)));
    const timer = this.#timers.setTimeout(() => {
      this.#extras.delete(due);
      this.#lastExtraDue = Math.max(this.#lastExtraDue, due);
      this.#poll({ extra: true });
    }, wait);
    this.#extras.set(due, timer);
  }

  async #poll({ extra = false } = {}) {
    if (!this.#running) return;
    if (this.#hidden()) return; // visibilitychange polls on return
    let status = 200;
    let retryAfterMs = 0;
    try {
      const answer = await this.#fetchOnce();
      status = Number(answer?.status) || 200;
    } catch (error) {
      status = Number(error?.status) || 0;
      retryAfterMs = Number(error?.retryAfter) > 0 ? Number(error.retryAfter) * 1000 : 0;
    }
    if (BUSY(status)) this.#waitMs = Math.min(Math.max(this.#waitMs * 2, retryAfterMs), this.#maxMs);
    else if (status < 400) this.#waitMs = this.#intervalMs;
    if (!extra || this.#timer === null) this.#schedule();
  }

  #schedule() {
    this.#clear();
    if (!this.#running) return;
    const jitter = this.#jitterMs ? Math.round(this.#random() * this.#jitterMs) : 0;
    this.#timer = this.#timers.setTimeout(() => {
      this.#timer = null;
      this.#poll();
    }, this.#waitMs + jitter);
  }

  #visibilityChanged() {
    if (!this.#running) return;
    if (this.#hidden()) {
      this.#clear();
      return;
    }
    this.#poll();
  }

  #clear() {
    if (this.#timer !== null) this.#timers.clearTimeout(this.#timer);
    this.#timer = null;
  }

  #hidden() {
    return this.#document?.visibilityState === 'hidden';
  }

  #now() {
    return typeof this.#timers.now === 'function' ? this.#timers.now() : Date.now();
  }
}
