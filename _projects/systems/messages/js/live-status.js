// The line between the message log and the composer of an open direct message:
// "Grace is typing…", or, under your newest message once they've read it, "Seen 7:42 PM".
//
// Spring sends both as small frames on /topic/dm/{id}/status (never on the message
// topic, which treats every frame as a message), and answers GET .../read-state with what
// everyone else has read. Typing is never stored: it shows for a few seconds after the
// last signal and goes away on its own, or the moment a message from that person arrives.
// Everything is drawn with textContent, so a name can't become markup.
import { fillText, withTexts } from './message-log.js';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/**
 * The typing and Seen line of one pane.
 */
export class LiveStatus {
  /**
   * What the line says. A host can word any of these through texts.
   * {name}, {first}, {second}, {names}, {count} and {when} are filled in.
   */
  static TEXTS = Object.freeze({
    typingOne: '{name} is typing…',
    typingTwo: '{first} and {second} are typing…',
    typingMany: 'Several people are typing…',
    seen: 'Seen',
    seenAt: 'Seen {when}',
    seenBy: 'Seen by {names}',
    seenByMore: 'Seen by {names} and {count} more',
  });

  /** How long after the last signal someone still counts as typing. */
  static TYPING_VISIBLE_MS = 6000;

  /** We send at most one typing signal this often. */
  static TYPING_SEND_INTERVAL_MS = 2500;

  /** The most names a group's Seen line spells out. */
  static MAX_SEEN_NAMES = 3;

  /**
   * "7:42 PM" today, "Mon 7:42 PM" within the last week, "Nov 26" after that. Local time,
   * spelled out here rather than through Intl so it reads the same everywhere.
   * @param {string|null} readAt when they read, as Spring sends it
   * @param {number} nowMs the time now
   * @returns {string} '' for a time that can't be read, so the line says just "Seen"
   */
  static formatSeenTime(readAt, nowMs) {
    const date = new Date(readAt);
    if (!readAt || Number.isNaN(date.getTime())) return '';
    const clock = `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
    const daysAgo = Math.round((startOfDay(new Date(nowMs)) - startOfDay(date)) / 86400000);
    if (daysAgo <= 0) return clock; // today (or a clock a little ahead of ours)
    if (daysAgo < 7) return `${WEEKDAYS[date.getDay()]} ${clock}`;
    return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  }

  #element;
  #api;
  #me;
  #lastMessage;
  #text;
  #now;
  #setTimer;
  #clearTimer;
  #openId = null;
  #generation = 0; // moves on with every open/close, so a late answer for an earlier chat is dropped
  #readStateLoaded = false; // "Seen" waits for Spring's answer: until then we can't tell who is in the chat
  #lastTypingSentAt = null;
  #typists = new Map(); // uid -> { name, timer }
  #readers = new Map(); // uid -> { name, lastReadMessageId, readAt }, for everyone but me

  /**
   * @param {object} options
   * @param {HTMLElement} options.element the line; hidden while it has nothing to say
   * @param {object} options.api the Messages api: dmTyping and dmReadState
   * @param {{uid: string}} options.me the signed-in account
   * @param {Function} [options.lastMessage] the newest message on screen, or null
   * @param {object} [options.texts] a host's wording for any of TEXTS
   * @param {Function} [options.now] the clock, which tests move by hand, as they do the timers
   * @param {Function} [options.setTimer]
   * @param {Function} [options.clearTimer]
   */
  constructor({
    element, api, me, lastMessage = () => null, texts = {},
    now = () => Date.now(),
    setTimer = (callback, ms) => setTimeout(callback, ms),
    clearTimer = handle => clearTimeout(handle),
  }) {
    this.#element = element;
    this.#api = api;
    this.#me = me;
    this.#lastMessage = lastMessage;
    this.#text = withTexts(LiveStatus.TEXTS, texts);
    this.#now = now;
    this.#setTimer = setTimer;
    this.#clearTimer = clearTimer;
  }

  /**
   * Starts the line for a direct message and asks what has been read.
   * @param {number|string} id the conversation
   */
  open(id) {
    this.#reset();
    this.#openId = id;
    this.#render();
    this.#loadReadState();
  }

  /** Empties the line: no direct message is open. */
  close() {
    this.#reset();
    this.#openId = null;
    this.#render();
  }

  /**
   * A status frame. Frames for another chat, from me, or of a kind we don't know are ignored.
   * @param {object} event { type, conversationId, uid, name, lastReadMessageId, readAt }
   */
  handle(event) {
    if (!event || typeof event !== 'object' || !this.#sameChat(event.conversationId)) return;
    if (!event.uid || event.uid === this.#me.uid) return;
    if (event.type === 'typing') {
      this.#showTyping(event.uid, event.name);
    } else if (event.type === 'read') {
      this.#advanceReader(event.uid, event.name, event.lastReadMessageId, event.readAt);
    } else {
      return;
    }
    this.#render();
  }

  /**
   * Sending a message ends the typing before it.
   * @param {{senderKey: string}} message the message that arrived
   */
  messageArrived(message) {
    if (message?.senderKey) this.#stopTyping(message.senderKey);
    this.#render();
  }

  /** Called on every keystroke in the composer; the server hears about it at most every 2.5 s. */
  noteTyping() {
    if (this.#openId === null) return;
    const at = this.#now();
    if (this.#lastTypingSentAt !== null && at - this.#lastTypingSentAt < LiveStatus.TYPING_SEND_INTERVAL_MS) return;
    this.#lastTypingSentAt = at;
    const failed = error => console.warn('Messages: could not send the typing signal', error);
    try {
      Promise.resolve(this.#api.dmTyping(this.#openId)).catch(failed);
    } catch (error) {
      failed(error);
    }
  }

  /** After a send the next keystroke may signal at once: the message ended the typing. */
  noteSent() {
    this.#lastTypingSentAt = null;
  }

  /** Draws the line again after the messages on screen changed. */
  refresh() {
    this.#render();
  }

  /** Asks Spring again, e.g. after the socket reconnects and frames may have been missed. */
  reload() {
    if (this.#openId !== null) this.#loadReadState();
  }

  /** Whether a frame's conversation is the open one. */
  #sameChat(id) {
    return this.#openId !== null && String(id) === String(this.#openId);
  }

  /** Whether I sent a message. */
  #isMine(message) {
    return message.isSelf === true || (message.senderKey !== undefined && message.senderKey === this.#me.uid);
  }

  /** Who is typing, in words, or ''. */
  #typingLine() {
    const names = [...this.#typists.values()].map(typist => typist.name);
    if (names.length === 0) return '';
    if (names.length === 1) return fillText(this.#text.typingOne, { name: names[0] });
    if (names.length === 2) return fillText(this.#text.typingTwo, { first: names[0], second: names[1] });
    return this.#text.typingMany;
  }

  /** Seen goes under your newest message, and only while it is the newest one on screen. */
  #seenLine() {
    const newest = this.#lastMessage();
    if (!this.#readStateLoaded || !newest || !newest.id || newest.deleted || !this.#isMine(newest)) return '';
    const seenBy = [...this.#readers.values()].filter(reader => reader.lastReadMessageId !== null
      && Number(reader.lastReadMessageId) >= Number(newest.id));
    if (seenBy.length === 0) return '';
    if (this.#readers.size >= 2) { // a group: names, no times
      const names = seenBy.slice(0, LiveStatus.MAX_SEEN_NAMES).map(reader => reader.name).join(', ');
      const more = seenBy.length - LiveStatus.MAX_SEEN_NAMES;
      return more > 0 ? fillText(this.#text.seenByMore, { names, count: more }) : fillText(this.#text.seenBy, { names });
    }
    // Rows saved before Spring recorded read times have no time: just "Seen".
    const when = LiveStatus.formatSeenTime(seenBy[0].readAt, this.#now());
    return when ? fillText(this.#text.seenAt, { when }) : this.#text.seen;
  }

  /** Writes the line; typing comes before Seen. */
  #render() {
    const typing = this.#openId !== null ? this.#typingLine() : '';
    const line = typing || (this.#openId !== null ? this.#seenLine() : '');
    this.#element.textContent = line;
    this.#element.hidden = !line;
    this.#element.classList.toggle('is-typing', Boolean(typing));
  }

  /** Forgets one person's typing and its timer. */
  #stopTyping(uid) {
    const typist = this.#typists.get(uid);
    if (!typist) return;
    this.#clearTimer(typist.timer);
    this.#typists.delete(uid);
  }

  /** Shows someone as typing; another signal starts the six seconds over. */
  #showTyping(uid, name) {
    this.#stopTyping(uid);
    const timer = this.#setTimer(() => {
      this.#typists.delete(uid);
      this.#render();
    }, LiveStatus.TYPING_VISIBLE_MS);
    this.#typists.set(uid, { name: name || uid, timer });
  }

  /**
   * A marker only moves forward, so a read-state answer that was slow can't undo a live
   * event that got there first. The same message read again only fills in a missing time.
   */
  #advanceReader(uid, name, lastReadMessageId, readAt) {
    const known = this.#readers.get(uid);
    const id = lastReadMessageId ?? null;
    if (!known) {
      this.#readers.set(uid, { name: name || uid, lastReadMessageId: id, readAt: readAt ?? null });
    } else if (id !== null && (known.lastReadMessageId === null || Number(id) > Number(known.lastReadMessageId))) {
      this.#readers.set(uid, { name: name || known.name, lastReadMessageId: id, readAt: readAt ?? null });
    } else if (id !== null && Number(id) === Number(known.lastReadMessageId) && !known.readAt && readAt) {
      known.readAt = readAt;
    }
  }

  /** Asks Spring what everyone else has read; a failure leaves the line without Seen. */
  async #loadReadState() {
    const ticket = this.#generation;
    const id = this.#openId;
    try {
      const markers = await this.#api.dmReadState(id);
      if (ticket !== this.#generation) return; // switched chats while this was on its way
      (Array.isArray(markers) ? markers : []).forEach(marker => this.#advanceReader(
        marker.uid, marker.name, marker.lastReadMessageId, marker.readAt,
      ));
      this.#readStateLoaded = true;
      this.#render();
    } catch (error) {
      console.warn('Messages: could not load who has read this conversation', error);
    }
  }

  /** Drops everything known about the chat that was open. */
  #reset() {
    this.#generation += 1;
    this.#typists.forEach(typist => this.#clearTimer(typist.timer));
    this.#typists.clear();
    this.#readers.clear();
    this.#readStateLoaded = false;
    this.#lastTypingSentAt = null;
  }
}
