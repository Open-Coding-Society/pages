// Pair mode on the room TV (data/display_modules/pair.yml): one overlay line, "Driver · 4:12 left", counted from the
// feed's turnEndsAt against the server's clock (the feed's serverTime), by role and never by name. The last ten
// seconds flap (the motion kit's Flap, which keeps them still under reduced motion) and take the countdown's warn
// tone; a paused turn shows what is left without counting.
const WARN_MS = 10000;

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
    const text = over ? this.words.over ?? '' : (pair.paused ? this.words.paused ?? '' : this.words.driving ?? '').replace('{time}', DisplayPair.clock(left));
    if (warn && this.flap) this.flap.set(this.line, text, { label: text });
    else this.line.textContent = text;
    if (pair.paused || over) return;
    const toNextSecond = ((left % 1000) + 1000) % 1000 || 1000;
    this.tick = this.timers.setTimeout(() => { this.tick = null; this.draw(); }, toNextSecond);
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
