// The Pointer panel (data/call_panels/pointer.yml, aside, both transports): point at a shared screen
// or draw on it, for whoever may point (everyone, until a moderator turns pointers off). Positions
// and strokes ride the call's own channel (CallRelay.fast: Galène's user messages or the mesh's data
// channels) at most calls.pointer.per-second, each frame at most 64 bytes; the room TV gets a copy on
// the relay (channels pointer and ink, marked tv), coalesced to four a second, a stroke's new points
// since the last copy simplified and split across ticks when one would pass the relay's cap. Every
// page draws everyone else's pointers and strokes by name over the screen they point at (InkCanvas);
// the TV draws them with roles. Receivers ignore the TV's copies, a Clear from anyone who isn't a
// moderator, and anything a non-moderator sends while pointers are off. Nothing is saved anywhere.
import { CallDom } from './call-dom.js';
import { CallInk, InkCanvas } from './call-ink.js';

const MODERATOR_ROLES = new Set(['ROLE_TEACHER', 'ROLE_ADMIN']);

// Runs fn at most once a gap, the newest state going when the gap ends.
class Pace {
  constructor(timers, now, gapMs, run) {
    Object.assign(this, { timers, now, gapMs, run, last: -Infinity, timer: null });
  }

  poke() {
    if (this.timer) return;
    const wait = this.last + this.gapMs - this.now();
    if (wait <= 0) this.fire();
    else this.timer = this.timers.setTimeout(() => { this.timer = null; this.fire(); }, wait);
  }

  fire() {
    this.last = this.now();
    if (this.run()) this.poke();
  }

  stop() {
    if (this.timer) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }
}

/** CallPointer.mount(slot, context) -> {update(state), destroy()}. */
export class CallPointer {
  static FAST_BYTES = 64;
  static TV_BYTES = 512; // Spring's CallPointerChannel.MAX_BYTES
  static TV_GAP_MS = 250; // calls.relay.pointer-per-second = 4
  static STEP = 6; // grid units between the points a stroke keeps
  static FAST_EPSILON = 2;
  static TV_EPSILON = 8;

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    this.timers = context.timers ?? globalThis;
    this.now = context.now ?? (() => Date.now());
    this.reducedMotion = context.reducedMotion ?? InkCanvas.reducedMotion;
    this.canvases = new Map(); // screen owner -> {pane, canvas}
    this.mode = null; // 'point' | 'draw'
    this.muted = false;
    this.strokes = 0;
    this.mine = []; // own stroke numbers still showing, oldest first
    this.pen = null; // the stroke being drawn: {o, s, key, last, fast: [], tv: [], ended, canvas}
    this.outgoing = []; // own strokes with points or an end not yet sent, oldest first
    this.spot = null; // the newest pointer spot {o, x, y} or {o, h: 1}
    this.sentSpot = null;
    this.tvSpot = null;
    const perSecond = Math.max(1, Number(context.settings?.value?.('pointer.per-second')) || 20);
    this.fastPace = new Pace(this.timers, this.now, 1000 / perSecond, () => this.sendFast());
    this.tvPace = new Pace(this.timers, this.now, CallPointer.TV_GAP_MS, () => this.sendTv());
    this.build();
    this.stops = [
      context.relay?.on?.('pointer', (message) => this.heardPointer(message)),
      context.relay?.on?.('ink', (message) => this.heardInk(message)),
    ].filter(Boolean);
    this.handlers = {
      pointermove: (event) => this.moved(event),
      pointerdown: (event) => this.pressed(event),
      pointerup: (event) => this.lifted(event),
      pointercancel: (event) => this.lifted(event),
      keydown: (event) => this.key(event),
    };
    Object.entries(this.handlers).forEach(([type, fn]) => this.document.addEventListener(type, fn));
  }

  static mount(slot, context) {
    const panel = new CallPointer(slot, context);
    if (context.state?.section) panel.update(context.state);
    return panel;
  }

  build() {
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    this.pointButton = CallDom.button(this.words.point, 'ocs__btn small', { hook: 'pointer-point', icon: 'fa-location-crosshairs' });
    this.drawButton = CallDom.button(this.words.draw, 'ocs__btn small', { hook: 'pointer-draw', icon: 'fa-pen' });
    this.undoButton = CallDom.button(this.words.undo, 'ocs__btn small', { hook: 'pointer-undo', icon: 'fa-rotate-left' });
    [this.pointButton, this.drawButton].forEach((button) => CallDom.setToggle(button, false));
    this.pointButton.addEventListener('click', () => this.setMode(this.mode === 'point' ? null : 'point'));
    this.drawButton.addEventListener('click', () => this.setMode(this.mode === 'draw' ? null : 'draw'));
    this.undoButton.addEventListener('click', () => this.undo());
    const tools = [this.pointButton, this.drawButton, this.undoButton];
    if (this.context.room?.canModerate) {
      this.clearButton = CallDom.button(this.words.clear, 'ocs__btn small', { hook: 'pointer-clear', icon: 'fa-eraser' });
      this.clearButton.addEventListener('click', () => this.clear());
      this.muteButton = CallDom.button(this.words.mute, 'ocs__btn small', { hook: 'pointer-mute', icon: 'fa-hand' });
      this.muteButton.addEventListener('click', () => this.setMuted(!this.muted));
      tools.push(this.clearButton, this.muteButton);
    }
    this.status = CallDom.el('p', 'ocs__text', { text: this.words.hint });
    this.slot.replaceChildren(header, this.status, CallDom.links(...tools));
  }

  update(state) {
    const pointer = typeof state?.section === 'function' ? state.section('pointer') : state?.pointer ?? null;
    this.muted = pointer?.muted === true;
    const blocked = this.muted && !this.context.room?.canModerate;
    [this.pointButton, this.drawButton].forEach((button) => { button.disabled = blocked; });
    if (blocked && this.mode) this.setMode(null);
    this.status.textContent = blocked ? this.words.muted ?? '' : this.words.hint ?? '';
    if (this.muteButton) CallDom.relabel(this.muteButton, this.muted ? this.words.unmute ?? '' : this.words.mute ?? '');
  }

  setMode(mode) {
    if (this.mode === 'point' && mode !== 'point') this.hidePointer();
    this.mode = mode;
    CallDom.setToggle(this.pointButton, mode === 'point');
    CallDom.setToggle(this.drawButton, mode === 'draw');
    this.panes().forEach((pane) => this.canvasFor(pane.dataset.screenOf)?.drawing(mode === 'draw'));
  }

  async setMuted(muted) {
    try {
      const answer = await this.context.api.request('POST', `/${this.context.room.id}/pointer/${muted ? 'mute' : 'unmute'}`);
      this.update({ pointer: answer });
    } catch (error) {
      this.status.textContent = this.context.reasonWords?.(error?.reason) ?? '';
    }
  }

  // ---- the screens on this page ----

  panes() {
    return Array.from((this.document.body ?? this.document).querySelectorAll('[data-screen-of]'));
  }

  // The ink over a screen owner's shared pane, made when first needed and made again if the pane is.
  canvasFor(owner) {
    if (typeof owner !== 'string' || !owner) return null;
    const pane = this.panes().find((each) => each.dataset.screenOf === owner) ?? null;
    let entry = this.canvases.get(owner);
    if (entry && entry.pane !== pane) {
      entry.canvas.destroy();
      this.canvases.delete(owner);
      entry = null;
    }
    if (!pane) return null;
    if (!entry) {
      const settings = this.context.settings;
      const canvas = new InkCanvas(pane, {
        document: this.document, timers: this.timers, motion: this.context.motion, reducedMotion: this.reducedMotion,
        inkSeconds: Number(settings?.value?.('pointer.ink-seconds')) || 4, maxStrokes: Number(settings?.value?.('pointer.ink-max-strokes')) || 24,
      });
      canvas.drawing(this.mode === 'draw');
      entry = { pane, canvas };
      this.canvases.set(owner, entry);
    }
    return entry.canvas;
  }

  /** Where a pointer is on the picture in a video (object-fit: contain), as grid units, or null when off it. */
  static spot(video, clientX, clientY) {
    const rect = video?.getBoundingClientRect?.();
    if (!rect?.width || !rect?.height) return null;
    const width = video.videoWidth || rect.width;
    const height = video.videoHeight || rect.height;
    const scale = Math.min(rect.width / width, rect.height / height);
    const [shownWidth, shownHeight] = [width * scale, height * scale];
    const x = (clientX - rect.left - (rect.width - shownWidth) / 2) / shownWidth;
    const y = (clientY - rect.top - (rect.height - shownHeight) / 2) / shownHeight;
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
    return [CallInk.quantize(x), CallInk.quantize(y)];
  }

  locate(event) {
    const pane = event.target?.closest?.('[data-screen-of]') ?? null;
    if (!pane) return null;
    const point = CallPointer.spot(pane.querySelector('video'), event.clientX, event.clientY);
    return point ? { o: pane.dataset.screenOf, point } : null;
  }

  // ---- sending ----

  moved(event) {
    if (this.mode === 'point') {
      const at = this.locate(event);
      if (at) this.spot = { o: at.o, x: at.point[0], y: at.point[1] };
      else if (this.spot && !this.spot.h) this.spot = { o: this.spot.o, h: 1 };
      else return;
      this.fastPace.poke();
      this.tvPace.poke();
      return;
    }
    if (this.mode === 'draw' && this.pen && !this.pen.ended) {
      const at = this.locate(event);
      if (at && at.o === this.pen.o) this.addPoint(at.point);
    }
  }

  pressed(event) {
    if (this.mode !== 'draw' || this.pen || (event.button ?? 0) !== 0) return;
    const at = this.locate(event);
    const canvas = at && this.canvasFor(at.o);
    if (!canvas) return;
    event.preventDefault?.();
    event.target?.setPointerCapture?.(event.pointerId);
    this.strokes += 1;
    const self = this.selfIdentity();
    this.pen = { o: at.o, s: this.strokes, key: `${self}:${this.strokes}`, last: null, fast: [], tv: [], ended: false, fastDone: false, tvDone: false, canvas };
    this.outgoing.push(this.pen);
    canvas.stroke(this.pen.key, { tone: CallInk.toneOf(self), label: this.nameOf(self) });
    this.mine.push(this.pen.s);
    this.addPoint(at.point);
  }

  addPoint(point) {
    const pen = this.pen;
    if (pen.last && Math.hypot(point[0] - pen.last[0], point[1] - pen.last[1]) < CallPointer.STEP) return;
    pen.last = point;
    pen.fast.push(point);
    pen.tv.push(point);
    pen.canvas.add(pen.key, [point]);
    this.fastPace.poke();
    this.tvPace.poke();
  }

  lifted(event) {
    if (!this.pen) return;
    const at = this.locate(event);
    if (at && at.o === this.pen.o) this.addPoint(at.point);
    this.pen.ended = true;
    this.pen.canvas.end(this.pen.key);
    this.pen = null; // the next press starts a new stroke while this one's last frames go out
    this.fastPace.poke();
    this.tvPace.poke();
  }

  key(event) {
    if (event.key === 'Escape' && this.mode === 'draw') {
      this.setMode(null);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && String(event.key).toLowerCase() === 'z' && this.mode === 'draw'
      && !CallPointer.editable(event.target)) {
      event.preventDefault?.();
      this.undo();
    }
  }

  // A text box keeps its own undo.
  static editable(target) {
    return Boolean(target?.isContentEditable) || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName);
  }

  // One frame on the call's own channel per tick: the oldest stroke's next points (as many as fit
  // in 64 bytes) or its end, else the pointer's newest spot. Answers whether more is waiting.
  sendFast() {
    const stroke = this.outgoing.find((each) => !each.fastDone);
    if (stroke) {
      const frame = this.nextFrame(stroke, 'fast', CallPointer.FAST_EPSILON, CallPointer.FAST_BYTES, {});
      if (frame) this.fast('ink', frame);
      return this.outgoing.some((each) => !each.fastDone && (each.fast.length || each.ended));
    }
    if (this.spot && this.spot !== this.sentSpot) {
      this.sentSpot = this.spot;
      this.fast('pointer', this.spot);
    }
    return false;
  }

  // The room TV's copy, four a second: the oldest stroke's new points since its last copy,
  // simplified, split across ticks when one copy would pass the relay's cap; else the pointer's
  // newest spot.
  sendTv() {
    const stroke = this.outgoing.find((each) => !each.tvDone);
    if (stroke) {
      const frame = this.nextFrame(stroke, 'tv', CallPointer.TV_EPSILON, CallPointer.TV_BYTES, { tv: 1 });
      if (frame) this.copy('ink', frame);
      return this.outgoing.some((each) => !each.tvDone && (each.tv.length || each.ended));
    }
    if (this.spot && this.spot !== this.tvSpot) {
      this.tvSpot = this.spot;
      this.copy('pointer', { ...this.spot, tv: 1 });
    }
    return false;
  }

  // A stroke's next frame on one route ('fast' or 'tv'): its waiting points simplified, as many as fit,
  // marked e: 1 when they are its last and the pen has lifted. Null while the pen is still down and
  // nothing new is waiting. A stroke sent on both routes leaves the queue.
  nextFrame(stroke, route, epsilon, maxBytes, extra) {
    if (!stroke[route].length && !stroke.ended) return null;
    const points = CallInk.simplify(stroke[route], epsilon);
    const [frame] = CallInk.frames({ o: stroke.o, s: stroke.s, points, end: stroke.ended, ...extra }, maxBytes);
    stroke[route] = points.slice(CallInk.decode(frame.p ?? '').length);
    if (stroke[route].length) delete frame.e;
    if (frame.e) stroke[`${route}Done`] = true;
    this.outgoing = this.outgoing.filter((each) => !(each.fastDone && each.tvDone));
    return frame;
  }

  hidePointer() {
    if (!this.spot || this.spot.h) return;
    this.spot = { o: this.spot.o, h: 1 };
    this.fastPace.poke();
    this.tvPace.poke();
  }

  undo() {
    const self = this.selfIdentity();
    while (this.mine.length) {
      const s = this.mine.pop();
      const key = `${self}:${s}`;
      const entry = [...this.canvases.values()].find(({ canvas }) => canvas.has(key));
      if (!entry) continue;
      entry.canvas.undo(key);
      if (this.pen?.s === s) this.pen = null;
      this.outgoing = this.outgoing.filter((stroke) => stroke.s !== s);
      this.fast('ink', { undo: s });
      this.copy('ink', { undo: s, tv: 1 });
      return;
    }
  }

  clear() {
    this.canvases.forEach(({ canvas }, owner) => {
      canvas.clear();
      this.fast('ink', { o: owner, clear: true });
      this.copy('ink', { o: owner, clear: true, tv: 1 });
    });
  }

  fast(channel, payload) {
    this.context.relay?.fast?.(channel, payload)?.catch?.((error) => console.warn('Calls: a pointer frame was dropped', error));
  }

  copy(channel, payload) {
    this.context.relay?.send?.(channel, payload)?.catch?.((error) => console.warn('Calls: the room TV missed a pointer copy', error));
  }

  // ---- receiving ----

  person(identity) {
    return (this.context.people?.snapshot?.().people ?? []).find((each) => each.identity === identity) ?? null;
  }

  selfIdentity() {
    return this.context.self?.identity ?? 'self';
  }

  nameOf(identity) {
    return this.person(identity)?.name || this.words.someone || '';
  }

  isModerator(identity) {
    const person = this.person(identity);
    return Boolean(person?.supervisor) || (person?.roles ?? []).some((role) => MODERATOR_ROLES.has(role));
  }

  // A frame this page draws: someone else's, not the TV's copy, and not from a muted non-moderator.
  accepts(message) {
    const from = message?.from;
    const data = message?.data;
    if (!from || from === this.context.self?.identity || data === null || typeof data !== 'object' || data.tv) return false;
    return !this.muted || this.isModerator(from);
  }

  heardPointer(message) {
    if (!this.accepts(message)) return;
    const { o, x, y, h } = message.data;
    const canvas = this.canvasFor(o);
    if (!canvas) return;
    if (h) canvas.hide(message.from);
    else if (Number.isInteger(x) && Number.isInteger(y)) canvas.point(message.from, x, y, this.nameOf(message.from));
  }

  heardInk(message) {
    if (!this.accepts(message)) return;
    const { from, data } = message;
    if (data.clear) {
      if (this.isModerator(from)) this.canvasFor(data.o)?.clear();
      return;
    }
    if (Number.isInteger(data.undo)) {
      this.canvases.forEach(({ canvas }) => canvas.undo(`${from}:${data.undo}`));
      return;
    }
    const canvas = this.canvasFor(data.o);
    if (!canvas || !Number.isInteger(data.s)) return;
    const key = `${from}:${data.s}`;
    if (!canvas.has(key)) canvas.stroke(key, { tone: CallInk.toneOf(from), label: this.nameOf(from) });
    canvas.add(key, CallInk.decode(data.p ?? ''));
    if (data.e) canvas.end(key);
  }

  destroy() {
    Object.entries(this.handlers).forEach(([type, fn]) => this.document.removeEventListener(type, fn));
    this.stops.forEach((stop) => stop());
    this.fastPace.stop();
    this.tvPace.stop();
    this.canvases.forEach(({ canvas }) => canvas.destroy());
    this.canvases.clear();
    this.slot.replaceChildren();
  }
}
