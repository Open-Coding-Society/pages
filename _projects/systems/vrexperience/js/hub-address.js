// The hub's address in the browser, and what its history keeps. An address can hold a student's id, and the next person at
// a shared computer can press Back and Forward. So of a visit to the hub at most one is in this tab's history, the one on
// screen, and none after they sign out. One from before another page was opened stays: a page can't reach it, nor the browser's own
// History list or other tabs. Signed out it shows the adventures, and it holds an id, never a name or a score.
import { readAddress, writeAddress } from './hub-router.js';

/** In the sample, the header's Login would lead back to the sample. This sends them to `address`, the real page, before it. */
export function loginLeavesSample({ baseurl, address }) {
  window.addEventListener('click', ({ target }) => {
    const link = target?.closest?.('a[href]');
    if (!link) return;
    const login = new URL(link.href, window.location.href);
    if (login.pathname !== `${baseurl}/login`) return;
    login.searchParams.set('returnTo', address);
    link.href = login.href;
  }, true);
}

export class HubAddress {
  #go;
  #named = false; // a student's address was shown in this tab, so Forward can lead to one

  /** `go(hash)` moves the hub. It runs for a link in `root` that would leave a student's address behind. */
  constructor({ root, go }) {
    this.#go = go;
    root.addEventListener('click', (event) => this.#follow(event));
  }

  get hash() { return window.location.hash; }

  /**
   * A student's address is replaced when it is left, so Back skips it and leads to where they were chosen. From
   * student to student is one step too, not thirty.
   */
  go(hash) {
    if (hash === this.hash) return;
    window.history[readAddress(this.hash)?.uid ? 'replaceState' : 'pushState'](null, '', hash);
  }

  /** Writes the address of what is on screen, without a step for Back. */
  show(params) {
    this.#named ||= Boolean(params.uid);
    if (this.hash !== writeAddress(params)) window.history.replaceState(null, '', writeAddress(params));
  }

  /** After somebody left: Today, which is only an address until somebody signs in, with no student's address before or after it. */
  forget() {
    window.history.replaceState(null, '', '#today');
    if (this.#named) window.history.pushState(null, '', '#today'); // a new step drops what Forward would lead to
    this.#named = false;
  }

  /** The browser itself would keep the student's address behind the new one. */
  #follow(event) {
    const hash = event.target.closest?.('a')?.getAttribute('href');
    const elsewhere = event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey; // another tab or window
    if (event.defaultPrevented || elsewhere || !hash || !hash.startsWith('#')) return;
    if (!readAddress(hash) || !readAddress(this.hash)?.uid) return;
    event.preventDefault();
    this.#go(hash);
  }
}
