// Pointers and ink on the room TV (data/display_modules/pointer.yml, the stage layer, Galène only, where
// the TV shows people's screens): the relay's TV copies (channels pointer and ink, marked tv) drawn
// inside the pane of the screen they point at, or the only pane shown. It never asks for the stage
// and adds nothing to it but the ink layer in a pane, so the layers show exactly as before. Labels are the role Spring put
// in the copy ("Mentor"), never a name. A dot jumps to each spot, with no trail, and rests after
// 1.5 s; a stroke leaves calls.pointer.ink-seconds after its pen lifts; a Clear counts only from a
// teacher (Spring refuses anyone else's on the relay too); undo takes a stroke back.
import { CallInk, InkCanvas } from './call-ink.js';

const ROLES = new Set(['teacher', 'mentor', 'student']);

/** DisplayPointer.mount(layer, context) -> {wants(), update(), destroy()}. */
export class DisplayPointer {
  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    this.timers = context.timers ?? globalThis;
    this.canvases = new Map(); // screen owner -> {pane, canvas}
    this.stops = [
      context.relay?.on?.('pointer', (message) => this.heardPointer(message)),
      context.relay?.on?.('ink', (message) => this.heardInk(message)),
    ].filter(Boolean);
  }

  static mount(layer, context) {
    return new DisplayPointer(layer, context);
  }

  // The shown screens decide whether the stage shows; this module only draws on them.
  wants() {
    return false;
  }

  update() {}

  roleOf(data) {
    return this.words.roles?.[ROLES.has(data?.role) ? data.role : 'student'] ?? '';
  }

  // The pane for a screen owner on this TV: the one tagged with it, else the only pane shown.
  paneFor(owner) {
    const panes = Array.from(this.layer.querySelectorAll('.ocs__pane'));
    return panes.find((pane) => pane.dataset.screenOf === owner) ?? (panes.length === 1 ? panes[0] : null);
  }

  canvasFor(owner) {
    const pane = this.paneFor(owner);
    let entry = this.canvases.get(owner);
    if (entry && entry.pane !== pane) {
      entry.canvas.destroy();
      this.canvases.delete(owner);
      entry = null;
    }
    if (!pane) return null;
    if (!entry) {
      const settings = this.context.settings;
      entry = {
        pane,
        canvas: new InkCanvas(pane, {
          document: this.document, timers: this.timers, motion: this.context.motion, reducedMotion: this.context.reducedMotion ?? InkCanvas.reducedMotion,
          inkSeconds: Number(settings?.value?.('pointer.ink-seconds')) || 4, maxStrokes: Number(settings?.value?.('pointer.ink-max-strokes')) || 24,
        }),
      };
      this.canvases.set(owner, entry);
    }
    return entry.canvas;
  }

  static copy(message) {
    const data = message?.data;
    return message?.from && data && typeof data === 'object' && data.tv ? data : null;
  }

  heardPointer(message) {
    const data = DisplayPointer.copy(message);
    const canvas = data && this.canvasFor(data.o);
    if (!canvas) return;
    if (data.h) canvas.hide(message.from);
    else if (Number.isInteger(data.x) && Number.isInteger(data.y)) canvas.point(message.from, data.x, data.y, this.roleOf(data));
  }

  heardInk(message) {
    const data = DisplayPointer.copy(message);
    if (!data) return;
    const { from } = message;
    if (data.clear) {
      if (data.role === 'teacher') this.canvasFor(data.o)?.clear();
      return;
    }
    if (Number.isInteger(data.undo)) {
      this.canvases.forEach(({ canvas }) => canvas.undo(`${from}:${data.undo}`));
      return;
    }
    const canvas = this.canvasFor(data.o);
    if (!canvas || !Number.isInteger(data.s)) return;
    const key = `${from}:${data.s}`;
    if (!canvas.has(key)) canvas.stroke(key, { tone: CallInk.toneOf(from), label: this.roleOf(data) });
    canvas.add(key, CallInk.decode(data.p ?? ''));
    if (data.e) canvas.end(key);
  }

  destroy() {
    this.stops.forEach((stop) => stop());
    this.canvases.forEach(({ canvas }) => canvas.destroy());
    this.canvases.clear();
  }
}
