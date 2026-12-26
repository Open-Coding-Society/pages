// Whether somebody is signed in to VR in this browser: the mark that says so, and the watch that notices when it ends.

const SIGNED_IN = 'vr-hub-signed-in';

/**
 * Leaves a mark in this browser that somebody is signed in to VR, or takes it away. It says only that, never who:
 * the OCS calendar reads it, so it asks vr-backend for due dates only when that can work.
 */
export function markSignedIn(on) {
  try {
    if (on) window.localStorage.setItem(SIGNED_IN, '1');
    else window.localStorage.removeItem(SIGNED_IN);
  } catch (_) { /* this browser blocks site data; the hub works without the mark */ }
}

/** Whether that mark is there: somebody was signed in the last time this browser was told. */
export function isMarked() {
  try {
    return window.localStorage.getItem(SIGNED_IN) !== null;
  } catch (_) {
    return false;
  }
}

/**
 * The sign-in can end or change somewhere else: in another tab, or on the server. HubData keeps its answers, so nothing
 * else would tell. The watch asks when the page comes back into sight and when the mark goes away in another tab, and
 * js/hub-page.js calls check() on every move. The sample has nobody signed in, so it has no watch.
 */
export class SignInWatch {
  #data;
  #onOther;
  #checking = false;
  #checkAgain = false;

  /** `data` is HubData, which empties the page itself on a 401. `onOther(person)` runs when it is somebody else now. */
  constructor({ data, onOther }) {
    this.#data = data;
    this.#onOther = onOther;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.check(); });
    window.addEventListener('pageshow', ({ persisted }) => { if (persisted) this.check(); });
    window.addEventListener('storage', ({ key, newValue }) => {
      const gone = key === null || (key === SIGNED_IN && newValue === null); // no key: everything was emptied
      if (gone) this.check({ now: true });
    });
  }

  /**
   * Asks the server who is signed in, without anybody waiting for it, one question at a time. The same person notices
   * nothing, so a dialog or a half typed form stays, and neither does somebody whose server doesn't answer. `now` is
   * for news that a question already on its way may be too early for.
   */
  async check({ now = false } = {}) {
    if (this.#checking) {
      this.#checkAgain ||= now;
      return;
    }
    this.#checking = true;
    try {
      do {
        this.#checkAgain = false;
        const before = this.#data.person;
        if (!before) return;
        // A 401, or another person's answer, empties the page before this goes on.
        const person = await this.#data.load({ fresh: true }).catch(() => null);
        if (person && person.uid !== before.uid) this.#onOther(person); // their hub loads while the next question can go out
      } while (this.#checkAgain);
    } finally {
      this.#checking = false;
    }
  }
}
