// Whether somebody is signed in to VR in this browser: the mark that says so, and the watch that notices when it ends.
// And whether what the page shows about them is still true: FreshAnswers.
import { sameAccount } from './hub-router.js';

const SIGNED_IN = 'vr-hub-signed-in';
const OLD_MS = 60_000; // after this long, a move asks again for what it shows
const NEWS_MS = 3000; // names don't wait longer than this for the server after another tab signed out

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
 *
 * HubData empties the page itself when nobody is signed in any more, or somebody else. The watch is told what to do then:
 * - onOther(person): it is somebody else now, or the same person with another role.
 * - onLost(): another tab signed out, and the server can't say whether that is so. What is on the page has to go.
 * - onSignIn(): somebody signed in from another tab.
 * - onReturn(): the page is in sight again, after the server was asked who is signed in.
 */
export class SignInWatch {
  #data;
  #onOther;
  #onLost;
  #checking = false;
  #checkAgain = false;
  #news = null; // the timer that runs from such news until the server has answered

  constructor({ data, onOther, onLost, onSignIn, onReturn }) {
    this.#data = data;
    this.#onOther = onOther;
    this.#onLost = onLost;
    const back = () => {
      this.check();
      onReturn();
    };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') back(); });
    window.addEventListener('pageshow', ({ persisted }) => { if (persisted) back(); });
    window.addEventListener('storage', ({ key, newValue }) => {
      const gone = key === null || (key === SIGNED_IN && newValue === null); // no key: everything was emptied
      if (gone) this.#hear();
      else if (key === SIGNED_IN) onSignIn();
    });
  }

  /** Another tab signed out. The server is asked whether that is so, and when it hangs, the other tab is believed. */
  #hear() {
    const uid = this.#data.person?.uid;
    clearTimeout(this.#news);
    if (uid !== undefined) this.#news = setTimeout(() => { if (this.#data.person?.uid === uid) this.#onLost(); }, NEWS_MS);
    this.check({ now: true });
  }

  /**
   * Asks the server who is signed in, without anybody waiting for it, one question at a time. The same person notices
   * nothing, so a dialog or a half typed form stays, and neither does somebody whose server doesn't answer. `now` is
   * for news that they signed out: a question already on its way may be too early for it, and without an answer the news
   * is believed.
   */
  async check({ now = false } = {}) {
    if (this.#checking) {
      this.#checkAgain ||= now;
      return;
    }
    this.#checking = true;
    let told = now;
    try {
      do {
        this.#checkAgain = false;
        const before = this.#data.person;
        if (!before) return;
        // A 401, a 403 or another person's answer empties the page before this goes on.
        const person = await this.#data.load({ fresh: true }).catch(() => null);
        if (person && !sameAccount(person, before)) this.#onOther(person); // their hub loads while the next question can go out
        if (told) clearTimeout(this.#news);
        // Not when the page has started again meanwhile: this answer is to a question from before that.
        if (!person && told && this.#data.person === before) this.#onLost();
        told = true; // another round only starts for such news
      } while (this.#checkAgain);
    } finally {
      this.#checking = false;
    }
  }
}

/**
 * Asks again for what the page shows, because a mission is played in the game and a class is made on another page. The page
 * keeps what it has until the new answers are here, and is drawn again only when one of them is really different.
 */
export class FreshAnswers {
  #data;
  #learner;
  #isBusy;
  #redraw;
  #asking = false;
  #wanted = Infinity; // how old an answer may be, for whoever asked last or asked for more
  #waiting = false; // there is something new to draw

  /**
   * @param {object} options
   * @param {object} options.data HubData
   * @param {Function} options.learner the uid of the student whose details are open, or null
   * @param {Function} options.isBusy true while drawing the page again would run over what somebody is doing in it
   * @param {Function} options.redraw draws the same place again. Called with true when nothing on the page has the focus
   */
  constructor({ data, learner, isBusy, redraw }) {
    this.#data = data;
    this.#learner = learner;
    this.#isBusy = isBusy;
    this.#redraw = redraw;
  }

  /** For somebody who comes back to the page: everything it shows is asked for again. */
  returned() { return this.#ask(0); }

  /** For somebody who moves in the hub: only what is old by now. */
  moved() { return this.#ask(OLD_MS); }

  /** Whatever kept the page from being drawn again is over, such as a dialog that closed. */
  settle() { return this.#asking || !this.#waiting || this.#isBusy() ? undefined : this.#draw(); }

  /** The page was just drawn with the newest answers, by whoever did it. */
  drawn() { this.#waiting = false; }

  /** One at a time. Somebody who moves or comes back meanwhile can need other or newer answers, so then it asks again. */
  async #ask(olderThan) {
    this.#wanted = Math.min(this.#wanted, olderThan);
    if (this.#asking) return;
    this.#asking = true;
    try {
      while (this.#wanted < Infinity) {
        const age = this.#wanted;
        this.#wanted = Infinity;
        if (await this.#data.refresh({ uid: this.#learner() ?? undefined, olderThan: age })) this.#waiting = true;
        // Busy: it stays waiting, and the next move or return draws it.
        if (this.#waiting && !this.#isBusy()) await this.#draw();
      }
    } finally {
      this.#asking = false;
      this.#wanted = Infinity;
    }
  }

  /** Nobody pressed anything, so the page doesn't move, and focus isn't put where there was none. */
  async #draw() {
    const { scrollX, scrollY } = window;
    const { activeElement: focused, body } = document;
    await this.#redraw(!focused || focused === body);
    window.scrollTo(scrollX, scrollY);
  }
}
