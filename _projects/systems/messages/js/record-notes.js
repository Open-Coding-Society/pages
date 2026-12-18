// Draws the records a chat keeps (record-markers.js reads them), for message-log.js.
//
// A call's start and end are lines on the grammar's timeline (ocs__tree--timeline), with no
// avatar or actions: Spring writes them and refuses any edit. Consecutive call lines share one
// timeline. The newest start of a room offers Join while the call is live, which the host checks
// against GET /api/calls/live (thread.js, joinCalls) and a start that arrives live shows at once;
// a later end for the room turns the start into "Ended". Join goes to the host's callLink(call)
// (/dm passes the calls system's CallEntry.linkFor) or else to joinHref under baseurl. An end
// links the call's minutes.
//
// A team's notes (agenda items, questions, minutes, answers and other systems' kinds) are
// messages, so their author can reply, edit or delete them: their body is a pill naming the kind,
// then the words as text. A question shows "Answered" once Mentor Hour marks it; a bare mark
// shows nothing at all.
//
// History is still. A line that arrives live lands (MOTION 5.9): with the log at its foot it wipes
// in (data-fresh="landing"), its figures turn over a beat later (data-changed, held back by
// --ocs-delay), and its tint settles when data-fresh goes; above the foot it only keeps the tint
// until half of it has been in view for a second. With reduced motion the line just appears and
// its figures stay still. The grammar draws all of it; this only sets the hooks.
import { RecordMarkers } from './record-markers.js';

const PARAMS = Object.freeze({ GROUP: 'group', DM: 'dm', COURSE: 'course' });
// The calls system's own: its Call link's camera, and Leave's hang-up for an end.
const ICONS = Object.freeze({ 'call:started': 'fa-video', 'call:ended': 'fa-phone-slash' });

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

function icon(name) {
  const glyph = make('i', `fas ${name}`);
  glyph.setAttribute('aria-hidden', 'true');
  return glyph;
}

function pill(tone, text) {
  return make('b', `ocs__status-pill ocs__status-pill--${tone}`, text);
}

function timeOf(when) {
  const time = make('time');
  time.setAttribute('datetime', when.toISOString());
  time.textContent = when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return time;
}

const isCall = record => record.kind === 'call:started' || record.kind === 'call:ended';

/**
 * One log's records: draws them, keeps Join, Ended, Answered and the minutes links true, and runs
 * their landing.
 */
export class RecordNotes {
  /** What the record lines' controls say, beyond RecordMarkers.TEXTS. */
  static TEXTS = Object.freeze({
    seeAnswer: 'See the answer',
  });

  // MOTION 5.9's settle, and the grammar's stagger ($motion-stagger) for entries that land
  // together, which this numbers with --ocs-stagger-index (the twelfth and later share a step).
  static SETTLE_AT_MS = 600;
  static STAGGER_MS = 40;
  static STAGGER_STEPS = 11;
  // MOTION 5.9: a call line's figures turn over this long after its wipe starts.
  static FIGURES_AT_MS = 120;
  // Out of view: the tint stays until half the line has been seen for this long.
  static SEEN_MS = 1000;
  // A line a search or a link jumps to keeps its tint this long, then settles.
  static FOUND_MS = 2000;

  /** Where Join goes: the call page, as CallModel.contextFromQuery reads it. */
  static joinHref(call, baseurl = '') {
    const base = String(baseurl ?? '').replace(/\/+$/, '');
    const query = new URLSearchParams({ [PARAMS[call.contextType]]: call.contextKey });
    if (call.purpose) query.set('purpose', call.purpose);
    return `${base}/calls/?${query}`;
  }

  /**
   * A figure's flap cells: a cell per digit and one per run of other characters, its spaces
   * no-break so they survive between the cells (an inline-flex box drops plain ones).
   */
  static cells(text) {
    return (String(text).match(/\d|\D+/g) || []).map(part => part.replace(/ /g, ' '));
  }

  #element;
  #text;
  #baseurl;
  #joinCalls;
  #callLink;
  #onReveal;
  #entries = new Map(); // key → { key, record, stored, node, seq, state }
  #seq = 0;
  #run = null; // the timeline the last call line went into
  #live = new Set(); // rooms with a live call, from the last check and live starts since
  #timers = new Map(); // key → timeout ids
  #watched = new Map(); // a line out of view → { key, timer, onSeen }
  #observer = null;

  /**
   * @param {object} options
   * @param {HTMLElement} options.element the log
   * @param {object} options.text the log's wording (LOG_TEXTS, with RecordMarkers.TEXTS and TEXTS)
   * @param {string} options.baseurl the site's baseurl, for Join
   * @param {boolean} options.joinCalls whether starts may offer Join (the host checks live calls)
   * @param {Function|null} options.callLink callLink(call) is where Join goes, or null for no Join
   * @param {Function} options.onReveal onReveal(key) jumps to a message
   */
  constructor({ element, text, baseurl = '', joinCalls = false, callLink = null, onReveal = () => {} }) {
    this.#element = element;
    this.#text = text;
    this.#baseurl = baseurl;
    this.#joinCalls = joinCalls === true;
    this.#callLink = typeof callLink === 'function' ? callLink : null;
    this.#onReveal = onReveal;
  }

  /** Whether a record draws as a line of its own rather than as a message. */
  static isLine(record) {
    return Boolean(record) && isCall(record);
  }

  /** Whether a record shows anything: an answered mark without words shows nothing. */
  static shows(record) {
    return !(record.kind === 'ask:answered' && !RecordMarkers.textOf(record.body));
  }

  // ── Call lines ─────────────────────────────────────────────────────────────────────

  /**
   * Appends a call's line. live: it arrived over the socket; nearBottom: the log was at its
   * foot, so it lands where you are looking.
   */
  addCall(stored, record, { live = false, nearBottom = true } = {}) {
    const line = make('li', 'ocs__tree-item');
    line.dataset.key = stored.key;
    line.dataset.record = record.kind;
    this.#drawCall(line, stored, record);
    // A new timeline unless the last thing in the log is this one (an empty log has none).
    if (!this.#run || this.#run !== this.#element.lastChild) {
      this.#run = make('ol', 'chat-system ocs__tree ocs__tree--timeline');
      this.#run.dataset.records = '';
      this.#element.appendChild(this.#run);
    }
    this.#run.appendChild(line);
    if (live && record.kind === 'call:started') this.#live.add(record.call.roomId);
    this.#track(stored, record, line);
    if (live) this.#land(stored.key, line, [line], nearBottom);
    return line;
  }

  #drawCall(line, stored, record) {
    const t = RecordMarkers.words(this.#text);
    const sentAt = stored.sentAt ? new Date(stored.sentAt) : null;
    const when = sentAt && !Number.isNaN(sentAt.getTime()) ? sentAt : record.call.endedAt || null;
    line.append(icon(ICONS[record.kind]), ' ', make('strong', '', RecordMarkers.callLabel(record, this.#text)));
    if (record.kind === 'call:ended') {
      const { startedAt, endedAt, people, more } = record.call;
      line.append(' · ', this.#flap(RecordMarkers.duration(startedAt, endedAt, t)));
      const total = people.length + more;
      if (total) {
        line.append(' · ', this.#flap(RecordMarkers.peopleCount(total, t)));
        const names = RecordMarkers.names(people, more, t);
        if (names) line.append(`: ${names}`);
      }
    }
    if (when) line.append(' · ', timeOf(when));
  }

  #flap(text) {
    const flap = make('b', 'ocs__flap');
    RecordNotes.cells(text).forEach(part => flap.appendChild(make('i', 'ocs__flap-cell', part)));
    return flap;
  }

  // ── Notes ──────────────────────────────────────────────────────────────────────────

  /**
   * Draws a note's body into a message's body element: its pill, then its words as text (or a
   * registered kind's own drawing). Returns the words' HTML, for the link cards.
   */
  drawNote(body, record) {
    const label = RecordMarkers.labelOf(record, this.#text);
    body.replaceChildren(pill('neutral', label));
    const kind = RecordMarkers.registered(record.kind);
    if (record.kind === 'minutes') {
      const lines = RecordMarkers.minutesLines(record.body);
      if (lines.length) body.appendChild(this.#minutesList(lines));
      return record.body;
    }
    if (isCall(record)) {
      body.append(` ${RecordMarkers.describe(record, this.#text)}`);
      return '';
    }
    if (typeof kind?.render === 'function') {
      try {
        const drawn = kind.render(record);
        const nodes = (Array.isArray(drawn) ? drawn : [drawn]).filter(node => node && typeof node.nodeType === 'number');
        body.append(' ', ...nodes);
        return record.body;
      } catch (error) {
        console.warn(`Messages: the ${record.kind} record could not draw itself, so its words show`, error);
        body.replaceChildren(pill('neutral', label));
      }
    }
    const words = RecordMarkers.textOf(record.body);
    if (words) body.append(` ${words}`);
    return record.body;
  }

  #minutesList(lines) {
    const list = make('ol', 'ocs__tree ocs__tree--timeline');
    lines.forEach(({ label, text }) => {
      const item = make('li', 'ocs__tree-item');
      if (label) item.append(make('strong', '', label), `: ${text}`);
      else item.textContent = text;
      list.appendChild(item);
    });
    return list;
  }

  /**
   * Keeps a note the log drew as a message (row) or held without drawing it (a bare mark), so
   * questions, answers and minutes stay linked. live and nearBottom as for addCall.
   */
  addNote(stored, record, row = null, { live = false, nearBottom = true } = {}) {
    this.#track(stored, record, row);
    if (live && row && record.kind === 'minutes') {
      const sections = row.querySelector('.chat-msg-body')?.querySelectorAll('li') || [];
      if (sections.length) this.#land(stored.key, row, sections, nearBottom);
    }
  }

  /** A note's body was drawn again (an edit): its links go back on. */
  redrawn(key, record) {
    const entry = this.#entries.get(key);
    if (!entry) return;
    if (record) {
      entry.record = record;
      entry.state = null;
    } else {
      this.#entries.delete(key);
    }
    this.#refresh();
  }

  /** A record was deleted: its line goes; a note's row is the log's to mark. */
  forget(key) {
    const entry = this.#entries.get(key);
    if (!entry) return;
    this.#cancel(key);
    this.#entries.delete(key);
    if (isCall(entry.record)) {
      const run = entry.node.parentNode;
      entry.node.remove();
      if (run && !run.firstChild) {
        run.remove();
        if (this.#run === run) this.#run = null;
      }
    }
    this.#refresh();
  }

  /** Whether the log holds this record. */
  has(key) {
    return this.#entries.has(key);
  }

  /** Whether a call's start shows, which is when a Join could. */
  hasCallStarts() {
    return [...this.#entries.values()].some(entry => entry.record.kind === 'call:started');
  }

  // ── Live calls ─────────────────────────────────────────────────────────────────────

  /** The rooms with a live call the viewer may join, from GET /api/calls/live. */
  setLiveCalls(roomIds) {
    if (!this.#joinCalls) return;
    this.#live = new Set([...(roomIds || [])].map(Number).filter(Number.isSafeInteger));
    this.#refresh();
  }

  // ── State ──────────────────────────────────────────────────────────────────────────

  #track(stored, record, node) {
    this.#seq += 1;
    this.#entries.set(stored.key, { key: stored.key, record, stored, node, seq: this.#seq, state: null });
    this.#refresh();
  }

  // Works out every line's Join, Ended, Answered and minutes link again, and touches only the
  // lines whose state changed. A chat holds a few dozen records at most.
  #refresh() {
    const entries = [...this.#entries.values()].sort((a, b) => a.seq - b.seq);
    const starts = entries.filter(entry => entry.record.kind === 'call:started');
    const lastStartBefore = (seq, roomId = null) => starts
      .filter(start => start.seq < seq && (roomId === null || start.record.call.roomId === roomId)).at(-1) || null;
    const minutesOf = new Map(); // a start's key → its call's minutes
    entries.filter(entry => entry.record.kind === 'minutes' && entry.node).forEach(entry => {
      const start = lastStartBefore(entry.seq);
      if (start && !minutesOf.has(start.key)) minutesOf.set(start.key, entry);
    });
    entries.forEach(entry => {
      const { record } = entry;
      if (record.kind === 'call:started') {
        const room = record.call.roomId;
        const over = entries.some(other => other.record.kind === 'call:ended' && other.record.call.roomId === room && other.seq > entry.seq);
        const newest = starts.filter(start => start.record.call.roomId === room).at(-1) === entry;
        const href = this.#joinCalls && newest && !over && this.#live.has(room) ? this.#joinTo(record.call) : null;
        this.#show(entry, href ? `join:${href}` : over ? 'over' : '', () => this.#startTail(href, over));
      } else if (record.kind === 'call:ended') {
        const start = lastStartBefore(entry.seq, record.call.roomId);
        const minutes = start ? minutesOf.get(start.key) : null;
        this.#show(entry, minutes ? `minutes:${minutes.key}` : '', () => this.#minutesTail(minutes));
      } else if (record.kind === 'ask' && entry.node) {
        const id = entry.stored.id === undefined || entry.stored.id === null ? null : String(entry.stored.id);
        const marks = id === null ? [] : entries.filter(other => other.record.kind === 'ask:answered' && other.record.args[0] === id);
        const answer = marks.filter(mark => mark.node).at(-1);
        this.#show(entry, marks.length ? `answered:${answer?.key || ''}` : '', () => this.#answerTail(marks.length > 0, answer));
      }
    });
  }

  // Replaces the controls at the end of a record's line when its state changes.
  #show(entry, state, build) {
    if (entry.state === state || !entry.node) return;
    entry.state = state;
    const host = isCall(entry.record) ? entry.node : entry.node.querySelector('.chat-msg-body');
    if (!host) return;
    (entry.tail || []).forEach(node => node.remove());
    entry.tail = state ? build() : [];
    host.append(...entry.tail);
  }

  // Where Join goes: the host's callLink when it has one (null: no Join), else the call page.
  #joinTo(call) {
    if (!this.#callLink) return RecordNotes.joinHref(call, this.#baseurl);
    try {
      return this.#callLink(call) || null;
    } catch (error) {
      console.warn('Messages: callLink failed, so the call line offers no Join', error);
      return null;
    }
  }

  #startTail(href, over) {
    const t = RecordMarkers.words(this.#text);
    if (href) {
      // The OCS icon button: ocs__btn--icon spaces the glyph (ocs__btn-icon) from the word, which
      // sits straight in the button because a theme preset recolours any span.
      const link = make('a', 'ocs__btn ocs__btn--icon small accent fill');
      link.setAttribute('href', href);
      link.dataset.action = 'join-call';
      const glyph = make('i', 'ocs__btn-icon fas fa-phone');
      glyph.setAttribute('aria-hidden', 'true');
      link.append(glyph, t.callJoin);
      return [document.createTextNode(' '), link];
    }
    return over ? [document.createTextNode(' '), pill('neutral', t.callOver)] : [];
  }

  #minutesTail(minutes) {
    if (!minutes) return [];
    const link = make('button', 'chat-system-link', RecordMarkers.words(this.#text).callMinutes);
    link.type = 'button';
    link.addEventListener('click', () => this.#onReveal(minutes.key));
    return [document.createTextNode(' · '), link];
  }

  #answerTail(answered, answer) {
    if (!answered) return [];
    const tail = [document.createTextNode(' '), pill('good', RecordMarkers.words(this.#text).askAnswered)];
    if (answer) {
      const link = make('button', 'chat-system-link', this.#text.seeAnswer);
      link.type = 'button';
      link.addEventListener('click', () => this.#onReveal(answer.key));
      tail.push(document.createTextNode(' '), link);
    }
    return tail;
  }

  // ── Motion ─────────────────────────────────────────────────────────────────────────

  /** Whether the reader asked for less motion: then a line that lands just appears. */
  static reducesMotion() {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
  }

  // A line that arrived live. `fresh` are the entries that land together (a call line, or a minutes
  // message's sections): they are numbered for the grammar's stagger, and the settle waits for the
  // last of them. One entry has no number, so it lands at once, wherever it sits in its timeline.
  #land(key, target, fresh, nearBottom) {
    const delay = Math.min(fresh.length - 1, RecordNotes.STAGGER_STEPS) * RecordNotes.STAGGER_MS;
    const cells = () => target.querySelectorAll('.ocs__flap-cell');
    const flaps = () => target.querySelectorAll('.ocs__flap');
    const settle = () => {
      fresh.forEach(entry => {
        entry.removeAttribute('data-fresh');
        entry.style.removeProperty('--ocs-stagger-index');
      });
      cells().forEach(cell => cell.removeAttribute('data-changed'));
      flaps().forEach(flap => flap.style.removeProperty('--ocs-delay'));
    };
    if (!nearBottom) {
      fresh.forEach(entry => entry.setAttribute('data-fresh', ''));
      this.#watch(key, target, settle);
      return;
    }
    if (fresh.length > 1) {
      fresh.forEach((entry, index) => {
        entry.style.setProperty('--ocs-stagger-index', String(Math.min(index, RecordNotes.STAGGER_STEPS)));
      });
    }
    fresh.forEach(entry => entry.setAttribute('data-fresh', 'landing'));
    if (!RecordNotes.reducesMotion()) {
      // Marked in the same frame as the wipe and held back by --ocs-delay, hidden until they turn:
      // a cell marked 120ms later would show in the wipe, blank, then rise.
      flaps().forEach(flap => flap.style.setProperty('--ocs-delay', `${RecordNotes.FIGURES_AT_MS}ms`));
      cells().forEach(cell => cell.setAttribute('data-changed', ''));
    }
    this.#later(key, RecordNotes.SETTLE_AT_MS + delay, settle);
  }

  /** Tints a call line a search or a link jumped to, then lets it settle. */
  flash(key) {
    const entry = this.#entries.get(key);
    if (!entry || !isCall(entry.record)) return false;
    this.#cancel(key);
    entry.node.setAttribute('data-fresh', '');
    this.#later(key, RecordNotes.FOUND_MS, () => entry.node.removeAttribute('data-fresh'));
    return true;
  }

  #later(key, ms, run) {
    const timer = setTimeout(() => {
      this.#timers.get(key)?.delete(timer);
      run();
    }, ms);
    if (!this.#timers.has(key)) this.#timers.set(key, new Set());
    this.#timers.get(key).add(timer);
  }

  // Settles a line once half of it has been in view for SEEN_MS. Without IntersectionObserver
  // it settles as a landing line would.
  #watch(key, target, onSeen) {
    if (typeof globalThis.IntersectionObserver !== 'function') {
      this.#later(key, RecordNotes.SETTLE_AT_MS, onSeen);
      return;
    }
    if (!this.#observer) {
      this.#observer = new globalThis.IntersectionObserver(found => found.forEach(change => this.#seen(change)), {
        root: this.#element, threshold: 0.5,
      });
    }
    this.#watched.set(target, { key, timer: null, onSeen });
    this.#observer.observe(target);
  }

  #seen({ target, isIntersecting, intersectionRatio }) {
    const watch = this.#watched.get(target);
    if (!watch) return;
    if (!isIntersecting || intersectionRatio < 0.5) {
      clearTimeout(watch.timer);
      watch.timer = null;
      return;
    }
    if (watch.timer) return;
    watch.timer = setTimeout(() => {
      this.#unwatch(target);
      watch.onSeen();
    }, RecordNotes.SEEN_MS);
  }

  #unwatch(target) {
    const watch = this.#watched.get(target);
    if (!watch) return;
    clearTimeout(watch.timer);
    this.#watched.delete(target);
    this.#observer?.unobserve(target);
  }

  #cancel(key) {
    this.#timers.get(key)?.forEach(timer => clearTimeout(timer));
    this.#timers.delete(key);
    [...this.#watched.entries()].filter(([, watch]) => watch.key === key).forEach(([target]) => this.#unwatch(target));
  }

  /** Forgets every record (the log was cleared); what was live stays known. */
  clear() {
    [...this.#timers.keys()].forEach(key => this.#cancel(key));
    this.#observer?.disconnect();
    this.#observer = null;
    this.#watched.clear();
    this.#entries.clear();
    this.#run = null;
    this.#seq = 0;
  }

  /** Stops everything for good (the log goes). */
  destroy() {
    this.clear();
  }
}
