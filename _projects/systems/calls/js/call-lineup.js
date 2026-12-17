// The run of show (data/call_panels/lineup.yml), in the aside's Tools tab: an ocs__board of the
// slots, done, on now and next. Moderators build it (the people in the call, typed team names with
// the capstone list's names to pick from, or the linked event's teams in one click), reorder it
// and set each slot's minutes from one editor under the board (keyboard first: focus stays on the
// key you pressed), and run it from the toolbar, the keys a presentation clicker sends (PageDown,
// PageUp, B) or a phone (/calls/clicker/). The now row says whether its presenter was asked, is
// showing or said Not now; a polite live line says who is on and "1 minute left" once. Everyone
// else sees the board only. Saves go through StageClient (a second after the last edit). Spring
// restarting under mesh loses the stage: the panel offers to put it back. See docs/stage.md.
import { CallConfirm } from './call-confirm.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallShortcuts } from './call-shortcuts.js';
import { StageClient } from './stage-client.js';
import { StageModel } from './stage-model.js';
import { StageQr } from './stage-qr.js';

// What a presentation clicker sends. Arrows only when nothing has focus: they move inside controls.
const KEYS = Object.freeze({ PageDown: 'next', PageUp: 'previous', ArrowRight: 'next', ArrowLeft: 'previous', b: 'blank', B: 'blank', '.': 'blank' });
const ARROWS = new Set(['ArrowRight', 'ArrowLeft']);
const COURSE = /^[A-Za-z0-9]{1,32}$/;
const GROUP = /^[1-9]\d{0,15}$/;

/** CallPanelHost mounts it: CallLineup.mount(element, context) -> {update(state), destroy()}. */
export class CallLineup {
  static mount(element, context) {
    const lineup = new CallLineup(element, context);
    lineup.start();
    return lineup;
  }

  constructor(element, context) {
    this.element = element;
    this.context = context;
    this.words = context.text ?? {};
    // Only setTimeout-shaped timers replace the page's (the kit's own {set, clear} are another shape).
    this.timers = typeof context.timers?.setTimeout === 'function' ? context.timers : globalThis;
    this.motion = context.motion ?? null;
    this.canRun = context.room?.canModerate === true && Boolean(context.api);
    this.client = this.canRun ? new StageClient({ api: context.api, callId: context.room.id, timers: this.timers }) : null;
    this.stage = null; // Spring's stage, from the newest envelope or answer
    this.draft = null; // the lineup on screen while a save is on its way
    this.saves = 0; // saves asked for, so only the newest one's answer replaces the draft
    this.keys = 0;
    this.display = null;
    this.editing = null; // the key of the slot open in the editor
    this.asked = new Set(); // slots (by their start) whose presenter was asked to show their screen
    this.statuses = new Map(); // slot key -> the status pill's words, to flap only a change
    this.said = { slot: null, warn: false, over: false };
    this.clearing = false; // this page pressed Clear, so a stage that goes is no surprise
    this.lost = null; // the lineup Spring lost, for Put it back
    this.problemWords = null;
    this.teams = [];
    this.prefill = null;
    this.peopleShown = null;
    this.boardShown = null;
    this.parts = null;
    this.tickTimer = null;
    this.stops = [];
    this.listeners = [];
    this.rowListeners = []; // the board's Edit buttons, let go of when the board is rebuilt
    this.confirmBox = null;
    this.destroyed = false;
  }

  start() {
    // The room's envelope also reaches update() on every redraw; these catch a stage change between them.
    this.stops = ['stage', 'display'].map((section) => this.context.state?.subscribe?.(section, () => this.update(this.context.state.get())));
    if (this.canRun) {
      this.onKey = (event) => this.pressed(event);
      document.addEventListener('keydown', this.onKey);
      this.loadTeams();
      this.loadPrefill();
    }
    this.update(this.context.state?.get?.() ?? null);
  }

  update(envelope) {
    if (this.destroyed) return;
    if (envelope && typeof envelope === 'object') {
      this.display = envelope.display && typeof envelope.display === 'object' ? envelope.display : null;
      this.take(envelope.stage ?? null);
    }
    this.render();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopTicking();
    if (this.onKey) document.removeEventListener('keydown', this.onKey);
    this.stops.forEach((stop) => stop?.());
    this.stops = [];
    this.release();
    this.client?.destroy();
    this.confirmBox?.destroy();
    this.element.replaceChildren();
    this.parts = null;
  }

  // ---- the stage ----

  // A stage from Spring: an envelope's or an answer's. One that goes without this page's Clear
  // (Spring restarted under mesh) leaves its lineup to put back.
  take(stage) {
    const before = this.stage;
    this.stage = stage && typeof stage === 'object' && Array.isArray(stage.lineup) ? stage : null;
    if (this.stage) {
      this.lost = null;
      return;
    }
    if (before?.lineup.length && !this.clearing && this.canRun) {
      this.lost = before.lineup.map((slot) => ({ ...slot, key: slot.id }));
      this.draft = null;
    }
  }

  // The lineup on screen: the draft while a save is on its way, else Spring's.
  slots() {
    if (this.draft) return this.draft;
    return (this.stage?.lineup ?? []).map((slot) => ({ ...slot, key: slot.id }));
  }

  running() {
    const stage = this.stage;
    return Boolean(stage) && !stage.finished && stage.current >= 0 && stage.current < stage.lineup.length;
  }

  started() {
    return Boolean(this.stage) && this.stage.current >= 0;
  }

  // The slot on now, as Spring has it (its id finds it in a draft too).
  onNow() {
    return this.running() ? this.stage.lineup[this.stage.current] : null;
  }

  // A new lineup: on screen at once, saved a second after the last edit.
  edit(slots) {
    if (!this.client) return;
    this.draft = slots;
    this.saves += 1;
    const save = this.saves;
    this.problemWords = null;
    this.render();
    this.client.save(slots).then((answer) => {
      if (answer === null || this.destroyed || save !== this.saves) return;
      const index = this.draft ? this.draft.findIndex((slot) => slot.key === this.editing) : -1;
      this.draft = null;
      this.take(answer?.stage ?? null);
      // A new slot open in the editor keeps it once Spring has given it an id.
      if (index >= 0) this.editing = this.stage?.lineup[index]?.id ?? null;
      this.render();
    }, (error) => {
      if (this.destroyed) return;
      if (save === this.saves) this.draft = null;
      this.refused(error);
      this.render();
    });
  }

  // Start, next, previous, blank or clear, pending on its button until Spring answers. A key pressed
  // while another is on its way waits for that answer (one deep), so two quick Nexts skip a slot.
  async act(action, button = null) {
    if (!this.client) return;
    if (this.acting) {
      this.queued = action;
      return;
    }
    this.acting = true;
    const restore = button && this.motion?.Feedback ? this.motion.Feedback.pending(button, action === 'start' ? this.words.starting : CallLineup.label(button)) : null;
    try {
      const answer = await this.client.act(action);
      if (this.destroyed) return;
      restore?.();
      this.problemWords = null;
      this.take(answer?.stage ?? null);
    } catch (error) {
      if (this.destroyed) return;
      restore?.();
      this.refused(error);
    } finally {
      this.acting = false;
    }
    this.render();
    const queued = this.queued;
    this.queued = null;
    if (queued && !this.destroyed) await this.act(queued);
  }

  async clear(button) {
    this.confirmBox = this.confirmBox ?? new CallConfirm({ root: document.body, strings: this.context.strings });
    const yes = await this.confirmBox.ask({ title: this.words.clear_title, text: this.words.clear_text, confirm: this.words.clear_confirm });
    if (!yes || this.destroyed) return;
    this.clearing = true;
    this.editing = null;
    try {
      await this.act('clear', button);
    } finally {
      this.clearing = false;
    }
  }

  // Spring's reason in the panel: the registry's words when the page hands them in, else the stage's own.
  refused(error) {
    const code = error?.reason ?? null;
    const own = { LINEUP_TOO_LONG: this.words.too_long, NOT_ON_STAGE: this.words.nobody_on }[code];
    this.problemWords = this.context.reason?.(code)?.text ?? own ?? CallModel.reasonText(code, this.context.strings);
    this.problemTone = this.context.reason?.(code)?.tone ?? 'warn';
  }

  // ---- keys ----

  pressed(event) {
    const clicker = this.parts?.clicker;
    if (event.key === 'Escape' && clicker?.details.open) {
      clicker.details.open = false;
      clicker.summary.focus();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return;
    const action = KEYS[event.key];
    if (!action || CallShortcuts.typing(event.target)) return;
    if (ARROWS.has(event.key) && !CallLineup.nothingFocused(event.target)) return;
    if (!this.slots().length) return;
    // The first press starts the show; Previous and Blank need one that has started (or finished).
    const run = action === 'next' && !this.started() ? 'start' : action;
    if (run !== 'start' && !this.started()) return;
    event.preventDefault();
    // No pending look for a key: the device that pressed stays instant (MOTION-DIRECTION rule 7).
    this.act(run);
  }

  static nothingFocused(target) {
    return !target || target === document || target === document.body || target === document.documentElement;
  }

  // ---- what shows ----

  render() {
    if (this.destroyed) return;
    this.stopTicking();
    const slots = this.slots();
    if (!this.canRun) {
      this.renderViewer(slots);
      return;
    }
    if (!this.parts) this.build();
    const people = this.people();
    this.renderBoard(slots, people);
    this.renderEditor(slots, people);
    this.parts.empty.hidden = slots.length > 0;
    this.renderToolbar(slots, people);
    this.renderPrefill(slots);
    this.renderWhose(people);
    this.renderProblem();
    this.announce(people);
    this.scheduleTick();
  }

  // Someone who can't run the show: the board once there is one, nothing before.
  renderViewer(slots) {
    if (!slots.length) {
      this.element.replaceChildren();
      this.parts = null;
      this.boardShown = null;
      return;
    }
    if (!this.parts) {
      const root = CallDom.el('div', 'ocs__stack', { attrs: { 'data-stage': 'lineup' } });
      const board = CallDom.el('ol', 'ocs__board', { attrs: { 'aria-label': this.words.board, 'data-stage': 'board' } });
      root.append(this.header(), board);
      this.element.replaceChildren(root);
      this.parts = { root, board };
    }
    this.renderBoard(slots, this.people());
    this.scheduleTick();
  }

  header() {
    const header = CallDom.el('div', 'ocs__card-header');
    header.append(CallDom.el('h3', 'ocs__section-title', { text: this.words.title, attrs: { 'data-stage': 'title' } }));
    return header;
  }

  build() {
    const root = CallDom.el('div', 'ocs__stack', { attrs: { 'data-stage': 'lineup' } });
    const header = this.header();
    const live = CallDom.el('p', 'ocs__text', { attrs: { role: 'status', 'aria-live': 'polite', 'data-stage': 'live' } });
    const board = CallDom.el('ol', 'ocs__board', { attrs: { 'aria-label': this.words.board, 'data-stage': 'board' } });
    const empty = CallDom.el('p', 'ocs__text', { text: this.words.empty, attrs: { 'data-stage': 'empty' } });
    const editorSlot = CallDom.el('div', 'ocs__stack', { attrs: { 'data-stage': 'editor-slot' } });
    const toolbar = CallDom.el('p', 'ocs__links', { attrs: { 'data-stage': 'toolbar' } });
    const hint = CallDom.el('p', 'ocs__text', { text: this.words.hint, attrs: { 'data-stage': 'hint' } });
    const prefill = CallDom.el('p', 'ocs__links', { attrs: { 'data-stage': 'prefill' } });
    // Clear goes last, away from the keys pressed all show long (it asks first, too). It joins the
    // panel with the first slot: a links row's own display (flex) would beat [hidden].
    const clearRow = CallDom.el('p', 'ocs__links', { attrs: { 'data-stage': 'clear' } });
    root.append(header);
    if (this.context.room?.media === 'mesh') root.append(CallDom.el('p', 'ocs__callout', { text: this.words.mesh_note, attrs: { 'data-stage': 'mesh-note' } }));
    root.append(live, board, editorSlot, empty, toolbar, hint, prefill, this.buildAdd(), this.buildClicker());
    this.element.replaceChildren(root);
    const buttons = {
      start: CallDom.button(this.words.start, 'ocs__btn small accent fill', { icon: 'fa-play' }),
      previous: CallDom.button(this.words.previous, 'ocs__btn small', { icon: 'fa-backward-step' }),
      next: CallDom.button(this.words.next, 'ocs__btn small accent fill', { icon: 'fa-forward-step' }),
      blank: CallDom.button(this.words.blank, 'ocs__btn small', { icon: 'fa-tv', attrs: { 'aria-pressed': 'false' } }),
      extend: CallDom.button(this.words.extend, 'ocs__btn small', { icon: 'fa-plus' }),
      clear: CallDom.button(this.words.clear, 'ocs__btn small alert-red', { icon: 'fa-xmark' }),
    };
    this.listen(buttons.start, 'click', () => this.act('start', buttons.start));
    this.listen(buttons.previous, 'click', () => this.act('previous', buttons.previous));
    this.listen(buttons.next, 'click', () => this.act('next', buttons.next));
    this.listen(buttons.blank, 'click', () => this.act('blank', buttons.blank));
    this.listen(buttons.extend, 'click', () => this.extend());
    this.listen(buttons.clear, 'click', () => this.clear(buttons.clear));
    clearRow.append(buttons.clear);
    this.parts = { ...this.parts, root, header, live, board, empty, editorSlot, toolbar, clearRow, hint, prefill, buttons, editor: null, problem: null };
  }

  // The add form, always open under the board: a team or title, whose screen, and minutes.
  buildAdd() {
    const form = CallDom.el('form', 'ocs__stack', { attrs: { 'aria-label': this.words.add_title, 'data-stage': 'add', novalidate: '' } });
    const id = `stageLineup${this.context.room?.id ?? ''}`;
    const field = (labelText, control, name) => {
      const holder = CallDom.el('div', 'ocs__field');
      control.id = `${id}${name}`;
      holder.append(CallDom.el('label', 'ocs__label', { text: labelText, attrs: { for: control.id } }), control);
      return holder;
    };
    const label = CallDom.el('input', 'ocs__input', { attrs: { type: 'text', maxlength: '60', autocomplete: 'off', list: `${id}Teams`, 'data-stage': 'label' } });
    const teams = CallDom.el('datalist', '', { attrs: { id: `${id}Teams`, 'data-stage': 'teams' } });
    const whose = CallDom.el('select', 'ocs__input', { attrs: { 'data-stage': 'whose' } });
    const minutes = CallDom.el('input', 'ocs__input', {
      attrs: { type: 'number', min: String(StageModel.MIN_MINUTES), max: String(StageModel.MAX_MINUTES), step: '1', inputmode: 'numeric', 'data-stage': 'minutes' },
    });
    minutes.value = String(this.defaultMinutes());
    const labelField = field(this.words.label, label, 'Label');
    labelField.append(teams);
    const add = CallDom.button(this.words.add, 'ocs__btn small accent', { icon: 'fa-plus', attrs: { type: 'submit' } });
    form.append(labelField, field(this.words.whose, whose, 'Whose'), field(this.words.slot_minutes, minutes, 'Minutes'), CallDom.links(add));
    this.listen(form, 'submit', (event) => this.added(event));
    this.parts = { ...this.parts, add: { form, label, labelField, teams, whose, minutes, button: add } };
    return form;
  }

  // "Use a phone as the clicker": a popover (ocs__popover) with the clicker's QR, drawn the first
  // time it opens, and its link. Escape or a click elsewhere closes it.
  buildClicker() {
    const path = CallLineup.clickerUrl(this.context.room, this.context.baseurl);
    const address = `${this.context.origin ?? globalThis.location?.origin ?? ''}${path}`;
    const anchor = CallDom.el('div', 'ocs__links ocs__popover-anchor');
    const details = CallDom.el('details', 'ocs__popover', { attrs: { 'data-stage': 'clicker' } });
    const summary = CallDom.el('summary', 'ocs__btn small');
    summary.append(
      CallDom.el('i', 'fas fa-mobile-screen-button', { attrs: { 'aria-hidden': 'true' } }),
      document.createTextNode(this.words.clicker),
      CallDom.el('i', 'fas fa-chevron-down', { attrs: { 'aria-hidden': 'true' } }),
    );
    const panel = CallDom.el('div', 'ocs__popover-panel', { attrs: { role: 'group', 'aria-label': this.words.clicker } });
    const figure = CallDom.el('figure', 'ocs__qr');
    const tile = CallDom.el('span', 'ocs__qr-code');
    figure.append(tile, CallDom.el('figcaption', '', { text: address.replace(/^[a-z]+:\/\//i, '') }));
    const link = CallDom.link(this.words.clicker_open, path, 'ocs__btn small');
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener');
    link.setAttribute('data-call-link', '');
    const newTab = this.context.strings?.text?.opens_new_tab;
    if (newTab) link.setAttribute('aria-label', `${this.words.clicker_open} ${newTab}`);
    const foot = CallDom.el('div', 'ocs__popover-foot');
    foot.append(link);
    panel.append(figure, foot);
    details.append(summary, panel);
    anchor.append(details);
    this.parts = { ...this.parts, clicker: { details, summary } };
    this.listen(document, 'click', (event) => {
      if (details.open && !details.contains(event.target)) details.open = false;
    });
    let drawn = false;
    this.listen(details, 'toggle', () => {
      if (!details.open || drawn) return;
      drawn = true;
      StageQr.load(this.context.baseurl ?? '').then((qrcode) => {
        if (!this.destroyed) tile.replaceChildren(StageQr.svg(qrcode, address, this.words.clicker_qr));
      }).catch(() => {
        drawn = false; // the link still works; the code can try again next time
      });
    });
    return anchor;
  }

  // The board: redrawn only when what it shows changes. Each slot keeps its row (by its key), so a
  // reorder slides the rows that moved (Motion.flip) rather than drawing new ones; never with focus
  // inside the board, where a keyboard user keeps their place.
  renderBoard(slots, people) {
    const now = this.onNow();
    const nowIndex = now ? slots.findIndex((slot) => slot.id === now.id) : -1;
    const finished = Boolean(this.stage?.finished) || (this.started() && !this.running());
    const rows = slots.map((slot, index) => {
      let state = null;
      if (finished) state = 'done';
      else if (nowIndex >= 0) state = index < nowIndex ? 'done' : index === nowIndex ? 'now' : index === nowIndex + 1 ? 'next' : null;
      else if (!this.started() && index === 0) state = 'next';
      return { slot, index, state, name: StageModel.nameOf(slot, people, this.words.presenter, index), status: state === 'now' ? this.presenterStatus(slot) : null };
    });
    const shown = JSON.stringify([this.editing, rows.map(({ slot, state, name, status }) => [slot.key, slot.minutes, state, name, slot.label ? CallLineup.personName(slot, people) : '', status?.text])]);
    const { board } = this.parts;
    if (shown === this.boardShown) {
      this.renderClock();
      return;
    }
    this.boardShown = shown;
    const active = document.activeElement;
    const focusKey = active && board.contains(active) ? active.closest('[data-entry]')?.dataset.entry ?? null : null;
    this.rowListeners.splice(0).forEach(([target, type, handler]) => target.removeEventListener(type, handler));
    const before = new Map([...board.children].map((li) => [li.dataset.entry, li]));
    // Runs after Motion.flip has measured the rows: refill them, drop the removed ones (the rest
    // slide up to close the gap) and put each in its place. New rows rise in (ocs__enter).
    const place = (move) => {
      const after = rows.map((row) => this.row(row, people, before.get(row.slot.key) ?? null));
      before.forEach((li) => {
        if (!after.includes(li)) li.remove();
      });
      after.forEach((li, index) => {
        const at = board.children[index] ?? null;
        if (at !== li) move(li, at);
      });
    };
    const flip = this.motion?.Motion?.flip;
    if (typeof flip === 'function' && !focusKey && before.size) flip.call(this.motion.Motion, board, place);
    else place((li, at) => board.insertBefore(li, at));
    if (focusKey) board.querySelector(`[data-entry="${focusKey}"]`)?.querySelector('button')?.focus();
    this.renderClock();
  }

  // One slot's row: the one it had (refilled in place) or a new one. The slot on now has its clock
  // in the time cell (its edge and tint already say it is on) and the presenter's status as its end
  // cell, as the board README's now row does; the others have their minutes and, for a moderator,
  // an Edit button.
  row({ slot, state, name, status }, people, existing = null) {
    const row = existing ?? CallDom.el('li', '', { attrs: { 'data-entry': slot.key } });
    row.className = ['ocs__board-row', state ? `ocs__board-row--${state}` : '', 'ocs__enter'].filter(Boolean).join(' ');
    if (state === 'now') row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
    const time = state === 'now'
      ? CallDom.el('time', 'ocs__board-time ocs__countdown')
      : CallDom.el('time', 'ocs__board-time', { text: CallModel.format(this.words.minutes, { n: slot.minutes }), attrs: { datetime: `PT${slot.minutes}M` } });
    const where = CallDom.el('em', 'ocs__board-where', { text: slot.label ? CallLineup.personName(slot, people) : '' });
    row.replaceChildren(time, CallDom.el('b', 'ocs__board-what', { text: name }), where);
    if (state === 'now') this.parts.clock = time;
    if (status) {
      const pill = CallDom.pill('', status.tone);
      pill.classList.add('ocs__board-end');
      // The status turns over like a flap when it changes (asked, showing, Not now).
      if (this.statuses.get(slot.key) !== status.text && this.motion?.Flap) this.motion.Flap.set(pill, status.text, { unit: 'word' });
      else pill.textContent = status.text;
      this.statuses.set(slot.key, status.text);
      row.append(pill);
    } else {
      this.statuses.delete(slot.key);
    }
    if (state !== 'now' && this.canRun) {
      const open = this.editing === slot.key;
      const edit = CallDom.button('', 'ocs__btn small ocs__board-end', {
        icon: 'fa-pen', attrs: { 'aria-label': CallModel.format(this.words.edit, { name }), 'aria-expanded': String(open), 'aria-controls': this.editorId() },
      });
      const toggle = () => this.toggleEditor(slot.key);
      edit.addEventListener('click', toggle);
      this.rowListeners.push([edit, 'click', toggle]);
      row.append(edit);
    }
    return row;
  }

  // Asked (display.asking), Showing (shown and allowed) or Not now (asked this slot, then gone).
  // Only on the media server, where a slot asks its presenter.
  presenterStatus(slot) {
    if (this.context.room?.media !== 'galene' || !slot.identity || !this.stage) return null;
    const key = `${this.stage.startsAt}|${this.stage.current}`;
    const asking = Array.isArray(this.display?.asking) ? this.display.asking : [];
    const shown = Array.isArray(this.display?.shown) ? this.display.shown : [];
    if (asking.includes(slot.identity)) {
      this.asked.add(key);
      return { text: this.words.asking, tone: 'warn' };
    }
    if (shown.some((screen) => screen?.identity === slot.identity && screen.allowed === true)) return { text: this.words.showing, tone: 'good' };
    if (this.asked.has(key)) return { text: this.words.not_now, tone: 'neutral' };
    return null;
  }

  // The slot on now's clock: its time left (the whole slot during the gap before it), or how far over.
  renderClock() {
    const clock = this.parts?.clock;
    const stage = this.stage;
    if (!clock || !this.parts.board.contains(clock) || !this.running()) return;
    const at = Math.max(this.serverNow(), Date.parse(stage.startedAt) || 0);
    const time = StageModel.clock(stage.endsAt, at);
    if (!time) return;
    const words = time.over ? CallModel.format(this.words.over, { time: StageModel.format(time.seconds) }) : StageModel.format(time.seconds);
    if (clock.textContent !== words) clock.textContent = words;
    clock.setAttribute('datetime', `PT${time.over ? 0 : time.seconds}S`);
    clock.classList.toggle('ocs__countdown--warn', time.warn);
    clock.classList.toggle('ocs__countdown--over', time.over);
  }

  editorId() {
    return `stageEditor${this.context.room?.id ?? ''}`;
  }

  toggleEditor(key) {
    this.editing = this.editing === key ? null : key;
    this.render();
    // Focus moves into the editor, on its first key that does something.
    const editor = this.parts.editor;
    if (this.editing && editor) [editor.up, editor.down, editor.less, editor.more, editor.done].find(CallLineup.allowed)?.focus();
    else this.focusEdit(key);
  }

  focusEdit(key) {
    this.parts?.board.querySelector(`[data-entry="${key}"]`)?.querySelector('button')?.focus();
  }

  // One editor under the board for the slot being edited: move it, set its minutes, remove it.
  renderEditor(slots, people) {
    const index = slots.findIndex((slot) => slot.key === this.editing);
    const now = this.onNow();
    if (index < 0 || (now && slots[index].id === now.id)) {
      if (this.editing !== null && index < 0) this.editing = null;
      this.closeEditor();
      return;
    }
    const slot = slots[index];
    const name = StageModel.nameOf(slot, people, this.words.presenter, index);
    if (!this.parts.editor) this.parts.editor = this.buildEditor();
    const { editor } = this.parts;
    editor.root.setAttribute('aria-label', CallModel.format(this.words.editing, { name }));
    editor.up.setAttribute('aria-label', CallModel.format(this.words.move_up_label, { name }));
    editor.down.setAttribute('aria-label', CallModel.format(this.words.move_down_label, { name }));
    editor.remove.setAttribute('aria-label', CallModel.format(this.words.remove_label, { name }));
    CallLineup.allow(editor.up, index > 0);
    CallLineup.allow(editor.down, index < slots.length - 1);
    CallLineup.allow(editor.less, slot.minutes > StageModel.MIN_MINUTES);
    CallLineup.allow(editor.more, slot.minutes < StageModel.MAX_MINUTES);
    editor.minutes.textContent = CallModel.format(this.words.minutes, { n: slot.minutes });
  }

  buildEditor() {
    const root = CallDom.el('div', 'ocs__stack', { attrs: { role: 'group', id: this.editorId(), 'data-stage': 'editor' } });
    const up = CallDom.button(this.words.move_up, 'ocs__btn small', { icon: 'fa-arrow-up' });
    const down = CallDom.button(this.words.move_down, 'ocs__btn small', { icon: 'fa-arrow-down' });
    const less = CallDom.button(this.words.less, 'ocs__btn small', { icon: 'fa-minus' });
    const minutes = CallDom.el('b', '', { attrs: { 'data-stage': 'editor-minutes' } });
    const more = CallDom.button(this.words.more, 'ocs__btn small', { icon: 'fa-plus' });
    const remove = CallDom.button(this.words.remove, 'ocs__btn small alert-red', { icon: 'fa-trash' });
    const done = CallDom.button(this.words.done, 'ocs__btn small', { icon: 'fa-check' });
    root.append(CallDom.links(up, down), CallDom.links(less, minutes, more), CallDom.links(remove, done));
    this.listen(up, 'click', () => this.move(-1, up));
    this.listen(down, 'click', () => this.move(1, down));
    this.listen(less, 'click', () => this.step(-1, less));
    this.listen(more, 'click', () => this.step(1, more));
    this.listen(remove, 'click', () => this.removeSlot());
    this.listen(done, 'click', () => {
      const key = this.editing;
      this.editing = null;
      this.render();
      this.focusEdit(key);
    });
    this.parts.editorSlot.append(root);
    return { root, up, down, less, minutes, more, remove, done };
  }

  closeEditor() {
    if (!this.parts?.editor) return;
    this.parts.editor.root.remove();
    this.parts.editor = null;
  }

  // An end of the lineup or of the minutes: aria-disabled, so the key keeps focus and says why it does nothing.
  static allow(button, on) {
    if (on) button.removeAttribute('aria-disabled');
    else button.setAttribute('aria-disabled', 'true');
  }

  static allowed(button) {
    return button.getAttribute('aria-disabled') !== 'true';
  }

  move(delta, button) {
    if (!CallLineup.allowed(button)) return;
    const slots = this.slots();
    const index = slots.findIndex((slot) => slot.key === this.editing);
    if (index < 0) return;
    this.edit(StageModel.move(slots, index, delta));
  }

  step(delta, button) {
    if (!CallLineup.allowed(button)) return;
    const slots = this.slots().map((slot) => (slot.key === this.editing ? { ...slot, minutes: StageModel.minutes(slot.minutes + delta) } : slot));
    this.edit(slots);
  }

  removeSlot() {
    const slots = this.slots();
    const index = slots.findIndex((slot) => slot.key === this.editing);
    if (index < 0) return;
    this.editing = null;
    const rest = slots.filter((_, at) => at !== index);
    this.edit(rest);
    const next = rest[Math.min(index, rest.length - 1)];
    if (next) this.focusEdit(next.key);
    else this.parts?.add.label.focus();
  }

  // One more minute for the slot on now.
  extend() {
    const now = this.onNow();
    if (!now) return;
    this.edit(this.slots().map((slot) => (slot.id === now.id ? { ...slot, minutes: StageModel.minutes(slot.minutes + 1) } : slot)));
  }

  renderToolbar(slots, people) {
    const { toolbar, clearRow, buttons, hint } = this.parts;
    const running = this.running();
    let order = ['start'];
    if (!slots.length) order = [];
    else if (running) order = ['previous', 'next', 'blank', 'extend'];
    else if (this.started()) order = ['previous', 'start']; // the show is over: back to the last, or again
    if (!slots.length) clearRow.remove();
    else if (clearRow.parentNode !== this.parts.root) this.parts.root.append(clearRow);
    const shown = [...toolbar.children];
    if (order.length !== shown.length || order.some((name, at) => buttons[name] !== shown[at])) toolbar.replaceChildren(...order.map((name) => buttons[name]));
    hint.hidden = !slots.length;
    CallDom.setToggle(buttons.blank, Boolean(this.stage?.blank));
    const now = this.onNow();
    if (now) {
      const index = this.stage.current;
      buttons.extend.setAttribute('aria-label', CallModel.format(this.words.extend_label, { name: StageModel.nameOf(now, people, this.words.presenter, index) }));
      CallLineup.allow(buttons.extend, now.minutes < StageModel.MAX_MINUTES);
    }
  }

  // "Add 6 teams from Demo Day" while the lineup is empty and the linked event lists teams.
  renderPrefill(slots) {
    const { prefill } = this.parts;
    if (!this.prefill || slots.length) {
      if (this.prefillButton) {
        this.prefillButton.removeEventListener('click', this.onPrefill);
        this.prefillButton = null;
      }
      prefill.replaceChildren();
      return;
    }
    if (this.prefillButton) return;
    this.prefillButton = CallDom.button(CallModel.format(this.words.prefill, { n: this.prefill.teams.length, event: this.prefill.title }), 'ocs__btn small accent', { icon: 'fa-list-ol' });
    this.onPrefill = () => {
      const topic = StageModel.topic(this.context.links?.event);
      const minutes = this.defaultMinutes();
      this.edit(this.prefill.teams.map((label) => ({ key: this.newKey(), id: null, label, identity: null, minutes, topic })));
    };
    this.prefillButton.addEventListener('click', this.onPrefill);
    prefill.append(this.prefillButton);
  }

  // The people in the call to pick a screen from, kept picked across redraws.
  renderWhose(people) {
    const shown = JSON.stringify(people.map((person) => [person.identity, person.name, person.isSelf]));
    if (shown === this.peopleShown) return;
    this.peopleShown = shown;
    const { whose } = this.parts.add;
    const picked = whose.value;
    const options = [CallDom.el('option', '', { text: this.words.nobody, attrs: { value: '' } })];
    CallModel.order(people).forEach((person) => {
      options.push(CallDom.el('option', '', { text: CallModel.nameOf(person, this.context.strings), attrs: { value: person.identity } }));
    });
    whose.replaceChildren(...options);
    whose.value = people.some((person) => person.identity === picked) ? picked : '';
  }

  renderProblem() {
    const { parts } = this;
    const words = this.lost ? this.words.reset : this.problemWords;
    const key = this.lost ? 'lost' : words;
    if (parts.problem && parts.problemKey === key) return;
    if (parts.problem) {
      parts.problem.release?.();
      parts.problem.remove();
      parts.problem = null;
      parts.problemKey = null;
    }
    if (!words) return;
    const banner = this.lost
      ? CallDom.banner(words, { tone: 'warn', action: { label: this.words.put_back, run: () => this.putBack() } })
      : CallDom.banner(words, { tone: this.problemTone ?? 'warn' });
    banner.dataset.stage = 'problem';
    parts.root.insertBefore(banner, parts.header.nextSibling);
    parts.problem = banner;
    parts.problemKey = key;
  }

  putBack() {
    const lineup = this.lost;
    if (!lineup) return;
    this.lost = null;
    this.edit(lineup.map((slot) => ({ ...slot, key: slot.id ?? this.newKey() })));
  }

  // The live line: who is on now, then 1 minute left and time's up once each, and the end. Once
  // the show is cleared or lost nobody is on, so it says nothing (an emptied status announces nothing).
  announce(people) {
    const { live } = this.parts;
    const stage = this.stage;
    if (!stage || !this.started()) {
      this.said = { slot: null, warn: false, over: false };
      if (live.textContent) live.textContent = '';
      return;
    }
    if (this.running()) {
      const now = this.onNow();
      const name = StageModel.nameOf(now, people, this.words.presenter, stage.current);
      const slot = `${stage.startsAt}|${stage.current}`;
      if (this.said.slot !== slot) {
        this.said = { slot, warn: false, over: false };
        live.textContent = CallModel.format(this.words.on_now, { name });
      }
      const at = Math.max(this.serverNow(), Date.parse(stage.startedAt) || 0);
      const time = StageModel.clock(stage.endsAt, at);
      if (time?.over && !this.said.over) {
        this.said.over = true;
        this.said.warn = true;
        live.textContent = CallModel.format(this.words.time_up, { name });
      } else if (time?.warn && !this.said.warn) {
        this.said.warn = true;
        live.textContent = CallModel.format(this.words.one_minute, { name });
      }
    } else if (this.started() && this.said.slot !== 'finished') {
      this.said = { slot: 'finished', warn: false, over: false };
      live.textContent = this.words.finished;
    }
  }

  // ---- the clock ----

  scheduleTick() {
    if (!this.running() || this.destroyed) return;
    const stage = this.stage;
    const now = this.serverNow();
    const startedAt = Date.parse(stage.startedAt);
    let wait;
    if (Number.isFinite(startedAt) && startedAt > now) {
      wait = startedAt - now;
    } else {
      const left = Date.parse(stage.endsAt) - now;
      if (!Number.isFinite(left)) return;
      wait = left > 0 ? (left % 1000 || 1000) : 1000 - (-left % 1000);
    }
    this.tickTimer = this.timers.setTimeout(() => {
      this.tickTimer = null;
      if (!this.parts) return;
      this.renderClock();
      if (this.canRun) this.announce(this.people());
      this.scheduleTick();
    }, wait);
  }

  stopTicking() {
    if (this.tickTimer !== null) this.timers.clearTimeout(this.tickTimer);
    this.tickTimer = null;
  }

  // ---- adding ----

  added(event) {
    event?.preventDefault?.();
    const { add } = this.parts;
    const typed = add.label.value.trim();
    const identity = add.whose.value || null;
    this.clearFailure?.();
    this.clearFailure = null;
    if (!typed && !identity) {
      this.clearFailure = this.motion?.Feedback?.failed(add.labelField, { message: this.words.need_one, field: add.label }) ?? null;
      this.motion?.Feedback?.nudge(add.label);
      return;
    }
    const team = typed ? this.teams.find((each) => each.title.toLowerCase() === typed.toLowerCase()) : null;
    const slot = {
      key: this.newKey(),
      id: null,
      label: team?.title ?? (typed || null),
      identity,
      minutes: StageModel.minutes(add.minutes.value, this.defaultMinutes()),
      topic: team ? team.topic : StageModel.topic(this.context.links?.event),
    };
    this.edit([...this.slots(), slot]);
    add.label.value = '';
    add.whose.value = '';
    add.minutes.value = String(this.defaultMinutes());
    add.label.focus();
    this.motion?.Feedback?.done(add.button, this.words.added, { holdMs: 900 });
  }

  newKey() {
    this.keys += 1;
    return `new-${this.keys}`;
  }

  defaultMinutes() {
    const seconds = Number(this.context.settings?.value?.('stage.slot-seconds'));
    return Number.isFinite(seconds) && seconds > 0 ? StageModel.minutes(Math.round(seconds / 60)) : StageModel.minutes(null);
  }

  // The capstone teams' names (and pages, for feedback), only when the page was handed the list.
  async loadTeams() {
    const url = this.context.links?.teams;
    if (!url) return;
    const teams = await this.fetchJson(url);
    if (this.destroyed || !Array.isArray(teams)) return;
    this.teams = teams
      .filter((team) => typeof team?.title === 'string' && team.title.trim())
      .map((team) => ({ title: team.title.trim().slice(0, 60), topic: StageModel.pageTopic(team.url) }));
    this.parts?.add.teams.replaceChildren(...this.teams.map((team) => CallDom.el('option', '', { attrs: { value: team.title } })));
  }

  // The linked event's teams (/events/upcoming.json), only when the page was handed that list.
  async loadPrefill() {
    const url = this.context.links?.upcoming;
    const event = this.context.links?.event;
    if (!url || !event) return;
    const events = await this.fetchJson(url);
    if (this.destroyed || !Array.isArray(events)) return;
    const match = events.find((each) => each?.url === event);
    const teams = Array.isArray(match?.teams)
      ? match.teams.filter((team) => typeof team === 'string' && team.trim()).map((team) => team.trim().slice(0, 60))
      : [];
    if (!teams.length) return;
    this.prefill = { title: typeof match.title === 'string' ? match.title : '', teams };
    this.render();
  }

  async fetchJson(url) {
    const fetch = this.context.siteFetch ?? globalThis.fetch;
    try {
      const response = await fetch(url, { credentials: 'same-origin' });
      return response.ok ? JSON.parse(await response.text()) : null;
    } catch (error) {
      console.warn(`Calls: the lineup could not read ${url}`, error);
      return null;
    }
  }

  // ---- helpers ----

  people() {
    const snapshot = this.context.people?.snapshot?.();
    return Array.isArray(snapshot?.people) ? snapshot.people : [];
  }

  static personName(slot, people) {
    if (!slot.identity) return '';
    return people.find((person) => person.identity === slot.identity)?.name ?? '';
  }

  // A button's own words, for a pending state that keeps them.
  static label(button) {
    return [...button.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
  }

  /** The clicker for this room: /calls/clicker/?group=12, ?course=CSA, or ?call=41 for anything else. */
  static clickerUrl(room, baseurl = '') {
    const base = `${String(baseurl ?? '').replace(/\/+$/, '')}/calls/clicker/`;
    const key = String(room?.contextKey ?? '');
    if (room?.contextType === 'GROUP' && GROUP.test(key)) return `${base}?group=${key}`;
    if (room?.contextType === 'COURSE' && COURSE.test(key)) return `${base}?course=${key}`;
    return `${base}?call=${Number(room?.id)}`;
  }

  listen(target, type, handler) {
    target.addEventListener(type, handler);
    this.listeners.push([target, type, handler]);
  }

  release() {
    this.listeners.splice(0).forEach(([target, type, handler]) => target.removeEventListener(type, handler));
    this.rowListeners.splice(0).forEach(([target, type, handler]) => target.removeEventListener(type, handler));
    this.parts?.problem?.release?.();
    this.prefillButton?.removeEventListener('click', this.onPrefill);
  }

  now() {
    return typeof this.timers.now === 'function' ? this.timers.now() : Date.now();
  }

  serverNow() {
    return StageModel.serverNow(this.context.state?.serverOffset ?? 0, this.now());
  }
}
