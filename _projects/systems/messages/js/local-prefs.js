// What /dm remembers for you in this browser, by account: half-written messages (drafts),
// starred conversations and saved messages. None of it goes to Spring: like Slack's own
// drafts, they belong to the browser you wrote them in. A browser that keeps no storage
// (a private window) keeps them in memory until the page closes.

/**
 * A small JSON store under one key per account in localStorage.
 */
export class LocalPrefs {
  #storage;
  #prefix;
  #memory = new Map();

  /**
   * @param {object} options
   * @param {Storage|null} options.storage localStorage, or null for memory only
   * @param {string} options.account whose they are (a uid)
   */
  constructor({ storage, account }) {
    if (!account) throw new TypeError('LocalPrefs: account is required, so one person’s drafts never show for another');
    this.#storage = storage;
    this.#prefix = `ocs-messages:${account}:`;
  }

  /**
   * The browser's localStorage, or null where it can't be used (a private window).
   * @returns {Storage|null}
   */
  static browserStorage() {
    try {
      const storage = window.localStorage;
      storage.setItem('__ocs_probe__', '1');
      storage.removeItem('__ocs_probe__');
      return storage;
    } catch {
      return null;
    }
  }

  /**
   * @param {string} name
   * @param {*} fallback what to answer when nothing is kept or it can't be read
   * @returns {*}
   */
  get(name, fallback) {
    const key = this.#prefix + name;
    if (!this.#storage) return this.#memory.has(key) ? this.#memory.get(key) : fallback;
    try {
      const raw = this.#storage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  /**
   * @param {string} name
   * @param {*} value anything JSON can hold; undefined removes it
   */
  set(name, value) {
    const key = this.#prefix + name;
    if (!this.#storage) {
      if (value === undefined) this.#memory.delete(key);
      else this.#memory.set(key, value);
      return;
    }
    try {
      if (value === undefined) this.#storage.removeItem(key);
      else this.#storage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // A full storage loses a draft or a star, not a message, so the page goes on.
      console.warn(`Messages: could not remember ${name} in this browser`, error);
    }
  }
}

const conversationKey = (kind, id) => `${kind}:${id}`;

/**
 * A half-written message for each conversation, kept as you type and put back when you
 * return to it. onChange(kind, id, hasDraft) lets the sidebar mark the conversation.
 */
export class Drafts {
  #prefs;
  #onChange;

  /**
   * @param {object} options
   * @param {LocalPrefs} options.prefs
   * @param {Function} options.onChange onChange(kind, id, hasDraft)
   */
  constructor({ prefs, onChange = () => {} }) {
    this.#prefs = prefs;
    this.#onChange = onChange;
  }

  /** @param {Function} listener replaces onChange */
  set onChange(listener) {
    this.#onChange = listener;
  }

  /** @returns {string} the draft's HTML, or '' */
  get(kind, id) {
    const all = this.#prefs.get('drafts', {});
    return typeof all[conversationKey(kind, id)] === 'string' ? all[conversationKey(kind, id)] : '';
  }

  /**
   * Keeps a draft; an empty one (only tags and spaces) is forgotten.
   * @param {string} kind
   * @param {number|string} id
   * @param {string} html
   */
  set(kind, id, html) {
    const all = this.#prefs.get('drafts', {});
    const key = conversationKey(kind, id);
    const empty = !String(html || '').replace(/<[^>]*>|&nbsp;|\s/g, '');
    const had = Boolean(all[key]);
    if (empty) delete all[key];
    else all[key] = String(html);
    if (empty && !had) return;
    this.#prefs.set('drafts', all);
    if (had !== !empty) this.#onChange(kind, id, !empty);
  }

  /** Forgets a conversation's draft (it was sent). */
  clear(kind, id) {
    this.set(kind, id, '');
  }

  /** @returns {Set<string>} 'kind:id' of every conversation with a draft */
  keys() {
    return new Set(Object.keys(this.#prefs.get('drafts', {})));
  }
}

/**
 * Starred conversations, which the sidebar lists first.
 */
export class Starred {
  #prefs;

  /** @param {{prefs: LocalPrefs}} options */
  constructor({ prefs }) {
    this.#prefs = prefs;
  }

  /** @returns {Set<string>} 'kind:id' of each starred conversation */
  keys() {
    return new Set(this.#prefs.get('starred', []));
  }

  /** @returns {boolean} */
  has(kind, id) {
    return this.keys().has(conversationKey(kind, id));
  }

  /**
   * Stars or unstars a conversation.
   * @returns {boolean} whether it is starred now
   */
  toggle(kind, id) {
    const keys = this.keys();
    const key = conversationKey(kind, id);
    if (keys.has(key)) keys.delete(key);
    else keys.add(key);
    this.#prefs.set('starred', [...keys]);
    return keys.has(key);
  }
}

/**
 * Messages saved for later (Slack's "Save for later"): enough of each to list it and open it
 * again, newest saved first.
 */
export class SavedItems {
  /** At most this many are kept; saving another forgets the oldest. */
  static LIMIT = 200;

  #prefs;
  #now;

  /**
   * @param {object} options
   * @param {LocalPrefs} options.prefs
   * @param {Function} options.now () => Date
   */
  constructor({ prefs, now = () => new Date() }) {
    this.#prefs = prefs;
    this.#now = now;
  }

  /** @returns {Array<object>} { kind, conversationId, conversationName, messageId, sender, excerpt, sentAt, savedAt } */
  list() {
    const items = this.#prefs.get('saved', []);
    return Array.isArray(items) ? items : [];
  }

  /** @returns {boolean} whether that message is saved */
  has(kind, conversationId, messageId) {
    return this.list().some(item => SavedItems.#same(item, kind, conversationId, messageId));
  }

  /**
   * Saves a message, or forgets it if it was saved.
   * @param {object} item { kind, conversationId, conversationName, messageId, sender, excerpt, sentAt }
   * @returns {boolean} whether it is saved now
   */
  toggle(item) {
    const { kind, conversationId, messageId } = item;
    if (!kind || conversationId === undefined || !messageId) throw new TypeError('SavedItems.toggle: kind, conversationId and messageId are required');
    const items = this.list();
    const kept = items.filter(each => !SavedItems.#same(each, kind, conversationId, messageId));
    if (kept.length !== items.length) {
      this.#prefs.set('saved', kept);
      return false;
    }
    const saved = {
      kind, conversationId, messageId: String(messageId),
      conversationName: String(item.conversationName || ''), sender: String(item.sender || ''),
      excerpt: String(item.excerpt || '').slice(0, 200), sentAt: item.sentAt || null, savedAt: this.#now().toISOString(),
    };
    this.#prefs.set('saved', [saved, ...kept].slice(0, SavedItems.LIMIT));
    return true;
  }

  /** Forgets one saved message. */
  remove(kind, conversationId, messageId) {
    this.#prefs.set('saved', this.list().filter(each => !SavedItems.#same(each, kind, conversationId, messageId)));
  }

  static #same(item, kind, conversationId, messageId) {
    return item.kind === kind && String(item.conversationId) === String(conversationId) && String(item.messageId) === String(messageId);
  }
}
