// /dm for a visitor who isn't signed in: a random guest account whose conversations live in
// this browser. GuestMode puts together the pieces (guest-store.js, guest-api.js,
// guest-socket.js) so messages-page.js swaps three things, its api, its socket and `me`,
// and everything else on the page works as it does for a signed-in account.
import { GuestApi } from './guest-api.js';
import { GuestRelay, GuestSocket } from './guest-socket.js';
import { GuestStore } from './guest-store.js';

/**
 * A guest's Messages: their account, an api and a socket that never leave the browser.
 */
export class GuestMode {
  /** The guest account (GuestStore.identity()). */
  me;
  /** messages-api.js's calls, answered from this browser (GuestApi). */
  api;
  /** chat-socket.js's interface, over this browser's tabs (GuestSocket). */
  socket;

  #store;
  #relay;

  /**
   * Makes this tab's guest (the same one as last time, if there was one).
   * @param {object} options
   * @param {Storage|null} options.storage localStorage
   * @param {Storage|null} options.session sessionStorage
   * @param {BroadcastChannel|null} options.channel to reach the browser's other tabs
   * @param {Function} options.now () => Date
   * @param {Function} options.random () => a number in [0, 1)
   * @param {Function} options.setTimer setTimer(fn, ms)
   */
  constructor({ storage, session = null, channel = null, now = () => new Date(), random = Math.random, setTimer = undefined }) {
    this.#store = new GuestStore({ storage, session, now, random });
    this.#relay = new GuestRelay({ channel });
    this.me = this.#store.identity();
    this.api = new GuestApi({ store: this.#store, relay: this.#relay, me: this.me, now, ...(setTimer ? { setTimer } : {}) });
    this.socket = new GuestSocket({ relay: this.#relay });
  }

  /**
   * The browser's storage and a channel to its other tabs.
   * @returns {GuestMode}
   */
  static forBrowser() {
    return new GuestMode({ ...GuestStore.browserStorage(), channel: GuestRelay.browserChannel() });
  }

  /**
   * Calls listener after anything changes in any conversation, here or in another tab: the
   * sidebar's unread counts come from that, since the page follows only the open topic.
   * @param {Function} listener listener({ topic, frame })
   * @returns {Function} stops listening
   */
  onActivity(listener) {
    return this.#relay.subscribe(listener);
  }

  /** Makes another guest and makes this tab that guest (the page reloads after). */
  newGuest() {
    this.#store.newIdentity();
  }
}
