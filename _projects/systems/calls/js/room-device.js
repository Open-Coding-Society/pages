// The room joins the call (setting calls.room-device.enabled, off by default): a paired TV with a camera
// and microphone can join its room's call as the room itself, only while a teacher is connected, and
// it leaves with the last supervisor (Spring sends it out with WAITING_FOR_SUPERVISOR). While it sends,
// every call page shows a banner that stays up (RoomDeviceBanner, data/call_panels/room-device.yml), and
// the TV shows the same line (DisplayHealth). RoomDeviceToggle turns it on or off for one paired TV
// (PUT /api/calls/displays/{id}/room-device), for its teacher or a moderator of its room.
import { CallDom } from './call-dom.js';
import { CallState } from './call-state.js';

export class RoomDeviceBanner {
  constructor(slot, context) {
    this.slot = slot;
    this.words = context.text ?? {};
    this.live = null;
  }

  static mount(slot, context) {
    const banner = new RoomDeviceBanner(slot, context);
    banner.update(context.state);
    return banner;
  }

  update(state) {
    const live = CallState.sectionOf(state, 'room-device')?.live === true;
    if (live === this.live) return;
    this.live = live;
    this.slot.replaceChildren(...(live ? [CallDom.banner(this.words.in_call, { tone: 'live', hook: 'room-device' })] : []));
  }

  destroy() {
    this.slot.replaceChildren();
  }
}

/** A toggle button for one paired TV: aria-pressed says whether the room's camera and mic may join. */
export class RoomDeviceToggle {
  /** Draws the toggle once Spring says where it stands; null when the setting is off or Spring says no.
   *  className sizes it like the buttons beside it (small in the Room screen panel). */
  static async button(api, screenId, words, className = 'ocs__btn small') {
    let state;
    try {
      state = await api.request('GET', `/displays/${encodeURIComponent(screenId)}/room-device`);
    } catch {
      return null;
    }
    const toggle = CallDom.button(words.label, className, { attrs: { 'aria-pressed': state?.enabled === true ? 'true' : 'false' } });
    RoomDeviceToggle.show(toggle, state?.enabled === true);
    toggle.addEventListener('click', async () => {
      const on = toggle.getAttribute('aria-pressed') !== 'true';
      try {
        const answer = await api.request('PUT', `/displays/${encodeURIComponent(screenId)}/room-device`, { enabled: on });
        RoomDeviceToggle.show(toggle, answer?.enabled === true);
      } catch (error) {
        console.warn('Calls: the room device setting did not change', error);
      }
    });
    return toggle;
  }

  static show(toggle, on) {
    toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
    toggle.classList.toggle('accent', on);
  }
}
