// The call's toolbar, in the grammar's viewer bar: how many are in the call, then Mic, Camera,
// Share screen, Hand, React and Leave. Toggles keep their label and say their state with
// aria-pressed. Share screen is only offered where the browser can share one (not iPhone Safari).
// React opens a row of five reactions under the bar. On a phone the bar docks at the bottom, in
// thumb reach (ocs__viewer--dock).
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

const ICONS = Object.freeze({
  mic: ['fa-microphone', 'fa-microphone-slash'],
  camera: ['fa-video', 'fa-video-slash'],
  share: ['fa-desktop', 'fa-desktop'],
  hand: ['fa-hand', 'fa-hand'],
});

/**
 * new CallControls({...}); render(state) after every change. Each on* callback gets no arguments,
 * except onReact(reactionId). reactions is CallReactions.LIST.
 */
export class CallControls {
  constructor({ root, strings, canShare, reactions = [], onMic, onCamera, onShare, onHand = null, onReact = null, onLeave }) {
    this.t = strings.text;
    this.bar = CallDom.el('div', 'ocs__viewer ocs__viewer--dock', { attrs: { role: 'toolbar', 'aria-label': this.t.controls, 'data-call': 'toolbar' } });
    this.status = CallDom.el('p', 'ocs__viewer__status', { attrs: { 'data-call': 'status', role: 'status' } });
    const actions = CallDom.el('div', 'ocs__viewer__actions ocs__links');
    this.mic = CallDom.button(this.t.mic, 'ocs__btn small', { hook: 'mic', icon: ICONS.mic[0] });
    this.camera = CallDom.button(this.t.camera, 'ocs__btn small', { hook: 'camera', icon: ICONS.camera[0] });
    this.share = canShare ? CallDom.button(this.t.share, 'ocs__btn small', { hook: 'share', icon: ICONS.share[0], attrs: { title: this.t.share_hint } }) : null;
    this.hand = onHand ? CallDom.button(this.t.hand, 'ocs__btn small', { hook: 'hand', icon: ICONS.hand[0], attrs: { 'aria-pressed': 'false' } }) : null;
    this.react = onReact && reactions.length
      ? CallDom.button(this.t.react, 'ocs__btn small', { hook: 'react', icon: 'fa-face-smile', attrs: { 'aria-expanded': 'false' } })
      : null;
    // Panels from other systems (data/call_panels with slot: toolbar) sit before Leave.
    this.slot = CallDom.el('div', 'ocs__links', { attrs: { 'data-call-slot': 'toolbar' } });
    this.leave = CallDom.button(this.t.leave, 'ocs__btn small alert-red', { hook: 'leave', icon: 'fa-phone-slash' });
    actions.append(...[this.mic, this.camera, this.share, this.hand, this.react, this.slot, this.leave].filter(Boolean));
    // The row of reactions joins the bar when React opens it and leaves when it closes.
    this.reactions = this.react ? this.reactionRow(reactions, onReact) : null;
    this.reactionsOpen = false;
    this.bar.append(this.status, actions);
    root.appendChild(this.bar);
    this.onReactToggle = () => this.showReactions(!this.reactionsOpen);
    this.listeners = [[this.mic, onMic], [this.camera, onCamera], [this.share, onShare], [this.hand, onHand], [this.react, this.onReactToggle], [this.leave, onLeave]]
      .filter(([button, handler]) => button && handler);
    this.listeners.forEach(([button, handler]) => button.addEventListener('click', handler));
  }

  // Five icon buttons, each named by its word; picking one sends it and closes the row.
  reactionRow(reactions, onReact) {
    // ocs__enter: it rises in each time it opens.
    const row = CallDom.el('div', 'ocs__links ocs__enter', { attrs: { 'data-call': 'reactions', role: 'group', 'aria-label': this.t.react } });
    this.reactionButtons = reactions.map((reaction) => {
      const label = this.t.reactions[reaction.id];
      const button = CallDom.button(label, 'ocs__btn small', { icon: reaction.icon, attrs: { 'data-reaction': reaction.id } });
      const handler = () => {
        this.showReactions(false);
        onReact(reaction.id);
      };
      button.addEventListener('click', handler);
      return [button, handler];
    });
    row.append(...this.reactionButtons.map(([button]) => button));
    return row;
  }

  showReactions(open) {
    if (!this.reactions) return;
    const hadFocus = this.reactions.contains(globalThis.document?.activeElement ?? null);
    this.reactionsOpen = open;
    if (open) this.bar.appendChild(this.reactions);
    else this.reactions.remove();
    this.react.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) this.reactionButtons[0]?.[0].focus();
    else if (hadFocus) this.react.focus();
  }

  /** count: people in the call; micOn, cameraOn, sharing, handUp: yours. */
  render({ count, micOn, cameraOn, sharing, handUp = false }) {
    this.status.textContent = CallModel.format(this.t.people_count, { count });
    CallDom.setToggle(this.mic, micOn, ICONS.mic);
    CallDom.setToggle(this.camera, cameraOn, ICONS.camera);
    if (this.share) CallDom.setToggle(this.share, sharing, ICONS.share);
    if (this.hand) {
      CallDom.setToggle(this.hand, handUp, ICONS.hand);
      CallDom.relabel(this.hand, handUp ? this.t.lower_hand : this.t.hand);
    }
  }

  destroy() {
    this.listeners.forEach(([button, handler]) => button.removeEventListener('click', handler));
    this.reactionButtons?.forEach(([button, handler]) => button.removeEventListener('click', handler));
    this.bar.remove();
  }
}
