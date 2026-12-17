// Captions on the call page (data/call_panels/captions-lines.yml, overlay slot, Galène only). While a
// moderator has them on (the envelope's captions key), everyone sees a banner that stays: "Captions
// are on." It says nothing about saving, because Galène keeps caption lines in the group's chat
// history (docs/in-call-tools.md). The last two lines show in ocs__captions as text, the newest last;
// lines Galène replays from that history are left out. The page of the moderator who ticked "Show
// captions on the TV" (tvSender) forwards each line to the TV on relay channel captions, at most four
// a second, lines waiting going together. CallCaptionsNotice tells the lobby before Join.
import { CallDom } from './call-dom.js';

const LINES = 2;
const MAX_LINE = 300; // Spring's CallCaptionsService.MAX_TV_LINE

/** The captions banner and lines: CallCaptions.mount(slot, context) -> {update(state), destroy()}. */
export class CallCaptions {
  static TV_GAP_MS = 250; // four a second, the captions channel's limit

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.timers = context.timers ?? globalThis;
    this.now = context.now ?? (() => Date.now());
    this.state = null; // the envelope's captions key
    this.banner = null;
    this.box = null;
    this.waiting = []; // lines for the TV not sent yet
    this.tvTimer = null;
    this.lastTv = -Infinity;
    this.stopHearing = context.captions?.on?.((line) => this.heard(line)) ?? null;
  }

  static mount(slot, context) {
    const panel = new CallCaptions(slot, context);
    if (context.state?.section) panel.update(context.state);
    return panel;
  }

  update(state) {
    const captions = typeof state?.section === 'function' ? state.section('captions') : state?.captions ?? null;
    this.state = captions?.on ? captions : null;
    if (!this.state) {
      this.clear();
      return;
    }
    if (!this.banner) {
      this.banner = CallDom.banner(this.words.banner ?? '', { tone: 'live', hook: 'captions-on' });
      this.slot.insertBefore(this.banner, this.slot.firstChild);
    }
    if (!this.sendsToTv()) this.waiting = [];
  }

  sendsToTv() {
    const self = this.context.self?.identity ?? null;
    return Boolean(this.state?.tv && self && this.state.tvSender === self);
  }

  heard(line) {
    if (!this.state || line?.history || typeof line?.text !== 'string') return;
    const text = line.text.trim().slice(0, MAX_LINE);
    if (!text) return;
    this.show(text);
    if (this.sendsToTv()) this.forward(text);
  }

  // A new line pushes the oldest out; the two <p>s stay where they are and only their words change.
  show(text) {
    if (!this.box) {
      this.box = CallDom.el('div', 'ocs__captions', { attrs: { 'data-call': 'captions', 'aria-label': this.words.label ?? '' } });
      this.lines = Array.from({ length: LINES }, () => CallDom.el('p', '', { text: '' }));
      this.slot.appendChild(this.box);
    }
    const words = [...this.lines.map((line) => line.textContent).filter(Boolean), text].slice(-LINES);
    words.forEach((each, index) => { this.lines[index].textContent = each; });
    this.box.replaceChildren(...this.lines.slice(0, words.length));
  }

  // Four a second at most: a line that comes sooner waits, joined to any others waiting.
  forward(text) {
    this.waiting.push(text);
    const wait = this.lastTv + CallCaptions.TV_GAP_MS - this.now();
    if (wait <= 0 && !this.tvTimer) this.flush();
    else if (!this.tvTimer) this.tvTimer = this.timers.setTimeout(() => { this.tvTimer = null; this.flush(); }, Math.max(0, wait));
  }

  flush() {
    if (!this.waiting.length || !this.sendsToTv()) {
      this.waiting = [];
      return;
    }
    const text = this.waiting.join(' ').slice(-MAX_LINE);
    this.waiting = [];
    this.lastTv = this.now();
    this.context.relay?.send?.('captions', { text })?.catch?.((error) => console.warn('Calls: a caption line did not reach the room TV', error));
  }

  clear() {
    if (this.tvTimer) this.timers.clearTimeout(this.tvTimer);
    this.tvTimer = null;
    this.waiting = [];
    this.banner?.release?.();
    this.banner?.remove();
    this.banner = null;
    this.box?.remove();
    this.box = null;
  }

  destroy() {
    this.stopHearing?.();
    this.clear();
  }
}

/** The lobby's line before Join: CallCaptionsNotice.mount(slot, context). */
export class CallCaptionsNotice {
  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.load();
  }

  static mount(slot, context) {
    return new CallCaptionsNotice(slot, context);
  }

  async load() {
    try {
      const captions = await this.context.api.request('GET', `/${this.context.room.id}/captions`);
      if (captions?.on) this.slot.replaceChildren(CallDom.iconPill(this.context.text?.lobby ?? '', 'fa-closed-captioning', 'live'));
    } catch {
      // Captions off on this site, or not a member yet: the lobby says nothing about them.
    }
  }

  destroy() {
    this.slot.replaceChildren();
  }
}
