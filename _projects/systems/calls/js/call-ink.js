// Vanishing ink and the pointer on a shared screen (UI-DIRECTION 5.11, the lane spec's item 7).
// CallInk holds the wire: points normalized to the picture and quantized to 12 bits (0 to 4095),
// packed three bytes a point in base64url, simplified with Ramer-Douglas-Peucker, and cut into
// frames that fit a size (64 bytes on the call's own channel, the relay's 512 for the TV's copy).
// InkCanvas draws on one pane: an ocs__ink layer over the picture, one SVG polyline per stroke (its
// points an attribute, never markup) in the drawer's tone with their name (a laptop) or role (a TV)
// at the pen tip, gone calls.pointer.ink-seconds after the pen lifts through the grammar's exit (at
// once under reduced motion), at most calls.pointer.ink-max-strokes, oldest first; and pointer dots
// that jump to each spot and rest after 1.5 s. Nothing is saved anywhere.
const SVG = 'http://www.w3.org/2000/svg';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** The ink's wire: CallInk.quantize, encode, decode, simplify, frames, toneOf. */
export class CallInk {
  static GRID = 4095;
  static TONES = Object.freeze(['accent', 'go', 'warn', 'text']);

  /** A share of the picture (0 to 1) as a 12-bit whole number. */
  static quantize(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.round(Math.min(1, Math.max(0, number)) * CallInk.GRID);
  }

  /** [[x, y], ...] (12-bit each) as base64url, four characters a point. */
  static encode(points) {
    let text = '';
    points.forEach(([x, y]) => {
      const bits = ((x & 0xfff) << 12) | (y & 0xfff);
      for (let shift = 18; shift >= 0; shift -= 6) text += ALPHABET[(bits >> shift) & 63];
    });
    return text;
  }

  /** The points in an encoded string; anything unreadable is no points, and a partial point is dropped. */
  static decode(text) {
    if (typeof text !== 'string' || !/^[A-Za-z0-9_-]*$/.test(text)) return [];
    const points = [];
    for (let at = 0; at + 4 <= text.length; at += 4) {
      let bits = 0;
      for (let i = 0; i < 4; i += 1) bits = (bits << 6) | ALPHABET.indexOf(text[at + i]);
      points.push([(bits >> 12) & 0xfff, bits & 0xfff]);
    }
    return points;
  }

  /** Ramer-Douglas-Peucker: the fewest points within epsilon (grid units) of the line drawn. */
  static simplify(points, epsilon) {
    if (points.length < 3) return points.slice();
    const [first, last] = [points[0], points[points.length - 1]];
    let far = 0;
    let at = 0;
    for (let i = 1; i < points.length - 1; i += 1) {
      const distance = CallInk.distance(points[i], first, last);
      if (distance > far) {
        far = distance;
        at = i;
      }
    }
    if (far <= epsilon) return [first, last];
    return [...CallInk.simplify(points.slice(0, at + 1), epsilon).slice(0, -1), ...CallInk.simplify(points.slice(at), epsilon)];
  }

  // From a point to the line through a and b.
  static distance([x, y], [ax, ay], [bx, by]) {
    const dx = bx - ax;
    const dy = by - ay;
    const length = Math.hypot(dx, dy);
    if (!length) return Math.hypot(x - ax, y - ay);
    return Math.abs(dy * x - dx * y + bx * ay - by * ax) / length;
  }

  /**
   * A stroke's points as messages that each fit maxBytes of JSON: {o, s, p} with as many points as
   * fit, the last with e: 1 when the pen lifted; extra fields (tv: 1) go on every one.
   */
  static frames({ o, s, points, end = false, tv = null }, maxBytes) {
    const base = { o, s, ...(tv ? { tv } : {}) };
    const size = (frame) => new TextEncoder().encode(JSON.stringify(frame)).length;
    const room = Math.max(1, Math.floor((maxBytes - size({ ...base, p: '', ...(end ? { e: 1 } : {}) })) / 4));
    const frames = [];
    for (let at = 0; at < points.length; at += room) frames.push({ ...base, p: CallInk.encode(points.slice(at, at + room)) });
    if (!frames.length && end) frames.push({ ...base });
    if (end) frames[frames.length - 1].e = 1;
    return frames;
  }

  /** The tone a drawer's strokes take, the same on every screen. */
  static toneOf(identity) {
    let hash = 0;
    for (const character of String(identity)) hash = (hash * 31 + character.codePointAt(0)) >>> 0;
    return CallInk.TONES[hash % CallInk.TONES.length];
  }
}

/** The ink over one pane: new InkCanvas(pane, {document, timers, motion, inkSeconds, maxStrokes}). */
export class InkCanvas {
  static IDLE_MS = 1500;

  constructor(pane, {
    document = globalThis.document, timers = globalThis, motion = null, inkSeconds = 4, maxStrokes = 24, reducedMotion = InkCanvas.reducedMotion,
    video = pane.querySelector?.('video') ?? null, ResizeObserver = globalThis.ResizeObserver,
  }) {
    this.pane = pane;
    this.document = document;
    this.timers = timers;
    this.motion = motion;
    this.inkSeconds = inkSeconds;
    this.maxStrokes = maxStrokes;
    this.reducedMotion = reducedMotion;
    this.strokes = new Map(); // key -> {line, points, tip, timer}, oldest first
    this.dots = new Map(); // who -> {dot, timer}
    this.layer = pane.querySelector?.('.ocs__ink') ?? null;
    if (!this.layer) {
      this.layer = document.createElement('div');
      this.layer.className = 'ocs__ink';
      this.layer.setAttribute('aria-hidden', 'true');
      pane.appendChild(this.layer);
    }
    this.svg = document.createElementNS(SVG, 'svg');
    this.svg.setAttribute('viewBox', `0 0 ${CallInk.GRID} ${CallInk.GRID}`);
    this.svg.setAttribute('preserveAspectRatio', 'none');
    this.layer.appendChild(this.svg);
    // Measured once, then again only when the pane or the picture changes size: never per frame.
    this.video = video;
    this.refit = () => this.fit();
    ['loadedmetadata', 'resize'].forEach((type) => video?.addEventListener?.(type, this.refit));
    this.observer = typeof ResizeObserver === 'function' ? new ResizeObserver(this.refit) : null;
    this.observer?.observe(pane);
    this.fit();
  }

  static reducedMotion() {
    return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  }

  /**
   * Where the picture sits in its pane (object-fit: contain, above the label row), as the layer's
   * --ocs-ink-inset, so ink lands on the picture. The pane is the layer's containing block.
   */
  fit() {
    const video = this.video;
    const width = video?.videoWidth ?? 0;
    const height = video?.videoHeight ?? 0;
    const box = { width: video?.clientWidth ?? 0, height: video?.clientHeight ?? 0 };
    if (!width || !height || !box.width || !box.height) return;
    const scale = Math.min(box.width / width, box.height / height);
    const shown = { width: width * scale, height: height * scale };
    const top = (video.offsetTop ?? 0) + (box.height - shown.height) / 2;
    const left = (video.offsetLeft ?? 0) + (box.width - shown.width) / 2;
    const bottom = (this.pane.clientHeight ?? 0) - top - shown.height;
    const right = (this.pane.clientWidth ?? 0) - left - shown.width;
    const px = (value) => `${Math.max(0, Math.round(value * 100) / 100)}px`;
    this.layer.style.setProperty('--ocs-ink-inset', `${px(top)} ${px(right)} ${px(bottom)} ${px(left)}`);
  }

  /** Draw mode: the layer takes the pointer (the grammar's ocs__ink--draw). */
  drawing(on) {
    this.layer.classList.toggle('ocs__ink--draw', on);
  }

  /** Someone's pointer at (x, y) on the grid: their dot jumps there, and rests after 1.5 s still. */
  point(who, x, y, label) {
    let entry = this.dots.get(who);
    if (!entry) {
      entry = { dot: this.tip(label, CallInk.toneOf(who)), timer: null };
      this.layer.appendChild(entry.dot);
      this.dots.set(who, entry);
    }
    InkCanvas.place(entry.dot, x, y);
    entry.dot.removeAttribute('data-idle');
    if (entry.timer) this.timers.clearTimeout(entry.timer);
    entry.timer = this.timers.setTimeout(() => entry.dot.setAttribute('data-idle', ''), InkCanvas.IDLE_MS);
  }

  /** Takes someone's dot away (their pointer left the picture). */
  hide(who) {
    const entry = this.dots.get(who);
    if (!entry) return;
    if (entry.timer) this.timers.clearTimeout(entry.timer);
    entry.dot.remove();
    this.dots.delete(who);
  }

  /** A new stroke: one polyline in the drawer's tone, their name (or role) at its tip. */
  stroke(key, { tone, label }) {
    if (this.strokes.has(key)) return;
    const shade = CallInk.TONES.includes(tone) ? tone : CallInk.TONES[0];
    const line = this.document.createElementNS(SVG, 'polyline');
    line.setAttribute('class', 'ocs__ink-stroke');
    line.setAttribute('data-tone', shade);
    line.setAttribute('points', '');
    this.svg.appendChild(line);
    // One name per person: their earlier strokes give theirs up (the lines stay until they fade).
    const who = InkCanvas.whoOf(key);
    this.strokes.forEach((entry, other) => { if (InkCanvas.whoOf(other) === who) entry.tip.remove(); });
    const tip = this.tip(label, shade);
    this.layer.appendChild(tip);
    this.strokes.set(key, { line, points: [], tip, timer: null, tipTimer: null });
    while (this.strokes.size > this.maxStrokes) this.drop(this.strokes.keys().next().value, { instant: true });
  }

  /** More points on a stroke (grid units); the tip follows the pen. */
  add(key, points) {
    const entry = this.strokes.get(key);
    if (!entry || !points.length) return;
    entry.points.push(...points);
    entry.line.setAttribute('points', entry.points.map(([x, y]) => `${x},${y}`).join(' '));
    const [x, y] = entry.points[entry.points.length - 1];
    InkCanvas.place(entry.tip, x, y);
  }

  /** The pen lifted: the name rests, and the stroke leaves ink-seconds later. */
  end(key) {
    const entry = this.strokes.get(key);
    if (!entry || entry.timer) return;
    entry.tipTimer = this.timers.setTimeout(() => entry.tip.setAttribute('data-idle', ''), InkCanvas.IDLE_MS);
    entry.timer = this.timers.setTimeout(() => this.drop(key), this.inkSeconds * 1000);
  }

  undo(key) {
    this.drop(key, { instant: true });
  }

  clear() {
    [...this.strokes.keys()].forEach((key) => this.drop(key, { instant: true }));
  }

  keys() {
    return [...this.strokes.keys()];
  }

  has(key) {
    return this.strokes.has(key);
  }

  drop(key, { instant = false } = {}) {
    const entry = this.strokes.get(key);
    if (!entry) return;
    this.strokes.delete(key);
    [entry.timer, entry.tipTimer].forEach((timer) => timer && this.timers.clearTimeout(timer));
    entry.tip.remove();
    if (instant || this.reducedMotion() || !this.motion?.Motion?.leave) {
      entry.line.remove();
      return;
    }
    // The grammar's exit (data-leaving, then removed when it ends, or after the kit's longest wait).
    this.motion.Motion.leave(entry.line).catch(() => entry.line.remove());
  }

  destroy() {
    this.clear();
    [...this.dots.keys()].forEach((who) => this.hide(who));
    this.observer?.disconnect();
    ['loadedmetadata', 'resize'].forEach((type) => this.video?.removeEventListener?.(type, this.refit));
    this.layer.remove();
  }

  /** Whose a stroke is: its key is `who:number`. */
  static whoOf(key) {
    const text = String(key);
    const colon = text.lastIndexOf(':');
    return colon < 0 ? text : text.slice(0, colon);
  }

  // A dot with a name (or a role): in the person's tone, the same as their strokes.
  tip(label, tone) {
    const dot = this.document.createElement('i');
    dot.className = 'ocs__ink-dot';
    dot.setAttribute('data-tone', tone);
    const name = this.document.createElement('b');
    name.textContent = String(label ?? '');
    dot.appendChild(name);
    return dot;
  }

  static place(dot, x, y) {
    dot.style.setProperty('--ocs-ink-x', String(x / CallInk.GRID));
    dot.style.setProperty('--ocs-ink-y', String(y / CallInk.GRID));
  }
}
