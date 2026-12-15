// Notifications on the page: what changed in your own requests since you last looked. A
// match also sends a direct message (Messages' bell and a push to your phone, from Spring);
// this is the Help Desk's own count, kept per account in this browser.

/** What changed in your requests since you last looked. */
export class HelpDeskNotices {
  static KEY_PREFIX = 'ocs-help-desk-seen:';

  #storage;
  #key;

  /**
   * @param {object} options
   * @param {string} options.uid the signed-in account
   * @param {Storage|null} [options.storage] localStorage, or a stand-in; null keeps nothing
   */
  constructor({ uid, storage = globalThis.localStorage ?? null }) {
    this.#storage = storage;
    this.#key = `${HelpDeskNotices.KEY_PREFIX}${uid}`;
  }

  /**
   * The changes worth telling you about: a request of yours that was matched, released or
   * resolved by someone, and a request you were matched to that you haven't seen yet.
   * @param {{requested: object[], helping: object[]}} mine
   * @returns {{id: string, text: string}[]}
   */
  changes(mine) {
    const seen = this.#read();
    const notes = [];
    for (const request of mine?.requested || []) {
      const before = seen[request.id];
      // A request this browser never saw (asked from another device) is news only once matched.
      if (before === request.status || (!before && request.status !== 'matched')) continue;
      if (request.status === 'matched') {
        notes.push({ id: request.id, text: `${request.helper?.name || 'Someone'} is helping with “${request.part}”. Open the chat to start.` });
      } else if (request.status === 'open' && before === 'matched') {
        notes.push({ id: request.id, text: `Your request about “${request.part}” is back on the board.` });
      } else if (request.status === 'resolved') {
        notes.push({ id: request.id, text: `Your request about “${request.part}” was marked resolved.` });
      }
    }
    for (const request of mine?.helping || []) {
      if (request.status === 'matched' && !seen[request.id]) {
        notes.push({ id: request.id, text: `You’re helping ${request.requester?.name || 'a classmate'} with “${request.part}”.` });
      }
    }
    return notes;
  }

  /** Remembers every request's status as seen. */
  markSeen(mine) {
    const seen = {};
    [...(mine?.requested || []), ...(mine?.helping || [])].forEach(request => { seen[request.id] = request.status; });
    try {
      this.#storage?.setItem(this.#key, JSON.stringify(seen));
    } catch {
      // Storage full or blocked: the count just shows again next time.
    }
  }

  /**
   * Records requests you just made or joined as seen, so your own action is never news.
   * @param {object} request
   */
  noteOwn(request) {
    if (!request?.id) return;
    const seen = this.#read();
    seen[request.id] = request.status;
    try {
      this.#storage?.setItem(this.#key, JSON.stringify(seen));
    } catch {
      // As above.
    }
  }

  #read() {
    try {
      const value = JSON.parse(this.#storage?.getItem(this.#key) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch {
      return {};
    }
  }
}
