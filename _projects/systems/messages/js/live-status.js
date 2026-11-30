// The line between the message log and the composer of an open direct message:
// "Grace is typing…", or, under your newest message once they've read it, "Seen 7:42 PM".
//
// Spring sends both as small frames on /topic/dm/{id}/status (never on the message
// topic, which treats every frame as a message), and answers GET .../read-state with what
// everyone else has read. Typing is never stored: it shows for a few seconds after the
// last signal and goes away on its own, or the moment a message from that person arrives.
// Everything is drawn with textContent, so a name can't become markup.
import { fillText, withTexts } from './message-log.js';

// What the line says. A host can word any of these through `texts`.
// {name}, {first}, {second}, {names}, {count} and {when} are filled in.
export const LIVE_TEXTS = Object.freeze({
  typingOne: '{name} is typing…',
  typingTwo: '{first} and {second} are typing…',
  typingMany: 'Several people are typing…',
  seen: 'Seen',
  seenAt: 'Seen {when}',
  seenBy: 'Seen by {names}',
  seenByMore: 'Seen by {names} and {count} more',
});

export const TYPING_VISIBLE_MS = 6000; // how long after the last signal someone still counts as typing
export const TYPING_SEND_INTERVAL_MS = 2500; // we send at most one typing signal this often
const MAX_SEEN_NAMES = 3;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

// "7:42 PM" today, "Mon 7:42 PM" within the last week, "Nov 26" after that. Local time,
// spelled out here rather than through Intl so it reads the same everywhere. A time that
// can't be read gives '' so the line says just "Seen".
export function formatSeenTime(readAt, nowMs) {
  const date = new Date(readAt);
  if (!readAt || Number.isNaN(date.getTime())) return '';
  const clock = `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
  const daysAgo = Math.round((startOfDay(new Date(nowMs)) - startOfDay(date)) / 86400000);
  if (daysAgo <= 0) return clock; // today (or a clock a little ahead of ours)
  if (daysAgo < 7) return `${WEEKDAYS[date.getDay()]} ${clock}`;
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function createLiveStatus({
  element, api, me, lastMessage = () => null, texts = {},
  now = () => Date.now(),
  setTimer = (callback, ms) => setTimeout(callback, ms),
  clearTimer = handle => clearTimeout(handle),
}) {
  const text = withTexts(LIVE_TEXTS, texts);
  const sameChat = id => openId !== null && String(id) === String(openId);

  let openId = null;
  let generation = 0; // moves on with every open/close, so a late answer for an earlier chat is dropped
  let readStateLoaded = false; // "Seen" waits for Spring's answer: until then we can't tell who is in the chat
  let lastTypingSentAt = null;
  const typists = new Map(); // uid -> { name, timer }
  const readers = new Map(); // uid -> { name, lastReadMessageId, readAt }, for everyone but me

  const isMine = message => message.isSelf === true || (message.senderKey !== undefined && message.senderKey === me.uid);

  // ── What the line says ──────────────────────────────────────────────────────
  function typingLine() {
    const names = [...typists.values()].map(typist => typist.name);
    if (names.length === 0) return '';
    if (names.length === 1) return fillText(text.typingOne, { name: names[0] });
    if (names.length === 2) return fillText(text.typingTwo, { first: names[0], second: names[1] });
    return text.typingMany;
  }

  // Seen goes under your newest message, and only while it is the newest one on screen.
  function seenLine() {
    const newest = lastMessage();
    if (!readStateLoaded || !newest || !newest.id || newest.deleted || !isMine(newest)) return '';
    const seenBy = [...readers.values()].filter(reader => reader.lastReadMessageId !== null
      && Number(reader.lastReadMessageId) >= Number(newest.id));
    if (seenBy.length === 0) return '';
    if (readers.size >= 2) { // a group: names, no times
      const names = seenBy.slice(0, MAX_SEEN_NAMES).map(reader => reader.name).join(', ');
      const more = seenBy.length - MAX_SEEN_NAMES;
      return more > 0 ? fillText(text.seenByMore, { names, count: more }) : fillText(text.seenBy, { names });
    }
    // Rows saved before Spring recorded read times have no time: just "Seen".
    const when = formatSeenTime(seenBy[0].readAt, now());
    return when ? fillText(text.seenAt, { when }) : text.seen;
  }

  function render() {
    const typing = openId !== null ? typingLine() : '';
    const line = typing || (openId !== null ? seenLine() : '');
    element.textContent = line;
    element.hidden = !line;
    element.classList.toggle('is-typing', Boolean(typing));
  }

  // ── Typing ──────────────────────────────────────────────────────────────────
  function stopTyping(uid) {
    const typist = typists.get(uid);
    if (!typist) return;
    clearTimer(typist.timer);
    typists.delete(uid);
  }

  function showTyping(uid, name) {
    const typist = typists.get(uid);
    if (typist) clearTimer(typist.timer); // another signal: the six seconds start over
    const timer = setTimer(() => {
      typists.delete(uid);
      render();
    }, TYPING_VISIBLE_MS);
    typists.set(uid, { name: name || uid, timer });
  }

  // ── Read markers ────────────────────────────────────────────────────────────
  // A marker only moves forward, so a read-state answer that was slow can't undo a live
  // event that got there first. The same message read again only fills in a missing time.
  function advanceReader(uid, name, lastReadMessageId, readAt) {
    const known = readers.get(uid);
    const id = lastReadMessageId ?? null;
    if (!known) {
      readers.set(uid, { name: name || uid, lastReadMessageId: id, readAt: readAt ?? null });
    } else if (id !== null && (known.lastReadMessageId === null || Number(id) > Number(known.lastReadMessageId))) {
      readers.set(uid, { name: name || known.name, lastReadMessageId: id, readAt: readAt ?? null });
    } else if (id !== null && Number(id) === Number(known.lastReadMessageId) && !known.readAt && readAt) {
      known.readAt = readAt;
    }
  }

  async function loadReadState() {
    const ticket = generation;
    const id = openId;
    try {
      const markers = await api.dmReadState(id);
      if (ticket !== generation) return; // switched chats while this was on its way
      (Array.isArray(markers) ? markers : []).forEach(marker => advanceReader(
        marker.uid, marker.name, marker.lastReadMessageId, marker.readAt,
      ));
      readStateLoaded = true;
      render();
    } catch (error) {
      console.warn('Messages: could not load who has read this conversation', error);
    }
  }

  // ── What the pane calls ─────────────────────────────────────────────────────
  function reset() {
    generation += 1;
    typists.forEach(typist => clearTimer(typist.timer));
    typists.clear();
    readers.clear();
    readStateLoaded = false;
    lastTypingSentAt = null;
  }

  function open(id) {
    reset();
    openId = id;
    render();
    loadReadState();
  }

  function close() {
    reset();
    openId = null;
    render();
  }

  // A status frame. Frames for another chat, from me, or of a kind we don't know are ignored.
  function handle(event) {
    if (!event || typeof event !== 'object' || !sameChat(event.conversationId)) return;
    if (!event.uid || event.uid === me.uid) return;
    if (event.type === 'typing') {
      showTyping(event.uid, event.name);
    } else if (event.type === 'read') {
      advanceReader(event.uid, event.name, event.lastReadMessageId, event.readAt);
    } else {
      return;
    }
    render();
  }

  // Sending a message ends the typing before it.
  function messageArrived(message) {
    if (message?.senderKey) stopTyping(message.senderKey);
    render();
  }

  // Called on every keystroke in the composer; the server hears about it at most every 2.5 s.
  function noteTyping() {
    if (openId === null) return;
    const at = now();
    if (lastTypingSentAt !== null && at - lastTypingSentAt < TYPING_SEND_INTERVAL_MS) return;
    lastTypingSentAt = at;
    const failed = error => console.warn('Messages: could not send the typing signal', error);
    try {
      Promise.resolve(api.dmTyping(openId)).catch(failed);
    } catch (error) {
      failed(error);
    }
  }

  // After a send the next keystroke may signal at once: the message ended the typing.
  function noteSent() {
    lastTypingSentAt = null;
  }

  // Asks Spring again, e.g. after the socket reconnects and frames may have been missed.
  function reload() {
    if (openId !== null) loadReadState();
  }

  return { open, close, handle, messageArrived, noteTyping, noteSent, refresh: render, reload };
}
