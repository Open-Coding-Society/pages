// Reactions: five of them, sent over the call's own fast channel (CallRelay.fast, so a busy class
// doesn't go through Spring), shown as a pill on the sender's tile for 3 seconds. People's live
// region says who reacted at most once every 10 seconds. Never on a TV; never saved.
import { CallModel } from './call-model.js';

/** new CallReactions({...}); send(id); destroy() when the call ends. show/hide draw the pill. */
export class CallReactions {
  // The words are data/calls.yml's reactions.<id>; icon is a Font Awesome name.
  static LIST = Object.freeze([
    Object.freeze({ id: 'thumbs', icon: 'fa-thumbs-up' }),
    Object.freeze({ id: 'clap', icon: 'fa-hands-clapping' }),
    Object.freeze({ id: 'heart', icon: 'fa-heart' }),
    Object.freeze({ id: 'laugh', icon: 'fa-face-laugh-beam' }),
    Object.freeze({ id: 'wow', icon: 'fa-face-surprise' }),
  ]);

  static HOLD_MS = 3000;

  static ANNOUNCE_EVERY_MS = 10000;

  constructor({
    relay, self, strings, show, hide, announce = () => {}, nameOf = () => '',
    timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) }, now = () => Date.now(),
  }) {
    this.relay = relay;
    this.self = self;
    this.t = strings.text;
    this.show = show;
    this.hide = hide;
    this.announce = announce;
    this.nameOf = nameOf;
    this.timers = timers;
    this.now = now;
    this.hiding = new Map(); // identity -> the timer that takes their pill away
    this.lastAnnounced = -Infinity;
    this.stop = relay.on('react', (message) => this.received(message));
  }

  static find(id) {
    return CallReactions.LIST.find((reaction) => reaction.id === id) ?? null;
  }

  /** The words for a reaction, from data/calls.yml. */
  static label(t, reaction) {
    return t.reactions[reaction.id];
  }

  /** Your reaction shows on your tile at once, then goes to everyone. */
  async send(id) {
    const reaction = CallReactions.find(id);
    if (!reaction) throw new TypeError(`there is no reaction called ${id}`);
    this.display(this.self, reaction);
    await this.relay.fast('react', { id });
  }

  destroy() {
    this.stop?.();
    this.stop = null;
    this.hiding.forEach((timer) => this.timers.clear(timer));
    this.hiding.clear();
  }

  received({ from, data }) {
    if (typeof from !== 'string' || !from || from === this.self) return;
    const reaction = CallReactions.find(data?.id);
    if (!reaction) return;
    this.display(from, reaction);
    this.tell(from);
  }

  // A new reaction from someone replaces theirs and starts its 3 seconds again.
  display(identity, reaction) {
    if (this.hiding.has(identity)) this.timers.clear(this.hiding.get(identity));
    this.show(identity, reaction);
    this.hiding.set(identity, this.timers.set(() => {
      this.hiding.delete(identity);
      this.hide(identity);
    }, CallReactions.HOLD_MS));
  }

  tell(identity) {
    const now = this.now();
    if (now - this.lastAnnounced < CallReactions.ANNOUNCE_EVERY_MS) return;
    this.lastAnnounced = now;
    this.announce(CallModel.format(this.t.reacted, { name: this.nameOf(identity) || this.t.someone }));
  }
}
