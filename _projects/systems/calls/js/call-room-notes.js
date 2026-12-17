// Room notes in a call (data/call_panels/notes.yml and notes-banner.yml, setting calls.notes.enabled,
// both transports). CallRoomNotes is the moderators' panel: Take notes, headings, Stop and save or
// Stop without saving. The page that took the notes keeps a still of each OK'd presenter's shared
// screen every calls.notes.still-seconds when the picture changed, at most calls.notes.max-stills, and
// throws a presenter's stills away the moment their OK leaves the room's state (Withdraw). Stills read
// the video frame of the shared pane, never the ink over it, and only in a call page: no room TV
// module loads this. CallRoomNotesBanner shows everyone that notes are running and asks whoever is
// sharing a screen for their OK. Spring keeps the record and writes its line into the call's chat.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

/** CallRoomNotes.mount(slot, context) -> {update(state), beforeLeave(), destroy()}. */
export class CallRoomNotes {
  static STILL_BYTES = 600000; // Spring's CallRoomNotesService.STILL_BYTES
  static MAX_WIDTH = 1280;
  static HEADING_LENGTH = 120;

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    this.timers = context.timers ?? globalThis;
    this.now = context.now ?? (() => Date.now());
    this.grab = context.grab ?? ((video) => CallRoomNotes.grab(video, { document: this.document }));
    this.running = false;
    this.mine = false; // this page pressed Take notes, so it keeps the stills and saves them
    this.ok = [];
    this.stills = [];
    this.prints = new Map(); // identity -> the last kept still's fingerprint
    this.headings = [];
    this.timer = null;
    this.gone = []; // names of presenters who withdrew
    this.saved = null;
    this.build();
  }

  static mount(slot, context) {
    const panel = new CallRoomNotes(slot, context);
    if (context.state?.section) panel.update(context.state);
    return panel;
  }

  setting(key, fallback) {
    const value = Number(this.context.settings?.value?.(key));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  }

  build() {
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    this.status = CallDom.el('p', 'ocs__text', { attrs: { role: 'status' } });
    this.startButton = CallDom.button(this.words.start, 'ocs__btn small accent fill', { hook: 'notes-start', icon: 'fa-camera' });
    this.startButton.addEventListener('click', () => this.start());
    this.headingInput = CallDom.el('input', 'ocs__input', {
      attrs: { type: 'text', maxlength: String(CallRoomNotes.HEADING_LENGTH), autocomplete: 'off' },
    });
    this.addButton = CallDom.button(this.words.heading_add, 'ocs__btn small', { hook: 'notes-heading-add' });
    this.addButton.addEventListener('click', () => this.addHeading());
    this.headingInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault?.();
        this.addHeading();
      }
    });
    // The field above its button: the Tools column is too narrow for the two side by side.
    const field = CallDom.el('label', 'ocs__field');
    field.append(this.document.createTextNode(this.words.heading_label ?? ''), this.headingInput);
    this.headingRow = CallDom.el('div', 'ocs__stack');
    this.headingRow.append(field, CallDom.links(this.addButton));
    this.list = CallDom.el('ol', 'ocs__tree', { attrs: { 'data-call': 'notes-headings' } });
    this.saveButton = CallDom.button(this.words.save, 'ocs__btn small accent fill', { hook: 'notes-save', icon: 'fa-floppy-disk' });
    this.saveButton.addEventListener('click', () => this.save());
    this.discardButton = CallDom.button(this.words.discard, 'ocs__btn small', { hook: 'notes-discard' });
    this.discardButton.addEventListener('click', () => this.discard());
    this.actions = CallDom.links(this.saveButton, this.discardButton);
    this.result = CallDom.el('div', 'ocs__stack');
    this.slot.replaceChildren(header, CallDom.el('p', 'ocs__text', { text: this.words.intro }), this.status, this.result);
    this.render();
  }

  update(state) {
    const notes = typeof state?.section === 'function' ? state.section('notes') : state?.notes ?? null;
    const running = notes?.running === true;
    const ok = Array.isArray(notes?.ok) ? notes.ok.filter((identity) => typeof identity === 'string') : [];
    if (!running) {
      if (this.running) this.reset();
      this.running = false;
      this.render();
      return;
    }
    this.running = true;
    this.saved = null;
    const left = this.ok.filter((identity) => !ok.includes(identity));
    this.ok = ok;
    left.forEach((identity) => this.withdrawn(identity));
    this.render();
    if (this.mine && ok.length && !this.timer) this.tick();
  }

  // A presenter's OK left the room's state: everything kept under it goes.
  withdrawn(identity) {
    const before = this.stills.length;
    this.stills = this.stills.filter((still) => still.identity !== identity);
    this.prints.delete(identity);
    if (before !== this.stills.length || this.mine) this.gone.push(this.nameOf(identity));
  }

  nameOf(identity) {
    return (this.context.people?.snapshot?.().people ?? []).find((person) => person.identity === identity)?.name || this.words.someone || '';
  }

  // The OK'd presenter's shared pane: the kit's own lookup when it has one, else the page's panes.
  paneOf(identity) {
    const fromKit = this.context.stage?.screenFor?.(identity);
    if (fromKit) return fromKit;
    const root = this.document.body ?? this.document;
    return Array.from(root.querySelectorAll('[data-screen-of]')).find((pane) => pane.dataset.screenOf === identity) ?? null;
  }

  // One look at each OK'd screen; a still is kept only when the picture changed since the last one.
  tick() {
    this.timer = null;
    if (!this.running || !this.mine || !this.ok.length) return;
    const max = this.setting('notes.max-stills', 40);
    for (const identity of this.ok) {
      if (this.stills.length >= max) break;
      const video = this.paneOf(identity)?.querySelector?.('video') ?? null;
      let shot = null;
      try {
        shot = video ? this.grab(video) : null;
      } catch (error) {
        console.warn('Calls: a notes still could not be taken', error);
      }
      if (!shot?.image || !CallRoomNotes.changed(this.prints.get(identity), shot.print)) continue;
      this.prints.set(identity, shot.print);
      this.stills.push({ identity, at: new Date(this.now()).toISOString(), image: shot.image });
    }
    this.render();
    if (this.stills.length < max) this.timer = this.timers.setTimeout(() => this.tick(), this.setting('notes.still-seconds', 20) * 1000);
  }

  /** A still of a video's frame (a JPEG data URL Spring takes) and a 32x18 grey fingerprint, or null. */
  static grab(video, { document = globalThis.document, maxWidth = CallRoomNotes.MAX_WIDTH } = {}) {
    if (!video?.videoWidth || !video?.videoHeight || (video.readyState ?? 4) < 2) return null;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    const small = document.createElement('canvas');
    small.width = 32;
    small.height = 18;
    const look = small.getContext('2d', { willReadFrequently: true });
    look.drawImage(video, 0, 0, 32, 18);
    const { data } = look.getImageData(0, 0, 32, 18);
    const print = [];
    for (let at = 0; at < data.length; at += 4) print.push(Math.round((data[at] + data[at + 1] + data[at + 2]) / 3));
    for (const quality of [0.8, 0.6, 0.45]) {
      const image = canvas.toDataURL('image/jpeg', quality);
      if (CallRoomNotes.bytesOf(image) <= CallRoomNotes.STILL_BYTES) return { image, print };
    }
    return null;
  }

  static bytesOf(dataUrl) {
    const base64 = String(dataUrl).split(',')[1] ?? '';
    return Math.floor((base64.length * 3) / 4);
  }

  /** Whether a picture changed enough to keep: any change with no earlier still, else a mean grey difference over 4. */
  static changed(before, after) {
    if (!Array.isArray(before) || !Array.isArray(after) || before.length !== after.length) return true;
    const total = after.reduce((sum, value, at) => sum + Math.abs(value - before[at]), 0);
    return total / Math.max(1, after.length) > 4;
  }

  addHeading() {
    const text = this.headingInput.value.trim().slice(0, CallRoomNotes.HEADING_LENGTH);
    if (!text || !this.running) return;
    this.headings.push({ at: new Date(this.now()).toISOString(), text });
    this.headingInput.value = '';
    this.render();
  }

  async start() {
    try {
      await this.context.api.request('POST', `/${this.context.room.id}/notes/start`);
      this.mine = true;
      this.gone = [];
      this.render();
      if (this.running && this.ok.length && !this.timer) this.tick();
    } catch (error) {
      this.refused(error);
    }
  }

  async save() {
    const body = { headings: this.headings.slice(), stills: this.stills.slice() };
    try {
      const answer = await this.context.api.request('POST', `/${this.context.room.id}/notes/save`, body);
      this.reset();
      this.saved = Number.isInteger(answer?.recordId) ? answer.recordId : null;
      this.render();
    } catch (error) {
      this.refused(error);
    }
  }

  async discard() {
    try {
      await this.context.api.request('POST', `/${this.context.room.id}/notes/stop`);
      this.reset();
      this.render();
    } catch (error) {
      this.refused(error);
    }
  }

  refused(error) {
    this.status.textContent = this.context.reasonWords?.(error?.reason) ?? '';
  }

  reset() {
    if (this.timer) this.timers.clearTimeout(this.timer);
    this.timer = null;
    this.mine = false;
    this.ok = [];
    this.stills = [];
    this.prints.clear();
    this.headings = [];
    this.gone = [];
  }

  render() {
    const max = this.setting('notes.max-stills', 40);
    const count = this.stills.length;
    const lines = [];
    if (this.running && !this.mine) lines.push(this.words.elsewhere);
    else if (this.running && !this.ok.length) lines.push(this.words.waiting);
    else if (this.running) {
      lines.push(count >= max ? CallModel.format(this.words.full ?? '', { max })
        : count === 1 ? this.words.one_still : CallModel.format(this.words.stills ?? '', { count }));
      if (count < max) lines.push(CallModel.format(this.words.taking ?? '', { seconds: this.setting('notes.still-seconds', 20) }));
    }
    this.gone.forEach((name) => lines.push(CallModel.format(this.words.withdrawn ?? '', { name })));
    this.status.textContent = lines.filter(Boolean).join(' ');
    this.list.replaceChildren(...this.headings.map((heading) => CallDom.el('li', 'ocs__tree-item', { text: heading.text })));
    const parts = [];
    if (!this.running && this.context.room?.canModerate) parts.push(CallDom.links(this.startButton));
    if (this.running && this.mine) parts.push(this.headingRow, this.list, this.actions);
    if (this.saved !== null) {
      parts.push(CallDom.el('p', 'ocs__text', { text: this.words.saved }));
      const base = String(this.context.baseurl ?? '').replace(/\/+$/, '');
      parts.push(CallDom.links(CallDom.crossLink(this.words.open, `${base}/calls/notes/?record=${this.saved}`, 'ocs__btn small', 'notes-open')));
    }
    this.result.replaceChildren(...parts);
  }

  /** Unsaved stills or headings are lost by leaving: the call page asks first. */
  beforeLeave() {
    if (!this.running || !this.mine || (!this.stills.length && !this.headings.length)) return null;
    return { title: this.words.title, text: this.words.intro, confirm: this.words.discard };
  }

  destroy() {
    this.reset();
    this.slot.replaceChildren();
  }
}

/** CallRoomNotesBanner.mount(slot, context): everyone's "taking notes" line, and the presenter's OK. */
export class CallRoomNotesBanner {
  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.withdrew = false;
    this.key = 'off';
  }

  static mount(slot, context) {
    const banner = new CallRoomNotesBanner(slot, context);
    if (context.state?.section) banner.update(context.state);
    return banner;
  }

  update(state) {
    const notes = typeof state?.section === 'function' ? state.section('notes') : state?.notes ?? null;
    if (notes?.running !== true) {
      this.withdrew = false;
      this.show('off');
      return;
    }
    const self = this.context.self?.identity ?? null;
    const me = (this.context.people?.snapshot?.().people ?? []).find((person) => person.isSelf || person.identity === self) ?? null;
    const okd = Boolean(self) && Array.isArray(notes.ok) && notes.ok.includes(self);
    if (this.withdrew) this.show('withdrawn');
    else if (okd) this.show('okd');
    else if (me?.screen) this.show('ask');
    else this.show('running');
  }

  // 'off', 'running', 'ask', 'okd' or 'withdrawn'. Rebuilt only when it changes, so a screen reader
  // hears each change once.
  show(mode) {
    if (mode === this.key) return;
    this.key = mode;
    this.slot.querySelectorAll('.ocs__banner').forEach((banner) => banner.release?.());
    if (mode === 'off') {
      this.slot.replaceChildren();
      return;
    }
    const parts = [CallDom.banner(this.words.banner ?? '', { tone: 'live', hook: 'notes-running' })];
    if (mode === 'ask') {
      parts.push(CallDom.banner(this.words.ask ?? '', { tone: 'warn', hook: 'notes-ask', action: { label: this.words.ok, hook: 'notes-ok', run: () => this.send('ok') } }));
    } else if (mode === 'okd') {
      parts.push(CallDom.banner(this.words.okd ?? '', { hook: 'notes-okd', action: { label: this.words.withdraw, hook: 'notes-withdraw', run: () => this.send('withdraw') } }));
    } else if (mode === 'withdrawn') {
      parts.push(CallDom.banner(this.words.withdrawn ?? '', { hook: 'notes-withdrawn' }));
    }
    this.slot.replaceChildren(...parts);
  }

  async send(action) {
    try {
      await this.context.api.request('POST', `/${this.context.room.id}/notes/${action}`);
      if (action === 'withdraw') {
        this.withdrew = true;
        this.show('withdrawn');
      }
    } catch (error) {
      console.warn(`Calls: notes ${action} was refused`, error?.reason ?? error);
    }
  }

  destroy() {
    this.slot.querySelectorAll('.ocs__banner').forEach((banner) => banner.release?.());
    this.slot.replaceChildren();
  }
}
