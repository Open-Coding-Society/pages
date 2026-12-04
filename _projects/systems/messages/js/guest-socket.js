// The guest stand-in for chat-socket.js. A guest's messages live in this browser
// (guest-store.js), so "live" means this tab and the browser's other tabs: GuestRelay hands
// each frame guest-api.js publishes to the listeners in this tab and, through a
// BroadcastChannel, to the other tabs. GuestSocket follows one topic at a time, with the
// same calls and the same frames as Spring's socket, so thread.js can't tell the two apart.

/**
 * Carries guest frames to every listener in this tab and in the browser's other tabs.
 */
export class GuestRelay {
  /** The BroadcastChannel's name. */
  static CHANNEL = 'ocs-messages-guest';

  #listeners = new Set();
  #channel;

  /**
   * @param {object} options
   * @param {BroadcastChannel|null} options.channel the browser's channel, or null for this tab only
   */
  constructor({ channel = null } = {}) {
    this.#channel = channel;
    if (channel) channel.onmessage = event => this.#deliver(event.data);
  }

  /**
   * A BroadcastChannel for the guest frames, or null where the browser has none.
   * @returns {BroadcastChannel|null}
   */
  static browserChannel() {
    try {
      return typeof BroadcastChannel === 'function' ? new BroadcastChannel(GuestRelay.CHANNEL) : null;
    } catch {
      return null;
    }
  }

  /**
   * Sends a frame on a topic. Listeners in this tab hear it after the current task, the way a
   * frame from Spring arrives after the request that caused it.
   * @param {string} topic '/topic/dm/{id}' or '/topic/group/{id}'
   * @param {object} frame
   */
  publish(topic, frame) {
    const packet = { topic, frame };
    setTimeout(() => this.#deliver(packet), 0);
    try {
      this.#channel?.postMessage(packet);
    } catch (error) {
      console.warn('Messages: could not tell the other tabs about a guest message', error);
    }
  }

  /**
   * @param {Function} listener listener({ topic, frame })
   * @returns {Function} stops listening
   */
  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Stops listening to the other tabs. */
  close() {
    this.#listeners.clear();
    if (this.#channel) {
      this.#channel.onmessage = null;
      this.#channel.close?.();
    }
  }

  #deliver(packet) {
    if (!packet || typeof packet.topic !== 'string') return;
    [...this.#listeners].forEach(listener => {
      try {
        listener(packet);
      } catch (error) {
        console.warn('Messages: a guest frame listener failed', error);
      }
    });
  }
}

/**
 * chat-socket.js's interface over a GuestRelay: connect, follow one topic, unfollow, disconnect.
 */
export class GuestSocket {
  #relay;
  #stop = null;
  #connected = false;

  /**
   * @param {object} options
   * @param {GuestRelay} options.relay
   */
  constructor({ relay }) {
    this.#relay = relay;
  }

  /** @returns {Promise<boolean>} always connects: the relay is in the page */
  async connect() {
    this.#connected = true;
    return true;
  }

  /**
   * Replaces the topic being followed. Does nothing before connect(), like Spring's socket.
   * @param {string} topic
   * @param {Function} onEvent onEvent(frame)
   */
  follow(topic, onEvent) {
    this.unfollow();
    if (!this.#connected) return;
    this.#stop = this.#relay.subscribe(packet => {
      if (packet.topic === topic) onEvent(packet.frame);
    });
  }

  /** Stops following the topic. */
  unfollow() {
    this.#stop?.();
    this.#stop = null;
  }

  /** Stops following and counts as offline. */
  disconnect() {
    this.unfollow();
    this.#connected = false;
  }

  /** @returns {boolean} */
  isConnected() {
    return this.#connected;
  }
}
