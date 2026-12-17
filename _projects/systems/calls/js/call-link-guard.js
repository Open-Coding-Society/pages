// While a call is live, links out of it (Back to the event, Open in Messages, Team room, Add to
// calendar: anything marked data-call-link) open a new tab and say so in their name, and leaving
// the page asks first. When the call ends they go back to plain links.

/** new CallLinkGuard({root, strings}); live(true|false); refresh() after adding links; destroy(). */
export class CallLinkGuard {
  constructor({ root, strings, windowTarget = globalThis }) {
    this.root = root;
    this.t = strings.text;
    this.window = windowTarget;
    this.isLive = false;
    this.guarded = new Set();
    this.onLeave = (event) => {
      event.preventDefault();
      // Older browsers ask only when returnValue is set.
      event.returnValue = '';
    };
  }

  live(on) {
    if (on === this.isLive) {
      this.refresh();
      return;
    }
    this.isLive = on;
    if (on) this.window.addEventListener('beforeunload', this.onLeave);
    else this.window.removeEventListener('beforeunload', this.onLeave);
    this.refresh();
  }

  /** Marks every cross-link now in the page, or puts them back once the call is over. */
  refresh() {
    if (!this.isLive) {
      this.guarded.forEach((link) => CallLinkGuard.release(link));
      this.guarded.clear();
      return;
    }
    this.root.querySelectorAll('a[data-call-link]').forEach((link) => {
      if (this.guarded.has(link)) return;
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener');
      link.setAttribute('aria-label', `${link.textContent.trim()} ${this.t.opens_new_tab}`);
      this.guarded.add(link);
    });
  }

  static release(link) {
    link.removeAttribute('target');
    link.removeAttribute('rel');
    link.removeAttribute('aria-label');
  }

  destroy() {
    this.live(false);
  }
}
