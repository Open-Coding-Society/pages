// The room's data in one store, from either room class: Galène's group data (Spring's setdata, its
// keys at the top level) or a mesh page's join answer and "room" frames. Spring numbers each envelope
// (seq); an older one arriving late is ignored. Lanes read their own section by name.
//
// {v: 1, seq, serverTime, people, hands, watchers, display, <a key per CallRoomStateSection>}

/** const state = new CallState(); state.follow(room); state.subscribe('hands', fn). */
export class CallState {
  constructor({ now = () => Date.now(), warn = (message, error) => console.warn(message, error) } = {}) {
    this.now = now;
    this.warn = warn;
    this.envelope = null;
    this.offset = 0;
    this.listeners = new Map(); // a section name or '*' -> Set of functions
  }

  /** Takes an envelope; false when it is not one or is older than the one held. */
  apply(envelope) {
    if (!CallState.isEnvelope(envelope)) return false;
    if (this.envelope && envelope.seq <= this.envelope.seq) return false;
    const before = this.envelope;
    this.envelope = envelope;
    const server = Date.parse(envelope.serverTime);
    if (Number.isFinite(server)) this.offset = server - this.now();
    const changed = new Set(Object.keys(envelope).filter((key) => !before || JSON.stringify(before[key]) !== JSON.stringify(envelope[key])));
    // A section that went away changed too.
    if (before) Object.keys(before).filter((key) => !Object.hasOwn(envelope, key)).forEach((key) => changed.add(key));
    changed.forEach((section) => this.tell(section, this.section(section)));
    this.tell('*', envelope);
    return true;
  }

  /**
   * Follows a room class's state events, from the envelope it already holds (lastState): a mesh page's join
   * answer comes before the call's session follows the room, and the last one in hears no room frame until
   * something changes. Gives back the way to stop.
   */
  follow(room) {
    const stop = room.on('state', (envelope) => this.apply(envelope));
    if (room.lastState) this.apply(room.lastState);
    return stop;
  }

  /**
   * One section of the room's data, from a CallState or from an envelope: CallPanelHost hands a panel's
   * update() the envelope (state.get()), while its context's state is the CallState itself.
   */
  static sectionOf(state, name) {
    if (typeof state?.section === 'function') return state.section(name);
    return state !== null && typeof state === 'object' && Object.hasOwn(state, name) ? state[name] : null;
  }

  /** The whole envelope, or null before the first. */
  get() {
    return this.envelope;
  }

  /** One section by name, or null. */
  section(name) {
    return this.envelope && Object.hasOwn(this.envelope, name) ? this.envelope[name] : null;
  }

  /** Calls fn(section) whenever that section changes ('*': every new envelope); returns unsubscribe. */
  subscribe(section, fn) {
    if (!this.listeners.has(section)) this.listeners.set(section, new Set());
    this.listeners.get(section).add(fn);
    return () => this.listeners.get(section)?.delete(fn);
  }

  /** Raised hands, in the order they went up. */
  get hands() {
    const hands = this.section('hands');
    return Array.isArray(hands) ? hands.filter((identity) => typeof identity === 'string') : [];
  }

  /** Where a shown screen goes now: room-tv, and watcher kinds such as lap-screen. */
  get destinations() {
    const destinations = this.section('display')?.destinations;
    return Array.isArray(destinations) ? destinations.filter((kind) => typeof kind === 'string') : [];
  }

  /** Server time minus this page's clock, in ms, from the newest envelope. */
  get serverOffset() {
    return this.offset;
  }

  /** Forgets everything (the call ended); listeners stay. */
  reset() {
    this.envelope = null;
    this.offset = 0;
  }

  tell(section, value) {
    this.listeners.get(section)?.forEach((fn) => {
      try {
        fn(value);
      } catch (error) {
        this.warn(`Calls: a listener of the room's ${section} failed`, error);
      }
    });
  }

  static isEnvelope(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      && (value.v === undefined || value.v === 1) && Number.isSafeInteger(value.seq);
  }
}
