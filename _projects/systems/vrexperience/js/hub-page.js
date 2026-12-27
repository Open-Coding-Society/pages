// Runs the hub at /vrexperience/: who is signed in decides the tabs, the address decides which one shows, and the
// views draw it. The page's starter script passes in the source and the other modules, so nothing here knows whether
// the answers come from vr-backend or from the sample.
import { fill, make, problem } from './dom.js';
import { AdventuresView } from './adventures-view.js';
import { HubActions } from './hub-actions.js';
import { HubAddress, loginLeavesSample } from './hub-address.js';
import { HubCover } from './hub-cover.js';
import { placeFor, readAddress, sameAccount, startClass, tabFor, visitorOf, writeAddress } from './hub-router.js';
import { FreshAnswers, HeaderReload, isMarked, markSignedIn, NOBODY, REFUSED, SignInWatch } from './hub-session.js';
import { HubShell } from './hub-shell.js';
import { readSchool } from './page-data.js';
import { classHint } from './progress-parts.js';

class Hub {
  #options;
  #words;
  #shell;
  #address;
  #data;
  #watch = null; // notices when the sign-in ends somewhere else; the sample has none
  #header = null; // the site's, above the hub; the sample leaves it alone
  #fresh = null; // asks again for what is on screen; the sample never changes
  #visitor = null; // a name in hub-router.js TABS; null while we ask
  #trouble = null; // the error, when the server refuses who is signed in (403) or can't say who it is. Not for a 401
  #last = null; // who the page was for, until enter() has compared them with who is there now
  #cover = null; // over the names while nobody can say for long whose they are; the sample has none
  #views = new Map(); // the views of whoever is signed in, by tab
  #onScreen = null; // the view in the work pane, the only one that may open details
  #params = null;
  #classes = null; // the ones in the class menu
  #actions = null; // what a teacher can change; null for everybody else
  #turn = 0; // goes up with every move, so an answer for an earlier one can tell it is late
  #start = 0; // the same for every enter(): only the last one may build the hub, or there would be two

  constructor(options) {
    const { root, words, source, HubData, address, baseurl, sample } = options;
    this.#options = options;
    this.#words = words;
    this.#data = new HubData({ source, onSignedOut: (refusal, other) => this.#leave(refusal, other), onOther: (person) => this.#welcome(person) });
    this.#shell = new HubShell({
      root, words, address, sample,
      onClass: (classId) => this.#pickClass(classId),
      onBack: () => this.#back(),
      onListClosed: () => this.#fresh?.settle(),
    });
    window.addEventListener('hashchange', () => this.#move());
    this.#address = new HubAddress({ root, go: (hash) => this.#go(hash) });
    if (sample) {
      loginLeavesSample({ baseurl, address });
      return;
    }
    this.#header = new HeaderReload();
    this.#fresh = new FreshAnswers({
      data: this.#data, learner: () => this.#params?.uid ?? null, isBusy: () => this.#isBusy(),
      redraw: (idle) => this.#show({ again: true, first: idle }),
    });
    this.#watch = new SignInWatch({
      data: this.#data, onPerson: (person) => this.#join(person), onUnsure: () => this.#cover.show(),
      onReturn: () => this.#fresh.returned(), onRestore: () => this.#restart(),
    });
    this.#cover = new HubCover({ root, text: words.sign_in.covered, label: words.status.try_again, tryAgain: () => this.#watch.check() });
  }

  /**
   * Asks who is signed in and shows their hub. Meanwhile the adventures can be read, unless another tab was asked for.
   * Somebody who seems to be signed in is on the way to Today, so the adventures would only jump away under them.
   * `doubt` is the server's answer that somebody else is here than the page was for. When it then names the same person
   * again, it contradicts itself, and only Try again goes on.
   */
  async enter(first = false, doubt = null) {
    this.#start += 1;
    const start = this.#start;
    const last = this.#last;
    this.#last = null;
    this.#visitor = null;
    this.#trouble = null;
    this.#shell.setVisitor(null);
    const { sample, catalog } = this.#options;
    const { tab } = placeFor(window.location.hash, 'out');
    if (!readAddress(window.location.hash) && (sample || isMarked())) this.#shell.showLoading('today', sample ? undefined : this.#words.shell.checking);
    else if (tab === 'adventures') {
      this.#shell.showWork(catalog, tab, { roomy: true });
      this.#shell.say(this.#words.shell.checking);
    } else this.#shell.showLoading(tab, this.#words.shell.checking);

    let person = null;
    let trouble = null;
    try {
      person = await this.#data.load();
    } catch (error) {
      if (error.status !== 401) trouble = error;
    }
    if (start !== this.#start) return;
    const isSame = Boolean(last && person && sameAccount(last, person));
    if (last && !isSame) this.#address.forget(); // it may hold a learner's id
    this.#trouble = isSame && doubt ? doubt : trouble;
    await this.#welcome(this.#trouble ? null : person, first);
  }

  /** Shows the hub to this person, or to somebody the server doesn't name. */
  async #welcome(person, first = false) {
    if (person) this.#trouble = null;
    this.#last = person;
    this.#visitor = visitorOf(person);
    // A server that can't tell hasn't said that anybody signed out, so the mark stays as it was.
    if (!this.#options.sample && (!this.#trouble || this.#trouble.status === 403)) markSignedIn(Boolean(person));
    if (this.#loadsAgain(person)) return;
    this.#shell.setVisitor(this.#visitor, person);
    if (this.#visitor === 'teacher') {
      this.#actions = new HubActions({
        data: this.#data, words: this.#words, host: this.#options.root, sample: this.#options.sample, frame: this.#shell,
        reload: () => this.#reload(), choose: (classId, uids) => this.#choose(classId, uids), settled: () => this.#fresh?.settle(), school: readSchool(),
      });
    }
    await this.#show({ first });
    if (this.#visitor === 'out' && !this.#trouble && this.#header?.hasSignedOut) this.#shell.say(this.#words.shell.signed_out);
  }

  /**
   * Whether the page is being loaded again, because the site's header is still about somebody else. A server that couldn't
   * tell who is here (a 503, no answer) has no news. Nothing about anybody is on the page by now.
   */
  #loadsAgain(person) {
    const who = person?.uid ?? (this.#trouble ? null : NOBODY);
    if (!this.#header?.tell(this.#trouble?.status === 403 ? REFUSED : who)) return false;
    this.#visitor = null;
    this.#shell.setVisitor(null);
    this.#shell.showLoading('today', this.#words.shell.checking);
    return true;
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
    this.#shell.remember();
    this.#shell.say(this.#uidTaken(tab));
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

  /** One line for somebody who got another user ID, because theirs was taken: what they had before isn't in this account. */
  #uidTaken(tab) {
    if (!this.#data.person?.uid_taken || !(tab === 'today' || tab === 'students')) return '';
    return this.#words.today.uid_taken[this.#visitor];
  }

  /** What anybody can see: the adventures, and over them how to get to the rest or why there is nothing. */
  #showOpen(tab, visitor) {
    const { catalog } = this.#options;
    if (visitor !== 'guest') this.#shell.showWork(make('div', { className: 'ocs__stack' }, this.#whyOut(), catalog), tab, { roomy: true });
    else if (tab === 'adventures') this.#shell.showWork(catalog, tab, { roomy: true });
    else this.#shell.showWork(make('p', { className: 'ocs__callout' }, this.#words.shell.guest), tab);
  }

  /**
   * Only somebody who isn't signed in is sent to /login. Somebody the server refuses would come straight back from there,
   * and while it can't tell, nobody is called signed out. The site's header adds the way back to the link when it is pressed.
   */
  #whyOut() {
    const { sign_in: say, status } = this.#words;
    const { baseurl, address } = this.#options;
    if (!this.#trouble) {
      return make('div', { className: 'ocs__banner' }, make('p', { className: 'ocs__banner-text' }, say.ask),
        make('div', { className: 'ocs__links' }, make('a', { className: 'ocs__btn accent fill', href: `${baseurl}/login` }, say.link),
          make('a', { className: 'ocs__btn', href: `${address}?sample=teacher` }, say.sample)));
    }
    if (this.#trouble.status !== 403) return problem(say.unknown, () => this.enter(), status.try_again);
    return make('div', { className: 'ocs__banner ocs__banner--bad', role: 'status' },
      make('p', { className: 'ocs__banner-text' }, fill(say.refused, { message: this.#trouble.message })));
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
   * The browser kept the whole page while another one was open, such as the one that signs out. So it starts again, as if
   * it had just been opened, and what it showed is gone before anybody sees it.
   */
  #restart(doubt = null) {
    this.#data.clear();
    this.#empty();
    return this.enter(false, doubt);
  }

  /** The server says who is here. That is news when the page shows nobody, or when it is covered. */
  #join(person) {
    if (this.#cover.isOn) {
      this.#cover.clear();
      this.#fresh.returned();
    }
    if (this.#visitor !== 'out') return; // it is their hub already, or it is starting and finds them itself
    if (!readAddress(window.location.hash)) this.#address.show({ tab: 'adventures' }); // somebody may be reading them
    this.#welcome(person);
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

  // --- the end of a sign-in ------------------------------------------------------------------------------------------

  /**
   * vr-backend no longer knows the visitor, refuses them, or says that it is somebody else: nothing about them stays. `other` is
   * who is here instead, when it said so.
   */
  #leave(refusal = null, other = null) {
    if (refusal?.isSomebodyElse) {
      this.#restart(refusal);
      return;
    }
    this.#empty();
    this.#last = null;
    this.#trouble = refusal;
    if (!this.#options.sample) markSignedIn(Boolean(other));
    this.#address.forget(); // it may hold a learner's id
    if (this.#loadsAgain(other)) return;
    this.#visitor = 'out';
    this.#show();
    if (!refusal) this.#shell.say(this.#words.shell.signed_out);
  }

  /** Takes every name, score and dialog off the page. What is still on its way draws nothing after this. */
  #empty() {
    this.#turn += 1;
    this.#actions?.stop();
    this.#actions = null;
    this.#views.forEach((view) => view.clear());
    this.#views.clear();
    this.#classes = null;
    this.#params = null;
    this.#onScreen = null;
    this.#cover?.clear();
    this.#shell.clear();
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
