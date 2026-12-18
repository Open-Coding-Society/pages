// Mentor Hour's agenda (data/call_panels/agenda.yml), on the stage of a board call. Before Start the
// team sets each section's minutes (CallAgendaPlan); Spring then keeps one timer in the room's state
// (section "agenda": {sections, index, endsAt, running}) that every page reads on either room class,
// so the board (CallAgendaBoard: done, now with its countdown, up next) agrees everywhere. The team
// and the call's moderators steer it (POST /api/calls/{id}/agenda/start|next|stop); a guest only
// reads it. In the asks section the team's open questions show with Answered (CallAgendaAsks), and
// the notes and "End and post minutes" are CallMinutes'. Messages' RecordMarkers and AgendaNotes
// come from the page (context.records); without them the timer still runs. Once the minutes are
// posted their Next steps can become GitHub issues (CallAgendaIssues), and whoever moves the agenda to
// a section with a GitHub file or pull request in its notes or questions can open it for everyone
// (CallAgendaTour); both only with GitHub on.
import { CallAgendaAsks } from './call-agenda-asks.js';
import { CallAgendaBoard } from './call-agenda-board.js';
import { CallAgendaIssues } from './call-agenda-issues.js';
import { CallAgendaPlan } from './call-agenda-plan.js';
import { CallAgendaTour } from './call-agenda-tour.js';
import { CallChatReader } from './call-chat-reader.js';
import { CallDom } from './call-dom.js';
import { CallMinutes } from './call-minutes.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallsApi } from './calls-api.js';

// Spring's key for a section (CallAgendaService).
const KEY = /^[a-z][a-z0-9-]{0,31}$/;
const TICK_MS = 1000;
const ASKS = 'asks';
const PENDING = Object.freeze({ start: 'starting', next: 'moving', stop: 'stopping' });

/** CallAgenda.mount(slot, context) gives { update(), destroy(), beforeLeave() } (README.md, "Call panels"). */
export class CallAgenda {
  static #made = 0;

  static mount(slot, context) {
    const agenda = new CallAgenda(context);
    slot.appendChild(agenda.card);
    agenda.start();
    return { update() {}, destroy: () => agenda.destroy(), beforeLeave: () => agenda.minutes?.beforeLeave() ?? null };
  }

  constructor(context = {}) {
    const { api, room, self = null, state = null, entry = {}, text = {}, motion = null, records = null, clock = null, reasonWords = null, warn = (message, error) => console.warn(message, error) } = context;
    this.context = context; // the panel's context, for CallGitHub (settings, reason, toasts, links)
    this.entry = entry;
    this.api = api;
    this.room = room ?? {};
    this.self = self;
    this.state = state;
    this.words = text;
    this.motion = motion;
    this.records = records;
    this.reasonWords = typeof reasonWords === 'function' ? reasonWords : null;
    this.warn = warn;
    this.clock = clock ?? CallAgenda.systemClock();
    this.sections = CallAgenda.sectionsOf(entry);
    this.maxMinutes = Number.isInteger(entry.max_minutes) ? entry.max_minutes : 30;
    this.groupId = Number(this.room.contextKey);
    this.agenda = null; // the room's agenda as Spring last said it, checked
    this.seen = false; // this page saw an agenda, so one going away is Spring forgetting it
    this.reset = false;
    this.editing = false; // Start over opened the plan while the room still has an agenda
    this.notice = null; // a refusal's words, until the agenda changes or someone steers again
    this.steering = false;
    this.plan = null;
    this.tickId = null;
    this.counting = null; // the section the countdown counts ("index|endsAt")
    this.lastSeconds = null;
    this.warned = null;
    this.openAsks = null;
    this.unsubscribe = null;
    this.destroyed = false;
    this.build();
  }

  build() {
    CallAgenda.#made += 1;
    const titleId = `ocs-call-agenda-${CallAgenda.#made}`;
    this.card = CallDom.el('section', 'ocs__card', { attrs: { 'data-call': 'agenda', 'aria-labelledby': titleId } });
    const header = CallDom.el('div', 'ocs__card-header');
    this.steer = CallDom.el('div', 'ocs__links', { attrs: { 'data-call': 'agenda-steer' } });
    header.append(CallDom.el('h3', 'ocs__section-title', { text: this.words.title, attrs: { id: titleId } }), this.steer);
    this.body = CallDom.el('div', 'ocs__stack');
    this.card.append(header, this.body);
    this.line = CallDom.el('p', 'ocs__text', { attrs: { role: 'status', 'data-call': 'agenda-line' } });
    this.board = new CallAgendaBoard({ sections: this.sections, words: this.words, motion: this.motion });
    const team = this.canSteer();
    const readable = Number.isSafeInteger(this.groupId) && this.groupId > 0;
    // The team's chat is the team's: only someone who may steer reads its questions and keeps minutes.
    if (team && readable && typeof this.records?.RecordMarkers?.parse === 'function') {
      this.asks = new CallAgendaAsks({
        api: this.api, groupId: this.groupId, words: this.words, AgendaNotes: this.records.AgendaNotes, canAnswer: true, motion: this.motion,
        onChange: (count) => this.board.setOpenAsks(count), onError: (error) => this.say(this.reasonText(error)),
      });
    } else {
      this.asks = null;
    }
    if (team && readable && typeof this.records?.AgendaNotes?.minutes === 'function') {
      this.minutes = new CallMinutes({
        api: this.api, groupId: this.groupId, roomId: this.room.id, sections: this.sections, words: this.words, AgendaNotes: this.records.AgendaNotes,
        motion: this.motion, warn: this.warn, beforePost: () => this.endBeforeMinutes(), onPosted: () => this.minutesPosted(), onWrite: () => this.render(),
        shipped: () => this.state?.section('ship')?.events ?? [],
      });
      const label = this.sections.find((section) => section.key === this.entry.issues_section)?.label ?? null;
      this.issues = label ? new CallAgendaIssues({ context: { ...this.context, warn: this.warn }, words: this.words, label }) : null;
    } else {
      this.minutes = null;
      if (team && !this.records) this.warn('Calls: the page handed in no Messages records (context.records), so the agenda has no notes or questions');
    }
  }

  start() {
    // Only someone who may steer moves the agenda, so only they are offered its code tour.
    this.tour = this.canSteer() ? new CallAgendaTour({ context: { ...this.context, warn: this.warn }, words: this.words }) : null;
    if (this.state) this.unsubscribe = this.state.subscribe('agenda', (agenda) => this.apply(agenda));
    this.apply(this.state?.section('agenda') ?? null, { first: true });
    this.readAsks();
  }

  destroy() {
    this.destroyed = true;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.follow(false);
    this.plan?.destroy();
    this.asks?.destroy();
    this.minutes?.destroy();
    this.issues?.destroy();
    this.tour?.destroy();
    this.card.remove();
  }

  /** The room's agenda changed (Spring's state, or the answer to this page's own step). */
  apply(raw, { first = false } = {}) {
    if (this.destroyed) return;
    const agenda = CallAgenda.read(raw);
    const before = this.agenda;
    if (!first && JSON.stringify(agenda) === JSON.stringify(before)) return;
    this.notice = null;
    if (agenda === null) {
      this.reset = this.seen;
    } else {
      this.seen = true;
      this.reset = false;
      if (agenda.running) this.editing = false;
    }
    this.agenda = agenda;
    // A section that starts while this page watches rises in; joining, nothing moves.
    const entering = Boolean(before && agenda?.running && (!before.running || before.index !== agenda.index));
    const key = this.currentKey();
    this.tour?.moved(key);
    this.render({ entering });
    if (entering && key === ASKS) this.readAsks();
  }

  render({ entering = false } = {}) {
    if (this.destroyed) return;
    const phase = this.phase();
    const team = this.canSteer();
    if (this.planning()) {
      if (!this.plan) {
        this.plan = new CallAgendaPlan({
          sections: this.sections, maxMinutes: this.maxMinutes, words: this.words, motion: this.motion,
          minutes: this.editing ? this.sections.map((section) => this.agenda?.sections.find((other) => other.key === section.key)?.minutes ?? section.minutes) : null,
          onStart: (sections, button) => this.steerTo('start', button, { sections }),
        });
      }
    } else {
      this.plan?.destroy();
      this.plan = null;
      const shown = phase === 'none' ? CallAgenda.planned(this.sections) : this.agenda;
      this.board.render(shown, { openAsks: this.openAsksCount(), entering });
    }
    this.steer.replaceChildren(...(team ? this.steerButtons(phase) : []));
    this.minutes?.show(this.notesKey());
    this.arrange();
    this.follow(phase === 'running');
    const key = this.agenda?.running ? `${this.agenda.index}|${this.agenda.endsAt}` : null;
    if (key !== this.counting) {
      this.counting = key;
      this.lastSeconds = null;
    }
    this.tick({ live: false });
  }

  // The card's parts in order, moving only what isn't in place yet: a node moved off the page and
  // back would lose its focus (someone typing a note) and replay its entrance.
  arrange() {
    const phase = this.phase();
    const words = this.notice ?? this.stateLine(phase);
    if (words) this.line.textContent = words;
    const parts = [
      this.planning() ? this.plan.element : this.board.element,
      words ? this.line : null,
      this.tour && !this.tour.wrap.hidden ? this.tour.wrap : null,
      this.showsAsks(phase) ? this.asks.element : null,
      this.minutes && (phase !== 'none' || this.minutes.hasNotes()) ? this.minutes.element : null,
      this.issues && !this.issues.element.hidden ? this.issues.element : null,
    ].filter(Boolean);
    parts.forEach((part, at) => {
      const there = this.body.children[at] ?? null;
      if (there !== part) this.body.insertBefore(part, there);
    });
    Array.from(this.body.children).slice(parts.length).forEach((extra) => extra.remove());
  }

  steerButtons(phase) {
    if (this.planning()) return [];
    if (phase === 'running') {
      const last = this.agenda.index >= this.agenda.sections.length - 1;
      const following = this.agenda.sections[this.agenda.index + 1];
      const next = CallDom.button(last ? this.words.finish : CallModel.format(this.words.next, { label: this.board.labelOf(following.key) }), 'ocs__btn small accent', { hook: 'agenda-next' });
      const stop = CallDom.button(this.words.stop, 'ocs__btn small', { hook: 'agenda-stop' });
      next.addEventListener('click', () => this.steerTo('next', next));
      stop.addEventListener('click', () => this.steerTo('stop', stop));
      return [next, stop];
    }
    if (phase === 'stopped' || phase === 'done') {
      const over = CallDom.button(this.words.start_over, 'ocs__btn small', { hook: 'agenda-start-over' });
      over.addEventListener('click', () => {
        this.editing = true;
        this.notice = null;
        this.render();
      });
      return [over];
    }
    return [];
  }

  /** One step on Spring; its answer shows at once (the room's state follows on every page). */
  async steerTo(action, button, body = undefined) {
    if (this.steering) return;
    this.steering = true;
    this.notice = null;
    const restore = this.motion?.Feedback ? this.motion.Feedback.pending(button, this.words[PENDING[action]]) : () => {};
    try {
      const answer = await this.api.request('POST', `/${CallsApi.id(this.room.id)}/agenda/${action}`, body);
      restore();
      if (action === 'start') this.editing = false;
      this.apply(answer);
      if (action === 'start' && this.plan) this.render();
      if ((action === 'start' || action === 'next') && this.agenda?.running) this.offerTour();
    } catch (error) {
      restore();
      this.warn(`Calls: the agenda's ${action} was refused`, error);
      this.say(this.reasonText(error));
    } finally {
      this.steering = false;
    }
  }

  // This page moved the agenda: the section's notes and, in the asks section, the open questions.
  offerTour() {
    const key = this.currentKey();
    if (!this.tour || !key) return;
    const texts = [this.minutes?.notes?.[key] ?? '', ...(key === ASKS ? (this.openAsks ?? []).map((ask) => ask.text) : [])];
    this.tour.offer(key, texts);
    this.arrange();
  }

  // The minutes went to the chat: the card says so, then their Next steps come back as issues to open.
  async minutesPosted() {
    this.render();
    await this.issues?.posted();
    if (!this.destroyed) this.arrange();
  }

  // "End and post minutes": a running agenda stops first, for whoever may stop it.
  async endBeforeMinutes() {
    if (this.agenda?.running !== true || !this.canSteer()) return;
    const answer = await this.api.request('POST', `/${CallsApi.id(this.room.id)}/agenda/stop`);
    this.apply(answer);
  }

  async readAsks() {
    if (!this.asks) return;
    try {
      const briefing = await CallChatReader.read(this.api, { groupId: this.groupId, RecordMarkers: this.records.RecordMarkers });
      if (this.destroyed) return;
      this.openAsks = briefing.asks;
      this.asks.set(briefing.asks);
      this.board.setOpenAsks(this.asks.count);
      this.arrange();
    } catch (error) {
      this.warn('Calls: the agenda couldn\'t read the team\'s questions', error);
    }
  }

  // A second passed: the countdown reads Spring's clock, and the team hears once when a minute is left.
  tick({ live = true } = {}) {
    const time = this.board.tick(this.clock.now() + (this.state?.serverOffset ?? 0));
    if (!time) return;
    const crossed = live && !time.over && time.seconds < 60 && this.lastSeconds !== null && this.lastSeconds >= 60;
    if (crossed && this.warned !== this.counting && this.canSteer()) {
      this.warned = this.counting;
      this.motion?.Toasts?.show(CallModel.format(this.words.one_minute, { label: this.board.labelOf(this.currentKey()) }));
    }
    this.lastSeconds = time.over ? -time.seconds : time.seconds;
  }

  follow(running) {
    if (running && this.tickId === null) this.tickId = this.clock.every(() => this.tick(), TICK_MS);
    if (!running && this.tickId !== null) {
      this.clock.stop(this.tickId);
      this.tickId = null;
    }
  }

  say(words) {
    if (this.destroyed) return;
    this.notice = words;
    this.arrange();
  }

  reasonText(error) {
    const reason = typeof error?.reason === 'string' ? error.reason : null;
    return (reason && this.reasonWords?.(reason)) || this.words.failed;
  }

  stateLine(phase) {
    if (this.reset && phase === 'none') return this.words.reset;
    if (this.planning()) return null;
    if (phase === 'none') return this.words.waiting_to_start;
    if (phase === 'stopped') return CallModel.format(this.words.stopped, { label: this.board.labelOf(this.currentKey()) });
    // Once the minutes are posted their own line says so.
    if (phase === 'done') return this.minutes?.isPosted() ? null : this.words.finished;
    return null;
  }

  showsAsks(phase) {
    return Boolean(this.asks) && this.openAsks !== null && !this.planning() && (phase === 'running' || phase === 'stopped') && this.currentKey() === ASKS;
  }

  planning() {
    return this.canSteer() && (this.phase() === 'none' || this.editing);
  }

  phase() {
    return this.agenda ? CallAgendaBoard.phase(this.agenda) : 'none';
  }

  currentKey() {
    if (!this.agenda) return null;
    return this.agenda.sections[Math.min(this.agenda.index, this.agenda.sections.length - 1)].key;
  }

  // The notes box writes to the section running (or stopped at); after the last, to the last one.
  notesKey() {
    return this.currentKey() ?? this.sections[0]?.key ?? null;
  }

  openAsksCount() {
    return this.openAsks === null ? null : this.asks.count;
  }

  canSteer() {
    const who = { canModerate: this.room.canModerate === true, roles: this.self?.roles ?? [] };
    return CallRegistry.inAudience('moderators', who) || CallRegistry.inAudience('members', who);
  }

  /** The agenda in Spring's state, checked: {sections: [{key, minutes}], index, endsAt, running}, or null. */
  static read(raw) {
    if (raw === null || typeof raw !== 'object' || !Array.isArray(raw.sections) || !raw.sections.length) return null;
    const sections = raw.sections.filter((section) => KEY.test(String(section?.key)) && Number.isInteger(section.minutes) && section.minutes > 0)
      .map(({ key, minutes }) => ({ key, minutes }));
    if (sections.length !== raw.sections.length || !Number.isInteger(raw.index) || raw.index < 0 || raw.index > sections.length) return null;
    const running = raw.running === true && raw.index < sections.length && Number.isFinite(Date.parse(raw.endsAt));
    return { sections, index: raw.index, endsAt: running ? raw.endsAt : null, running };
  }

  /** The panel's sections (agenda.yml), checked: [{key, label, hint, minutes}]. */
  static sectionsOf(entry) {
    return (Array.isArray(entry?.sections) ? entry.sections : [])
      .filter((section) => KEY.test(String(section?.key)) && typeof section.label === 'string' && Number.isInteger(section.minutes) && section.minutes > 0)
      .map(({ key, label, hint = '', minutes }) => ({ key, label, hint: typeof hint === 'string' ? hint : '', minutes }));
  }

  // The plan as a board to read before the team starts (for someone who can't steer).
  static planned(sections) {
    return { sections: sections.map(({ key, minutes }) => ({ key, minutes })), index: 0, endsAt: null, running: false };
  }

  static systemClock() {
    return {
      now: () => Date.now(),
      every: (fn, ms) => globalThis.setInterval(fn, ms),
      stop: (id) => globalThis.clearInterval(id),
    };
  }
}
