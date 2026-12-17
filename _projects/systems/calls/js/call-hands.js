// Raised hands. Spring keeps their order in the room's state (the hands section, identities in the
// order the hands went up), so every page shows the same 1st, 2nd and 3rd; this class reads that
// order, words each place ("Hand up · 2nd"), sends raise and lower on the hand relay channel, and
// says each new raise once, politely. Hands are never saved.
import { CallModel } from './call-model.js';

const ORDINALS = new Intl.PluralRules('en', { type: 'ordinal' });

/** new CallHands({relay, self, strings, announce}); update(state.hands, names) on every state. */
export class CallHands {
  constructor({ relay, self, strings, announce = () => {} }) {
    this.relay = relay;
    this.self = self;
    this.t = strings.text;
    this.announce = announce;
    this.order = [];
  }

  /** "1st", "22nd", "13th": English ordinals from data/calls.yml's ordinal words. */
  static ordinal(t, n) {
    const form = ORDINALS.select(n);
    return CallModel.format(t.ordinal[form] ?? t.ordinal.other, { n });
  }

  /** "Hand up · 1st" for the first hand up. */
  static label(t, position) {
    return CallModel.format(t.hand_up, { order: CallHands.ordinal(t, position) });
  }

  /** Whether your own hand is up, as the room last said. */
  get raised() {
    return this.order.includes(this.self);
  }

  /** 1 for the first hand up, null for someone whose hand is down. */
  position(identity) {
    const index = this.order.indexOf(identity);
    return index < 0 ? null : index + 1;
  }

  labelFor(identity) {
    const position = this.position(identity);
    return position === null ? null : CallHands.label(this.t, position);
  }

  /** People with their hands up first, in the order they went up; the rest keep their order. */
  sortFirst(people) {
    const rank = (person) => this.position(person.identity) ?? Number.MAX_SAFE_INTEGER;
    return people.map((person, index) => ({ person, index }))
      .sort((a, b) => rank(a.person) - rank(b.person) || a.index - b.index)
      .map(({ person }) => person);
  }

  /** The room's hands, newest state; names maps identities to names for the announcement. */
  update(hands, names = {}) {
    const before = new Set(this.order);
    this.order = Array.isArray(hands) ? hands.filter((identity) => typeof identity === 'string' && identity) : [];
    this.order
      .filter((identity) => !before.has(identity) && identity !== this.self)
      .forEach((identity) => this.announce(CallModel.format(this.t.hand_raised, { name: names[identity] || this.t.someone })));
  }

  /** Your Hand button and H: raise it, or lower it when it is up. */
  toggle() {
    return this.relay.send('hand', { action: this.raised ? 'lower' : 'raise' });
  }

  /** A teacher lowers one person's hand. */
  lowerFor(identity) {
    return this.relay.send('hand', { action: 'lower', identity });
  }

  /** A teacher lowers every hand. */
  lowerAll() {
    return this.relay.send('hand', { action: 'lower-all' });
  }
}
