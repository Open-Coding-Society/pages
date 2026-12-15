// Live updates: Spring announces every change to a request on /topic/help-desk (a frame that
// names no one and quotes nothing), and the panel reloads what it shows. The socket is
// Messages' chat-socket.js, which the page hands in, so this module needs no ../ import.

/** Follows /topic/help-desk and calls back, at most once per burst of frames. */
export class HelpDeskLive {
  static TOPIC = '/topic/help-desk';
  static DELAY_MS = 400;

  #socket;
  #onChange;
  #setTimer;
  #clearTimer;
  #timer = null;

  /**
   * @param {object} options
   * @param {{connect: Function, follow: Function, disconnect: Function}|Promise|null} options.socket the socket, or
   *   a promise of it (the page loads Messages' chat-socket.js only when the Help Desk opens)
   * @param {Function} options.onChange called after frames arrive
   * @param {Function} [options.setTimer]
   * @param {Function} [options.clearTimer]
   */
  constructor({ socket, onChange, setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = timer => clearTimeout(timer) }) {
    this.#socket = socket;
    this.#onChange = onChange;
    this.#setTimer = setTimer;
    this.#clearTimer = clearTimer;
  }

  /** Connects and follows the topic. Resolves whether it is live; offline, the page still works. */
  async start() {
    let connected = false;
    try {
      this.#socket = await this.#socket;
      if (!this.#socket) return false;
      connected = await this.#socket.connect();
    } catch (error) {
      console.debug('Help Desk: live updates are off', error);
      this.#socket = null;
    }
    if (connected) this.#socket.follow(HelpDeskLive.TOPIC, this.#onFrame);
    return Boolean(connected);
  }

  /** Stops following and disconnects. */
  stop() {
    this.#clearTimer(this.#timer);
    if (typeof this.#socket?.disconnect === 'function') this.#socket.disconnect();
  }

  #onFrame = frame => {
    if (frame?.type !== 'help-request') return;
    this.#clearTimer(this.#timer);
    this.#timer = this.#setTimer(() => this.#onChange(frame), HelpDeskLive.DELAY_MS);
  };
}
