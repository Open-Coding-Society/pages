// Pull request walkthrough on the room TV (data/display_modules/walkthrough.yml): the presenter's hunk as Spring's
// CallWalks.forTv cuts it (about 12 lines centred on the selected line), at room scale, with the path and its
// figures, the pull request's number and title, and the presenter as a role. A new hunk Lands (data-fresh); the
// presenter moving within a hunk only moves the selected line. Text only, never a name or a login.
// A TV is only so big. The lines drop the indent they all share and draw the rest as padding (--ocs-diff-indent),
// so a long first word starts on its own line; then, while the hunk runs off the list, the line farthest from the
// selected one gives way (the end first on a tie), as the TV's code listing does (display-code.js).
import { CallModel } from './call-model.js';

const ROLES = new Set(['teacher', 'mentor', 'student']);
const KINDS = new Set(['added', 'removed', 'context']);
const TAB = '    ';

/** DisplayWalkthrough.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayWalkthrough {
  static walkOf(feed) {
    const walk = feed?.sections?.walk;
    return walk && Array.isArray(walk.lines) ? walk : null;
  }

  // How long a new hunk keeps data-fresh: its 320ms Land and a beat to read it; the grammar then lets the
  // 12% accent tint settle away (motion-land).
  static LAND_HOLD_MS = 900;

  // At most this many characters of a line's own indent are drawn, so a deep line keeps room for its code.
  static MAX_INDENT = 12;

  /** How far a line's code is indented, in characters (a tab counts four, as the grammar's tab-size). */
  static indentOf(text) {
    return /^[ \t]*/.exec(String(text ?? ''))[0].replace(/\t/g, TAB).length;
  }

  /** The indent every line with code shares (a blank line shares none). */
  static sharedIndent(lines) {
    const widths = lines.filter((line) => String(line.text ?? '').trim()).map((line) => DisplayWalkthrough.indentOf(line.text));
    return widths.length ? Math.min(...widths) : 0;
  }

  static mount(layer, context) {
    return new DisplayWalkthrough(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    this.timers = context.timers ?? globalThis;
    this.settling = null;
    // The parts go straight on the layer, as the TV's code does: the screen's header grammar sizes a header there.
    this.header = this.el('div', 'ocs__card-header');
    this.title = this.el('h3', 'ocs__section-title');
    this.by = this.el('b', 'ocs__status-pill');
    this.header.append(this.title, this.by);
    this.readout = this.el('p', 'ocs__readout');
    this.list = this.el('ol', 'ocs__diff ocs__diff--room ocs__screen-fill');
    this.more = this.el('p', 'ocs__listing-more');
    this.shown = null; // the path and hunk on screen, so only a new hunk Lands
    this.walk = null; // what is shown
    this.seen = null;
    this.fitted = null; // the list's height when its lines were last fitted to it
    // The list is laid out only once the stage layer shows, and the TV may change size: fit then.
    const Observer = context.ResizeObserver ?? globalThis.ResizeObserver;
    this.watch = typeof Observer === 'function' ? new Observer(() => this.refit()) : null;
    this.watch?.observe(this.list);
  }

  wants(feed) {
    return Boolean(DisplayWalkthrough.walkOf(feed));
  }

  update(feed) {
    const walk = DisplayWalkthrough.walkOf(feed);
    if (!walk) {
      this.parts().forEach((part) => part.remove());
      this.shown = null;
      this.walk = null;
      this.seen = null;
      this.fitted = null;
      return;
    }
    // A feed comes every few seconds: the same walk leaves the TV as it is.
    const seen = JSON.stringify(walk);
    if (seen === this.seen && this.list.parentNode === this.layer) return;
    this.seen = seen;
    this.walk = walk;
    this.title.textContent = CallModel.format(this.words.title ?? '', { number: walk.number, title: walk.title });
    this.by.textContent = CallModel.format(this.words.presented_by ?? '', { role: this.words.roles?.[ROLES.has(walk.role) ? walk.role : 'student'] ?? '' });
    this.readout.replaceChildren(this.el('code', 'ocs__readout-item', String(walk.path ?? '')),
      this.el('b', 'ocs__readout-item', `+${Number(walk.additions) || 0} −${Number(walk.deletions) || 0}`),
      this.el('b', 'ocs__readout-item', CallModel.format(this.words.hunk_of ?? '', { hunk: (Number(walk.hunk) || 0) + 1, hunks: Number(walk.hunks) || 1 })));
    this.list.setAttribute('aria-label', String(walk.path ?? ''));
    const place = `${walk.path}\n${walk.hunk}`;
    if (place !== this.shown) this.land(this.list);
    this.shown = place;
    if (this.list.parentNode !== this.layer) this.layer.append(this.header, this.readout, this.list);
    this.fit();
  }

  parts() {
    return [this.header, this.readout, this.list, this.more];
  }

  // The whole hunk, then, while it runs off the list, the line farthest from the selected one gives way (the end
  // first on a tie). Measured once per new walk or resize, never while anything moves.
  fit() {
    const walk = this.walk;
    const shared = DisplayWalkthrough.sharedIndent(walk.lines);
    const items = walk.lines.map((line) => this.row(line, shared));
    this.list.replaceChildren(...items);
    let from = 0;
    let to = items.length;
    const centre = Math.max(0, walk.lines.findIndex((line) => line.selected));
    while (to - from > 1 && this.overflows()) {
      if (to - 1 - centre >= centre - from) {
        to -= 1;
        items[to].remove();
      } else {
        items[from].remove();
        from += 1;
      }
    }
    this.drawMore((Number(walk.more) || 0) + items.length - (to - from));
    this.fitted = this.list.clientHeight;
  }

  refit() {
    if (this.walk && this.list.clientHeight !== this.fitted) this.fit();
  }

  // A list with no height isn't laid out yet (its layer is hidden), so it has nothing to fit.
  overflows() {
    return this.list.clientHeight > 0 && this.list.scrollHeight > this.list.clientHeight + 1;
  }

  drawMore(count) {
    if (count <= 0) {
      this.more.remove();
      return;
    }
    this.more.textContent = count === 1 ? this.words.one_more ?? '' : CallModel.format(this.words.more ?? '', { count });
    if (this.more.parentNode !== this.layer) this.layer.appendChild(this.more);
  }

  land(list) {
    list.setAttribute('data-fresh', 'landing');
    if (this.settling) this.timers.clearTimeout(this.settling);
    this.settling = this.timers.setTimeout(() => {
      this.settling = null;
      list.removeAttribute('data-fresh');
    }, DisplayWalkthrough.LAND_HOLD_MS);
  }

  row(line, shared = 0) {
    const kind = KINDS.has(line.kind) ? line.kind : 'context';
    const text = String(line.text ?? '');
    const lead = /^[ \t]*/.exec(text)[0];
    const own = Math.min(DisplayWalkthrough.indentOf(text) - (text.trim() ? shared : DisplayWalkthrough.indentOf(text)), DisplayWalkthrough.MAX_INDENT);
    const item = this.el('li', `ocs__diff-line ocs__diff-line--${kind}${line.selected ? ' ocs__diff-line--selected' : ''}`);
    if (line.selected) item.setAttribute('aria-current', 'true');
    const numbers = this.el('small', 'ocs__diff-numbers');
    numbers.append(this.el('small', 'ocs__diff-number', line.old === null || line.old === undefined ? '' : String(line.old)),
      this.el('small', 'ocs__diff-number', line.new === null || line.new === undefined ? '' : String(line.new)));
    if (own > 0) item.style.setProperty('--ocs-diff-indent', String(own));
    item.append(numbers, this.el('b', 'ocs__diff-sign', { added: '+', removed: '−', context: ' ' }[kind]),
      this.el('code', 'ocs__diff-code', text.slice(lead.length)));
    return item;
  }

  destroy() {
    if (this.settling) this.timers.clearTimeout(this.settling);
    this.settling = null;
    this.watch?.disconnect();
    this.parts().forEach((part) => part.remove());
  }

  el(tag, className, text = null) {
    const element = this.document.createElement(tag);
    if (className) element.className = className;
    if (text !== null) element.textContent = text;
    return element;
  }
}
