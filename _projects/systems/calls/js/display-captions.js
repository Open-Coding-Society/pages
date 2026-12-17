// Captions on the room TV (data/display_modules/captions.yml, overlay layer, Galène only): while a
// moderator shows them on the TV (the feed's captions section), the lines that moderator's page
// forwards on relay channel captions show along the foot of the screen at caption size, the last
// two, as text. The box is the band's place: it stays while captions are on the TV, so the grammar
// keeps every other layer clear of it the whole time, and goes when they leave. The words clear after
// DisplayCaptions.QUIET_MS without a new line, so nothing said long ago hangs on the wall. Nothing
// moves: a new line only changes the words in place, and a pause never moves the board.
const LINES = 2;

/** DisplayCaptions.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayCaptions {
  static QUIET_MS = 8000;

  constructor(layer, context) {
    this.layer = layer;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    this.timers = context.timers ?? globalThis;
    this.on = false;
    this.quiet = null;
    this.box = this.document.createElement('div');
    this.box.className = 'ocs__captions';
    this.box.setAttribute('aria-label', this.words.label ?? '');
    this.lines = [];
    this.stopRelay = context.relay?.on?.('captions', (message) => this.heard(message?.data)) ?? null;
  }

  static mount(layer, context) {
    return new DisplayCaptions(layer, context);
  }

  wants(feed) {
    return Boolean(feed?.sections?.captions?.on);
  }

  /** The lines come only over the relay, so the TV listens while captions are on it (CallDisplayHost's relay.wanted). */
  wantsRelay(feed) {
    return this.wants(feed);
  }

  update(feed) {
    this.on = this.wants(feed);
    if (!this.on) this.clear();
    else if (this.box.parentNode !== this.layer) this.layer.appendChild(this.box);
  }

  heard(data) {
    if (!this.on || typeof data?.text !== 'string' || !data.text.trim()) return;
    if (this.lines.length === LINES) this.lines.shift();
    const line = this.document.createElement('p');
    line.textContent = data.text;
    this.lines.push(line);
    this.box.replaceChildren(...this.lines);
    if (this.box.parentNode !== this.layer) this.layer.appendChild(this.box);
    if (this.quiet) this.timers.clearTimeout(this.quiet);
    this.quiet = this.timers.setTimeout(() => this.hush(), DisplayCaptions.QUIET_MS);
  }

  // The words go; the band stays.
  hush() {
    if (this.quiet) this.timers.clearTimeout(this.quiet);
    this.quiet = null;
    this.lines = [];
    this.box.replaceChildren();
  }

  clear() {
    this.hush();
    this.box.remove();
  }

  destroy() {
    this.stopRelay?.();
    this.clear();
  }
}
