// The aside's Tools tab: other systems' panels first (Open room TV, Add to calendar, Lineup: data/
// call_panels with slot: aside), then Turn off incoming video, Keyboard shortcuts and, for
// moderators, End call for everyone, last and behind a confirm, away from the tools used most.
import { CallDom } from './call-dom.js';

/** new CallTools({root, strings, canModerate, ...}); setIncomingVideo(on); destroy(). */
export class CallTools {
  constructor({ root, strings, canModerate, onIncomingVideo = null, onShortcuts, onEnd }) {
    this.t = strings.text;
    this.element = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'tools' } });
    this.slot = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call-slot': 'aside' } });
    const row = CallDom.el('div', 'ocs__links');
    this.incoming = onIncomingVideo
      ? CallDom.button(this.t.incoming_video_off, 'ocs__btn small', { hook: 'incoming-video', icon: 'fa-eye-slash', attrs: { 'aria-pressed': 'false' } })
      : null;
    this.shortcuts = CallDom.button(this.t.shortcuts, 'ocs__btn small', { hook: 'shortcuts', icon: 'fa-keyboard' });
    row.append(...[this.incoming, this.shortcuts].filter(Boolean));
    this.end = canModerate ? CallDom.button(this.t.end_for_all, 'ocs__btn small alert-red', { hook: 'end', icon: 'fa-phone-slash' }) : null;
    this.element.append(this.slot, row, ...(this.end ? [CallDom.links(this.end)] : []));
    root.appendChild(this.element);
    this.videoOff = false;
    this.onIncoming = () => {
      this.setIncomingVideo(!this.videoOff);
      onIncomingVideo(!this.videoOff);
    };
    this.listeners = [[this.incoming, this.onIncoming], [this.shortcuts, () => onShortcuts()], [this.end, () => onEnd()]].filter(([button]) => button);
    this.listeners.forEach(([button, handler]) => button.addEventListener('click', handler));
  }

  /** Pressed: everyone's video to you is off (their sound stays). */
  setIncomingVideo(off) {
    this.videoOff = off;
    if (this.incoming) CallDom.setToggle(this.incoming, off);
  }

  destroy() {
    this.listeners.forEach(([button, handler]) => button.removeEventListener('click', handler));
    this.element.remove();
  }
}
