// Who is signed in to OCS in this browser can change at any time, on another page or in another tab: SignInWatch notices.
// The site's header above the hub has to follow: HeaderReload. And whether what the page shows about them is still true: FreshAnswers.

const SIGNED_IN = 'vr-hub-signed-in';
const OLD_MS = 60_000; // after this long, a move asks again for what it shows
const LOOK_MS = 60_000; // how often a page that is only looked at asks who is signed in
const COVER_MS = 5 * 60_000; // names don't stay in sight longer than this while the server can't say whose page it is
const LOADED_FOR = 'vr-hub-loaded-for'; // in this tab only
// A user ID has no space in it.
export const NOBODY = 'nobody at all';
export const REFUSED = 'somebody who is refused';
const AWAY = 'away, then '; // before the one in the note
const DOUBT_MS = 30_000;
const THEME_OWNER = 'sitePreferencesOwner'; // the site's header stores whose theme it is (login/js/navbar-login.js)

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
 * - onPerson(person): the server says who is signed in. The page may have had nobody until now.
 * - onUnsure(): it couldn't say so for five minutes, and again each time after that.
 * - onReturn(): the page is in sight again, after the server was asked who is signed in.
 * - onRestore(): the browser's Back button brought the page back as it was left, with whoever was signed in then.
 */
export class SignInWatch {
  #data;
  #onPerson;
  #onUnsure;
  #unsureSince = null;
  #checking = false;
  #checkAgain = false;

  constructor({ data, onPerson, onUnsure, onReturn, onRestore }) {
    this.#data = data;
    this.#onPerson = onPerson;
    this.#onUnsure = onUnsure;
    const isSeen = () => document.visibilityState === 'visible';
    document.addEventListener('visibilitychange', () => {
      if (!isSeen()) return;
      this.check();
      onReturn();
    });
    window.addEventListener('focus', () => this.check()); // two windows side by side are both in sight all the time
    // Another tab tells: a hub that found nobody, or a header that found another person. No key: everything was emptied.
    window.addEventListener('storage', ({ key }) => { if ([SIGNED_IN, THEME_OWNER, null].includes(key)) this.check(); });
    window.addEventListener('pageshow', ({ persisted }) => { if (persisted) onRestore(); });
    setInterval(() => { if (isSeen() && data.person) this.check(); }, LOOK_MS);
  }

  /**
   * Asks the server who is signed in, without anybody waiting for it, one question at a time. Whoever wants to know
   * meanwhile may know of something newer, so it asks once more. The same person notices nothing, so a dialog or a half
   * typed form stays, and neither does somebody whose server doesn't answer for a while.
   */
  async check() {
    this.#checkAgain = this.#checking;
    if (this.#checking) return;
    this.#checking = true;
    do {
      this.#checkAgain = false;
      const before = this.#data.person;
      // A 401, a 403 or another person's answer empties the page before this goes on.
      const person = await this.#data.load({ fresh: true }).catch(() => null);
      if (person) this.#onPerson(person);
      this.#wait(!person && before !== null && this.#data.person === before);
    } while (this.#checkAgain);
    this.#checking = false;
  }

  #wait(isUnsure) {
    this.#unsureSince = isUnsure ? this.#unsureSince ?? Date.now() : null;
    if (isUnsure && Date.now() - this.#unsureSince >= COVER_MS) this.#onUnsure();
  }
}

/**
 * The site's header asks who is signed in once, when the page loads, and keeps that name. So when the hub learns that it is
 * somebody else now, or nobody, it empties itself and the whole page is loaded again. So it is when the server couldn't say
 * who is here as the page opened, and now can: nobody knows what the header says then.
 *
 * That can't go round in circles. The tab keeps a note for whom it was loaded again, until the first answer on the new page.
 * When that names somebody else, the server may be changing its mind, so for a moment this page isn't loaded again for the
 * one in the note. A browser that keeps nothing can't promise this, so there the header stays as it was.
 *
 * One case it can't see: somebody who is refused after somebody else who was. The server's refusal doesn't say whom it is about.
 */
export class HeaderReload {
  #loadedFor = null; // who the server named first, on this page
  #wasAway = false; // it couldn't say so at first
  #doubted = null; // { who, until }
  #isOn = false;

  /** This page was loaded again because somebody signed out. */
  hasSignedOut = false;

  /**
   * `who` is a user ID, NOBODY or REFUSED, or null when the server can't say. True when the page is being loaded again for that,
   * and then nothing is to be drawn any more. Whoever calls it has emptied the page.
   */
  tell(who) {
    if (who === null) this.#wasAway = true;
    if (this.#isOn || who === null || who === this.#loadedFor) return this.#isOn;
    const isFirst = this.#loadedFor === null;
    if (isFirst && !this.#isNews(who)) return false;
    if (who === this.#doubted?.who && Date.now() < this.#doubted.until) return false;
    this.#isOn = this.#keepNote(isFirst ? `${AWAY}${who}` : who);
    if (this.#isOn) window.location.reload();
    return this.#isOn;
  }

  /** The first answer on this page. It is news to the header only when the server was away, and the page wasn't just loaded again. */
  #isNews(who) {
    const note = this.#takeNote();
    const expected = note?.replace(AWAY, '');
    this.#loadedFor = who;
    this.hasSignedOut = note === NOBODY && who === NOBODY; // not after AWAY: then nobody was seen signing out
    if (note !== null && expected !== who) this.#doubted = { who: expected, until: Date.now() + DOUBT_MS };
    return this.#wasAway && note === null;
  }

  #takeNote() {
    try {
      const note = window.sessionStorage.getItem(LOADED_FOR);
      window.sessionStorage.removeItem(LOADED_FOR);
      return note;
    } catch (_) {
      return null;
    }
  }

  #keepNote(note) {
    try {
      window.sessionStorage.setItem(LOADED_FOR, note);
      return true;
    } catch (_) {
      return false;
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
