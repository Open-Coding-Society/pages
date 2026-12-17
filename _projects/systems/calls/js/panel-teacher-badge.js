// The teacher badge (data/call_panels/teacher-badge.yml): a pill in the call's header that says
// whether a teacher is in a mentor hour, and in any call a mentor is in, and which teacher. It reads
// the people Spring lists in the room's state (CallState's "people", from Galène's group data or a
// mesh room frame), so it says the same on both. When a teacher comes or goes the pill flips: the
// grammar fills the ring to the live dot and the words turn over (the motion kit's Flap); under
// reduced motion only the colour and the words change. Its words are the pill's name; the toast
// says the change once. The pill carries data-call-supervision, so the kit can leave its own pill
// at "Live" while this one names the teacher.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';

// The grammar's waiting pill (a ring in the warn tone) and live pill (the accent dot).
const LOOKS = Object.freeze({
  waiting: 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting',
  here: 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live',
});

/** TeacherBadge.mount(slot, context) gives { update(), destroy() } (README.md, "Call panels"). */
export class TeacherBadge {
  static mount(slot, context) {
    const badge = new TeacherBadge(slot, context);
    badge.follow();
    return { update() {}, destroy: () => badge.destroy() };
  }

  constructor(slot, { room, state = null, text = {}, motion = null }) {
    this.slot = slot;
    this.purpose = room?.purpose ?? null;
    this.state = state;
    this.words = text;
    this.motion = motion;
    this.pill = null;
    this.flap = null;
    this.shown = null; // what the pill says now: {kind, words, name}
    this.stop = null;
    this.destroyed = false;
  }

  follow() {
    if (!this.state) return;
    this.stop = this.state.subscribe('people', (people) => this.show(people));
    this.show(this.state.section('people'));
  }

  destroy() {
    this.destroyed = true;
    this.stop?.();
    this.stop = null;
    this.pill?.remove();
    this.pill = null;
  }

  show(people) {
    if (this.destroyed) return;
    const view = TeacherBadge.view(people, this.purpose, this.words);
    if (!view) {
      this.pill?.remove();
      this.pill = null;
      this.shown = null;
      return;
    }
    if (this.shown?.kind === view.kind && this.shown.words === view.words) return;
    const before = this.shown;
    if (!this.pill) this.build();
    this.pill.className = LOOKS[view.kind];
    this.pill.setAttribute('aria-label', view.words);
    // The pill's first words are simply there; later ones turn over, unless motion is reduced.
    if (!before || this.motion?.Motion.reduced || !this.motion?.Flap) this.flap.textContent = view.words;
    else this.motion.Flap.set(this.flap, view.words, { unit: 'word', label: view.words });
    this.shown = view;
    if (before && before.kind !== view.kind) this.announce(view);
  }

  build() {
    this.pill = CallDom.el('b', LOOKS.waiting, { attrs: { role: 'status', 'data-call': 'teacher-badge', 'data-call-supervision': '' } });
    // The words a sighted reader sees; the pill's own name is what a screen reader hears.
    this.flap = CallDom.el('span', 'ocs__flap', { attrs: { 'aria-hidden': 'true' } });
    this.pill.appendChild(this.flap);
    this.slot.appendChild(this.pill);
  }

  // A teacher arriving or the last one leaving is news, said once in the toasts' status region.
  announce(view) {
    const toasts = this.motion?.Toasts;
    if (!toasts) return;
    if (view.kind === 'waiting') toasts.show(this.words.left);
    else toasts.show(view.name ? CallModel.format(this.words.arrived, { name: view.name }) : view.words);
  }

  /**
   * What the badge says for the room's people: null when it doesn't belong in this call (not a
   * mentor hour and no mentor in it), otherwise {kind: 'waiting'|'here', words, name}. A service
   * in the call (a caption bot, a room device) is never the teacher.
   */
  static view(people, purpose, words) {
    const entries = Object.values(people !== null && typeof people === 'object' ? people : {})
      .filter((entry) => entry !== null && typeof entry === 'object' && entry.service !== true);
    const mentorIn = entries.some((entry) => CallRegistry.inAudience('mentors', { roles: Array.isArray(entry.roles) ? entry.roles : [] }));
    if (purpose !== 'board' && !mentorIn) return null;
    const teachers = entries.filter((entry) => entry.supervisor === true).map((entry) => (typeof entry.name === 'string' ? entry.name.trim() : ''));
    if (!teachers.length) return { kind: 'waiting', words: words.waiting, name: '' };
    const [name] = teachers;
    if (!name) return { kind: 'here', words: words.here_unnamed, name: '' };
    const said = teachers.length > 1 ? CallModel.format(words.here_more, { name, count: teachers.length - 1 }) : CallModel.format(words.here, { name });
    return { kind: 'here', words: said, name };
  }
}
