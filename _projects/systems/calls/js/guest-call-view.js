// A guest speaker's call on their own page (js/guest-page.js): the stage, Gallery and Speaker views,
// and the toolbar with Mic, Camera, Share screen (where the browser can) and Leave. Hands, reactions,
// the people list and the tools go through members' routes, so a guest's page has none of them;
// everyone else still sees the guest's tile, named with the Guest badge (data/person_badges/guest.yml).
import { CallControls } from './call-controls.js';
import { CallStage } from './call-stage.js';
import { CallTabs } from './call-tabs.js';

/**
 * new GuestCallView({root, switchSlot, strings, ...}); render(snapshot) after every change the room
 * reports (false until the room lists the guest); destroy() when the call ends.
 */
export class GuestCallView {
  constructor({
    root, switchSlot = null, strings, motion = null, canShare, phone = false, enterFirst = false, pauseVideoFrom = null,
    onMic, onCamera, onShare, onLeave,
  }) {
    this.t = strings.text;
    // The stage first, so the toolbar sits under it.
    this.stage = new CallStage({
      root,
      strings,
      motion,
      view: phone ? 'speaker' : 'gallery',
      enterFirst,
      onVisibility: pauseVideoFrom ? (identity, visible) => pauseVideoFrom(identity, !visible) : null,
    });
    this.controls = new CallControls({ root, strings, canShare, reactions: [], onMic, onCamera, onShare, onLeave });
    this.views = new CallTabs({
      label: this.t.view,
      tabs: [{ id: 'gallery', label: this.t.gallery, hook: 'view-gallery' }, { id: 'speaker', label: this.t.speaker_view, hook: 'view-speaker' }],
      selected: this.stage.view,
      onSelect: (id) => this.stage.setView(id),
    });
    switchSlot?.appendChild(this.views.element);
  }

  /** The toolbar's buttons by device, for the page's pending state on Share screen. */
  button(device) {
    return { microphone: this.controls.mic, camera: this.controls.camera, screen: this.controls.share }[device] ?? null;
  }

  /** Draws the room; false while it doesn't list the guest yet. */
  render(snapshot) {
    const self = snapshot.people.find((person) => person.isSelf);
    if (!self) return false;
    this.controls.render({ count: snapshot.people.length, micOn: self.micOn, cameraOn: self.cameraOn, sharing: Boolean(self.screen) });
    this.stage.render(snapshot);
    return true;
  }

  destroy() {
    this.views.destroy();
    this.controls.destroy();
    this.stage.destroy();
  }
}
