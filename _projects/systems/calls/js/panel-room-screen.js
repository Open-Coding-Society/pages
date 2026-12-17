// The teacher's Room TV panel (data/call_panels/room-screen.yml, aside slot, moderators): which TVs show
// this room and how each is doing (from the status each TV sends with its feed poll), who is being
// asked to show their screen and whose screen is on the TV now (with Take off), and Pair a TV, which
// opens the claim page. Under mesh the TV shows only its board, so the panel says why.
import { CallConsent } from './call-consent.js';
import { CallDom } from './call-dom.js';
import { ScreensBoard } from './call-screens.js';

export class RoomScreenPanel {
  static POLL_MS = 30_000;

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.now = context.now ?? (() => Date.now());
    this.screens = [];
    this.header = CallDom.el('div', 'ocs__card-header');
    this.header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    this.tvs = CallDom.el('div', 'ocs__stack', { attrs: { 'aria-label': this.words.tvs ?? '' } });
    this.people = CallDom.el('div', 'ocs__stack', { attrs: { role: 'status' } });
    const parts = [this.header];
    if (this.room.media !== 'galene') parts.push(CallDom.callout(this.words.mesh_note));
    parts.push(this.tvs, this.people, CallDom.links(CallDom.link(this.words.pair_tv, `${context.baseurl ?? ''}/calls/display/claim/`, 'ocs__btn small')));
    slot.replaceChildren(...parts);
    this.poller = new context.motion.Poller(() => this.load(), { intervalMs: RoomScreenPanel.POLL_MS, timers: context.timers ?? globalThis, document: context.document ?? globalThis.document });
    this.poller.start();
  }

  static mount(slot, context) {
    const panel = new RoomScreenPanel(slot, context);
    if (context.state?.get) panel.update(context.state);
    return panel;
  }

  async load() {
    try {
      const answer = await this.context.api.request('GET', '/displays');
      this.screens = (Array.isArray(answer?.screens) ? answer.screens : [])
        .filter((screen) => screen?.room?.contextType === this.room.contextType && String(screen.room.contextKey) === String(this.room.contextKey));
      this.drawTvs();
      return { status: 200 };
    } catch (error) {
      return { status: error?.status ?? 0 };
    }
  }

  drawTvs() {
    const rows = this.screens.map((screen) => {
      const [health, tone] = ScreensBoard.health(screen.lastStatus, this.now(), this.words.status ?? {});
      const row = CallDom.el('p', 'ocs__links');
      row.append(CallDom.el('b', '', { text: String(screen.name ?? '') }), CallDom.pill(health, tone));
      if (screen.lastStatus?.soundBlocked) row.appendChild(CallDom.pill(this.words.status?.sound_blocked, 'warn'));
      return row;
    });
    this.tvs.replaceChildren(...(rows.length ? rows : [CallDom.el('p', 'ocs__text', { text: this.words.no_tvs })]));
  }

  // Who is being asked and whose screen is on the TV, by name from the call's own people.
  update(state) {
    const display = CallConsent.display(state);
    const names = new Map((this.context.people?.snapshot?.().people ?? []).map((person) => [person.identity, person.name]));
    const nameOf = (identity, given) => String(names.get(identity) ?? given ?? this.words.someone);
    const parts = [];
    (Array.isArray(display?.shown) ? display.shown : []).filter((entry) => entry?.allowed === true).forEach((entry) => {
      const row = CallDom.el('p', 'ocs__links');
      const off = CallDom.button(this.words.take_off, 'ocs__btn small', { attrs: { 'aria-label': ScreensBoard.fill(this.words.take_off_label, { name: nameOf(entry.identity, entry.name) }) } });
      off.addEventListener('click', () => this.context.api.hide(this.room.id, entry.identity).catch((error) => console.warn('Calls: Take off did not go through', error)));
      row.append(CallDom.pill(ScreensBoard.fill(this.words.showing, { name: nameOf(entry.identity, entry.name) }), 'good'), off);
      parts.push(row);
    });
    (Array.isArray(display?.asking) ? display.asking : []).forEach((identity) => {
      parts.push(CallDom.links(CallDom.pill(ScreensBoard.fill(this.words.asking, { name: nameOf(identity) }), 'warn')));
    });
    this.people.replaceChildren(...parts);
  }

  destroy() {
    this.poller.stop();
    this.slot.replaceChildren();
  }
}
