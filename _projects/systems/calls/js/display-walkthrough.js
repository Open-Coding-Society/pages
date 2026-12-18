// Pull request walkthrough on the room TV (data/display_modules/walkthrough.yml): the presenter's hunk as Spring's
// CallWalks.forTv cuts it (about 12 lines centred on the selected line), at room scale, with the path and its
// figures, the pull request's number and title, and the presenter as a role. A new hunk Lands (data-fresh); the
// presenter moving within a hunk only moves the selected line. Text only, never a name or a login.
import { CallModel } from './call-model.js';

const ROLES = new Set(['teacher', 'mentor', 'student']);
const KINDS = new Set(['added', 'removed', 'context']);

/** DisplayWalkthrough.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayWalkthrough {
  static walkOf(feed) {
    const walk = feed?.sections?.walk;
    return walk && Array.isArray(walk.lines) ? walk : null;
  }

  // How long a new hunk keeps data-fresh: its 320ms Land and a beat to read it; the grammar then lets the
  // 12% accent tint settle away (motion-land).
  static LAND_HOLD_MS = 900;

  static mount(layer, context) {
    return new DisplayWalkthrough(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    this.timers = context.timers ?? globalThis;
    this.settling = null;
    this.root = this.el('div', 'ocs__stack ocs__screen-fill');
    this.shown = null; // the path and hunk on screen, so only a new hunk Lands
  }

  wants(feed) {
    return Boolean(DisplayWalkthrough.walkOf(feed));
  }

  update(feed) {
    const walk = DisplayWalkthrough.walkOf(feed);
    if (!walk) {
      this.root.remove();
      this.shown = null;
      return;
    }
    const header = this.el('div', 'ocs__card-header');
    header.append(this.el('h3', 'ocs__section-title', CallModel.format(this.words.title ?? '', { number: walk.number, title: walk.title })),
      this.el('b', 'ocs__status-pill', CallModel.format(this.words.presented_by ?? '', { role: this.words.roles?.[ROLES.has(walk.role) ? walk.role : 'student'] ?? '' })));
    const readout = this.el('p', 'ocs__readout');
    readout.append(this.el('code', 'ocs__readout-item', String(walk.path ?? '')),
      this.el('b', 'ocs__readout-item', `+${Number(walk.additions) || 0} −${Number(walk.deletions) || 0}`),
      this.el('b', 'ocs__readout-item', CallModel.format(this.words.hunk_of ?? '', { hunk: (Number(walk.hunk) || 0) + 1, hunks: Number(walk.hunks) || 1 })));
    const list = this.el('ol', 'ocs__diff ocs__diff--room');
    list.setAttribute('aria-label', String(walk.path ?? ''));
    walk.lines.forEach((line) => list.appendChild(this.row(line)));
    const place = `${walk.path}\n${walk.hunk}`;
    if (place !== this.shown) this.land(list);
    this.shown = place;
    const parts = [header, readout, list];
    const more = Number(walk.more) || 0;
    if (more > 0) parts.push(this.el('p', 'ocs__listing-more', more === 1 ? this.words.one_more ?? '' : CallModel.format(this.words.more ?? '', { count: more })));
    this.root.replaceChildren(...parts);
    if (this.root.parentNode !== this.layer) this.layer.appendChild(this.root);
  }

  land(list) {
    list.setAttribute('data-fresh', 'landing');
    if (this.settling) this.timers.clearTimeout(this.settling);
    this.settling = this.timers.setTimeout(() => {
      this.settling = null;
      list.removeAttribute('data-fresh');
    }, DisplayWalkthrough.LAND_HOLD_MS);
  }

  row(line) {
    const kind = KINDS.has(line.kind) ? line.kind : 'context';
    const item = this.el('li', `ocs__diff-line ocs__diff-line--${kind}${line.selected ? ' ocs__diff-line--selected' : ''}`);
    if (line.selected) item.setAttribute('aria-current', 'true');
    const numbers = this.el('small', 'ocs__diff-numbers');
    numbers.append(this.el('small', 'ocs__diff-number', line.old === null || line.old === undefined ? '' : String(line.old)),
      this.el('small', 'ocs__diff-number', line.new === null || line.new === undefined ? '' : String(line.new)));
    item.append(numbers, this.el('b', 'ocs__diff-sign', { added: '+', removed: '−', context: ' ' }[kind]),
      this.el('code', 'ocs__diff-code', String(line.text ?? '')));
    return item;
  }

  destroy() {
    if (this.settling) this.timers.clearTimeout(this.settling);
    this.settling = null;
    this.root.remove();
  }

  el(tag, className, text = null) {
    const element = this.document.createElement(tag);
    if (className) element.className = className;
    if (text !== null) element.textContent = text;
    return element;
  }
}
