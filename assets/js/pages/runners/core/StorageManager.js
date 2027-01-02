/** What a runner saves in the browser. On a shared computer, each student's work has their user ID in front of its key. */
export class StorageManager {
  static #OWNER_KEY = 'runnersSaveAs';
  static #owner; // whose work this page shows: a user ID, or 'guest' after a logout

  /**
   * The site header calls this before the runners start, so before Flask says who is signed in:
   * the work shown is that of the last student it named.
   * @param {Iterable<HTMLElement>} runners every element with data-storage-key
   */
  static startPage(runners) {
    this.#owner = localStorage.getItem(this.#OWNER_KEY) ?? 'guest';
    runners.forEach(({ dataset }) => { dataset.storageKey = `${this.#owner}:${dataset.storageKey}`; });
    if (this.#owner === 'guest') return;
    // What a student did before signing in becomes theirs, but never replaces what they have.
    Object.keys(localStorage).filter((key) => key.startsWith('guest:')).forEach((key) => {
      localStorage[this.#owner + key.slice('guest'.length)] ??= localStorage[key];
      localStorage.removeItem(key);
    });
  }

  /** Remembers who is signed in. Returns true when startPage used another ID, so the page's runners need a reload. */
  static signIn(uid) {
    if (uid === this.#owner) return false;
    localStorage.setItem(this.#OWNER_KEY, uid);
    return true;
  }

  static signOut() {
    localStorage.removeItem(this.#OWNER_KEY);
  }

  /** @param {string} storageKey the runner's dataset.storageKey, which already has the ID in front */
  constructor(storageKey = '') {
    this.storageKey = storageKey;
  }

  get(fallback = '') {
    if (!this.storageKey) return fallback;
    const storedValue = localStorage.getItem(this.storageKey);
    return storedValue !== null ? storedValue : fallback;
  }

  save(value = '') {
    if (this.storageKey) {
      localStorage.setItem(this.storageKey, value);
    }
    return value;
  }

  clear() {
    if (this.storageKey) {
      localStorage.removeItem(this.storageKey);
    }
  }
}

export default StorageManager;
