// What a guest's Messages keep in this browser: the guest's own account, the people and
// groups a guest can talk to, and every message, reaction and shared file, as one JSON
// document in localStorage. Every change reads the document fresh and writes it back, so two
// tabs of the same browser share one copy. Nothing here leaves the browser: guest-api.js is
// the only reader, and it never calls Spring or Flask.
//
// Which guest a tab is stays in sessionStorage (falling back to localStorage), so a second tab
// can become another guest and the two can message each other.

const ANIMALS = Object.freeze([
  'Otter', 'Falcon', 'Panda', 'Koala', 'Lynx', 'Heron', 'Gecko', 'Bison', 'Orca', 'Raven',
  'Tiger', 'Moose', 'Quokka', 'Ibis', 'Marten', 'Puffin', 'Wombat', 'Yak', 'Narwhal', 'Fox',
]);

// The practice partner every guest can message: it answers with tips (guest-api.js).
const HELPER = Object.freeze({ id: 1, uid: 'ocs-chat-helper', name: 'OCS Chat Helper', roles: [], bot: true });
const LOUNGE_NAME = 'Guest Lounge';

/**
 * A guest's Messages data in this browser's localStorage.
 */
export class GuestStore {
  /** The localStorage key of the shared document. */
  static KEY = 'ocs-messages-guest:v1';
  /** Where a tab remembers which guest it is. */
  static IDENTITY_KEY = 'ocs-messages-guest-identity';
  /** The helper bot every guest can message. */
  static HELPER = HELPER;
  /** The group every guest is put in. */
  static LOUNGE_NAME = LOUNGE_NAME;

  #storage;
  #session;
  #now;
  #random;
  #memory = null; // the document when the browser keeps no storage (a private window)

  /**
   * @param {object} options
   * @param {Storage|null} options.storage localStorage, or null to keep everything in memory
   * @param {Storage|null} options.session sessionStorage: which guest this tab is
   * @param {Function} options.now () => Date
   * @param {Function} options.random () => a number in [0, 1), for guest names
   */
  constructor({ storage, session = null, now = () => new Date(), random = Math.random }) {
    this.#storage = storage;
    this.#session = session;
    this.#now = now;
    this.#random = random;
  }

  /**
   * The browser's localStorage and sessionStorage, or nulls where they can't be used.
   * @returns {{storage: Storage|null, session: Storage|null}}
   */
  static browserStorage() {
    const usable = name => {
      try {
        const store = window[name];
        const probe = '__ocs_probe__';
        store.setItem(probe, '1');
        store.removeItem(probe);
        return store;
      } catch {
        return null;
      }
    };
    return { storage: usable('localStorage'), session: usable('sessionStorage') };
  }

  /**
   * A guest's display name: an animal and four digits ("Guest Otter 4821").
   * @param {Function} random () => a number in [0, 1)
   * @returns {string}
   */
  static guestName(random = Math.random) {
    const animal = ANIMALS[Math.floor(random() * ANIMALS.length) % ANIMALS.length];
    const digits = String(1000 + Math.floor(random() * 9000)).slice(0, 4);
    return `Guest ${animal} ${digits}`;
  }

  /**
   * The document as stored, or a new one with the helper and the lounge in it.
   * @returns {object}
   */
  read() {
    const raw = this.#storage ? this.#storage.getItem(GuestStore.KEY) : this.#memory;
    if (raw) {
      try {
        const data = JSON.parse(raw);
        if (data && data.version === 1) return data;
      } catch (error) {
        console.warn('Messages: the guest data in this browser could not be read, so it starts over', error);
      }
    }
    return this.#seed();
  }

  /**
   * Saves the document. Throws a typed error when the browser's storage is full, so a send
   * says so instead of seeming to work.
   * @param {object} data
   */
  write(data) {
    const raw = JSON.stringify(data);
    if (!this.#storage) {
      this.#memory = raw;
      return;
    }
    try {
      this.#storage.setItem(GuestStore.KEY, raw);
    } catch (error) {
      throw Object.assign(new Error('This browser has no room left for guest messages'), {
        status: 507, reason: 'guest_storage_full', cause: error,
      });
    }
  }

  /**
   * Reads, changes and saves the document in one step.
   * @param {Function} change change(data) edits data in place and returns what the caller wants
   * @returns {*} what change returned
   */
  update(change) {
    const data = this.read();
    const result = change(data);
    this.write(data);
    return result;
  }

  /**
   * The next id for a kind of record ('person', 'group', 'conversation', 'message').
   * @param {object} data the document being changed
   * @param {string} kind
   * @returns {number}
   */
  static nextId(data, kind) {
    data.nextIds[kind] = (data.nextIds[kind] || 0) + 1;
    return data.nextIds[kind];
  }

  /**
   * This tab's guest, made (and put in the lounge) on the first visit.
   * @returns {object} the person: { id, uid, name, roles: [], guest: true }
   */
  identity() {
    const remembered = this.#readIdentity();
    const data = this.read();
    const known = remembered && data.people.find(person => person.uid === remembered);
    if (known) {
      this.#rememberIdentity(known.uid);
      return { ...known };
    }
    return this.newIdentity();
  }

  /**
   * Makes another guest and makes this tab that guest. The guests made before stay in the
   * directory, so they can be messaged.
   * @returns {object} the new person
   */
  newIdentity() {
    const person = this.update(data => {
      const id = GuestStore.nextId(data, 'person');
      const created = {
        id, uid: `guest-${id}-${Math.floor(this.#random() * 1e6).toString(36)}`,
        name: GuestStore.guestName(this.#random), roles: [], guest: true, joinedAt: this.#now().toISOString(),
      };
      data.people.push(created);
      const lounge = data.groups.find(group => group.name === LOUNGE_NAME);
      if (lounge && !lounge.memberIds.includes(id)) lounge.memberIds.push(id);
      // A chat with the helper, so a new guest has someone to talk to straight away.
      const conversationId = GuestStore.nextId(data, 'conversation');
      data.conversations.push({ id: conversationId, participantIds: [HELPER.id, id] });
      data.messages[`dm:${conversationId}`] = [GuestStore.#helperWelcome(data, created, this.#now())];
      return created;
    });
    this.#rememberIdentity(person.uid);
    return { ...person };
  }

  #readIdentity() {
    try {
      return this.#session?.getItem(GuestStore.IDENTITY_KEY) || this.#storage?.getItem(GuestStore.IDENTITY_KEY) || null;
    } catch {
      return null;
    }
  }

  #rememberIdentity(uid) {
    try {
      this.#session?.setItem(GuestStore.IDENTITY_KEY, uid);
      this.#storage?.setItem(GuestStore.IDENTITY_KEY, uid);
    } catch (error) {
      console.warn('Messages: could not remember which guest this is', error);
    }
  }

  #seed() {
    const now = this.#now().toISOString();
    return {
      version: 1,
      nextIds: { person: HELPER.id, group: 1, conversation: 0, message: 1 },
      people: [{ ...HELPER }],
      groups: [{ id: 1, name: LOUNGE_NAME, course: '', period: '', memberIds: [HELPER.id] }],
      conversations: [],
      messages: {
        'group:1': [{
          id: 1, authorId: HELPER.id, sentAt: now, edited: false, image: null,
          body: '<p>Welcome to the Guest Lounge 👋 Everything here stays in this browser.</p>'
            + '<p>Try a thread (hover a message and press the speech bubble), @mention someone, react, '
            + 'or type <b>/</b> for commands. Open a second tab and press <b>New guest</b> to chat with yourself.</p>',
        }],
      },
      reactions: {},
      reads: {},
      files: {},
    };
  }

  static #helperWelcome(data, guest, now) {
    return {
      id: GuestStore.nextId(data, 'message'), authorId: HELPER.id, sentAt: now.toISOString(), edited: false, image: null,
      body: `<p>Hi ${guest.name.replace(/[<>&]/g, '')}! I’m a practice partner. Message me anything and I’ll answer with a tip.</p>`,
    };
  }
}
