// "Alex is typing…": the line under the composer that says who else is writing in the open
// conversation, and the signals this browser sends while you write.
//
// Spring sends a typing frame at most once every two seconds per person (DirectMessageService
// and GroupChatTypingService), and this page repeats its own a little slower than that, so a
// person stays on the line while frames keep coming and drops off a few seconds after they stop.
// A "stopped" frame, or a message from them, takes them off at once.

/** Who is typing in the open conversation, drawn into one element. */
export class TypingIndicator {
  /** How long a person stays on the line after their last typing frame. */
  static EXPIRE_MS = 6000;

  /** The words the line uses; a host may pass its own for any of them. */
  static TEXTS = Object.freeze({
    typingOne: '{name} is typing…',
    typingTwo: '{first} and {second} are typing…',
    typingMany: 'Several people are typing…',
  });

  #element;
  #label;
  #text;
  #expireMs;
  #setTimer;
  #clearTimer;
  #people = new Map(); // key → { name, timer }

  /**
   * @param {object} options
   * @param {HTMLElement} options.element where the line is drawn; it is hidden while nobody types
   * @param {object} [options.texts] wording for typingOne, typingTwo and typingMany
   * @param {number} [options.expireMs] how long one frame keeps a person on the line
   * @param {Function} [options.setTimer] setTimeout, or a stand-in for tests
   * @param {Function} [options.clearTimer] clearTimeout, or a stand-in for tests
   */
  constructor({
    element, texts = {}, expireMs = TypingIndicator.EXPIRE_MS,
    setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = timer => clearTimeout(timer),
  }) {
    this.#element = element;
    this.#text = { ...TypingIndicator.TEXTS, ...texts };
    this.#expireMs = expireMs;
    this.#setTimer = setTimer;
    this.#clearTimer = clearTimer;
    element.classList.add('dm__typing');
    element.setAttribute('role', 'status');
    element.setAttribute('aria-live', 'polite');
    const dots = document.createElement('span');
    dots.className = 'dm__typing-dots';
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'dm__typing-dot';
      dots.appendChild(dot);
    }
    this.#label = document.createElement('span');
    this.#label.className = 'dm__typing-text';
    element.replaceChildren(dots, this.#label);
    this.#render();
  }

  /**
   * The sentence for these names, in the order they started typing.
   * @param {string[]} names
   * @param {object} [texts] wording, as the constructor takes it
   * @returns {string} '' when nobody is typing
   */
  static describe(names, texts = TypingIndicator.TEXTS) {
    const text = { ...TypingIndicator.TEXTS, ...texts };
    if (!names.length) return '';
    if (names.length === 1) return text.typingOne.replace('{name}', names[0]);
    if (names.length === 2) return text.typingTwo.replace('{first}', names[0]).replace('{second}', names[1]);
    return text.typingMany;
  }

  /**
   * Shows that someone is typing, or keeps them shown a while longer.
   * @param {string} key their uid in a DM or display name in a group
   * @param {string} name what the line calls them
   */
  show(key, name) {
    if (!key) return;
    const known = this.#people.get(key);
    if (known) this.#clearTimer(known.timer);
    const timer = this.#setTimer(() => this.hide(key), this.#expireMs);
    this.#people.set(key, { name: name || key, timer });
    if (!known) this.#render();
  }

  /**
   * Takes someone off the line: they stopped, sent their message or went quiet.
   * @param {string} key
   */
  hide(key) {
    const known = this.#people.get(key);
    if (!known) return;
    this.#clearTimer(known.timer);
    this.#people.delete(key);
    this.#render();
  }

  /** Empties the line, as when another conversation opens. */
  clear() {
    this.#people.forEach(({ timer }) => this.#clearTimer(timer));
    this.#people.clear();
    this.#render();
  }

  /** @returns {string[]} the names on the line, in the order they started typing */
  names() {
    return [...this.#people.values()].map(person => person.name);
  }

  /** Stops every timer; the host removes the element. */
  destroy() {
    this.clear();
  }

  #render() {
    const sentence = TypingIndicator.describe(this.names(), this.#text);
    this.#label.textContent = sentence;
    this.#element.hidden = !sentence;
  }
}

/**
 * The signals this browser sends while you write: "typing" when you start and again every
 * few seconds while you go on, and "stopped" when you clear the box or pause. A sent message
 * needs no stop: everyone takes you off the line when it arrives.
 */
export class TypingSignal {
  /** How often "typing" is sent again while you keep typing; Spring drops anything faster than 2 s. */
  static REPEAT_MS = 3000;
  /** A pause this long counts as having stopped. */
  static IDLE_MS = 5000;

  #send;
  #now;
  #setTimer;
  #clearTimer;
  #repeatMs;
  #idleMs;
  #target = null; // { kind, id } the signals are about
  #lastSent = null; // when "typing" last went out, or null when it hasn't since the last stop
  #idleTimer = null;
  #refused = new Set(); // conversations that refused a signal (a mentor rule): none are sent there again

  /**
   * @param {object} options
   * @param {Function} options.send (kind, id, typing) => Promise, the request for one signal
   * @param {Function} [options.now] Date.now, or a stand-in for tests
   * @param {Function} [options.setTimer] setTimeout, or a stand-in for tests
   * @param {Function} [options.clearTimer] clearTimeout, or a stand-in for tests
   * @param {number} [options.repeatMs]
   * @param {number} [options.idleMs]
   */
  constructor({
    send, now = () => Date.now(), setTimer = (callback, ms) => setTimeout(callback, ms),
    clearTimer = timer => clearTimeout(timer), repeatMs = TypingSignal.REPEAT_MS, idleMs = TypingSignal.IDLE_MS,
  }) {
    this.#send = send;
    this.#now = now;
    this.#setTimer = setTimer;
    this.#clearTimer = clearTimer;
    this.#repeatMs = repeatMs;
    this.#idleMs = idleMs;
  }

  /**
   * Points the signals at another conversation, telling the last one you stopped.
   * @param {{kind: string, id: (string|number)}|null} target
   */
  setTarget(target) {
    const same = target && this.#target && target.kind === this.#target.kind && String(target.id) === String(this.#target.id);
    if (same) return;
    this.stop();
    this.#target = target ? { kind: target.kind, id: target.id } : null;
  }

  /**
   * Called on every change to the composer.
   * @param {boolean} hasText whether anything is in the box now
   */
  noteInput(hasText) {
    if (!this.#target || this.#isRefused(this.#target)) return;
    if (!hasText) {
      this.stop();
      return;
    }
    const now = this.#now();
    if (this.#lastSent === null || now - this.#lastSent >= this.#repeatMs) {
      this.#lastSent = now;
      this.#post(this.#target, true);
    }
    this.#clearTimer(this.#idleTimer);
    this.#idleTimer = this.#setTimer(() => this.stop(), this.#idleMs);
  }

  /** Says you stopped, if "typing" went out since the last stop. */
  stop() {
    this.#clearTimer(this.#idleTimer);
    this.#idleTimer = null;
    if (this.#lastSent === null || !this.#target) return;
    this.#lastSent = null;
    this.#post(this.#target, false);
  }

  /** Forgets a "typing" without sending a stop: the message that was just sent says it. */
  reset() {
    this.#clearTimer(this.#idleTimer);
    this.#idleTimer = null;
    this.#lastSent = null;
  }

  /** Says you stopped and sends nothing more. */
  destroy() {
    this.stop();
    this.#target = null;
  }

  #isRefused(target) {
    return this.#refused.has(`${target.kind}:${target.id}`);
  }

  // A signal is a nicety: a failure is never shown, and a refusal (403) ends them for that chat.
  #post(target, typing) {
    let request;
    try {
      request = this.#send(target.kind, target.id, typing);
    } catch (error) {
      console.debug('Messages: the typing signal was not sent', error);
      return;
    }
    Promise.resolve(request).catch(error => {
      if (error?.status === 403) this.#refused.add(`${target.kind}:${target.id}`);
      console.debug('Messages: the typing signal was not sent', error);
    });
  }
}
