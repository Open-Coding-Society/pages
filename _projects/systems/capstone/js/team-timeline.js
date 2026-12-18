import { MinutesIssues } from './minutes-issues.js';
import { TeamDates } from './team-records.js';

// The Team Room's Timeline: every record in the team chat (calls, minutes, agenda items, questions
// and other systems' kinds, as Messages' RecordMarkers reads them), newest first under a heading
// per day, on the grammar's ocs__tree--timeline. It pages back fifty at a time.
//
// What is newer than the last visit is fresh (MOTION 5.8). The newest time seen is kept in
// localStorage under ocs-seen:group:<id>, written once the timeline has been in view for two
// seconds and when the person presses Got it. The first time the timeline is in view, the guide
// line draws down, the headings of days with fresh entries turn over 40ms apart, each before its own
// entries, and up to eight fresh entries in view land newest first from 120ms, 40ms apart; the
// reveal is over by 800ms.
// Fresh entries keep their tint until Got it, and one below the fold lands when 30% of it is in
// view. A record that arrives later lands on its own. With reduced motion nothing moves: fresh
// entries are tinted and the header line says how many. The grammar draws all of it; this only
// sets the hooks (data-fresh, data-changed, --ocs-stagger-index, --ocs-delay).
//
// The header line ("3 new since Tuesday · Got it") is a status banner that also holds the room's
// timeline-header sections (capstone-extras' capsule), so it shows while either has something.

const PAGE = 50;
const LANDING_CAP = 8;
// The first entry lands three stagger steps (120ms) after the guide line starts, and each day's
// heading turns 40ms after the last. The grammar adds up to three more steps to a heading by its place
// among its siblings, so with these a heading never turns after its first new entry lands.
const FIRST_STEP = 3;
const DAY_STEP_MS = 40;
const REVEAL_MS = 800;
const SETTLE_MS = 600; // a lone landing (320ms) is done well before its tint is left to hold
const SEEN_AFTER_MS = 2000;
const IN_VIEW = 0.3;
const BLANK = '\u00a0'; // a non-breaking space: a line's height with nothing on it
const ICONS = Object.freeze({
  'call:started': 'fa-video',
  'call:ended': 'fa-phone-slash',
  agenda: 'fa-list-ul',
  ask: 'fa-question-circle',
  minutes: 'fa-file-alt',
});

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (name in values ? String(values[name]) : slot));
const isCall = record => record.kind === 'call:started' || record.kind === 'call:ended';

/** Timeline: TeamTimeline.mount(slot, context) gives { update(state), destroy() }. */
export class TeamTimeline {
  #slot;
  #context;
  #timers;
  #list = null; // the ol, once records are drawn
  #header = null; // the status banner while it shows
  #more = null; // the Show older row while there is more
  #nodes = new Map(); // entry key or day key → its li
  #items = []; // the drawable records, newest first: { entry, words, label, dayKey }
  #shown = PAGE;
  #seen = null; // the last visit's time, or a later Got it
  #revealed = false;
  #landing = new Set(); // entries holding data-fresh="landing"
  #changed = new Set(); // day headings holding data-changed
  #newDays = new Set(); // day headings drawn since the reveal, to turn over when they land
  #times = new WeakMap(); // entry node → its record's time
  #listWatch = null;
  #entryWatch = null;
  #seenTimer = null;
  #timeouts = new Set();
  #issues; // the minutes' Next steps lines with their GitHub issues

  constructor(slot, context) {
    this.#slot = slot;
    this.#context = context;
    this.#timers = context.timers ?? globalThis;
    this.#issues = new MinutesIssues(context);
  }

  static mount(slot, context) {
    return new TeamTimeline(slot, context);
  }

  /** The one "since your last visit" key for a group (MOTION 5.8). */
  static seenKey(groupId) {
    return `ocs-seen:group:${groupId}`;
  }

  /** The time kept under a group's key, or null (never visited, unreadable, or storage refused). */
  static seen(storage, groupId) {
    try {
      const value = storage?.getItem(TeamTimeline.seenKey(groupId));
      const time = value ? new Date(value) : null;
      return time && !Number.isNaN(time.getTime()) ? time : null;
    } catch (error) {
      console.warn('Team room: the last visit could not be read, so everything counts as new', error);
      return null;
    }
  }

  /** Whether an element is drawn and inside the window (a hidden tab's panel is not). */
  static inView(element) {
    const rect = element.getBoundingClientRect();
    const height = globalThis.innerHeight || document.documentElement.clientHeight || 0;
    return rect.width > 0 && rect.bottom > 0 && rect.top < height;
  }

  update(state = {}) {
    if (state.records === null || state.records === undefined) {
      if (!this.#list) this.#showLoading();
      return;
    }
    if (state.records === false) {
      if (!this.#list || this.#list.dataset.loading !== undefined) this.#showFailed();
      return;
    }
    this.#seen = TeamTimeline.#latest(this.#seen, state.seen instanceof Date ? state.seen : null);
    this.#draw(state.records);
  }

  destroy() {
    this.#issues.destroy();
    this.#stopWatching();
    this.#timeouts.forEach(id => this.#timers.clearTimeout(id));
    this.#timeouts.clear();
    this.#slot.replaceChildren();
    this.#nodes.clear();
  }

  // ── Drawing ────────────────────────────────────────────────────────────────────────

  #draw(records) {
    const { RecordMarkers, timeZone } = this.#context;
    const known = new Set(this.#nodes.keys());
    this.#items = records.newestFirst().map(entry => {
      const words = RecordMarkers.describe(entry.record);
      const label = isCall(entry.record) ? RecordMarkers.callLabel(entry.record) : RecordMarkers.labelOf(entry.record);
      return { entry, words, label, dayKey: TeamDates.dayKey(entry.at, { timeZone }) };
    }).filter(item => item.words);
    if (!this.#items.length) {
      this.#showEmpty();
      return;
    }
    const firstDraw = !this.#list || this.#list.dataset.loading !== undefined;
    if (firstDraw) this.#startList();
    else this.#shown += this.#items.filter(item => !known.has(item.entry.key)).length;

    const added = this.#arrange(known);
    this.#drawMore();
    this.#drawHeader();
    if (!this.#revealed) {
      if (this.#listVisible()) this.#reveal();
      else this.#watchList();
    } else {
      this.#arrive(added, firstDraw);
    }
  }

  #startList() {
    const list = make('ol', 'ocs__tree ocs__tree--timeline');
    list.setAttribute('aria-label', this.#context.texts.title ?? '');
    list.setAttribute('tabindex', '-1');
    this.#list = list;
    this.#nodes.clear();
    this.#slot.replaceChildren(list);
  }

  // Puts the shown entries and their day headings in order, reusing the nodes already there so
  // their state (a held tint, a landing in progress) is left alone. Returns the entries added.
  #arrange(known) {
    const wanted = [];
    const added = [];
    let day = null;
    this.#items.slice(0, this.#shown).forEach(item => {
      if (item.dayKey !== day) {
        day = item.dayKey;
        wanted.push(this.#dayNode(item, known));
      }
      let node = this.#nodes.get(item.entry.key);
      if (!node) {
        node = this.#entryNode(item);
        this.#nodes.set(item.entry.key, node);
        if (!known.has(item.entry.key)) added.push(node);
      }
      wanted.push(node);
    });
    let cursor = this.#list.firstChild;
    wanted.forEach(node => {
      if (node === cursor) cursor = cursor.nextSibling;
      else this.#list.insertBefore(node, cursor);
    });
    const keep = new Set(wanted);
    [...this.#list.childNodes].filter(node => !keep.has(node)).forEach(node => node.remove());
    [...this.#nodes.keys()].filter(key => !keep.has(this.#nodes.get(key))).forEach(key => this.#nodes.delete(key));
    return added;
  }

  #dayNode(item, known) {
    const { texts, now, locale, timeZone } = this.#context;
    const key = `day:${item.dayKey}`;
    let node = this.#nodes.get(key);
    if (!node) {
      node = make('li', 'ocs__tree-day');
      node.dataset.day = item.dayKey;
      const time = make('time');
      time.setAttribute('datetime', item.dayKey);
      node.appendChild(time);
      this.#nodes.set(key, node);
      if (!known.has(key) && this.#revealed) this.#newDays.add(node);
    }
    const label = TeamDates.dayLabel(item.entry.at, { now: now(), locale, timeZone, words: texts });
    if (node.firstChild.textContent !== label) node.firstChild.textContent = label;
    return node;
  }

  #entryNode({ entry, words, label }) {
    const { group, baseurl = '', locale, timeZone } = this.#context;
    const node = make('li', 'ocs__tree-item');
    this.#times.set(node, entry.at);
    node.dataset.key = entry.key;
    node.dataset.record = entry.record.kind;
    node.setAttribute('id', `team-record-${entry.key}`);
    const time = make('time', '', TeamDates.time(entry.at, { locale, timeZone }));
    time.setAttribute('datetime', entry.at.toISOString());
    if (entry.id) {
      const link = make('a');
      link.setAttribute('href', `${baseurl}/dm?group=${encodeURIComponent(group.id)}&message=${encodeURIComponent(entry.id)}`);
      link.appendChild(time);
      node.appendChild(link);
    } else {
      node.appendChild(time);
    }
    const icon = make('i', `fas ${ICONS[entry.record.kind] ?? 'fa-comment-dots'}`);
    icon.setAttribute('aria-hidden', 'true');
    // describe() starts with the label, so the rest is what follows it (" · 42 min · 4 people").
    const rest = words.startsWith(label) ? words.slice(label.length) : ` · ${words}`;
    node.append(' ', icon, ' ', make('strong', '', label), rest);
    if (!isCall(entry.record) && entry.author) node.append(` · ${entry.author}`);
    this.#issues.attach(node, entry);
    return node;
  }

  #drawMore() {
    const more = this.#items.length > this.#shown;
    if (!more) {
      this.#more?.remove();
      this.#more = null;
      return;
    }
    if (this.#more) return;
    this.#more = make('div', 'ocs__links');
    const button = make('button', 'ocs__btn small', this.#context.texts.older);
    button.setAttribute('type', 'button');
    button.addEventListener('click', () => this.#showOlder());
    this.#more.appendChild(button);
    this.#list.parentNode.insertBefore(this.#more, this.#list.nextSibling);
  }

  // Older entries come in still; a fresh one (on a first visit) is simply there, tinted.
  #showOlder() {
    const before = new Set(this.#nodes.keys());
    this.#shown += PAGE;
    const added = this.#arrange(before);
    this.#newDays.clear();
    added.forEach(node => {
      if (this.#isFresh(node)) node.dataset.fresh = '';
    });
    this.#drawMore();
    if (!this.#more) added[0]?.querySelector('a')?.focus();
  }

  // ── The header line ────────────────────────────────────────────────────────────────

  #freshItems() {
    return this.#items.filter(item => !this.#seen || item.entry.at > this.#seen);
  }

  #drawHeader() {
    const { texts, now, locale, timeZone, headerSlots = [] } = this.#context;
    const count = this.#freshItems().length;
    const others = headerSlots.some(slot => !slot.hidden);
    if (!count && !others) {
      this.#header?.remove();
      this.#header = null;
      return;
    }
    if (!this.#header) {
      const banner = make('div', 'ocs__banner');
      banner.setAttribute('role', 'status');
      const text = make('p', 'ocs__banner-text');
      text.appendChild(make('strong'));
      const gotIt = make('button', 'ocs__btn small ocs__btn--press ocs__banner-action', texts.got_it);
      gotIt.setAttribute('type', 'button');
      gotIt.addEventListener('click', () => this.#gotIt());
      banner.append(text, gotIt);
      this.#slot.insertBefore(banner, this.#slot.firstChild);
      this.#header = banner;
    }
    const text = this.#header.firstChild;
    headerSlots.forEach(slot => { if (slot.parentNode !== text) text.appendChild(slot); });
    const line = !count ? ''
      : this.#seen ? fill(texts.new_since, { count, when: TeamDates.since(this.#seen, { now: now(), locale, timeZone }) })
        : fill(texts.new_first, { count });
    if (text.firstChild.textContent !== line) text.firstChild.textContent = line;
  }

  // Marks everything seen: the key, the tints (they settle as data-fresh goes), the header, and
  // the room (so its header sections can clear). Focus moves to the list the button was about.
  #gotIt() {
    const newest = this.#items[0]?.entry.at ?? null;
    if (newest) {
      this.#store(newest);
      this.#seen = TeamTimeline.#latest(this.#seen, newest);
    }
    this.#entryWatch?.disconnect();
    this.#entryWatch = null;
    this.#list.querySelectorAll('[data-fresh]').forEach(node => { delete node.dataset.fresh; });
    this.#landing.clear();
    this.#header?.remove();
    this.#header = null;
    this.#list.focus({ preventScroll: true });
    if (newest) this.#context.markSeen?.(newest);
  }

  // ── The reveal ─────────────────────────────────────────────────────────────────────

  #isFresh(node) {
    const at = this.#times.get(node);
    return Boolean(at) && (!this.#seen || at > this.#seen);
  }

  #listVisible() {
    if (!this.#context.IntersectionObserver) return true;
    return (this.#context.inView ?? TeamTimeline.inView)(this.#list);
  }

  // Waits for the list to come into view (a phone's hidden tab, or below the fold). While it is in
  // view the visit counts toward "seen".
  #watchList() {
    if (this.#listWatch || !this.#context.IntersectionObserver) return;
    this.#listWatch = new this.#context.IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting);
      if (visible && !this.#revealed) this.#reveal();
      else if (visible) this.#countSeen();
      else this.#stopCountingSeen();
    });
    this.#listWatch.observe(this.#list);
  }

  #reveal() {
    this.#revealed = true;
    this.#watchList();
    const fresh = [...this.#list.children].filter(node => node.classList.contains('ocs__tree-item') && this.#isFresh(node));
    this.#countSeen();
    if (!fresh.length) return;
    if (this.#context.motion.Motion.reduced) {
      fresh.forEach(node => { node.dataset.fresh = ''; });
      return;
    }
    const inView = this.#context.inView ?? TeamTimeline.inView;
    const seen = this.#context.IntersectionObserver ? fresh.filter(node => inView(node)) : fresh;
    const batch = seen.slice(0, LANDING_CAP);
    fresh.forEach(node => { node.dataset.fresh = ''; });
    batch.forEach((node, index) => this.#land(node, FIRST_STEP + index));
    this.#list.dataset.fresh = 'landing';
    const days = new Set(fresh.map(node => this.#dayOf(node)));
    [...this.#list.children].filter(node => days.has(node)).forEach((day, index) => this.#turn(day, index * DAY_STEP_MS));
    this.#later(REVEAL_MS, () => {
      delete this.#list.dataset.fresh;
      this.#settle();
    });
    // Below the fold: each lands on its own once 30% of it is in view.
    fresh.filter(node => !seen.includes(node)).forEach(node => this.#watchEntry(node));
  }

  // Records drawn after the reveal (a live arrival, a refresh): each lands on its own when in view.
  // A list drawn again from nothing (every record had gone) just tints what is new.
  #arrive(added, firstDraw) {
    const fresh = added.filter(node => this.#isFresh(node));
    const days = [...this.#newDays];
    this.#newDays.clear();
    if (firstDraw) fresh.forEach(node => { node.dataset.fresh = ''; });
    if (firstDraw || !fresh.length) return;
    const reduced = this.#context.motion.Motion.reduced;
    const inView = this.#context.inView ?? TeamTimeline.inView;
    let index = 0;
    fresh.forEach(node => {
      node.dataset.fresh = '';
      if (reduced) return;
      if (!this.#context.IntersectionObserver || inView(node)) this.#land(node, index++);
      else this.#watchEntry(node);
    });
    if (!reduced) days.forEach(day => this.#turn(day, 0));
    if (index) this.#later(SETTLE_MS, () => this.#settle());
  }

  #watchEntry(node) {
    if (!this.#context.IntersectionObserver) return;
    if (!this.#entryWatch) {
      this.#entryWatch = new this.#context.IntersectionObserver(entries => {
        entries.filter(entry => entry.isIntersecting && entry.intersectionRatio >= IN_VIEW - 0.01).forEach(entry => {
          this.#entryWatch.unobserve(entry.target);
          if (entry.target.dataset.fresh === undefined) return; // Got it came first
          this.#land(entry.target, 0);
          this.#later(SETTLE_MS, () => this.#settle());
        });
      }, { threshold: IN_VIEW });
    }
    this.#entryWatch.observe(node);
  }

  #land(node, step) {
    node.style.setProperty('--ocs-stagger-index', String(step));
    node.dataset.fresh = 'landing';
    this.#landing.add(node);
  }

  #turn(day, delayMs) {
    day.style.setProperty('--ocs-delay', `${delayMs}ms`);
    day.dataset.changed = '';
    this.#changed.add(day);
  }

  // Landings done: entries keep their tint (bare data-fresh), headings stop turning.
  #settle() {
    this.#landing.forEach(node => {
      if (node.dataset.fresh === 'landing') node.dataset.fresh = '';
      node.style.removeProperty('--ocs-stagger-index');
    });
    this.#landing.clear();
    this.#changed.forEach(day => {
      delete day.dataset.changed;
      day.style.removeProperty('--ocs-delay');
    });
    this.#changed.clear();
  }

  #dayOf(node) {
    let day = node.previousSibling;
    while (day && !day.classList.contains('ocs__tree-day')) day = day.previousSibling;
    return day;
  }

  // ── Seen ───────────────────────────────────────────────────────────────────────────

  #countSeen() {
    if (this.#seenTimer !== null) return;
    this.#seenTimer = this.#later(SEEN_AFTER_MS, () => {
      this.#seenTimer = null;
      const newest = this.#items[0]?.entry.at;
      if (newest) this.#store(newest);
    });
  }

  #stopCountingSeen() {
    if (this.#seenTimer === null) return;
    this.#timers.clearTimeout(this.#seenTimer);
    this.#timeouts.delete(this.#seenTimer);
    this.#seenTimer = null;
  }

  #store(time) {
    try {
      const key = TeamTimeline.seenKey(this.#context.group.id);
      const kept = TeamTimeline.seen(this.#context.storage, this.#context.group.id);
      if (!kept || time > kept) this.#context.storage.setItem(key, time.toISOString());
    } catch (error) {
      console.warn('Team room: the last visit could not be saved, so these records will show as new again', error);
    }
  }

  // ── States ─────────────────────────────────────────────────────────────────────────

  // Two flat rows at an entry's size; the grammar shows them only if loading passes 150ms.
  #showLoading() {
    const list = make('ol', 'ocs__tree ocs__tree--timeline');
    list.dataset.loading = '';
    list.setAttribute('aria-busy', 'true');
    list.setAttribute('aria-label', this.#context.texts.title ?? '');
    for (let index = 0; index < 2; index += 1) {
      const row = make('li', 'ocs__tree-item ocs__skeleton', BLANK);
      row.setAttribute('aria-hidden', 'true');
      list.appendChild(row);
    }
    this.#list = list;
    this.#slot.replaceChildren(list);
  }

  // A status line like the header line, with Try again at its end (as Up next's failed row has it).
  #showFailed() {
    const { texts, motion } = this.#context;
    const note = make('div', 'ocs__banner');
    note.setAttribute('role', 'status');
    const retry = make('button', 'ocs__btn small ocs__btn--press ocs__banner-action', texts.retry);
    retry.setAttribute('type', 'button');
    retry.addEventListener('click', () => {
      motion.Feedback?.pending(retry, texts.retrying);
      this.#context.refresh?.();
    });
    const text = make('p', 'ocs__banner-text');
    text.appendChild(make('strong', '', texts.failed));
    note.append(text, retry);
    this.#list = null;
    this.#slot.replaceChildren(note);
  }

  #showEmpty() {
    this.#stopWatching();
    this.#list = null;
    this.#nodes.clear();
    this.#header?.remove();
    this.#header = null;
    this.#more = null;
    const note = make('p', '', this.#context.texts.empty);
    this.#slot.replaceChildren(note);
    this.#drawHeader();
  }

  #stopWatching() {
    this.#listWatch?.disconnect();
    this.#entryWatch?.disconnect();
    this.#listWatch = null;
    this.#entryWatch = null;
    this.#stopCountingSeen();
  }

  #later(ms, callback) {
    const id = this.#timers.setTimeout(() => {
      this.#timeouts.delete(id);
      callback();
    }, ms);
    this.#timeouts.add(id);
    return id;
  }

  static #latest(a, b) {
    if (!a) return b;
    if (!b) return a;
    return a > b ? a : b;
  }
}
