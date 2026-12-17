// Between slots on the room TV (data/display_modules/feedback-qr.yml, the stage layer): for the gap
// Spring gives after a slot that has a feedback page (30 seconds), who the feedback is for and a QR
// to the page. SIGNED_IN (the default) opens the page itself, where signed-in students comment;
// with stage.feedback-guests on (calls.stage.feedback-audience=GUESTS) it opens /review on the page,
// which takes a guest's name and comment while a teacher has the Guest Window open. It comes in at
// the gap's synced beat and goes when the next slot starts, and never shows who gave feedback. In
// the stage layer rather than overlay: the overlay layer is opaque and always shown. docs/stage.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { StageModel } from './stage-model.js';
import { StageQr } from './stage-qr.js';

// The microblog's guest review page (navigation/review.md), which posts to ?topic=<page permalink>.
const REVIEW_PATH = '/review';

/** CallDisplayHost mounts it: DisplayFeedbackQr.mount(layer, context) -> {wants, update, destroy}. */
export class DisplayFeedbackQr {
  static mount(layer, context) {
    return new DisplayFeedbackQr(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = context.text ?? {};
    this.motion = context.motion;
    // Only setTimeout-shaped timers replace the page's (the kit's own {set, clear} are another shape).
    this.timers = typeof context.timers?.setTimeout === 'function' ? context.timers : globalThis;
    this.offset = 0;
    this.guests = false;
    this.gap = null; // the feedback on the TV, or waiting for its beat
    this.node = null;
    this.cancelFrom = null;
    this.cancelUntil = null;
    this.armedUntil = null;
    this.draws = 0; // so a code that loads late never lands in a newer card
  }

  /** The stage layer shows while a gap with a page on this site is on. */
  wants(feed) {
    const gap = DisplayFeedbackQr.gapOf(feed);
    if (!gap) return false;
    const now = Date.parse(feed.serverTime);
    return !Number.isFinite(now) || now < Date.parse(gap.until);
  }

  update(feed) {
    if (!feed || typeof feed !== 'object') return;
    if (typeof feed.serverTime === 'string' && Number.isFinite(Date.parse(feed.serverTime))) {
      this.offset = this.motion.SyncedBeat.offset(feed.serverTime, this.now());
    }
    const guests = feed.features?.['stage.feedback-guests'] === true;
    const gap = this.wants(feed) ? DisplayFeedbackQr.gapOf(feed) : null;
    if (!gap) {
      this.clear();
      return;
    }
    const same = this.gap && guests === this.guests && this.gap.from === gap.from && ['label', 'position', 'topic'].every((key) => this.gap[key] === gap[key]);
    this.guests = guests;
    if (!same) {
      this.clear();
      this.gap = gap;
      // Warm the library while the beat is still coming, so the code is there when the card is.
      StageQr.load(this.context.baseurl ?? '').catch(() => {});
      this.cancelFrom = this.beat(gap.from, () => {
        this.cancelFrom = null;
        this.show();
      });
    } else {
      this.gap = gap;
    }
    // The gap's end, moved earlier when the teacher presses Next during it.
    if (this.armedUntil !== gap.until && this.gap) {
      this.cancelUntil?.();
      this.armedUntil = gap.until;
      this.cancelUntil = this.beat(gap.until, () => {
        this.cancelUntil = null;
        this.clear();
      });
    }
  }

  destroy() {
    this.clear();
  }

  // ---- the card ----

  show() {
    const { gap } = this;
    if (!gap || this.node) return;
    const name = StageModel.tvName(gap, this.words.presenter);
    const url = this.urlFor(gap.topic);
    // ocs__enter: the card rises in as it lands at the beat (opacity alone under reduced motion).
    const card = CallDom.el('div', 'ocs__screen-fill ocs__split ocs__split--aside-end ocs__enter', { attrs: { 'data-stage': 'feedback' } });
    const words = CallDom.el('div', 'ocs__takeover-card');
    words.append(
      CallDom.el('h2', '', { text: CallModel.format(this.words.title, { name }) }),
      CallDom.el('p', '', { text: this.guests ? this.words.scan_guests : this.words.scan }),
    );
    const holder = CallDom.el('div', 'ocs__takeover-card');
    const figure = CallDom.el('figure', 'ocs__qr', { attrs: { 'data-url': url } });
    const tile = CallDom.el('span', 'ocs__qr-code');
    figure.append(tile, CallDom.el('figcaption', '', { text: DisplayFeedbackQr.caption(url) }));
    holder.append(figure);
    card.append(words, holder);
    this.node = card;
    this.layer.append(card);
    this.draws += 1;
    const draw = this.draws;
    StageQr.load(this.context.baseurl ?? '').then((qrcode) => {
      if (draw !== this.draws || this.node !== card) return;
      tile.replaceChildren(StageQr.svg(qrcode, url, CallModel.format(this.words.qr, { name })));
    }).catch(() => {
      // No code without the library: the caption still says where to go.
    });
  }

  clear() {
    this.cancelFrom?.();
    this.cancelFrom = null;
    this.cancelUntil?.();
    this.cancelUntil = null;
    this.armedUntil = null;
    this.gap = null;
    this.draws += 1;
    this.node?.remove();
    this.node = null;
  }

  // The page itself for signed-in students, or the guest review page on it.
  urlFor(topic) {
    const origin = this.context.origin ?? globalThis.location?.origin ?? '';
    const baseurl = this.context.baseurl ?? '';
    return this.guests
      ? `${origin}${baseurl}${REVIEW_PATH}?topic=${encodeURIComponent(topic)}`
      : `${origin}${baseurl}${topic}`;
  }

  // What the caption shows: the address without the scheme or the query (the code carries those).
  static caption(url) {
    return url.replace(/^[a-z]+:\/\//i, '').replace(/\?.*$/, '');
  }

  // ---- time ----

  beat(iso, fn) {
    return this.context.beat ? this.context.beat(iso, fn) : this.motion.SyncedBeat.at(iso, this.offset, fn);
  }

  now() {
    return typeof this.timers.now === 'function' ? this.timers.now() : Date.now();
  }

  /** The feed's feedback gap with a page on this site, or null (blank, no gap, or a bad page). */
  static gapOf(feed) {
    const stage = feed?.sections?.stage;
    if (!stage || typeof stage !== 'object' || stage.blank) return null;
    const gap = stage.feedback;
    if (!gap || typeof gap !== 'object' || !StageModel.topic(gap.topic)) return null;
    if (!Number.isFinite(Date.parse(gap.from)) || !Number.isFinite(Date.parse(gap.until))) return null;
    return gap;
  }
}
