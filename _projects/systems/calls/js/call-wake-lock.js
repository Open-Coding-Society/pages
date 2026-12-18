// Keeps the presenter's screen awake while they share: a Screen Wake Lock, where the browser has one.
// The browser drops the lock whenever the tab is hidden, so it is taken again when the tab is back.
export class CallWakeLock {
  constructor({ navigator, document }) {
    this.wakeLock = navigator?.wakeLock ?? null;
    this.document = document;
    this.wanted = false;
    this.sentinel = null;
    this.asking = false;
    this.onVisible = () => {
      if (this.document.visibilityState === 'visible') this.acquire();
    };
  }

  /** Holds the lock (true) or lets it go (false); a browser without one does nothing. */
  hold(on) {
    if (on === this.wanted || (on && !this.wakeLock)) return;
    this.wanted = on;
    if (on) {
      this.document.addEventListener('visibilitychange', this.onVisible);
      this.acquire();
    } else {
      this.document.removeEventListener('visibilitychange', this.onVisible);
      this.release();
    }
  }

  async acquire() {
    if (!this.wakeLock || !this.wanted || this.sentinel || this.asking) return;
    this.asking = true;
    try {
      const sentinel = await this.wakeLock.request('screen');
      if (!this.wanted) {
        sentinel.release();
        return;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (this.sentinel === sentinel) this.sentinel = null;
      });
    } catch (error) {
      // Denied (low battery, hidden tab): sharing goes on, the screen may dim.
      console.warn('Calls: the screen could not be kept awake', error);
    } finally {
      this.asking = false;
    }
  }

  release() {
    const sentinel = this.sentinel;
    this.sentinel = null;
    sentinel?.release();
  }

  destroy() {
    this.hold(false);
  }
}
