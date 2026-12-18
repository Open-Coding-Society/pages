// Shared code on the room TV (data/display_modules/code.yml, stage layer), read from the back of the
// room: about twelve lines at row size centred on the sharer's line (Spring cuts the feed's window
// the same way DisplayCode.window does for the relay's copy), long lines wrapping under themselves
// (the grammar's ocs__listing), the sharer's line on the now edge, and "and N more lines" at meta
// size. A TV is only so tall: lines that would run off it give way, farthest from the sharer's line
// first, and the count says so. The sharer shows as a role. Code is text: every line goes in with
// textContent and nothing runs it. The stage layer is shared, so its nodes go in only while code is
// shared. Code shared by a GitHub link keeps its file's real line numbers (the text's first line is first) and
// shows its source chip under the title: the repo without its owner, the path, the lines and a short sha.
import { CallCode } from './call-code.js';
import { CallCodeLink } from './call-code-link.js';
import { CallModel } from './call-model.js';

const ROLES = new Set(['teacher', 'mentor', 'student']);

/** DisplayCode.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayCode {
  static LINES = 12;
  static LINE_CHARACTERS = 160;

  /**
   * The TV's window on the code: {first, line, total, lines}, as Spring's CallCodeSnapshots.forTv. start is the
   * number of the text's first line (a linked file's window starts where the file's lines do), so line and the
   * numbers it gives back are the file's own.
   */
  static window(text, line, start = 1) {
    const all = String(text).split('\n');
    const offset = Math.max(1, Number(start) || 1) - 1;
    const now = Math.min(Math.max(1, (Number(line) || 1) - offset), all.length);
    const first = Math.max(1, Math.min(now - DisplayCode.LINES / 2, all.length - DisplayCode.LINES + 1));
    const last = Math.min(all.length, first + DisplayCode.LINES - 1);
    const lines = all.slice(first - 1, last).map((each) => each.slice(0, DisplayCode.LINE_CHARACTERS));
    return { first: first + offset, line: now + offset, total: all.length + offset, lines };
  }

  /** The feed's code section, or null. */
  static codeOf(feed) {
    const code = feed?.sections?.code;
    return code && Array.isArray(code.lines) ? code : null;
  }

  constructor(layer, context) {
    this.layer = layer;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    this.relayed = null; // the relay's copy, newer than the last feed
    this.header = this.el('div', 'ocs__card-header');
    this.title = this.el('h3', 'ocs__section-title');
    this.by = this.el('b', 'ocs__status-pill');
    this.header.append(this.title, this.by);
    this.chip = this.el('p', 'ocs__readout');
    this.list = this.el('ol', 'ocs__listing ocs__screen-fill');
    this.more = this.el('p', 'ocs__listing-more');
    this.code = null; // what is shown
    this.fitted = null; // the listing's height when its lines were last fitted to it
    // The listing is laid out only once the stage layer shows, and the TV may change size: fit then.
    const Observer = context.ResizeObserver ?? globalThis.ResizeObserver;
    this.watch = typeof Observer === 'function' ? new Observer(() => this.refit()) : null;
    this.watch?.observe(this.list);
    this.stopRelay = context.relay?.on?.('code', (message) => this.heard(message?.data)) ?? null;
  }

  static mount(layer, context) {
    return new DisplayCode(layer, context);
  }

  wants(feed) {
    return Boolean(this.relayed ?? DisplayCode.codeOf(feed));
  }

  /** While code is shown, its newer copies come over the relay before the next feed (CallDisplayHost's relay.wanted). */
  wantsRelay(feed) {
    return Boolean(DisplayCode.codeOf(feed));
  }

  update(feed) {
    const code = DisplayCode.codeOf(feed);
    // A feed is the truth once it catches up with (or drops) what the relay said.
    if (!code || !this.relayed || Date.parse(code.sentAt ?? '') >= Date.parse(this.relayed.sentAt ?? '')) this.relayed = null;
    this.draw(this.relayed ?? code);
  }

  heard(data) {
    if (!data) return;
    if (data.stopped) {
      this.relayed = null;
      this.draw(null);
      return;
    }
    if (typeof data.text !== 'string') return;
    this.relayed = {
      ...DisplayCode.window(data.text, data.line, data.first), language: data.language, title: data.title, role: data.role, sentAt: data.sentAt, source: data.source ?? null,
    };
    this.draw(this.relayed);
  }

  draw(code) {
    this.code = code;
    if (!code) {
      [this.header, this.chip, this.list, this.more].forEach((node) => node.remove());
      this.fitted = null;
      return;
    }
    this.title.textContent = typeof code.title === 'string' && code.title ? code.title : this.words.title ?? '';
    this.by.textContent = CallModel.format(this.words.shared_by ?? '', { role: this.words.roles?.[ROLES.has(code.role) ? code.role : 'student'] ?? '' });
    this.list.setAttribute('aria-label', this.title.textContent);
    if (this.header.parentNode !== this.layer) this.layer.append(this.header, this.list);
    this.drawChip(code.source);
    this.fit();
  }

  // Code by link's chip, as text, under the title; nothing for pasted code.
  drawChip(source) {
    const words = source && typeof source === 'object' && this.words.chip !== undefined ? CallCodeLink.chip(source, this.words) : '';
    if (!words) {
      this.chip.remove();
      return;
    }
    const item = this.el('code', 'ocs__readout-item');
    item.textContent = words;
    this.chip.replaceChildren(item);
    if (this.chip.parentNode !== this.layer) this.layer.insertBefore(this.chip, this.list);
  }

  // The whole window, then, while it runs off the listing, the line farthest from the sharer's gives
  // way (the end first on a tie). Measured once per draw or resize, never while anything moves.
  fit() {
    const code = this.code;
    const first = Math.max(1, Number(code.first) || 1);
    const total = Number(code.total) || 0;
    const items = this.lines(code, first);
    let from = 0;
    let to = items.length;
    const centre = Math.max(0, items.findIndex((item) => item.hasAttribute('aria-current')));
    this.show(first, items, from, to, total);
    while (to - from > 1 && this.overflows()) {
      if (to - 1 - centre >= centre - from) {
        to -= 1;
        items[to].remove();
      } else {
        items[from].remove();
        from += 1;
      }
      this.show(first, null, from, to, total);
    }
    this.fitted = this.list.clientHeight;
  }

  refit() {
    if (this.code && this.list.clientHeight !== this.fitted) this.fit();
  }

  // A listing with no height isn't laid out yet (its layer is hidden), so it has nothing to fit.
  overflows() {
    return this.list.clientHeight > 0 && this.list.scrollHeight > this.list.clientHeight + 1;
  }

  lines(code, first) {
    const now = Number(code.line) || null;
    return code.lines.map((text, index) => {
      const item = this.el('li', first + index === now ? 'ocs__listing-line--now' : '');
      if (first + index === now) item.setAttribute('aria-current', 'true');
      CallCode.indent(item, text);
      const line = this.el('code', '');
      line.textContent = String(text);
      item.appendChild(line);
      return item;
    });
  }

  // Lines from..to of the window (all of them when items are given), numbered from the first shown,
  // and the count of every line not shown.
  show(first, items, from, to, total) {
    if (items) this.list.replaceChildren(...items);
    this.list.setAttribute('start', String(first + from));
    const hidden = Math.max(0, total - (to - from));
    this.more.textContent = hidden === 1 ? this.words.one_more ?? '' : CallModel.format(this.words.more ?? '', { count: hidden });
    if (!hidden) this.more.remove();
    else if (this.more.parentNode !== this.layer) this.layer.appendChild(this.more);
  }

  destroy() {
    this.stopRelay?.();
    this.watch?.disconnect();
    this.draw(null);
  }

  el(tag, className) {
    const element = this.document.createElement(tag);
    if (className) element.className = className;
    return element;
  }
}
