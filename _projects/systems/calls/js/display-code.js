// Shared code on the room TV (data/display_modules/code.yml, stage layer), read from the back of the
// room: about twelve lines at row size centred on the sharer's line (Spring cuts the feed's window
// the same way DisplayCode.window does for the relay's copy), long lines wrapping under themselves
// (the grammar's ocs__listing), the sharer's line on the now edge, and "and N more lines" at meta
// size. The sharer shows as a role. Code is text: every line goes in with textContent and nothing
// runs it. The stage layer is shared, so its nodes go in only while code is shared.
import { CallCode } from './call-code.js';
import { CallModel } from './call-model.js';

const ROLES = new Set(['teacher', 'mentor', 'student']);

/** DisplayCode.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayCode {
  static LINES = 12;
  static LINE_CHARACTERS = 160;

  /** The TV's window on the code: {first, line, total, lines}, as Spring's CallCodeSnapshots.forTv. */
  static window(text, line) {
    const all = String(text).split('\n');
    const now = Math.min(Math.max(1, Number(line) || 1), all.length);
    const first = Math.max(1, Math.min(now - DisplayCode.LINES / 2, all.length - DisplayCode.LINES + 1));
    const last = Math.min(all.length, first + DisplayCode.LINES - 1);
    const lines = all.slice(first - 1, last).map((each) => each.slice(0, DisplayCode.LINE_CHARACTERS));
    return { first, line: now, total: all.length, lines };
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
    this.list = this.el('ol', 'ocs__listing ocs__screen-fill');
    this.more = this.el('p', 'ocs__listing-more');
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
    this.relayed = { ...DisplayCode.window(data.text, data.line), language: data.language, title: data.title, role: data.role, sentAt: data.sentAt };
    this.draw(this.relayed);
  }

  draw(code) {
    if (!code) {
      [this.header, this.list, this.more].forEach((node) => node.remove());
      return;
    }
    this.title.textContent = typeof code.title === 'string' && code.title ? code.title : this.words.title ?? '';
    this.by.textContent = CallModel.format(this.words.shared_by ?? '', { role: this.words.roles?.[ROLES.has(code.role) ? code.role : 'student'] ?? '' });
    const first = Math.max(1, Number(code.first) || 1);
    const now = Number(code.line) || null;
    this.list.setAttribute('start', String(first));
    this.list.setAttribute('aria-label', this.title.textContent);
    this.list.replaceChildren(...code.lines.map((text, index) => {
      const item = this.el('li', first + index === now ? 'ocs__listing-line--now' : '');
      if (first + index === now) item.setAttribute('aria-current', 'true');
      CallCode.indent(item, text);
      const line = this.el('code', '');
      line.textContent = String(text);
      item.appendChild(line);
      return item;
    }));
    const hidden = Math.max(0, (Number(code.total) || 0) - code.lines.length);
    this.more.textContent = hidden === 1 ? this.words.one_more ?? '' : CallModel.format(this.words.more ?? '', { count: hidden });
    if (this.header.parentNode !== this.layer) this.layer.append(this.header, this.list);
    if (hidden) this.layer.appendChild(this.more);
    else this.more.remove();
  }

  destroy() {
    this.stopRelay?.();
    this.draw(null);
  }

  el(tag, className) {
    const element = this.document.createElement(tag);
    if (className) element.className = className;
    return element;
  }
}
