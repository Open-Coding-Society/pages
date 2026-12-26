// The frame around the hub's views: the top bar, the sample banner, and the list, work and details panes.
// It draws what hub-page.js tells it and asks for no data. sass/main.scss decides which panes show side by side;
// when they don't fit, only the one named in data-pane shows, and Back leads out of it.
import { counted } from './assignment-words.js';
import { fill, make, problem } from './dom.js';
import { TABS } from './hub-router.js';

/** The same words long and short. The stylesheet shows one of them, so only that one is read aloud. */
const bothWays = (tag, long, short) => [make(tag, { className: 'vr-hub__long' }, long), make(tag, { className: 'vr-hub__short' }, short)];

/** Period 2 before Period 10. */
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

const nameOf = (element) => element.getAttribute('aria-label') ?? element.textContent;

export class HubShell {
  #root;
  #words;
  #tryAgain;
  #options;
  #opener = null; // what the visitor pressed in the work pane, such as to open the details
  #held = null; // what had the focus in the class menu or the details when they were about to be drawn again
  #classes = new Map(); // class id -> its button and its name

  /**
   * @param {object} options
   * @param {Element} options.root the page's .vr-hub element; what it held is replaced
   * @param {string} options.address the hub's own page, for the sample banner's links
   * @param {?string} options.sample "teacher" or "student" in sample mode
   * @param {Function} options.onSignOut called when "Not you? Sign out" is pressed
   * @param {Function} options.onClass called with the id of the class picked
   * @param {Function} options.onBack called when Back is pressed in the details pane
   * @param {Function} [options.onListClosed] called when a phone's class menu closes and no class was chosen
   */
  constructor({ root, words, address, sample = null, onSignOut, onClass, onBack, onListClosed = () => {} }) {
    this.#root = root;
    this.#words = words.shell;
    this.#tryAgain = words.status.try_again;
    this.#options = { address, sample, onSignOut, onClass, onBack };
    const text = this.#words;

    this.tabs = make('ul', { className: 'ocs__tabs-list' });
    this.account = make('div', { className: 'ocs__links vr-hub__account' });
    this.status = make('p', { className: 'ocs__text vr-hub__status', role: 'status' });
    // Which details opened. The pane's title shows it, so this is only for a screen reader.
    this.opened = make('p', { className: 'vr-hub__heard', role: 'status' });
    this.list = make('div', {
      className: 'vr-hub__pane vr-hub__list ocs__stack', onkeydown: ({ key }) => {
        if (key === 'Escape' && this.#closeList()) onListClosed();
      },
    });
    this.menu = make('div', { className: 'vr-hub__classes', role: 'group', 'aria-label': text.classes_title });
    this.change = make('button', {
      type: 'button', className: 'ocs__btn small vr-hub__change', hidden: true, onclick: () => this.#openList(),
    });
    // On a phone this is the page's title too: "Period 1 (change)". The view leaves its own out there.
    this.changeTitle = make('h2', { className: 'vr-hub__change-title', hidden: true }, this.change);
    this.view = make('div', { className: 'vr-hub__view' });
    this.work = make('section', { className: 'vr-hub__pane vr-hub__work', tabIndex: -1 }, this.changeTitle, this.view);
    this.detailsTitle = make('h2', { className: 'ocs__section-title ocs__section-title--page vr-hub__details-title', tabIndex: -1 }, text.details_title);
    this.detailsBody = make('div', { className: 'vr-hub__view' });
    this.details = make('section', { className: 'vr-hub__pane vr-hub__details ocs__stack', 'aria-label': text.details_title },
      make('div', { className: 'ocs__links vr-hub__back' },
        make('button', { type: 'button', className: 'ocs__btn small', onclick: () => onBack() }, text.back)),
      this.detailsTitle, this.detailsBody);
    this.panes = make('div', { className: 'vr-hub__panes' }, this.list, this.work, this.details);
    this.panes.dataset.pane = 'work';
    // A script moves the focus to titles. The stylesheet draws a ring round one only for somebody who uses the keyboard:
    // a browser also draws it after typing in a field, and then the title looks like a field.
    document.addEventListener('keydown', ({ key }) => { if (key === 'Tab') root.dataset.keys = 'true'; });
    document.addEventListener('pointerdown', () => { delete root.dataset.keys; });

    root.replaceChildren(...[
      sample ? this.#sampleBanner() : null,
      make('div', { className: 'vr-hub__bar' },
        make('h1', { className: 'vr-hub__title' }, text.title),
        make('nav', { className: 'ocs__tabs vr-hub__tabs', 'aria-label': text.tabs_label }, this.tabs),
        this.account),
      this.status,
      this.opened,
      this.panes,
    ].filter(Boolean));
    this.showDetails(null);
  }

  /** The tabs and the account line for this kind of visitor. null, while we ask who it is, has neither. */
  setVisitor(visitor, person = null) {
    const text = this.#words;
    this.#sideBySide(visitor === 'teacher');
    this.tabs.replaceChildren(...(TABS[visitor] ?? []).map((tab) => make('li', {},
      make('a', { className: 'ocs__tabs-btn', href: `#${tab}`, 'data-tab': tab },
        visitor === 'out' && tab === 'today' ? text.tabs.sign_in : text.tabs[tab]))));
    this.account.replaceChildren();
    if (!person) return;
    this.account.append(make('p', { className: 'ocs__text' }, fill(text.signed_in_as, { name: person.name })));
    if (this.#options.sample) return; // nobody is signed in, so there is nobody to sign out
    this.account.append(make('button', {
      type: 'button', className: 'ocs__btn small', onclick: () => this.#options.onSignOut(),
    }, text.not_you));
  }

  /** News in one line under the bar, read out by a screen reader. Empty text removes it. */
  say(text = '') {
    this.status.textContent = text;
  }

  /** Puts a view in the work pane under this tab. roomy: this tab has no details until something opens them. */
  showWork(element, tab, { label = this.#words.tabs[tab], roomy = false } = {}) {
    this.tabs.querySelectorAll('a').forEach((link) => {
      if (link.dataset.tab === tab) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    this.work.setAttribute('aria-label', label);
    if (roomy) this.panes.dataset.roomy = 'true';
    else delete this.panes.dataset.roomy;
    // The same view stays where it is, so what is focused or half typed in it isn't lost.
    if (this.view.firstChild !== element) {
      this.view.replaceChildren(element);
      this.#opener = null; // what opened the details was in the view that just left
    }
    if (this.panes.dataset.pane === 'list') this.panes.dataset.pane = 'work';
  }

  showLoading(tab, text = this.#words.loading) {
    this.showWork(make('div', { className: 'ocs__loading', role: 'status' },
      make('div', { className: 'ocs__spinner' }), make('p', { className: 'ocs__text' }, text)), tab);
  }

  showProblem(tab, text, tryAgain) {
    // With nothing else to show, the way to what still works.
    this.showWork(make('div', { className: 'ocs__stack' }, problem(text, tryAgain, this.#tryAgain),
      make('div', { className: 'ocs__links' }, make('a', { className: 'ocs__btn', href: '#adventures' }, this.#words.read_adventures))), tab);
  }

  // --- the class menu ------------------------------------------------------------------------------------------------

  /**
   * Fills the list pane, again after each change. `person` is who is signed in: an Admin sees other teachers' classes,
   * so those say whose. `tools` goes under the menu: the buttons that make and edit a class.
   */
  showClasses(classes, person, tools) {
    const text = this.#words;
    this.#sideBySide(classes.length > 0);
    this.#classes = new Map([...classes].sort(byName).map(({ id, name, owner, learners, assignments }) => {
      // A class keeps its button, so one that has the focus still has it when only the counts changed.
      const button = this.#classes.get(id)?.button ?? make('button', { type: 'button', className: 'ocs__hub-card', onclick: () => this.#pick(id) });
      button.replaceChildren(...[
        make('strong', { className: 'ocs__hub-card-title' }, name),
        owner && owner.uid !== person.uid ? make('p', { className: 'ocs__text' }, fill(text.class_owner, { name: owner.name })) : null,
        make('p', { className: 'ocs__text' }, this.#size(learners, assignments)),
      ].filter(Boolean));
      return [id, { button, name }];
    }));
    this.menu.replaceChildren(...[...this.#classes.values()].map(({ button }) => button));
    if (!classes.length) this.list.replaceChildren();
    else if (!tools.isConnected) this.list.replaceChildren(make('h2', { className: 'ocs__section-title' }, text.classes_title), this.menu, tools);
  }

  /** "8 students, 2 assignments". A class with nobody in it says so, and counts only what there is. */
  #size(learners, assignments) {
    const text = this.#words;
    return [
      learners ? counted(text.students, learners) : text.no_students,
      learners || assignments ? counted(text.assignments, assignments) : null,
    ].filter(Boolean).join(', ');
  }

  /** Marks the chosen class in the menu, and names it on the button that opens the menu on a phone. */
  markClass(classId) {
    this.#classes.forEach(({ button }, id) => {
      button.setAttribute('aria-pressed', id === classId);
      button.classList.toggle('ocs__hub-card--selected', id === classId);
    });
    const chosen = this.#classes.get(classId);
    this.change.hidden = !chosen;
    this.changeTitle.hidden = !chosen;
    this.change.textContent = chosen ? fill(this.#words.change_class, { name: chosen.name }) : '';
  }

  /** Teachers get list, work and details beside each other. Everyone else has one column, with details in its place. */
  #sideBySide(on) {
    this.#root.dataset.layout = on ? 'panes' : 'one';
  }

  #openList() {
    this.panes.dataset.pane = 'list';
    this.list.querySelector('[aria-pressed="true"]')?.focus();
  }

  /** Where the menu is open in place of the work, on a phone, that goes back to the work and to the button that opened it. */
  #closeList() {
    if (this.panes.dataset.pane !== 'list') return false;
    this.panes.dataset.pane = 'work';
    this.change.focus();
    return true;
  }

  #pick(classId) {
    this.#closeList();
    this.panes.dataset.pane = 'work';
    this.#options.onClass(classId);
  }

  // --- the details pane ----------------------------------------------------------------------------------------------

  /**
   * Keeps what the visitor last pressed, by its name too: a view that draws itself again makes a new button for the
   * same thing. hub-page.js calls this before it moves or draws again, while the button is still there.
   */
  remember() {
    const element = document.activeElement;
    const pane = [this.list, this.work, this.details].find((one) => element && one !== element && one.contains(element));
    if (!pane) return;
    const kept = { pane, element, tag: element.tagName.toLowerCase(), name: nameOf(element) };
    // Apart, because Back still leads to what opened the details after something in the details was pressed.
    if (pane === this.work) this.#opener = kept;
    else this.#held = kept;
  }

  /** Puts something in the details pane, or empties it. Beside the work, neither the focus nor the page moves. */
  showDetails(node, title = this.#words.details_title) {
    if (!node) {
      this.detailsTitle.textContent = this.#words.details_title;
      this.detailsBody.replaceChildren(make('p', { className: 'ocs__text' }, this.#words.details_empty));
      this.opened.textContent = ''; // it may still name who the details were about
      if (this.panes.dataset.pane === 'details') this.panes.dataset.pane = 'work';
      return;
    }
    const wasInside = this.details.contains(document.activeElement);
    if (!wasInside) this.remember();
    this.detailsTitle.textContent = title;
    if (this.detailsBody.firstChild !== node) this.detailsBody.replaceChildren(node);
    const opened = this.panes.dataset.pane !== 'details';
    this.panes.dataset.pane = 'details';
    const covered = this.work.offsetWidth === 0; // the stylesheet shows one pane at a time here
    const lost = wasInside && !this.details.contains(document.activeElement);
    if (opened && covered) this.#scrollUpTo(this.details); // they start above what was pressed far down a list
    if ((opened && covered) || lost) this.detailsTitle.focus({ preventScroll: true });
    else if (!wasInside) this.opened.textContent = fill(this.#words.details_open, { title });
  }

  /**
   * Finds a place for focus that went away with something that was replaced or closed: what had it, or what opened the
   * details, or the ones drawn in their place, or else the title of what the work pane shows. Any other focus stays where
   * it is.
   */
  keepFocus() {
    const held = this.#held;
    this.#held = null;
    const focused = document.activeElement;
    const closed = this.details.contains(focused) && this.panes.dataset.pane !== 'details';
    if (focused && focused !== document.body && focused.isConnected && !closed) return;
    if (!closed && this.#focusAgain(held)) return;
    if (!this.#focusAgain(this.#opener)) this.focusPane();
    this.#opener = null;
  }

  /** False when it is gone, or in a pane that doesn't show now, which a browser doesn't focus. */
  #focusAgain(kept) {
    if (!kept) return false;
    const { pane, element, tag, name } = kept;
    const again = element.isConnected ? element
      : [...pane.querySelectorAll(tag)].find((candidate) => !candidate.disabled && nameOf(candidate) === name);
    again?.focus(); // the page scrolls only when it is out of sight
    return Boolean(again) && document.activeElement === again;
  }

  /**
   * Focus on the title of what the work pane shows, or on the problem in its place, without moving the page. An element
   * that doesn't show can't take the focus: a phone has the class button as the title, and the details can cover all of
   * the work.
   */
  focusPane() {
    const title = this.view.querySelector('h2, .ocs__banner--bad'); // whichever comes first
    if (title) title.tabIndex = -1;
    for (const place of [title, this.change.hidden ? null : this.change, this.work, this.detailsTitle]) {
      place?.focus({ preventScroll: true });
      if (place && document.activeElement === place) return;
    }
  }

  /** A new tab starts at its top. The page moves only when it is scrolled past that. */
  toTop() {
    this.#scrollUpTo(this.#root);
  }

  #scrollUpTo(element) {
    if (element.getBoundingClientRect().top < 0) element.scrollIntoView({ block: 'start' });
  }

  // --- leaving -------------------------------------------------------------------------------------------------------

  /** Takes every name and score out of the frame. The views clear themselves. */
  clear() {
    this.#opener = null;
    this.#held = null;
    this.#classes = new Map();
    this.menu.replaceChildren();
    this.list.replaceChildren();
    this.markClass(null);
    this.setVisitor('out');
    this.showDetails(null);
    this.say();
  }

  #sampleBanner() {
    const { sample, address } = this.#options;
    const text = this.#words;
    const other = sample === 'teacher' ? 'student' : 'teacher';
    // Whole page loads, not tabs: the real page and the sample never share a page.
    return make('div', { className: 'ocs__banner ocs__banner--warn vr-hub__sample' },
      make('p', { className: 'ocs__banner-text' }, ...bothWays('strong', text[`sample_${sample}`], text.sample_short)),
      make('a', { className: 'ocs__btn small', href: `${address}?sample=${other}` }, ...bothWays('span', text[`see_${other}`], text[`see_${other}_short`])),
      make('a', { className: 'ocs__btn small', href: address }, ...bothWays('span', text.leave_sample, text.leave_short)));
  }
}
