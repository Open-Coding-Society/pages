// Pair mode on the room TV (data/display_modules/pair.yml): one overlay line, "Driver · 4:12 left", counted from the
// feed's turnEndsAt against the server's clock (the feed's serverTime), by role and never by name. In the last ten
// seconds the seconds flap (the motion kit's Flap, which keeps them still under reduced motion) and the line takes
// the countdown's warn tone; a paused turn shows what is left without counting.
const WARN_MS = 10000;
const TIME = '{time}';

/** DisplayPair.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayPair {
  static pairOf(feed) {
    const pair = feed?.sections?.pair;
    if (!pair) return null;
    return pair.paused === true || !Number.isNaN(Date.parse(pair.turnEndsAt ?? '')) ? pair : null;
  }

  /** m:ss, never negative. */
  static clock(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  static mount(layer, context) {
    return new DisplayPair(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    this.timers = context.timers ?? globalThis;
    this.now = () => context.clock?.now?.() ?? Date.now();
    this.flap = context.motion?.Flap ?? null;
    this.line = this.document.createElement('p');
    this.line.setAttribute('data-call', 'pair-line');
    this.line.setAttribute('role', 'timer');
    this.seconds = null;
    this.pair = null;
    this.offset = 0;
    this.tick = null;
  }

  wants(feed) {
    return Boolean(DisplayPair.pairOf(feed));
  }

  update(feed) {
    const pair = DisplayPair.pairOf(feed);
    if (!pair) {
      this.stop();
      this.line.remove();
      this.pair = null;
      return;
    }
    const serverTime = Date.parse(feed?.serverTime ?? '');
    this.offset = Number.isNaN(serverTime) ? 0 : serverTime - this.now();
    this.pair = pair;
    if (this.line.parentNode !== this.layer) this.layer.appendChild(this.line);
    this.draw();
  }

  draw() {
    this.stop();
    const pair = this.pair;
    if (!pair) return;
    const left = pair.paused ? Math.max(0, Number(pair.remainingMs) || 0) : Date.parse(pair.turnEndsAt) - (this.now() + this.offset);
    const over = !pair.paused && left <= 0;
    const warn = !pair.paused && !over && left <= WARN_MS;
    this.line.className = `ocs__countdown${warn ? ' ocs__countdown--warn' : ''}${over ? ' ocs__countdown--over' : ''}`;
    const template = over ? this.words.over ?? '' : (pair.paused ? this.words.paused ?? '' : this.words.driving ?? '');
    const clock = DisplayPair.clock(left);
    if (warn && this.flap) this.flapSeconds(template, clock);
    else this.write(template.replace(TIME, clock));
    if (pair.paused || over) return;
    const toNextSecond = ((left % 1000) + 1000) % 1000 || 1000;
    this.tick = this.timers.setTimeout(() => { this.tick = null; this.draw(); }, toNextSecond);
  }

  write(text) {
    this.seconds = null;
    this.line.removeAttribute('aria-label');
    this.line.textContent = text;
  }

  // Only the seconds turn over: the grammar staggers a changed cell by its place among all the cells, so a flap of
  // the whole line held the seconds back, blank, for a third of a second every second. The line keeps the whole
  // sentence as its name and hides its parts, so a screen reader reads it once. The seconds are an i, which the
  // theme presets leave alone; the words around them are the line's own text colour either way.
  flapSeconds(template, clock) {
    const at = template.indexOf(TIME);
    const before = at < 0 ? template : template.slice(0, at);
    const after = at < 0 ? '' : template.slice(at + TIME.length);
    if (!this.seconds) {
      this.line.textContent = '';
      this.head = this.part('span');
      this.seconds = this.part('i');
      this.tail = this.part('span');
    }
    const text = `${before}${clock}${after}`;
    this.line.setAttribute('aria-label', text);
    this.head.textContent = `${before}${clock.slice(0, -2)}`;
    this.tail.textContent = after;
    this.flap.set(this.seconds, clock.slice(-2), { label: text });
  }

  part(tag) {
    const part = this.document.createElement(tag);
    part.setAttribute('aria-hidden', 'true');
    this.line.appendChild(part);
    return part;
  }

  stop() {
    if (this.tick) this.timers.clearTimeout(this.tick);
    this.tick = null;
  }

  destroy() {
    this.stop();
    this.line.remove();
  }
}
