// Who is signed in to OCS in this browser can change at any time, on another page or in another tab: SignInWatch notices.
// And whether what the page shows about them is still true: FreshAnswers.

const SIGNED_IN = 'vr-hub-signed-in';
const OLD_MS = 60_000; // after this long, a move asks again for what it shows
const LOOK_MS = 60_000; // how often a page that is only looked at asks who is signed in

/**
 * Remembers in this browser whether somebody was signed in, and never who. It is only a guess for the next visit: the
 * page then waits for their hub, and doesn't show the adventures for a moment first.
 */
export function markSignedIn(on) {
  try {
    if (on) window.localStorage.setItem(SIGNED_IN, '1');
    else window.localStorage.removeItem(SIGNED_IN);
  } catch (_) { /* this browser blocks site data; the hub works without the mark */ }
}

/** Whether that mark is there. */
export function isMarked() {
  try {
    return window.localStorage.getItem(SIGNED_IN) !== null;
  } catch (_) {
    return false;
  }
}

/**
 * Signing in and out happens on OCS's own pages, and HubData keeps its answers, so nothing else would tell. The watch asks
 * when the page or its window is used again, and once a minute while it is in sight. js/hub-page.js calls check() on every
 * move too. The sample has nobody signed in, so it has no watch.
 *
 * HubData empties the page itself when nobody is signed in any more, or somebody else. The watch is told what to do when:
 * - onSignIn(person): nobody was signed in here, and now somebody is.
 * - onReturn(): the page is in sight again, after the server was asked who is signed in.
 * - onRestore(): the browser's Back button brought the page back as it was left, with whoever was signed in then.
 */
export class SignInWatch {
  #data;
  #onSignIn;
  #checking = false;

  constructor({ data, onSignIn, onReturn, onRestore }) {
    this.#data = data;
    this.#onSignIn = onSignIn;
    const isSeen = () => document.visibilityState === 'visible';
    document.addEventListener('visibilitychange', () => {
      if (!isSeen()) return;
      this.check();
      onReturn();
    });
    window.addEventListener('focus', () => this.check()); // two windows side by side are both in sight all the time
    window.addEventListener('pageshow', ({ persisted }) => { if (persisted) onRestore(); });
    setInterval(() => { if (isSeen() && data.person) this.check(); }, LOOK_MS);
  }

  /**
   * Asks the server who is signed in, without anybody waiting for it, one question at a time. The same person notices
   * nothing, so a dialog or a half typed form stays, and neither does somebody whose server doesn't answer.
   */
  async check() {
    if (this.#checking) return;
    this.#checking = true;
    const before = this.#data.person;
    // A 401, a 403 or another person's answer empties the page before this goes on.
    const person = await this.#data.load({ fresh: true }).catch(() => null);
    this.#checking = false;
    if (person && !before) this.#onSignIn(person);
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
