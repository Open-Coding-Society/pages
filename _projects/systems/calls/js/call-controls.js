// The call's toolbar, in the grammar's viewer bar (it sticks to the top while the call scrolls):
// how many are in the call and for how long, then Mic, Camera, Share screen, Raise hand, React and
// Leave. Share screen is only offered where the browser can share one (iPhone Safari can't), and
// Raise hand and React only where the call carries them (a mesh call; CallRoom.canReact).
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

const ICONS = Object.freeze({
  mic: ['fa-microphone', 'fa-microphone-slash'],
  camera: ['fa-video', 'fa-video-slash'],
  share: ['fa-desktop', 'fa-desktop'],
  hand: ['fa-hand', 'fa-hand'],
});

/**
 * new CallControls({...}); render(state) after every change. onMic, onCamera, onShare, onHand and
 * onLeave get no arguments; onReact gets the reaction's key (data/calls.yml's reactions).
 */
export class CallControls {
  constructor({ root, strings, canShare, canReact = false, onMic, onCamera, onShare, onHand = null, onReact = null, onLeave }) {
    this.t = strings.text;
    this.bar = CallDom.el('div', 'ocs__viewer', { attrs: { role: 'toolbar', 'aria-label': this.t.controls, title: this.t.shortcuts } });
    this.status = CallDom.el('p', 'ocs__viewer__status', { attrs: { 'data-call': 'status', role: 'status' } });
    this.count = CallDom.el('span', '', { attrs: { 'data-call': 'count' } });
    // Not announced every second: the timer is outside the status line's live text.
    this.timer = CallDom.el('small', '', { attrs: { 'data-call': 'timer', 'aria-hidden': 'true' } });
    this.status.append(this.count);
    const actions = CallDom.el('div', 'ocs__viewer__actions ocs__links');
    this.mic = CallDom.button(this.t.mic, 'ocs__btn small', { hook: 'mic', icon: ICONS.mic[0], attrs: { 'aria-keyshortcuts': 'Alt+A' } });
    this.camera = CallDom.button(this.t.camera, 'ocs__btn small', { hook: 'camera', icon: ICONS.camera[0], attrs: { 'aria-keyshortcuts': 'Alt+V' } });
    this.share = canShare ? CallDom.button(this.t.share, 'ocs__btn small', { hook: 'share', icon: ICONS.share[0], attrs: { 'aria-keyshortcuts': 'Alt+S' } }) : null;
    this.hand = canReact ? CallDom.button(this.t.hand, 'ocs__btn small', { hook: 'hand', icon: ICONS.hand[0], attrs: { 'aria-keyshortcuts': 'Alt+Y' } }) : null;
    this.reactions = canReact ? this.reactionMenu(strings, onReact) : null;
    this.leave = CallDom.button(this.t.leave, 'ocs__btn small alert-red', { hook: 'leave', icon: 'fa-phone-slash' });
    actions.append(...[this.mic, this.camera, this.share, this.hand, this.reactions?.menu, this.leave].filter(Boolean));
    this.bar.append(this.status, this.timer, actions);
    root.appendChild(this.bar);
    this.listeners = [[this.mic, onMic], [this.camera, onCamera], [this.share, onShare], [this.hand, onHand], [this.leave, onLeave],
      ...(this.reactions?.buttons ?? [])]
      .filter(([button, handler]) => button && handler);
    this.listeners.forEach(([button, handler]) => button.addEventListener('click', handler));
  }

  // React: a menu of the reactions, each a button; picking one closes the menu.
  reactionMenu(strings, onReact) {
    const menu = CallDom.el('details', '', { attrs: { 'data-call': 'reactions' } });
    const summary = CallDom.el('summary', 'ocs__btn small ocs__btn--icon');
    summary.append(CallDom.el('i', 'fas fa-face-smile', { attrs: { 'aria-hidden': 'true' } }), document.createTextNode(this.t.react));
    const row = CallDom.el('div', 'ocs__links');
    const buttons = Object.entries(strings.reactions ?? {}).map(([key, emoji]) => {
      const button = CallDom.button(emoji, 'ocs__btn small', { attrs: { 'data-reaction': key, 'aria-label': CallModel.format(this.t.reaction_label, { emoji }) } });
      row.appendChild(button);
      return [button, () => {
        menu.open = false;
        onReact?.(key);
      }];
    });
    menu.append(summary, row);
    return { menu, buttons };
  }

  /** count: people in the call; micOn, cameraOn, sharing, hand: yours; since: when you joined (ms), for the timer. */
  render({ count, micOn, cameraOn, sharing, hand = false }) {
    this.count.textContent = CallModel.format(this.t.people_count, { count });
    CallDom.setToggle(this.mic, micOn, ICONS.mic);
    CallDom.setToggle(this.camera, cameraOn, ICONS.camera);
    if (this.share) CallDom.setToggle(this.share, sharing, ICONS.share);
    if (this.hand) CallDom.setToggle(this.hand, hand, ICONS.hand);
  }

  /** How long you've been in the call, in ms. */
  tick(ms) {
    this.timer.textContent = CallModel.format(this.t.in_call_for, { time: CallModel.elapsed(ms) });
  }

  destroy() {
    this.listeners.forEach(([button, handler]) => button.removeEventListener('click', handler));
    this.bar.remove();
  }
}
