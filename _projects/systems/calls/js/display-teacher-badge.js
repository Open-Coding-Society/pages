// The room TV's corner badge during a mentor hour (data/display_modules/teacher-badge.yml), in the
// overlay layer CallDisplayHost always shows. Spring's feed carries a "mentorHour" section only for
// a live board call (MentorHourFeedSection): {teacherHere}. A TV is read by the whole room, so the
// badge names the role, never the teacher. A change flaps over once (the grammar flips the cells on
// a screen); under reduced motion the words just change; between changes nothing moves.
// Every TV module shares the one overlay, and a screen layer has the page's background, so an
// overlay with nothing in it would cover the screen: after each feed the overlay shows while it
// holds anything (this badge or another module's notice) and hides when it is empty.
import { CallDom } from './call-dom.js';

const LOOKS = Object.freeze({
  waiting: 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting',
  here: 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live',
});

/** DisplayTeacherBadge.mount(layer, context) gives { wants(feed), update(feed), destroy() }. */
export class DisplayTeacherBadge {
  static mount(layer, context) {
    const badge = new DisplayTeacherBadge(layer, context);
    return { wants: (feed) => DisplayTeacherBadge.kind(feed) !== null, update: (feed) => badge.update(feed), destroy: () => badge.destroy() };
  }

  constructor(layer, { text = {}, motion = null }) {
    this.layer = layer;
    this.words = text;
    this.motion = motion;
    this.corner = null;
    this.pill = null;
    this.flap = null;
    this.kind = null;
    this.destroyed = false;
    this.showIfFilled();
  }

  update(feed) {
    if (this.destroyed) return;
    this.change(DisplayTeacherBadge.kind(feed));
    this.showIfFilled();
  }

  change(kind) {
    if (kind === this.kind) return;
    const before = this.kind;
    this.kind = kind;
    if (!kind) {
      this.corner?.remove();
      this.corner = null;
      return;
    }
    if (!this.corner) this.build();
    const words = kind === 'here' ? this.words.here : this.words.waiting;
    this.pill.className = LOOKS[kind];
    this.pill.setAttribute('aria-label', words);
    if (!before || this.motion?.Motion.reduced || !this.motion?.Flap) this.flap.textContent = words;
    else this.motion.Flap.set(this.flap, words, { unit: 'word', label: words });
  }

  destroy() {
    this.destroyed = true;
    this.corner?.remove();
    this.corner = null;
    this.showIfFilled();
  }

  showIfFilled() {
    this.layer.hidden = this.layer.children.length === 0;
  }

  build() {
    this.corner = CallDom.el('div', 'ocs__screen-corner');
    this.pill = CallDom.el('b', LOOKS.waiting, { attrs: { 'data-call': 'tv-teacher-badge' } });
    this.flap = CallDom.el('span', 'ocs__flap', { attrs: { 'aria-hidden': 'true' } });
    this.pill.appendChild(this.flap);
    this.corner.appendChild(this.pill);
    this.layer.appendChild(this.corner);
  }

  /** 'here', 'waiting', or null when the feed has no live mentor hour. Only the role is read. */
  static kind(feed) {
    if (feed === null || typeof feed !== 'object' || feed.room?.live === false) return null;
    const section = feed.sections?.mentorHour;
    if (section === null || typeof section !== 'object' || typeof section.teacherHere !== 'boolean') return null;
    return section.teacherHere ? 'here' : 'waiting';
  }
}
