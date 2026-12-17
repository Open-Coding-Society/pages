// The room TV's stage (data/display_modules/stage-band.yml, the stage layer): who is on, the time
// left and who is next, from the feed's stage section (Spring's CallStageSection: labels and
// places only, so a TV never names a student). With a presenter's screen shown, room-tv's panes
// fill the layer and this adds the readout and the slot's bar under them; with none (waiting for
// Show it, a team with no screen, or mesh), a card of its own. A presenter change waits for the
// synced beat (startsAt) so every TV turns over together; a feedback gap belongs to the feedback
// QR; after the last slot, "That's the show" until the feed drops it. See docs/stage.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { StageModel } from './stage-model.js';

/** CallDisplayHost mounts it: DisplayStageBand.mount(layer, context) -> {wants, update, destroy}. */
export class DisplayStageBand {
  static mount(layer, context) {
    return new DisplayStageBand(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = context.text ?? {};
    this.motion = context.motion;
    // Only setTimeout-shaped timers replace the page's (the kit's own {set, clear} are another shape).
    this.timers = typeof context.timers?.setTimeout === 'function' ? context.timers : globalThis;
    this.offset = 0;
    this.screens = false; // a presenter's screen is on the TV (room-tv shows it in panes)
    this.shown = null; // the stage on the TV now
    this.waitingFor = null; // a newer stage waiting for its beat
    this.cancelBeat = null;
    this.cancelGap = null;
    this.mode = null; // card, readout or finished
    this.nodes = [];
    this.parts = {};
    this.tickTimer = null;
    this.progressStep = null;
  }

  /** The stage layer shows while a show is on: a slot, the gap after one, or the finished readout. */
  wants(feed) {
    const stage = DisplayStageBand.section(feed);
    if (!stage || stage.blank) return false;
    if (stage.finished) return true;
    return Number.isInteger(stage.current) && stage.current >= 0 && stage.current < (Number(stage.total) || 0);
  }

  update(feed) {
    if (!feed || typeof feed !== 'object') return;
    if (typeof feed.serverTime === 'string' && Number.isFinite(Date.parse(feed.serverTime))) {
      this.offset = this.motion.SyncedBeat.offset(feed.serverTime, this.now());
    }
    const screens = this.context.media === 'galene' && (feed.display?.shown ?? []).some((screen) => screen?.allowed === true);
    const stage = DisplayStageBand.section(feed);
    if (!this.wants(feed)) {
      this.cancelWait();
      this.shown = null;
      this.screens = screens;
      this.show(null);
      return;
    }
    const screensChanged = screens !== this.screens;
    this.screens = screens;
    if (this.shown && DisplayStageBand.sameMoment(this.shown, stage)) {
      // The same presenter: a lineup edit moved the end or the next name, or a screen came or went.
      this.cancelWait();
      this.shown = stage;
      this.render({ turn: false, rebuild: screensChanged });
      return;
    }
    if (this.waitingFor && DisplayStageBand.sameMoment(this.waitingFor, stage)) {
      this.waitingFor = stage;
      return;
    }
    this.cancelWait();
    this.waitingFor = stage;
    const arrive = (when) => {
      this.cancelBeat = null;
      this.waitingFor = null;
      const before = this.shown;
      this.shown = stage;
      this.render({ turn: when !== 'late' && before !== null, rebuild: true });
    };
    this.cancelBeat = this.context.beat
      ? this.context.beat(stage.startsAt ?? feed.serverTime, arrive)
      : this.motion.SyncedBeat.at(stage.startsAt ?? feed.serverTime, this.offset, arrive);
  }

  destroy() {
    this.cancelWait();
    this.cancelGapBeat();
    this.show(null);
    this.shown = null;
  }

  // ---- what the TV shows ----

  render({ turn, rebuild }) {
    this.cancelGapBeat();
    const stage = this.shown;
    const phase = StageModel.phase(stage, this.serverNow());
    if (phase === 'finished') {
      // The last card turns over into "That's the show" on the same panel (ocs-swap).
      if (turn && this.mode === 'card') this.motion.Motion.transition(() => this.show('finished', { rebuild: true }), { types: ['ocs-swap'] });
      else this.show('finished', { rebuild });
      return;
    }
    if (phase === 'feedback') {
      // The feedback QR has the layer until the next slot starts.
      this.show(null);
      this.cancelGap = this.beat(stage.feedback.until, () => {
        this.cancelGap = null;
        this.render({ turn: false, rebuild: true });
      });
      return;
    }
    if (phase !== 'slot') {
      this.show(null);
      return;
    }
    const mode = this.screens ? 'readout' : 'card';
    if (turn && mode === 'card' && this.mode === 'card') {
      // One presenter replaces another: the old card turns away over its bottom edge, the new one
      // turns down into place (the grammar's ocs-swap); reduced motion and lite TVs crossfade.
      this.motion.Motion.transition(() => this.show(mode, { rebuild: true }), { types: ['ocs-swap'] });
      return;
    }
    this.show(mode, { rebuild: rebuild && mode !== 'readout', flap: turn });
  }

  // Puts this mode's nodes in the layer (built fresh when asked) and fills them; null takes them out.
  show(mode, { rebuild = false, flap = false } = {}) {
    if (mode !== this.mode || rebuild) {
      this.stopTicking();
      this.nodes.forEach((node) => node.remove());
      this.nodes = [];
      this.parts = {};
      this.progressStep = null;
      this.mode = mode;
      if (mode) {
        this.nodes = this.build(mode);
        this.layer.append(...this.nodes);
      }
    }
    if (!mode) return;
    if (mode === 'finished') return;
    this.fill({ flap });
    this.startTicking();
  }

  build(mode) {
    if (mode === 'finished') return [this.buildFinished()];
    if (mode === 'readout') return this.buildReadout();
    return [this.buildCard()];
  }

  // The card: a live band ("On stage · 2 of 5"), the presenter's pane (the team, who is next and the
  // ring) and the slot's bar.
  buildCard() {
    const card = CallDom.el('div', 'ocs__takeover ocs__takeover--live ocs__takeover--card ocs__screen-fill', { attrs: { 'data-stage': 'card' } });
    const bar = CallDom.el('p', 'ocs__takeover-bar', { attrs: { 'data-stage': 'bar' } });
    const panes = CallDom.el('div', 'ocs__panes');
    const pane = CallDom.el('figure', 'ocs__pane');
    pane.style.setProperty('--ocs-pane-name', `ocs-pane-stage-${Number(this.shown?.now?.position) || 1}`);
    const split = CallDom.el('div', 'ocs__split ocs__split--aside-end');
    const about = CallDom.el('div', 'ocs__takeover-card');
    const name = CallDom.el('h2', '', { attrs: { 'data-stage': 'name' } });
    const next = CallDom.el('p', '', { attrs: { 'data-stage': 'next' } });
    about.append(name, next);
    const timing = CallDom.el('div', 'ocs__takeover-card');
    const clock = CallDom.el('time', 'ocs__countdown ocs__countdown--ring', { attrs: { 'data-stage': 'clock' } });
    const digits = CallDom.el('b', '', { attrs: { 'data-stage': 'digits' } });
    const small = CallDom.el('small');
    clock.append(digits, small);
    timing.append(clock);
    split.append(about, timing);
    pane.append(split);
    panes.append(pane);
    const progress = this.progressBar();
    card.append(bar, panes, progress);
    this.parts = { bar, name, next, clock, digits, small, progress };
    return card;
  }

  // Under room-tv's panes: Now, Time left and Next at lead size, then the slot's bar.
  buildReadout() {
    const readout = CallDom.el('dl', 'ocs__readout', { attrs: { 'data-stage': 'readout' } });
    const item = (term, value) => {
      const holder = CallDom.el('div', 'ocs__readout-item');
      holder.append(CallDom.el('dt', '', { text: term }), value);
      readout.append(holder);
      return value;
    };
    const now = item(this.words.now, CallDom.el('dd', '', { attrs: { 'data-stage': 'now-value' } }));
    const left = CallDom.el('dd');
    const clock = CallDom.el('time', 'ocs__countdown', { attrs: { 'data-stage': 'clock' } });
    const digits = CallDom.el('b', '', { attrs: { 'data-stage': 'digits' } });
    const small = CallDom.el('small');
    clock.append(digits, small);
    left.append(clock);
    item(this.words.time_left, left);
    const next = item(this.words.next, CallDom.el('dd', '', { attrs: { 'data-stage': 'next-value' } }));
    const progress = this.progressBar();
    this.parts = { nowValue: now, nextValue: next, clock, digits, small, progress };
    return [readout, progress];
  }

  // "That's the show": how far over or under, then the slots run and the minutes, each flapping in
  // once, on the live card's panel under its bar, so the last card can turn over into it.
  buildFinished() {
    const numbers = StageModel.finishedNumbers(this.shown.finished);
    const frame = CallDom.el('div', 'ocs__takeover ocs__takeover--card ocs__screen-fill', { attrs: { 'data-stage': 'finished-frame' } });
    const total = Number(this.shown.total) || numbers.slots;
    const bar = CallDom.el('p', 'ocs__takeover-bar', { text: `${this.words.on_stage} · ${CallModel.format(this.words.slot_of, { n: total, total })}` });
    const panes = CallDom.el('div', 'ocs__panes');
    const pane = CallDom.el('figure', 'ocs__pane');
    pane.style.setProperty('--ocs-pane-name', 'ocs-pane-stage-finished');
    const card = CallDom.el('div', 'ocs__takeover-card', { attrs: { 'data-stage': 'finished' } });
    card.append(
      CallDom.el('h2', '', { text: this.words.finished }),
      CallDom.el('p', '', { text: StageModel.differenceWords(numbers.difference, this.words), attrs: { 'data-stage': 'difference' } }),
    );
    const readout = CallDom.el('dl', 'ocs__readout');
    const minutes = (value) => CallModel.format(this.words.minutes, { n: value });
    [[this.words.slots_run, String(numbers.slots)], [this.words.planned, minutes(numbers.plannedMinutes)], [this.words.took, minutes(numbers.ranMinutes)]]
      .forEach(([term, value]) => {
        const holder = CallDom.el('div', 'ocs__readout-item');
        const figure = CallDom.el('dd');
        holder.append(CallDom.el('dt', '', { text: term }), figure);
        readout.append(holder);
        this.motion.Flap.set(figure, value, { unit: 'word' });
      });
    card.append(readout);
    pane.append(card);
    panes.append(pane);
    frame.append(bar, panes);
    return frame;
  }

  progressBar() {
    return CallDom.el('progress', 'ocs__progress ocs__progress--clock', { attrs: { 'data-stage': 'progress', 'aria-label': this.words.time_gone, max: '1', value: '0' } });
  }

  // The words and the clock for the stage on now.
  fill({ flap }) {
    const stage = this.shown;
    const presenter = this.words.presenter;
    const nowName = StageModel.tvName(stage.now, presenter);
    const nextName = stage.next ? StageModel.tvName(stage.next, presenter) : null;
    const { parts } = this;
    if (this.mode === 'card') {
      parts.bar.textContent = `${this.words.on_stage} · ${CallModel.format(this.words.slot_of, { n: stage.now?.position ?? stage.current + 1, total: stage.total })}`;
      parts.name.textContent = nowName;
      parts.next.textContent = nextName ? CallModel.format(this.words.up_next, { name: nextName }) : this.words.last_up;
    } else {
      // Now and Next flap when the presenter changes; the first time they just appear.
      this.flapValue(parts.nowValue, nowName, flap);
      this.flapValue(parts.nextValue, nextName ?? this.words.nobody, flap);
    }
    const seconds = Math.max(1, Math.round((Date.parse(stage.endsAt) - Date.parse(stage.startedAt)) / 1000));
    parts.progress.setAttribute('max', String(seconds));
    this.progressStep = null;
    this.fillClock({ entering: true });
  }

  flapValue(element, text, flap) {
    this.motion.Flap.set(element, text, { unit: 'char' });
    if (!flap) element.querySelectorAll('[data-changed]').forEach((cell) => cell.removeAttribute('data-changed'));
  }

  // One tick: the digits (plain, except a TV's last ten seconds and the turn to over), the tone,
  // the ring and the bar.
  fillClock({ entering = false } = {}) {
    const stage = this.shown;
    const { parts } = this;
    if (!stage || !parts.digits) return;
    const now = this.serverNow();
    const clock = StageModel.clock(stage.endsAt, now);
    if (!clock) return;
    const wasOver = parts.clock.classList.contains('ocs__countdown--over');
    const flap = !entering && (clock.lastTen || (clock.over && !wasOver));
    this.setDigits(clock.text, flap);
    parts.clock.classList.toggle('ocs__countdown--warn', clock.warn);
    parts.clock.classList.toggle('ocs__countdown--over', clock.over);
    // The ring says "left" or "over" under its time; in the readout "Time left" already says it, so
    // only "over" follows the time, after a space.
    const ring = parts.clock.classList.contains('ocs__countdown--ring');
    let small = clock.over ? this.words.ring_over : '';
    if (ring && !clock.over) small = this.words.ring_left;
    else if (!ring && small) small = ` ${small}`;
    if (parts.small.textContent !== small) parts.small.textContent = small;
    parts.clock.setAttribute('datetime', `PT${clock.over ? 0 : clock.seconds}S`);
    if (ring) {
      const left = StageModel.left(stage.startedAt, stage.endsAt, now);
      parts.clock.style.setProperty('--ocs-countdown-left', String(Math.round(left * 1000) / 1000));
    }
    // The bar moves once a second; under reduced motion once every ten.
    const elapsed = Math.min(Number(parts.progress.getAttribute('max')), Math.max(0, Math.floor((now - Date.parse(stage.startedAt)) / 1000)));
    const step = this.motion.Motion.reduced ? Math.floor(elapsed / 10) * 10 : elapsed;
    if (step !== this.progressStep) {
      this.progressStep = step;
      parts.progress.setAttribute('value', String(step));
    }
  }

  setDigits(text, flap) {
    const { digits } = this.parts;
    // Reduced motion: the digits change plainly, even in the last ten seconds.
    if (flap && !this.motion.Motion.reduced) {
      // Into the last ten seconds: the plain digits become still cells first, so only the digits
      // that change turn (the tens digit only when it changes, MOTION 5.5).
      if (!digits.classList.contains('ocs__flap')) {
        const before = digits.textContent;
        this.motion.Flap.set(digits, before, { unit: 'char', label: before });
        digits.querySelectorAll('[data-changed]').forEach((cell) => cell.removeAttribute('data-changed'));
      }
      this.motion.Flap.set(digits, text, { unit: 'char', label: text });
      return;
    }
    digits.classList.remove('ocs__flap');
    digits.replaceChildren(document.createTextNode(text));
    digits.setAttribute('aria-label', text);
  }

  // Ticks land on the second the digits change, counting down and then up.
  startTicking() {
    this.stopTicking();
    const stage = this.shown;
    const ends = Date.parse(stage?.endsAt);
    if (!Number.isFinite(ends)) return;
    const left = ends - this.serverNow();
    const wait = left > 0 ? (left % 1000 || 1000) : 1000 - (-left % 1000);
    this.tickTimer = this.timers.setTimeout(() => {
      this.tickTimer = null;
      this.fillClock();
      this.startTicking();
    }, wait);
  }

  stopTicking() {
    if (this.tickTimer !== null) this.timers.clearTimeout(this.tickTimer);
    this.tickTimer = null;
  }

  // ---- time ----

  beat(iso, fn) {
    return this.context.beat ? this.context.beat(iso, fn) : this.motion.SyncedBeat.at(iso, this.offset, fn);
  }

  cancelWait() {
    this.cancelBeat?.();
    this.cancelBeat = null;
    this.waitingFor = null;
  }

  cancelGapBeat() {
    this.cancelGap?.();
    this.cancelGap = null;
  }

  now() {
    return typeof this.timers.now === 'function' ? this.timers.now() : Date.now();
  }

  serverNow() {
    return StageModel.serverNow(this.offset, this.now());
  }

  /** The feed's stage section (Spring's CallStageSection), or null. */
  static section(feed) {
    const stage = feed?.sections?.stage ?? null;
    return stage && typeof stage === 'object' ? stage : null;
  }

  // The same moment: the same slot, started at the same beat (a lineup edit doesn't move either).
  static sameMoment(a, b) {
    return a.startsAt === b.startsAt && a.current === b.current && (a.finished?.from ?? null) === (b.finished?.from ?? null);
  }
}
