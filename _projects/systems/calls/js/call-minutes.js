// A mentor hour's minutes (the agenda panel holds them, data/call_panels/agenda.yml): a notes box
// that follows the agenda's section, each section's notes kept on this page and in this tab's
// storage (a reload during the call keeps them), and "End and post minutes", which posts them to
// the team chat as one [[minutes]] message of text lines (Messages' AgendaNotes writes it, handed
// in by the page) as the person who pressed it. A failed post keeps every note and offers Try
// again; leaving with notes that were never posted asks first (beforeLeave). Notes are text: they
// are read from the box's value and posted escaped, never put on the page as HTML. The minutes end
// with what shipped during the call (shipped(): the room state's "ship" events, which capstone's
// GitHub showcase keeps, newest first), oldest first under their own label, as text too.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallsApi } from './calls-api.js';

// sessionStorage, per room: the tab's notes for the call it is in.
const STORAGE_PREFIX = 'ocs-call-minutes:';
const SHIPPED_KINDS = new Set(['merge', 'push', 'checks']);

/** const minutes = new CallMinutes({...}); slot.append(minutes.element); minutes.show('wins'). */
export class CallMinutes {
  static #made = 0;

  constructor({ api, groupId, roomId, sections = [], words = {}, AgendaNotes, motion = null, storage = CallMinutes.tabStorage(), beforePost = async () => {}, onPosted = () => {}, onWrite = () => {}, now = () => new Date(), warn = (message, error) => console.warn(message, error), shipped = () => [] }) {
    this.api = api;
    this.groupId = groupId;
    this.words = words;
    this.AgendaNotes = AgendaNotes;
    this.motion = motion;
    this.storage = storage;
    this.storageKey = `${STORAGE_PREFIX}${roomId}`;
    this.beforePost = beforePost;
    this.onPosted = onPosted;
    this.onWrite = onWrite;
    this.now = now;
    this.warn = warn;
    this.shipped = shipped;
    this.labels = new Map(sections.map((section) => [section.key, section.label]));
    this.notes = this.load(); // section key -> the box's text
    this.dirty = this.hasNotes(); // notes on the page that no post has carried yet
    this.bound = null; // the section the box writes to
    this.wanted = null; // the section it moves to once nobody is typing in it
    this.posting = false;
    this.banner = null;
    this.postedLine = null; // says when the minutes went to the chat, until someone writes again
    this.clearFailure = null;
    this.build();
  }

  build() {
    CallMinutes.#made += 1;
    const id = `ocs-call-minutes-${CallMinutes.#made}`;
    this.element = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'minutes' } });
    this.field = CallDom.el('div', 'ocs__field', { attrs: { 'data-call': 'minutes-notes' } });
    this.label = CallDom.el('label', 'ocs__label', { attrs: { for: id } });
    this.box = CallDom.el('textarea', 'ocs__input', { attrs: { id, rows: '3', 'aria-describedby': `${id}-help` } });
    this.field.append(this.label, this.box, CallDom.el('small', '', { text: this.words.notes_help, attrs: { id: `${id}-help` } }));
    this.postButton = CallDom.button(this.words.post, 'ocs__btn small accent', { hook: 'post-minutes' });
    this.element.append(this.field, CallDom.links(this.postButton));
    this.onInput = () => this.write();
    this.onBlur = () => { if (this.wanted !== null && this.wanted !== this.bound) this.bind(this.wanted); };
    this.onPost = () => this.post();
    this.box.addEventListener('input', this.onInput);
    this.box.addEventListener('blur', this.onBlur);
    this.postButton.addEventListener('click', this.onPost);
  }

  /** The box follows the section now running, but someone typing keeps theirs until they leave it. */
  show(key) {
    this.wanted = key;
    if (this.bound !== null && this.box.ownerDocument.activeElement === this.box) return;
    this.bind(key);
  }

  bind(key) {
    this.bound = key;
    this.label.textContent = CallModel.format(this.words.notes_label, { label: this.labelOf(key) });
    this.box.value = this.notes[key] ?? '';
  }

  write() {
    if (this.bound === null) return;
    this.notes[this.bound] = this.box.value;
    this.dirty = true;
    this.clearFailure?.();
    this.clearFailure = null;
    const wasPosted = this.isPosted();
    this.postedLine?.remove();
    this.postedLine = null;
    this.save();
    if (wasPosted) this.onWrite();
  }

  /** Whether the notes went to the chat and nobody has written since. */
  isPosted() {
    return this.postedLine !== null;
  }

  /** A line per point with words, labelled with its section, in agenda order (then any others). */
  lines() {
    const keys = [...this.labels.keys(), ...Object.keys(this.notes).filter((key) => !this.labels.has(key))];
    return keys.flatMap((key) => String(this.notes[key] ?? '').split('\n')
      .map((text) => text.trim())
      .filter(Boolean)
      .map((text) => ({ label: this.labelOf(key), text })));
  }

  hasNotes() {
    return this.lines().length > 0;
  }

  /** What shipped during the call as lines ({label, text}), oldest first, from events newest first. */
  static shippedLines(events, words = {}) {
    const text = (event) => {
      const values = { count: event.count, number: event.number, title: event.title, branch: event.branch };
      const say = (template) => (typeof template === 'string' ? CallModel.format(template, values) : '');
      if (event.kind === 'merge' && event.count > 1) return say(words.shipped_merges);
      if (event.kind === 'merge') return say(event.title ? words.shipped_merge : words.shipped_merge_untitled);
      if (event.kind === 'push') return say(event.count === 1 ? words.shipped_push_one : words.shipped_push_many);
      return say(event.state === 'passing' ? words.shipped_checks_passing : words.shipped_checks_failing);
    };
    return (Array.isArray(events) ? events : [])
      .filter((event) => event && SHIPPED_KINDS.has(event.kind))
      .map((event) => ({ ...event, count: Number.isInteger(event.count) && event.count > 0 ? event.count : 1 }))
      .reverse()
      .map((event) => ({ label: words.shipped_label ?? '', text: text(event) }))
      .filter((line) => line.text);
  }

  /** What leaving should ask first (the kit's confirm takes these words), or null to just leave. */
  beforeLeave() {
    if (!this.dirty || !this.hasNotes()) return null;
    return { title: this.words.leave_title, text: this.words.leave_text, confirm: this.words.leave_confirm };
  }

  async post() {
    if (this.posting) return;
    let shipped = [];
    try {
      shipped = CallMinutes.shippedLines(this.shipped(), this.words);
    } catch (error) {
      this.warn('Calls: what shipped during the call couldn\'t be read for the minutes', error);
    }
    const lines = [...this.lines(), ...shipped];
    if (!lines.length) {
      this.clearFailure?.();
      this.clearFailure = this.motion?.Feedback
        ? this.motion.Feedback.failed(this.field, { message: this.words.no_notes, field: this.box })
        : null;
      return;
    }
    this.posting = true;
    this.dropBanner();
    const restore = this.motion?.Feedback ? this.motion.Feedback.pending(this.postButton, this.words.posting) : () => {};
    // "End": the agenda stops first, but the minutes matter more than the timer.
    try {
      await this.beforePost();
    } catch (error) {
      this.warn('Calls: the agenda didn\'t stop before the minutes were posted', error);
    }
    try {
      const message = this.AgendaNotes.minutes(lines);
      await this.api.request('POST', `${this.api.javaURI}/api/groups/chat/${CallsApi.id(this.groupId)}/messages`, { message, image: null }, { absolute: true });
      this.posted();
      if (this.motion?.Feedback) this.motion.Feedback.done(this.postButton, this.words.posted);
      else restore();
      this.motion?.Toasts?.show(this.words.posted_toast);
    } catch (error) {
      this.warn('Calls: the minutes weren\'t posted', error);
      restore();
      this.banner = CallDom.banner(this.words.post_failed, {
        tone: 'bad', hook: 'minutes-failed', action: { label: this.words.try_again, run: () => this.post(), hook: 'retry-minutes' },
      });
      this.element.appendChild(this.banner);
    } finally {
      this.posting = false;
    }
  }

  dropBanner() {
    this.banner?.release();
    this.banner?.remove();
    this.banner = null;
  }

  destroy() {
    this.box.removeEventListener('input', this.onInput);
    this.box.removeEventListener('blur', this.onBlur);
    this.postButton.removeEventListener('click', this.onPost);
    this.dropBanner();
    this.element.remove();
  }

  labelOf(key) {
    return this.labels.get(key) ?? key;
  }

  // This tab's notes for the room. A tab that can't store (private mode) keeps them on the page only.
  load() {
    try {
      const saved = JSON.parse(this.storage?.getItem(this.storageKey) ?? 'null');
      if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) return {};
      return Object.fromEntries(Object.entries(saved).filter(([, text]) => typeof text === 'string'));
    } catch {
      return {};
    }
  }

  save() {
    try {
      this.storage?.setItem(this.storageKey, JSON.stringify(this.notes));
    } catch {
      // Private mode: the notes stay on the page.
    }
  }

  // Posted notes leave storage, so the team's next mentor hour in this tab starts with an empty box.
  // The minutes are in the team chat: every box starts over, so pressing again can't post them
  // twice, and a line says when they went.
  posted() {
    this.dirty = false;
    this.notes = {};
    this.forget();
    this.box.value = '';
    const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(this.now());
    this.postedLine?.remove();
    // Not a status region: the toast says it once, and this line stays for whoever looks later.
    this.postedLine = CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.posted_line, { time }), attrs: { 'data-call': 'minutes-posted' } });
    this.element.insertBefore(this.postedLine, this.field);
    this.onPosted();
  }

  forget() {
    try {
      this.storage?.removeItem(this.storageKey);
    } catch {
      // Nothing was stored.
    }
  }

  static tabStorage() {
    try {
      return globalThis.sessionStorage ?? null;
    } catch {
      return null;
    }
  }
}
