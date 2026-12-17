// What CallRoom (Galène) and MeshRoom (mesh) both say, said once: the events tools attach to
// (on(event, fn)), and how a person's entry in the room's people and an app message read.

const EVENTS = Object.freeze(['state', 'people', 'relay', 'fast', 'caption']);
const own = (object, key) => object !== null && typeof object === 'object' && Object.hasOwn(object, key);

/** The room classes' events: state (the envelope), people, relay (Spring's), fast (a peer's) and caption (Galène only). */
export class RoomEvents {
  static NAMES = EVENTS;

  constructor(owner) {
    this.owner = owner;
    this.listeners = new Map(EVENTS.map((event) => [event, new Set()]));
  }

  /** Calls fn(value) for each event; returns the way to stop. */
  on(event, fn) {
    if (!this.listeners.has(event)) throw new TypeError(`${this.owner}: there is no room event called ${event}`);
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event).delete(fn);
  }

  emit(event, value) {
    this.listeners.get(event).forEach((fn) => {
      try {
        fn(value);
      } catch (error) {
        console.warn(`Calls: a listener of the room's ${event} failed`, error);
      }
    });
  }

  clear() {
    this.listeners.forEach((set) => set.clear());
  }
}

/** A person's entry and an app message, read the same way on both transports. */
export class RoomPeople {
  /** Spring's entry for someone in the room's people (CallDirectory), or null when it hasn't listed them. */
  static entry(listed, identity) {
    const entry = own(listed, identity) ? listed[identity] : null;
    if (entry === null || typeof entry !== 'object') return null;
    return {
      name: typeof entry.name === 'string' ? entry.name : '',
      roles: Array.isArray(entry.roles) ? entry.roles.filter((role) => typeof role === 'string') : [],
      paused: entry.paused === true,
      onDisplay: entry.onDisplay === true,
      supervisor: entry.supervisor === true,
      service: entry.service === true,
      shareOnly: entry.shareOnly === true,
    };
  }

  /** Whether a teacher (a supervisor) is in the call now. */
  static supervisorPresent(listed) {
    return listed !== null && typeof listed === 'object' && Object.values(listed).some((entry) => entry?.supervisor === true);
  }

  /** Spring's relay message {channel, from, data, sentAt}, or null for anything else. */
  static relayMessage(value) {
    if (value === null || typeof value !== 'object' || typeof value.channel !== 'string') return null;
    return {
      channel: value.channel,
      from: typeof value.from === 'string' ? value.from : null,
      data: value.data ?? null,
      sentAt: typeof value.sentAt === 'string' ? value.sentAt : null,
    };
  }

  /** A peer's fast frame {channel, data} from `from`, or null. */
  static fastMessage(value, from) {
    if (value === null || typeof value !== 'object' || typeof value.channel !== 'string') return null;
    return { channel: value.channel, from: typeof from === 'string' ? from : null, data: value.data ?? null };
  }

  /** Whether a value is a room envelope (it has Spring's seq). */
  static isEnvelope(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) && Number.isSafeInteger(value.seq);
  }
}
