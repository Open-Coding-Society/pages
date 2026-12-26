// Runs the hub at /vrexperience/: who is signed in decides the tabs, the address decides which one shows, and the
// views draw it. The page's starter script passes in the source and the other modules, so nothing here knows whether
// the answers come from vr-backend or from the sample.
import { fill, make, problem } from './dom.js';
import { AdventuresView } from './adventures-view.js';
import { HubActions } from './hub-actions.js';
import { HubAddress } from './hub-address.js';
import { placeFor, readAddress, startClass, tabFor, visitorDown, visitorOf, writeAddress } from './hub-router.js';
import { FreshAnswers, isMarked, markSignedIn, SignInWatch } from './hub-session.js';
import { HubShell } from './hub-shell.js';
import { readSchool } from './page-data.js';
import { classHint } from './progress-parts.js';
import { SourceError } from './source-error.js';

class Hub {
  #options;
  #words;
  #shell;
  #address;
  #data;
  #watch = null; // notices when the sign-in ends somewhere else; the sample has none
  #fresh = null; // asks again for what is on screen; the sample never changes
  #visitor = null; // a name in hub-router.js TABS; null while we ask
  #trouble = null; // { text, tryAgain, everywhere } when signing in or out failed; shown in place of the sign-in
  #reason = null; // why the sign-in shows, when the server refuses the account this browser is signed in with
  #views = new Map(); // the views of whoever is signed in, by tab
  #onScreen = null; // the view in the work pane, the only one that may open details
  #params = null;
  #classes = null; // the ones in the class menu
  #actions = null; // what a teacher can change; null for everybody else
  #signIn = null; // the sign-in form's object, kept while signed out so what is typed isn't lost
  #turn = 0; // goes up with every move, so an answer for an earlier one can tell it is late
  #start = 0; // the same for every enter(): only the last one may build the hub, or there would be two
  #telling = false; // the server is being told that they sign out
  #hasNews = false; // somebody signed in from another tab while this one was asking who is here

  constructor(options) {
    const { root, words, source, HubData, address, sample } = options;
    this.#options = options;
    this.#words = words;
    this.#data = new HubData({ source, onSignedOut: (refusal) => this.#leave(refusal), onOther: (person) => this.#welcome(person) });
    this.#shell = new HubShell({
      root, words, address, sample,
      onSignOut: () => this.#signOut(),
      onClass: (classId) => this.#pickClass(classId),
      onBack: () => this.#back(),
      onListClosed: () => this.#fresh?.settle(),
    });
    window.addEventListener('hashchange', () => this.#move());
    // pages/hub.md has this button, for who reads the adventures while the server is down.
    const again = options.catalog.querySelector('.vr-hub__invite-down')?.querySelector('button');
    again?.addEventListener('click', () => this.#enterBy(again));
    this.#address = new HubAddress({ root, go: (hash) => this.#go(hash) });
    if (sample) return;
    this.#fresh = new FreshAnswers({
      data: this.#data, learner: () => this.#params?.uid ?? null, isBusy: () => this.#isBusy(),
      redraw: (idle) => this.#show({ again: true, first: idle }),
    });
    this.#watch = new SignInWatch({
      data: this.#data, onLost: () => this.#lose(), onSignIn: () => this.#join(), onReturn: () => this.#fresh.returned(),
    });
  }

  /**
   * Asks who is signed in and shows their hub. Meanwhile the adventures can be read, unless another tab was asked for.
   * Somebody who seems to be signed in is on the way to Today, so the adventures would only jump away under them.
   */
  async enter(first = false) {
    this.#start += 1;
    const start = this.#start;
    this.#visitor = null;
    this.#shell.setVisitor(null);
    const { sample } = this.#options;
    const marked = !sample && isMarked();
    const { tab } = placeFor(window.location.hash, 'out');
    if (!readAddress(window.location.hash) && (sample || marked)) this.#shell.showLoading('today', sample ? undefined : this.#words.shell.checking);
    else if (tab === 'adventures') this.#shell.showWork(this.#options.catalog, tab, { roomy: true });
    else this.#shell.showLoading(tab, this.#words.shell.checking);

    this.#trouble = null;
    this.#reason = null;
    this.#hasNews = false;
    let person = null;
    try {
      person = await this.#data.load();
      if (start !== this.#start) return;
    } catch (error) {
      if (start !== this.#start) return;
      const { errors, sign_in: say } = this.#words;
      const text = error.status ? fill(errors.view, { message: error.message }) : errors.offline;
      if (error.status === 403) {
        this.#reason = fill(say.refused, { message: error.message });
        if (!readAddress(window.location.hash)) this.#address.show({ tab: 'today' }); // where the sign-in is
      } else if (error.status !== 401) this.#trouble = { text, tryAgain: () => this.enter(), everywhere: marked };
    }
    if (!person && this.#hasNews) await this.enter(first);
    else await this.#welcome(person, first);
  }

  /** From a button that stays on the page: it is off, and says so, until the server has answered. */
  async #enterBy(button) {
    if (this.#visitor === null || button.getAttribute('aria-disabled') === 'true') return;
    const { loading, try_again: tryAgain } = this.#words.status;
    button.setAttribute('aria-disabled', 'true'); // and not disabled, which would lose the keyboard's place
    button.textContent = loading;
    await this.enter();
    button.removeAttribute('aria-disabled');
    button.textContent = tryAgain;
  }

  /** Shows the hub to this person, or to somebody who is signed out or whose server doesn't answer. */
  async #welcome(person, first = false) {
    if (person) {
      this.#trouble = null;
      this.#reason = null;
      this.#signIn?.clear();
    }
    this.#visitor = this.#trouble?.everywhere ? visitorDown(window.location.hash) : visitorOf(person);
    // A server that doesn't answer hasn't said that anybody signed out, so the mark stays as it was.
    if (!this.#options.sample && !this.#trouble) markSignedIn(Boolean(person));
    this.#shell.setVisitor(this.#visitor, person);
    if (this.#visitor === 'teacher') {
      this.#actions = new HubActions({
        data: this.#data, words: this.#words, host: this.#options.root, sample: this.#options.sample, frame: this.#shell,
        reload: () => this.#reload(), choose: (classId, uids) => this.#choose(classId, uids), settled: () => this.#fresh?.settle(), school: readSchool(),
      });
    }
    await this.#show({ first });
  }

  /** Shows what the address says. `first`: the focus stays where it is. `again`: the same place, after a change. */
  async #show({ first = false, again = false } = {}) {
    if (this.#visitor === null) return; // enter() reads the address when it knows who this is
    this.#fresh?.drawn();
    if (!again) this.#actions?.moved();
    this.#turn += 1;
    const turn = this.#turn;
    const visitor = this.#visitor;
    const params = placeFor(window.location.hash, visitor);
    const tab = tabFor(params, visitor);
    // An address that led somewhere else, or that named a learner to someone signed out, isn't kept.
    if (window.location.hash) this.#address.show(params);
    if (this.#trouble) this.#options.root.dataset.down = 'true'; // the stylesheet then doesn't ask anybody to sign in
    else delete this.#options.root.dataset.down;
    this.#shell.remember();
    this.#shell.say();
    const moved = !this.#params || this.#params.tab !== params.tab || this.#params.classId !== params.classId;
    if (this.#params && this.#params.tab !== params.tab) this.#shell.toTop();
    // After a change, details that are still about something stay open. Their view draws them again, or closes them.
    if (moved || (params.uid === null && !again)) this.#shell.showDetails(null);
    this.#params = params;
    this.#onScreen = null;

    if (visitor === 'teacher' || visitor === 'student') await this.#showView(tab, params, turn);
    else this.#showOpen(tab, visitor);
    if (turn === this.#turn && !first) this.#shell.keepFocus();
  }

  /** What anybody can see: the adventures, and in place of the rest the sign-in or why there is nothing. */
  #showOpen(tab, visitor) {
    const text = this.#words.shell;
    if (tab === 'adventures') {
      const { catalog } = this.#options;
      // Without this, somebody who was signed in would see the adventures and no word about where their work went.
      this.#shell.showWork(!this.#trouble?.everywhere ? catalog : make('div', { className: 'ocs__stack' },
        problem(this.#trouble.text, this.#trouble.tryAgain, this.#words.status.try_again), catalog), tab, { roomy: true });
    } else if (visitor === 'guest') {
      this.#shell.showWork(make('p', { className: 'ocs__callout' }, text.guest), tab);
    } else if (this.#trouble) {
      this.#shell.showProblem(tab, this.#trouble.text, this.#trouble.tryAgain);
    } else {
      const { SignIn, source, words } = this.#options;
      // The form stays until we know who it is, and says so itself when that doesn't work.
      this.#signIn ??= new SignIn({ words, source, onSignedIn: (uid) => this.#signedIn(uid) });
      this.#signIn.explain(this.#reason ?? '');
      this.#shell.showWork(this.#signIn.element, tab, { label: text.tabs.sign_in });
    }
  }

  async #showView(tab, params, turn) {
    const view = this.#viewFor(tab);
    // The adventures can be read while the classes load, and also when they don't.
    if (tab === 'adventures') this.#shell.showWork(view.element, tab, { roomy: true });
    let place = params;
    if (this.#visitor === 'teacher') {
      place = await this.#withClass(tab, params, turn);
      if (turn !== this.#turn) return;
      if (!place && tab !== 'adventures') return;
      place ??= params;
    }
    this.#onScreen = view;
    this.#shell.showWork(view.element, tab, { roomy: tab === 'adventures' });
    try {
      await view.show(place);
    } catch (error) {
      if (turn !== this.#turn) return;
      console.error('VR hub: a view failed', error);
      this.#shell.showProblem(tab, fill(this.#words.errors.view, { message: error.message }), () => this.#show());
    }
  }

  /** The params with the class to show, or null when there is none, which the work pane then says. */
  async #withClass(tab, params, turn) {
    const quiet = tab === 'adventures';
    if (!this.#classes && !quiet) this.#shell.showLoading(tab);
    let classes;
    try {
      ({ classes } = await this.#data.classes()); // kept there, and asked for again after a change
    } catch (error) {
      if (turn === this.#turn && !quiet) {
        this.#shell.showProblem(tab, fill(this.#words.errors.classes, { message: error.message }), () => this.#show());
      }
      return null;
    }
    if (turn !== this.#turn) return null;
    if (classes !== this.#classes) {
      this.#classes = classes;
      this.#shell.showClasses(classes, this.#data.person, this.#actions.classes.element);
    }
    if (!classes.length) {
      this.#data.classId = null;
      this.#shell.markClass(null);
      this.#shell.showDetails(null);
      if (!quiet) this.#shell.showWork(classHint(this.#words.today.no_class, this.#actions.classes.newButton()), tab);
      return null;
    }
    const wanted = params.classId ?? this.#data.classId;
    const chosen = classes.find(({ id }) => id === wanted) ?? startClass(classes, this.#data.person.uid);
    this.#data.classId = chosen.id;
    this.#shell.markClass(chosen.id);
    this.#actions.classes.show(chosen); // its tools change this class, so it is never another one than the work shows
    if (wanted !== null && chosen.id !== wanted) this.#shell.say(this.#words.shell.unknown_class);
    if (chosen.id === wanted || params.classId === null) return { ...params, classId: chosen.id };
    this.#params = { ...params, classId: chosen.id, uid: null };
    this.#address.show(this.#params);
    return this.#params;
  }

  #viewFor(tab) {
    if (this.#views.has(tab)) return this.#views.get(tab);
    const { views, words, map, baseurl, catalog, adventures } = this.#options;
    const View = {
      today: this.#visitor === 'teacher' ? views.TeacherToday : views.StudentToday,
      students: views.StudentsView,
      calendar: views.CalendarView,
      adventures: AdventuresView,
    }[tab];
    const view = new View({
      data: this.#data, words, map, baseurl, catalog, adventures, school: readSchool(), actions: this.#actions,
      go: (hash) => this.#go(hash),
      // A view that was left can still get an answer. It must not open details over another tab.
      showDetails: (node, title) => { if (this.#onScreen === view) this.#shell.showDetails(node, title); },
    });
    this.#views.set(tab, view);
    return view;
  }

  // --- is it still true? ---------------------------------------------------------------------------------------------

  /**
   * Another tab signed out, and the server doesn't say so yet. The other tab knows best, so nothing stays here, and the hub
   * starts again. The mark is that tab's to change: somebody may have signed in there meanwhile.
   */
  #lose() {
    this.#data.clear();
    this.#leave(null, { isCertain: false });
    this.enter();
  }

  /** Somebody signed in from another tab, so this one starts again. Not while its own sign-in is on its way. */
  #join() {
    if (this.#visitor === null) this.#hasNews = true;
    if (this.#visitor !== 'out' || this.#signIn?.busy) return;
    if (!readAddress(window.location.hash)) this.#address.show({ tab: 'adventures' }); // somebody may be reading them
    this.enter();
  }

  /** Whether drawing the page again now would run over something: an open dialog, or the class menu on a phone. */
  #isBusy() {
    const { root } = this.#options;
    return [...root.querySelectorAll('dialog')].some(({ open }) => open) || this.#shell.panes.dataset.pane === 'list';
  }

  // --- moving --------------------------------------------------------------------------------------------------------

  /** To what the address says, while the server is asked whether it is still the same person, and then what is old. */
  #move() {
    this.#watch?.check();
    const shown = this.#show();
    shown.then(() => this.#fresh?.moved());
    return shown;
  }

  #go(hash) {
    this.#address.go(hash);
    return this.#move();
  }

  #pickClass(classId) {
    this.#data.classId = classId;
    return this.#params.tab === 'students' ? this.#go(writeAddress({ tab: 'students', classId })) : this.#move();
  }

  #back() {
    const { tab, classId, uid } = this.#params;
    if (uid !== null) return this.#go(writeAddress({ tab, classId }));
    this.#shell.showDetails(null);
    this.#shell.keepFocus();
    return undefined;
  }

  // --- after a change --------------------------------------------------------------------------------------------------

  /** Draws the same place again. What it needs is asked for first, so nothing disappears meanwhile. */
  async #reload() {
    await Promise.allSettled([this.#data.classes(), this.#data.results()]);
    await this.#show({ again: true });
  }

  /** Chooses a class, or none, without drawing. With `uids`, only when one of them is the student in the address. */
  #choose(classId, uids = null) {
    if (uids && !uids.includes(this.#params.uid)) return;
    this.#data.classId = classId;
    if (this.#params.tab === 'students') this.#address.show({ tab: 'students', classId });
  }

  // --- signing in and out --------------------------------------------------------------------------------------------

  /**
   * The server said yes to this user ID. It asks its own website's sign-in before this one, so in a browser where that
   * was used it can still answer as somebody else. Their hub isn't for whoever just typed a password.
   */
  async #signedIn(uid) {
    this.#reason = null; // the new sign-in took the place of the one that was refused
    this.#signIn.explain('');
    const person = await this.#data.load({ fresh: true });
    if (String(person.uid).toLowerCase() === String(uid).trim().toLowerCase()) {
      await this.#welcome(person);
      return;
    }
    this.#data.clear();
    this.#signIn.clear();
    markSignedIn(false);
    // The sign-in just made is still in the browser, behind the other one. The next person must not get it.
    this.#options.source.signOut().catch(() => {});
    throw new SourceError(this.#words.sign_in.somebody_else, 403);
  }

  async #signOut() {
    const { shell: text, errors } = this.#words;
    this.#trouble = null;
    this.#telling = true;
    const told = this.#data.signOut(); // empties the page at once, through #leave
    this.#telling = false;
    this.#shell.say(text.signing_out);
    try {
      await told;
      if (this.#visitor !== 'out') return; // somebody has signed in since
      markSignedIn(false);
      await this.#show(); // the sign-in, where a failed try may still show
      this.#shell.say(text.signed_out);
    } catch (error) {
      if (this.#visitor !== 'out') return;
      // Nothing about them shows, but this browser is still signed in. The next person must know.
      if (error.status === 403) {
        markSignedIn(false); // nobody can see anything with an account that is refused
        this.#reason = fill(this.#words.sign_in.still_held, { message: error.message });
      } else this.#trouble = { text: fill(errors.sign_out, { message: error.message }), tryAgain: () => this.#signOut(), everywhere: true };
      await this.#show();
    }
  }

  /** After signing out, or when vr-backend no longer knows the visitor or refuses them: nothing about them stays on the page. */
  #leave(refusal = null, { isCertain = true } = {}) {
    this.#reason = refusal && fill(this.#words.sign_in.refused, { message: refusal.message });
    this.#actions?.stop();
    this.#actions = null;
    this.#views.forEach((view) => view.clear());
    this.#views.clear();
    this.#classes = null;
    this.#params = null;
    this.#signIn = null;
    // After "Sign out" the mark goes when the server has answered: other tabs ask who is signed in as soon as it does.
    if (!this.#options.sample && !this.#telling && isCertain) markSignedIn(false);
    this.#shell.clear();
    this.#visitor = 'out';
    this.#address.forget(); // it may hold a learner's id. Today is where the sign-in shows
    this.#show();
    if (isCertain && !this.#reason && !this.#trouble) this.#shell.say(this.#words.shell.signed_out);
  }
}

/**
 * Starts the hub in `root`.
 *
 * @param {object} options
 * @param {Element} options.root the page's .vr-hub element
 * @param {Element} options.catalog the adventures Jekyll drew, kept as they are
 * @param {object} options.source where the answers come from (see the README)
 * @param {Function} options.HubData the class in hub-data.js
 * @param {object} options.views { StudentToday, TeacherToday, StudentsView, CalendarView }
 * @param {Function} options.SignIn the class in vr-sign-in.js. Not used in sample mode
 * @param {?string} options.sample "teacher" or "student" in sample mode, else null
 * @param {object} options.words, options.map, options.adventures from readHubData()
 * @param {string} options.baseurl the site's baseurl
 * @param {string} options.address the hub's own page
 */
export async function startHub(options) {
  const hub = new Hub(options);
  await hub.enter(true);
  return hub;
}
