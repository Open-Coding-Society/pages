// What the stage tests share: a clock the test moves, the real motion kit with a Motion that
// records its view transitions, and each stage module's own words from its registry file.
import * as kit from '../../../../assets/js/motion/index.js';
import { readRegistry } from './helpers.mjs';

export const settle = () => new Promise((resolve) => { setImmediate(resolve); });

/** setTimeout and setInterval on a clock that moves only when the test calls advance(). */
export class ManualTimers {
  constructor(start = 0) {
    this.time = typeof start === 'string' ? Date.parse(start) : start;
    this.queue = [];
    this.ids = 0;
  }

  now() { return this.time; }

  setTimeout(fn, ms = 0) {
    this.ids += 1;
    this.queue.push({ id: this.ids, due: this.time + Math.max(0, Number(ms) || 0), fn });
    return this.ids;
  }

  clearTimeout(id) { this.queue = this.queue.filter((timer) => timer.id !== id); }

  setInterval(fn, ms) {
    this.ids += 1;
    const id = this.ids;
    const every = Math.max(1, Number(ms) || 1);
    const arm = (due) => this.queue.push({ id, due, fn: () => { arm(due + every); fn(); } });
    arm(this.time + every);
    return id;
  }

  clearInterval(id) { this.clearTimeout(id); }

  /** How many timers are waiting: a module that let go of everything leaves none. */
  get waiting() { return this.queue.length; }

  async advance(ms) {
    const end = this.time + ms;
    for (;;) {
      await settle();
      const next = this.queue.filter((timer) => timer.due <= end).sort((a, b) => a.due - b.due || a.id - b.id)[0];
      if (!next) break;
      this.queue = this.queue.filter((timer) => timer !== next);
      this.time = next.due;
      next.fn();
    }
    this.time = end;
    await settle();
  }

  /** Moves the clock to a moment (an ISO time). */
  advanceTo(iso) {
    return this.advance(Math.max(0, Date.parse(iso) - this.time));
  }
}

/**
 * The motion kit a page passes in, with Motion's view transitions recorded (transitions holds each
 * call's types) and its reduced-motion answer up to the test.
 */
export function motionKit({ reduced = false } = {}) {
  const transitions = [];
  const Motion = {
    get reduced() { return reduced; },
    tier: 'full',
    transition(update, { types = [] } = {}) {
      transitions.push([...types]);
      return Promise.resolve(update()).then(() => undefined);
    },
    flip: (container, mutate, options) => kit.Motion.flip(container, mutate, options),
    leave: (element) => { element.remove(); return Promise.resolve(); },
    easing: (name) => kit.Motion.easing(name),
  };
  return { ...kit, Motion, transitions };
}

/** A registry entry of this system (data/<kind>/<id>.yml) as the page hands it to a module. */
export function entryOf(kind, id) {
  const item = readRegistry()[kind].find((each) => each.id === id);
  if (!item) throw new Error(`no ${kind}/${id}.yml in the calls system`);
  return { ...item.entry, id, system: 'calls' };
}

/** Every element under root, as a flat list (the fake DOM reads no `*` selector). */
export function all(root) {
  return root.children.flatMap((child) => [child, ...all(child)]);
}

/** The text a person sees under root (text nodes joined), so a test can check what is never shown. */
export function textOf(root) {
  return root.textContent;
}
