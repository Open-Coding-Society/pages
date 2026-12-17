// The presenter's cue (data/call_panels/presenter-cue.yml, the overlay slot): on the call page of
// the person whose slot is on, "You're on." with the slot's time left and who is next; for the one
// up next (and during the gap before their slot), "You're up next." with their slot's length. The
// clock turns --warn at 0:59 and --over after zero; the banner's words are its status line, so a
// screen reader hears "1 minute left" and "Time's up" once each and never the ticks. No sound.
// After Not now on the media server it says the screen stays private. See docs/stage.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { StageModel } from './stage-model.js';

/** CallPanelHost mounts it: CallPresenterCue.mount(element, context) -> {update(state), destroy()}. */
export class CallPresenterCue {
  static mount(element, context) {
    const cue = new CallPresenterCue(element, context);
    // The room's envelope also reaches update() on every redraw; these catch a stage change between them.
    cue.stops = ['stage', 'display'].map((section) => context.state?.subscribe?.(section, () => cue.update(context.state.get())));
    cue.update(context.state?.get?.() ?? null);
    return cue;
  }

  constructor(element, context) {
    this.element = element;
    this.context = context;
    this.words = context.text ?? {};
    // Only setTimeout-shaped timers replace the page's (the kit's own {set, clear} are another shape).
    this.timers = typeof context.timers?.setTimeout === 'function' ? context.timers : globalThis;
    this.stage = null;
    this.display = null;
    this.parts = null; // the banner: {root, text, strong, rest, clock}
    this.said = null; // the status line's words now, so an unchanged line is never said again
    this.tickTimer = null;
    this.asked = new Set(); // slots (by their start) where this presenter was asked to show their screen
    this.stops = [];
  }

  update(envelope) {
    const stage = envelope?.stage;
    this.stage = stage && typeof stage === 'object' ? stage : null;
    this.display = envelope?.display && typeof envelope.display === 'object' ? envelope.display : null;
    this.render();
  }

  destroy() {
    this.stopTicking();
    this.stops.forEach((stop) => stop?.());
    this.stops = [];
    this.parts?.root.remove();
    this.parts = null;
    this.said = null;
  }

  // ---- what shows ----

  render() {
    this.stopTicking();
    const now = this.serverNow();
    const cue = this.cue(now);
    if (!cue) {
      this.hide();
      return;
    }
    const parts = this.parts ?? this.build();
    let headline;
    const rest = [];
    if (cue.on) {
      const clock = StageModel.clock(this.stage.endsAt, now);
      headline = clock?.over ? this.words.time_up : clock?.warn ? this.words.one_minute : this.words.on_now;
      if (cue.private) rest.push(this.words.private);
      if (cue.next) rest.push(CallModel.format(this.words.up_next, { name: cue.next }));
      this.showClock(clock);
    } else {
      headline = this.words.next_you;
      rest.push(cue.minutes === 1 ? this.words.slot_minute : CallModel.format(this.words.slot_minutes, { n: cue.minutes }));
      this.showClock(null);
    }
    const said = [headline, ...rest].join(' ');
    if (said !== this.said) {
      this.said = said;
      parts.strong.textContent = headline;
      parts.rest.textContent = rest.length ? ` ${rest.join(' ')}` : '';
    }
    this.tickAt(cue, now);
  }

  // Who this person is on the stage now: {on, next, minutes, private}, or null for nobody.
  cue(now) {
    const identity = this.context.self?.identity;
    const stage = this.stage;
    const lineup = Array.isArray(stage?.lineup) ? stage.lineup : [];
    if (!identity || !stage || stage.finished || !lineup.length) return null;
    const current = Number.isInteger(stage.current) ? stage.current : -1;
    const people = this.context.people?.snapshot?.().people ?? [];
    const mine = current >= 0 && current < lineup.length && lineup[current]?.identity === identity;
    if (mine && now >= Date.parse(stage.startedAt)) {
      const after = lineup[current + 1];
      return {
        on: true,
        next: after ? StageModel.nameOf(after, people, this.words.presenter, current + 1) : null,
        private: this.saidNotNow(identity, stage),
      };
    }
    // Up next: the waiting slot during the gap before it, or the slot after the one on.
    const waiting = mine ? lineup[current] : StageModel.upNext(stage);
    if (waiting?.identity !== identity) return null;
    return { on: false, minutes: StageModel.minutes(waiting.minutes) };
  }

  // After the ask (display.asking) the presenter's screen left the display: they said Not now (or
  // took it off). Only on the media server, where a slot asks; a new ask or Show it clears it.
  saidNotNow(identity, stage) {
    if (this.context.room?.media !== 'galene') return false;
    const slot = `${stage.startsAt}|${stage.current}`;
    const shown = Array.isArray(this.display?.shown) ? this.display.shown : [];
    const asking = Array.isArray(this.display?.asking) ? this.display.asking : [];
    if (asking.includes(identity)) {
      this.asked.add(slot);
      return false;
    }
    return this.asked.has(slot) && !shown.some((screen) => screen?.identity === identity);
  }

  build() {
    const root = CallDom.el('div', 'ocs__banner ocs__banner--live', { attrs: { 'data-stage': 'cue' } });
    const text = CallDom.el('p', 'ocs__banner-text', { attrs: { role: 'status' } });
    const strong = CallDom.el('strong');
    const rest = document.createTextNode('');
    text.append(strong, rest);
    root.append(text);
    this.element.append(root);
    this.parts = { root, text, strong, rest, clock: null };
    return this.parts;
  }

  hide() {
    if (!this.parts) return;
    const { root } = this.parts;
    this.parts = null;
    this.said = null;
    const leave = this.context.motion?.Motion?.leave;
    if (typeof leave === 'function') leave.call(this.context.motion.Motion, root);
    else root.remove();
  }

  // "4:12 left" or "0:42 over" in the grammar's countdown; plain text, so a tick never moves.
  showClock(clock) {
    const { parts } = this;
    if (!clock) {
      parts.clock?.remove();
      parts.clock = null;
      return;
    }
    if (!parts.clock) {
      parts.clock = CallDom.el('time', 'ocs__countdown');
      parts.root.append(parts.clock);
    }
    const time = StageModel.format(clock.seconds);
    parts.clock.textContent = CallModel.format(clock.over ? this.words.over : this.words.left, { time });
    parts.clock.setAttribute('datetime', `PT${clock.seconds}S`);
    parts.clock.classList.toggle('ocs__countdown--warn', clock.warn);
    parts.clock.classList.toggle('ocs__countdown--over', clock.over);
  }

  // The next redraw: the next second while on, or the slot's start during the gap before it.
  tickAt(cue, now) {
    const due = cue.on ? Date.parse(this.stage.endsAt) : Date.parse(this.stage.startedAt);
    if (!Number.isFinite(due)) return;
    let wait;
    if (cue.on) {
      const left = due - now;
      wait = left > 0 ? (left % 1000 || 1000) : 1000 - (-left % 1000);
    } else if (due > now) {
      wait = due - now;
    } else {
      return;
    }
    this.tickTimer = this.timers.setTimeout(() => {
      this.tickTimer = null;
      this.render();
    }, wait);
  }

  stopTicking() {
    if (this.tickTimer !== null) this.timers.clearTimeout(this.tickTimer);
    this.tickTimer = null;
  }

  now() {
    return typeof this.timers.now === 'function' ? this.timers.now() : Date.now();
  }

  serverNow() {
    return StageModel.serverNow(this.context.state?.serverOffset ?? 0, this.now());
  }
}
