import { ShipBanner } from './call-ship.js';
import { ShipModel } from './ship-model.js';

// A ship moment on the team's own room TV (data/display_modules/ship.yml; docs/github-showcase.md, MOTION
// 5.10). A TV paired to a team's room gets the feed's "ship" section ({seq, holdSeconds, banner}) while the
// team's call is watched, and the overlay shows each new seq once at room scale (the grammar sizes an
// ocs__banner inside ocs__screen), with the laptops' beats. The overlay is always drawn over whatever layer
// shows, so the moment never asks the host for a layer and never touches the alert layer. A TV is read by
// the whole room: the moment's words, number and title only, no link and no sound. Its root goes when the
// banner has gone, and the overlay hides again when nothing else is in it (as the teacher badge does).
// A classroom TV shows a merge on its pulse board's team row instead (display-pulse.js).

/** The room TV's ship banner: DisplayShip.mount(layer, context) gives {wants, update, destroy}. */
export class DisplayShip {
  #layer;
  #banner;
  #lastSeq = null;

  constructor(layer, context) {
    this.#layer = layer;
    this.#banner = new ShipBanner({
      host: layer,
      words: context.text ?? {},
      motion: context.motion ?? null,
      timers: context.timers ?? globalThis,
      hook: ['data-ship', ''],
      link: false,
      sound: false,
      first: true, // above the corner badge
      onGone: () => this.#settle(),
    });
  }

  static mount(layer, context) {
    const module = new DisplayShip(layer, context);
    return { wants: () => false, update: feed => module.#update(feed), destroy: () => module.#destroy() };
  }

  #update(feed) {
    if (feed?.kind !== 'paired' || feed.room?.contextType !== 'GROUP') return;
    const section = ShipModel.read(feed.sections?.ship ?? null);
    if (!section) return;
    const banner = this.#lastSeq === null ? null : ShipModel.fresh(this.#lastSeq, section);
    this.#lastSeq = section.seq;
    if (!banner) return;
    this.#banner.show(banner, ShipModel.holdMs(section));
    this.#layer.hidden = false;
  }

  #settle() {
    this.#layer.hidden = this.#layer.children.length === 0;
  }

  #destroy() {
    this.#banner.destroy();
  }
}
