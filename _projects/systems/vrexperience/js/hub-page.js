// Runs the hub at /vrexperience/: who is signed in decides the tabs, the address decides which one shows, and the
// views draw it. The page's starter script passes in the source and the other modules, so nothing here knows whether
// the answers come from vr-backend or from the sample.
import { fill, make, problem } from './dom.js';
import { AdventuresView } from './adventures-view.js';
import { placeFor, readAddress, tabFor, visitorOf, writeAddress } from './hub-router.js';
import { HubShell } from './hub-shell.js';
import { classHint } from './progress-parts.js';

const SIGNED_IN = 'vr-hub-signed-in';

/**
 * Leaves a mark in this browser that somebody is signed in to VR, or takes it away. It says only that, never who:
 * the OCS calendar reads it, so it asks vr-backend for due dates only when that can work.
 */
function markSignedIn(on) {
  try {
    if (on) window.localStorage.setItem(SIGNED_IN, '1');
    else window.localStorage.removeItem(SIGNED_IN);
  } catch (_) { /* this browser blocks site data; the hub works without the mark */ }
}

/** Whether that mark is there: somebody was signed in the last time this browser was told. */
function isMarked() {
  try {
    return window.localStorage.getItem(SIGNED_IN) !== null;
  } catch (_) {
    return false;
  }
}

/** What _includes/hub_data.html wrote on the page: { words, map, adventures }. map is null until its file exists. */
export function readHubData(page = document) {
  const read = (name) => JSON.parse(page.getElementById(`vr-hub-${name}`).textContent);
  return { words: read('words'), map: read('map'), adventures: read('adventures') };
}

/**
 * The school's weeks, for the breaks in the calendar: hub_data.html takes them from the site's own school calendar. null
 * when they aren't on the page or can't be read. The calendar then has no breaks and is otherwise the same.
 */
function readSchool(page = document) {
  try {
    return JSON.parse(page.getElementById('vr-hub-school').textContent);
  } catch (_) {
    return null;
  }
}

class Hub {
  #options;
  #words;
  #shell;
  #data;
  #visitor = null; // "teacher", "student", "guest" or "out"; null while we ask
  #trouble = null; // { text, tryAgain, everywhere } when signing in or out failed; shown in place of the sign-in
  #views = new Map(); // the views of whoever is signed in, by tab
  #onScreen = null; // the view in the work pane, the only one that may open details
  #params = null;
  #classes = null;
  #signIn = null; // the sign-in form's object, kept while signed out so what is typed isn't lost
  #turn = 0; // goes up with every move, so an answer for an earlier one can tell it is late
  #checking = false;
  #checkAgain = false;
  #telling = false; // the server is being told that they sign out

  constructor(options) {
    const { root, words, source, HubData, address, sample } = options;
    this.#options = options;
    this.#words = words;
    this.#data = new HubData({ source, onSignedOut: () => this.#leave() });
    this.#shell = new HubShell({
      root, words, address, sample,
      onSignOut: () => this.#signOut(),
      onClass: (classId) => this.#pickClass(classId),
      onBack: () => this.#back(),
    });
    window.addEventListener('hashchange', () => this.#move());
    if (!sample) this.#watchSignIn();
  }

  /**
   * Asks who is signed in and shows their hub. Meanwhile the adventures can be read, unless another tab was asked for.
   * Somebody who seems to be signed in is on the way to Today, so the adventures would only jump away under them.
   */
  async enter(first = false) {
    this.#visitor = null;
    this.#shell.setVisitor(null);
    const { sample } = this.#options;
    const marked = !sample && isMarked();
    const { tab } = placeFor(window.location.hash, 'out');
    if (!readAddress(window.location.hash) && (sample || marked)) this.#shell.showLoading('today', sample ? undefined : this.#words.shell.checking);
    else if (tab === 'adventures') this.#shell.showWork(this.#options.catalog, tab, { roomy: true });
    else this.#shell.showLoading(tab, this.#words.shell.checking);

    this.#trouble = null;
    let person = null;
    try {
      person = await this.#data.load();
    } catch (error) {
      const { errors } = this.#words;
      const text = error.status ? fill(errors.view, { message: error.message }) : errors.offline;
      if (error.status !== 401) this.#trouble = { text, tryAgain: () => this.enter(), everywhere: marked };
    }
    await this.#welcome(person, first);
  }

  /** Shows the hub to this person, or to somebody who is signed out. */
  async #welcome(person, first = false) {
    this.#visitor = visitorOf(person);
    // A server that doesn't answer hasn't said that anybody signed out, so the mark stays as it was.
    if (!this.#options.sample && !this.#trouble) markSignedIn(Boolean(person));
    this.#shell.setVisitor(this.#visitor, person);
    await this.#show(first);
  }

  /** Shows what the address says. */
  async #show(first = false) {
    if (this.#visitor === null) return; // enter() reads the address when it knows who this is
    this.#turn += 1;
    const turn = this.#turn;
    const visitor = this.#visitor;
    const params = placeFor(window.location.hash, visitor);
    const tab = tabFor(params, visitor);
    // An address that led somewhere else, or that named a learner to someone signed out, isn't kept.
    if (window.location.hash && window.location.hash !== writeAddress(params)) this.#replaceAddress(params);
    this.#shell.remember();
    this.#shell.say();
    const moved = !this.#params || this.#params.tab !== params.tab || this.#params.classId !== params.classId;
    if (this.#params && this.#params.tab !== params.tab) this.#shell.toTop();
    if (moved || params.uid === null) this.#shell.showDetails(null);
    this.#params = params;
    this.#onScreen = null;

    if (visitor === 'out' || visitor === 'guest') this.#showOpen(tab, visitor);
    else await this.#showView(tab, params, turn);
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
      this.#signIn ??= new SignIn({ words, source, onSignedIn: async () => this.#welcome(await this.#data.load({ fresh: true })) });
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
    const { shell: text, errors } = this.#words;
    if (!this.#classes) {
      if (!quiet) this.#shell.showLoading(tab);
      let classes;
      try {
        ({ classes } = await this.#data.classes());
      } catch (error) {
        if (turn === this.#turn && !quiet) {
          this.#shell.showProblem(tab, fill(errors.classes, { message: error.message }), () => this.#show());
        }
        return null;
      }
      if (turn !== this.#turn) return null;
      this.#classes = classes;
      this.#shell.showClasses(classes, this.#data.person);
    }
    if (!this.#classes.length) {
      if (!quiet) this.#shell.showWork(classHint(this.#words.today.no_class, this.#words), tab);
      return null;
    }
    const wanted = params.classId ?? this.#data.classId;
    const known = this.#classes.some(({ id }) => id === wanted);
    this.#data.classId = known ? wanted : this.#classes[0].id;
    this.#shell.markClass(this.#data.classId);
    if (known || params.classId === null) return { ...params, classId: this.#data.classId };
    const place = { ...params, classId: this.#data.classId, uid: null };
    this.#replaceAddress(place);
    this.#params = place;
    this.#shell.say(text.unknown_class);
    return place;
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
      data: this.#data, words, map, baseurl, catalog, adventures, school: readSchool(),
      go: (hash) => this.#go(hash),
      // A view that was left can still get an answer. It must not open details over another tab.
      showDetails: (node, title) => { if (this.#onScreen === view) this.#shell.showDetails(node, title); },
    });
    this.#views.set(tab, view);
    return view;
  }

  // --- is it still them? ---------------------------------------------------------------------------------------------

  /** The sign-in can end or change somewhere else: in another tab, or on the server. HubData keeps its answers, so nothing else would tell. */
  #watchSignIn() {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.#check(); });
    window.addEventListener('pageshow', ({ persisted }) => { if (persisted) this.#check(); });
    window.addEventListener('storage', ({ key, newValue }) => {
      const gone = key === null || (key === SIGNED_IN && newValue === null); // no key: everything was emptied
      if (gone) this.#check({ now: true });
    });
  }

  /**
   * Asks the server who is signed in, without anybody waiting for it, one question at a time. The same person notices
   * nothing, so a dialog or a half typed form stays, and neither does somebody whose server doesn't answer. `now` is
   * for news that a question already on its way may be too early for.
   */
  async #check({ now = false } = {}) {
    if (this.#options.sample) return;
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
        // A 401, or another person's answer, empties the page through #leave before this goes on.
        const person = await this.#data.load({ fresh: true }).catch(() => null);
        if (person && person.uid !== before.uid) this.#welcome(person); // their hub loads while the next question can go out
      } while (this.#checkAgain);
    } finally {
      this.#checking = false;
    }
  }

  // --- moving --------------------------------------------------------------------------------------------------------

  /** To what the address says, while the server is asked whether it is still the same person. */
  #move() {
    this.#check();
    return this.#show();
  }

  #go(hash) {
    if (hash !== window.location.hash) {
      // From learner to learner is one step for the browser's Back button, not thirty.
      const sameList = this.#params?.uid && readAddress(hash)?.uid;
      window.history[sameList ? 'replaceState' : 'pushState'](null, '', hash);
    }
    return this.#move();
  }

  #replaceAddress(params) {
    window.history.replaceState(null, '', writeAddress(params));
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

  // --- signing out ---------------------------------------------------------------------------------------------------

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
      // Nothing about them shows, but this browser is still signed in. The next person must know.
      this.#trouble = { text: fill(errors.sign_out, { message: error.message }), tryAgain: () => this.#signOut(), everywhere: true };
      await this.#show();
    }
  }

  /** After signing out, or when vr-backend no longer knows the visitor: nothing about them stays on the page. */
  #leave() {
    this.#views.forEach((view) => view.clear());
    this.#views.clear();
    this.#classes = null;
    this.#params = null;
    this.#signIn = null;
    // After "Sign out" the mark goes when the server has answered: other tabs ask who is signed in as soon as it does.
    if (!this.#options.sample && !this.#telling) markSignedIn(false);
    this.#shell.clear();
    this.#visitor = 'out';
    this.#replaceAddress({ tab: 'today' }); // it may hold a learner's id, and here is where the sign-in shows
    this.#show();
    this.#shell.say(this.#words.shell.signed_out);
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
