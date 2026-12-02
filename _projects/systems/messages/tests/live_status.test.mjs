// js/live-status.js: the "Grace is typing…" / "Seen 7:42 PM" line. The first half runs the
// module with a fake clock and fake timers, so every time-based rule is exact; the second
// half runs the real pane (createThread) to check the socket topics, the throttled typing
// signal and that status frames reach the line.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fakeEvent, installFakeDom, settle } from './fake-dom.mjs';

const { document } = installFakeDom();

const { LiveStatus } = await import('../js/live-status.js');
const { createThread } = await import('../js/thread.js');
const { Conversation } = await import('../js/conversation-model.js');
const {
  TEXTS: LIVE_TEXTS, TYPING_SEND_INTERVAL_MS, TYPING_VISIBLE_MS, formatSeenTime,
} = LiveStatus;

const me = { id: 1, uid: 'ada', name: 'Ada Lovelace', pfp: null };

// ── Fakes for the module on its own ───────────────────────────────────────────

const deferred = () => {
  const box = {};
  box.promise = new Promise((resolve, reject) => { box.resolve = resolve; box.reject = reject; });
  return box;
};

// A clock and timers the test moves by hand.
function fakeTime(start = new Date(2026, 10, 26, 20, 0, 0).getTime()) {
  const time = { nowMs: start, timers: new Map(), nextId: 1 };
  time.now = () => time.nowMs;
  time.setTimer = (callback, ms) => {
    const id = time.nextId++;
    time.timers.set(id, { callback, at: time.nowMs + ms });
    return id;
  };
  time.clearTimer = id => { time.timers.delete(id); };
  time.advance = ms => {
    const target = time.nowMs + ms;
    for (;;) {
      const due = [...time.timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      time.nowMs = due[1].at;
      time.timers.delete(due[0]);
      due[1].callback();
    }
    time.nowMs = target;
  };
  return time;
}

function makeLive({ readState = [], lastMessage = null, texts = {} } = {}) {
  const time = fakeTime();
  const calls = { typing: [], readState: [] };
  const state = { readState, lastMessage, readStateAnswer: null };
  const api = {
    dmTyping: async id => { calls.typing.push({ id, at: time.nowMs }); },
    dmReadState: async id => {
      calls.readState.push(id);
      if (state.readStateAnswer) return state.readStateAnswer.promise;
      return state.readState;
    },
  };
  const element = document.createElement('p');
  element.hidden = true;
  const live = new LiveStatus({
    element, api, me, texts, lastMessage: () => state.lastMessage,
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer,
  });
  return { live, element, time, calls, state, api };
}

const typing = (uid, name, conversationId = 5) => ({ type: 'typing', conversationId, uid, name });
const read = (uid, name, lastReadMessageId, readAt, conversationId = 5) => (
  { type: 'read', conversationId, uid, name, lastReadMessageId, readAt }
);
const myMessage = (id, extra = {}) => ({ id: String(id), senderKey: 'ada', isSelf: true, deleted: false, ...extra });
const theirMessage = (id, extra = {}) => ({ id: String(id), senderKey: 'grace', isSelf: false, deleted: false, ...extra });
const isoToday = (hours, minutes) => new Date(2026, 10, 26, hours, minutes).toISOString();

// ── Typing ─────────────────────────────────────────────────────────────────────

test('someone typing shows a line that disappears six seconds after their last signal', () => {
  const { live, element, time } = makeLive();
  live.open(5);
  assert.equal(element.hidden, true);

  live.handle(typing('grace', 'Grace'));
  assert.equal(element.textContent, 'Grace is typing…');
  assert.equal(element.hidden, false);
  assert.equal(element.classList.contains('is-typing'), true);

  time.advance(TYPING_VISIBLE_MS - 1);
  assert.equal(element.textContent, 'Grace is typing…');
  time.advance(1);
  assert.equal(element.textContent, '');
  assert.equal(element.hidden, true);
  assert.equal(element.classList.contains('is-typing'), false);
});

test('each new typing signal starts the six seconds over', () => {
  const { live, element, time } = makeLive();
  live.open(5);
  live.handle(typing('grace', 'Grace'));
  time.advance(5000);
  live.handle(typing('grace', 'Grace'));
  time.advance(5000);
  assert.equal(element.textContent, 'Grace is typing…');
  time.advance(1000);
  assert.equal(element.hidden, true);
});

test('two people typing are named, three or more are "Several people"', () => {
  const { live, element, time } = makeLive();
  live.open(5);
  live.handle(typing('grace', 'Grace'));
  live.handle(typing('alan', 'Alan'));
  assert.equal(element.textContent, 'Grace and Alan are typing…');

  live.handle(typing('linus', 'Linus'));
  assert.equal(element.textContent, 'Several people are typing…');

  // They expire one by one: Grace and Alan first, so only Linus is left.
  time.advance(1000);
  live.handle(typing('linus', 'Linus'));
  time.advance(TYPING_VISIBLE_MS - 1000);
  assert.equal(element.textContent, 'Linus is typing…');
});

test('a message from the typist ends their typing at once, and only theirs', () => {
  const { live, element } = makeLive();
  live.open(5);
  live.handle(typing('grace', 'Grace'));
  live.handle(typing('alan', 'Alan'));

  live.messageArrived(theirMessage(8));
  assert.equal(element.textContent, 'Alan is typing…');
  live.messageArrived({ id: '9', senderKey: 'alan' });
  assert.equal(element.hidden, true);
});

test('frames for another chat, from me, of an unknown kind or unreadable are ignored', () => {
  const { live, element } = makeLive();
  live.open(5);
  live.handle(typing('grace', 'Grace', 6));
  live.handle(typing('ada', 'Ada Lovelace'));
  live.handle({ type: 'poke', conversationId: 5, uid: 'grace', name: 'Grace' });
  live.handle({ conversationId: 5, uid: 'grace', body: 'a message frame' });
  live.handle({ type: 'typing', conversationId: 5, name: 'Nobody' });
  live.handle(null);
  live.handle('typing');
  assert.equal(element.textContent, '');
  assert.equal(element.hidden, true);
});

test('a frame before any chat is open, or after it closes, shows nothing', () => {
  const { live, element } = makeLive();
  live.handle(typing('grace', 'Grace'));
  assert.equal(element.hidden, true);

  live.open(5);
  live.handle(typing('grace', 'Grace'));
  live.close();
  assert.equal(element.hidden, true);
  live.handle(typing('grace', 'Grace'));
  assert.equal(element.hidden, true);
});

test('a name is shown as text, never as markup', () => {
  const { live, element } = makeLive();
  live.open(5);
  live.handle(typing('grace', '<img src=x onerror=alert(1)>'));
  assert.equal(element.textContent, '<img src=x onerror=alert(1)> is typing…');
  assert.ok(element.childNodes.every(node => node.nodeType === 3), 'only text nodes');
});

test('the wording can be overridden, and an unknown key is ignored', () => {
  const { live, element } = makeLive({ texts: { typingOne: '{name} schreibt…', nonsense: 'x' } });
  live.open(5);
  live.handle(typing('grace', 'Grace'));
  assert.equal(element.textContent, 'Grace schreibt…');
  assert.equal(Object.isFrozen(LIVE_TEXTS), true);
});

// ── Sending our own typing signal ────────────────────────────────────────────

test('typing is sent at most every 2.5 seconds', async () => {
  const { live, calls, time } = makeLive();
  live.open(5);
  live.noteTyping();
  time.advance(TYPING_SEND_INTERVAL_MS - 1);
  live.noteTyping();
  assert.equal(calls.typing.length, 1);
  assert.equal(calls.typing[0].id, 5);

  time.advance(1);
  live.noteTyping();
  assert.equal(calls.typing.length, 2);
});

test('after a send the next keystroke signals at once', () => {
  const { live, calls } = makeLive();
  live.open(5);
  live.noteTyping();
  live.noteTyping();
  assert.equal(calls.typing.length, 1);
  live.noteSent();
  live.noteTyping();
  assert.equal(calls.typing.length, 2);
});

test('nothing is sent while no chat is open, and a failed signal only warns', async () => {
  const { live, calls, api, time } = makeLive();
  live.noteTyping();
  assert.equal(calls.typing.length, 0);

  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    api.dmTyping = async () => { throw new Error('HTTP 500'); };
    live.open(5);
    live.noteTyping();
    time.advance(TYPING_SEND_INTERVAL_MS);
    api.dmTyping = () => { throw new Error('sync failure'); };
    live.noteTyping();
    await settle();
  } finally {
    console.warn = warn;
  }
  assert.equal(warnings.length, 2);
});

// ── Seen ───────────────────────────────────────────────────────────────────────

test('Seen shows under my newest message once they have read it, with their read time', async () => {
  const { live, element, state } = makeLive({
    lastMessage: myMessage(10),
    readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: null, readAt: null }],
  });
  live.open(5);
  await settle();
  assert.equal(element.hidden, true, 'not read yet');

  live.handle(read('grace', 'Grace', 10, isoToday(19, 42)));
  assert.equal(element.textContent, 'Seen 7:42 PM');
  assert.equal(element.classList.contains('is-typing'), false);

  state.lastMessage = myMessage(11); // I send another: it hasn't been read
  live.refresh();
  assert.equal(element.hidden, true);
});

test('Seen is only for my newest message, and not when it is deleted or theirs', async () => {
  const { live, element, state } = makeLive({
    readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: 10, readAt: isoToday(19, 42) }],
    lastMessage: theirMessage(10),
  });
  live.open(5);
  await settle();
  assert.equal(element.hidden, true, 'their message is newest');

  state.lastMessage = myMessage(10, { deleted: true });
  live.refresh();
  assert.equal(element.hidden, true, 'my newest message is deleted');

  state.lastMessage = null;
  live.refresh();
  assert.equal(element.hidden, true, 'an empty conversation');

  state.lastMessage = myMessage(10);
  live.refresh();
  assert.equal(element.textContent, 'Seen 7:42 PM');
});

test('typing takes priority over Seen on the line, then Seen comes back', async () => {
  const { live, element, time } = makeLive({
    readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: 10, readAt: isoToday(19, 42) }],
    lastMessage: myMessage(10),
  });
  live.open(5);
  await settle();
  assert.equal(element.textContent, 'Seen 7:42 PM');

  live.handle(typing('grace', 'Grace'));
  assert.equal(element.textContent, 'Grace is typing…');
  time.advance(TYPING_VISIBLE_MS);
  assert.equal(element.textContent, 'Seen 7:42 PM');
});

test('Seen reads "Seen" alone for a marker saved before read times existed', async () => {
  const { live, element } = makeLive({
    readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: 10, readAt: null }],
    lastMessage: myMessage(10),
  });
  live.open(5);
  await settle();
  assert.equal(element.textContent, 'Seen');
});

test('read times are h:mm AM/PM today, a weekday within the week, and a date after that', () => {
  const now = new Date(2026, 10, 26, 20, 0).getTime(); // Thu Nov 26 2026
  assert.equal(formatSeenTime(new Date(2026, 10, 26, 19, 42).toISOString(), now), '7:42 PM');
  assert.equal(formatSeenTime(new Date(2026, 10, 26, 0, 5).toISOString(), now), '12:05 AM');
  assert.equal(formatSeenTime(new Date(2026, 10, 26, 12, 0).toISOString(), now), '12:00 PM');
  assert.equal(formatSeenTime(new Date(2026, 10, 25, 9, 3).toISOString(), now), 'Wed 9:03 AM');
  assert.equal(formatSeenTime(new Date(2026, 10, 23, 21, 15).toISOString(), now), 'Mon 9:15 PM');
  assert.equal(formatSeenTime(new Date(2026, 10, 19, 21, 15).toISOString(), now), 'Nov 19');
  assert.equal(formatSeenTime(new Date(2026, 9, 3, 8, 0).toISOString(), now), 'Oct 3');
  // A clock a little ahead of ours still counts as today.
  assert.equal(formatSeenTime(new Date(2026, 10, 27, 0, 1).toISOString(), now), '12:01 AM');
  assert.equal(formatSeenTime(null, now), '');
  assert.equal(formatSeenTime('not a date', now), '');
});

test('a read from another day says so on the line', async () => {
  const { live, element } = makeLive({
    readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: 10, readAt: new Date(2026, 10, 24, 9, 30).toISOString() }],
    lastMessage: myMessage(10),
  });
  live.open(5);
  await settle();
  assert.equal(element.textContent, 'Seen Tue 9:30 AM');
});

test('a group shows who has seen it, three names at most, then "and N more"', async () => {
  const people = ['Grace', 'Alan', 'Linus', 'Margaret', 'Dennis'];
  const readState = people.map((name, index) => ({
    uid: name.toLowerCase(), name, lastReadMessageId: index === 4 ? 3 : 10, readAt: isoToday(19, 42),
  }));
  const { live, element } = makeLive({ readState, lastMessage: myMessage(10) });
  live.open(5);
  await settle();
  // Dennis has only read up to 3, so four have seen message 10.
  assert.equal(element.textContent, 'Seen by Grace, Alan, Linus and 1 more');

  live.handle(read('dennis', 'Dennis', 10, isoToday(19, 50)));
  assert.equal(element.textContent, 'Seen by Grace, Alan, Linus and 2 more');
});

test('a group with two readers lists their names without a time or "more"', async () => {
  const { live, element } = makeLive({
    readState: [
      { uid: 'grace', name: 'Grace', lastReadMessageId: 10, readAt: isoToday(19, 42) },
      { uid: 'alan', name: 'Alan', lastReadMessageId: 10, readAt: isoToday(19, 43) },
      { uid: 'linus', name: 'Linus', lastReadMessageId: null, readAt: null },
    ],
    lastMessage: myMessage(10),
  });
  live.open(5);
  await settle();
  assert.equal(element.textContent, 'Seen by Grace, Alan');
});

test('a group where nobody has read yet shows nothing', async () => {
  const { live, element } = makeLive({
    readState: [
      { uid: 'grace', name: 'Grace', lastReadMessageId: null, readAt: null },
      { uid: 'alan', name: 'Alan', lastReadMessageId: null, readAt: null },
    ],
    lastMessage: myMessage(10),
  });
  live.open(5);
  await settle();
  assert.equal(element.hidden, true);
});

test('a read marker never moves back: not from a live frame, not from a late answer', async () => {
  const answer = deferred();
  const { live, element, state } = makeLive({ lastMessage: myMessage(5) });
  state.readStateAnswer = answer;
  live.open(5);

  // The live event gets there before the slow read-state answer.
  live.handle(read('grace', 'Grace', 9, isoToday(19, 50)));
  answer.resolve([{ uid: 'grace', name: 'Grace', lastReadMessageId: 4, readAt: isoToday(19, 1) }]);
  await settle();
  assert.equal(element.textContent, 'Seen 7:50 PM', 'the older answer did not overwrite the newer event');

  live.handle(read('grace', 'Grace', 6, isoToday(19, 2)));
  assert.equal(element.textContent, 'Seen 7:50 PM', 'an older live frame is ignored too');

  state.lastMessage = myMessage(9);
  live.refresh();
  assert.equal(element.textContent, 'Seen 7:50 PM');
  state.lastMessage = myMessage(10);
  live.refresh();
  assert.equal(element.hidden, true, 'message 10 is past what they read');
});

test('switching chats drops a read-state answer that arrives late', async () => {
  const slow = deferred();
  const { live, element, state, calls } = makeLive({ lastMessage: myMessage(10) });
  state.readStateAnswer = slow;
  live.open(5);

  state.readStateAnswer = null;
  state.readState = [{ uid: 'alan', name: 'Alan', lastReadMessageId: null, readAt: null }];
  live.open(6);
  await settle();
  assert.deepEqual(calls.readState, [5, 6]);

  slow.resolve([{ uid: 'grace', name: 'Grace', lastReadMessageId: 10, readAt: isoToday(19, 42) }]);
  await settle();
  assert.equal(element.hidden, true, 'chat 5\'s answer was not applied to chat 6');
  live.handle(read('alan', 'Alan', 10, isoToday(19, 55), 6));
  assert.equal(element.textContent, 'Seen 7:55 PM');
});

test('closing a chat clears what it showed, and a late answer cannot bring it back', async () => {
  const slow = deferred();
  const { live, element, state } = makeLive({ lastMessage: myMessage(10) });
  state.readStateAnswer = slow;
  live.open(5);
  live.handle(typing('grace', 'Grace'));
  live.close();
  assert.equal(element.hidden, true);

  slow.resolve([{ uid: 'grace', name: 'Grace', lastReadMessageId: 10, readAt: isoToday(19, 42) }]);
  await settle();
  assert.equal(element.hidden, true);
});

test('a failed read-state request leaves the line empty and only warns', async () => {
  const { live, element, api, state } = makeLive({ lastMessage: myMessage(10) });
  api.dmReadState = async () => { throw new Error('HTTP 403'); };
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    live.open(5);
    await settle();
    // A live frame alone can't say who is in the chat, so it doesn't draw Seen either.
    live.handle(read('grace', 'Grace', 10, isoToday(19, 42)));
  } finally {
    console.warn = warn;
  }
  assert.equal(element.hidden, true);
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /read/);

  // Reloading (the socket came back) can still fill it in.
  api.dmReadState = async () => state.readState || [{ uid: 'grace', name: 'Grace', lastReadMessageId: 10, readAt: isoToday(19, 42) }];
  live.reload();
  await settle();
  assert.equal(element.textContent, 'Seen 7:42 PM');
});

test('the line works with no read-state answer shape it knows: a non-list answer is just empty', async () => {
  const { live, element, state } = makeLive({ lastMessage: myMessage(10), readState: null });
  live.open(5);
  await settle();
  assert.equal(element.hidden, true);
  state.lastMessage = null;
  live.refresh();
  assert.equal(element.hidden, true);
});

// ── The pane (createThread) ────────────────────────────────────────────────────

function stubRichText() {
  const composers = [];
  return {
    composers,
    renderRichMessage(container, raw) { container.appendChild(document.createTextNode(String(raw ?? ''))); },
    createRichComposer(options) {
      let html = '';
      const composer = {
        options,
        element: document.createElement('div'),
        focus() {},
        clear() { html = ''; },
        setHTML(value) { html = value; },
        getHTML: () => html,
        isEmpty: () => html === '',
        isOverLimit: () => false,
        setEnabled() {},
        destroy() {},
      };
      composers.push(composer);
      return composer;
    },
  };
}

function stubSocket() {
  const socket = {
    followed: null, handler: null, also: null, follows: [],
    follow(topic, handler, also = null) {
      socket.followed = topic;
      socket.handler = handler;
      socket.also = also;
      socket.follows.push({ topic, also });
    },
    unfollow() { socket.followed = null; socket.handler = null; socket.also = null; },
    isConnected: () => true,
  };
  return socket;
}

function paneApi({ dmMessages = [], readState = [] } = {}) {
  const calls = [];
  return {
    calls,
    dmMessages: async id => { calls.push(['dmMessages', id]); return dmMessages; },
    groupMessages: async id => { calls.push(['groupMessages', id]); return []; },
    markDmRead: async id => { calls.push(['markDmRead', id]); },
    dmTyping: async id => { calls.push(['dmTyping', id]); },
    dmReadState: async id => { calls.push(['dmReadState', id]); return readState; },
    sendDm: async (id, html) => { calls.push(['sendDm', id, html]); return null; },
    groupFiles: async () => [],
  };
}

function makePane({ api = paneApi(), withLiveElement = true } = {}) {
  const make = tag => document.createElement(tag);
  const elements = {
    title: make('h2'), subtitle: make('small'), messages: make('div'), formStatus: make('p'),
    form: make('form'), cancelEdit: make('button'), send: make('button'),
  };
  elements.form.append(elements.cancelEdit, elements.send);
  if (withLiveElement) elements.liveStatus = make('p');
  const richText = stubRichText();
  const socket = stubSocket();
  const thread = createThread({ elements, api, socket, richText, me });
  return { thread, elements, richText, socket, api, composer: richText.composers[0] };
}

const dmFrame = (id, senderUid, senderName, body = 'hello') => ({
  id, conversationId: 5, type: 'message', senderUid, senderName, body, sentAt: new Date().toISOString(),
});
const savedDm = (id, senderUid, senderName, body = 'hi') => (
  { id, senderUid, senderName, body, sentAt: new Date().toISOString() }
);

test('a DM follows its status topic next to the message topic; a group does not', async () => {
  const { thread, socket } = makePane();
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  assert.equal(socket.followed, '/topic/dm/5');
  assert.equal(socket.also.topic, '/topic/dm/5/status');
  assert.equal(typeof socket.also.onEvent, 'function');

  thread.open('group', 7, { title: 'Team', subtitle: '' });
  assert.equal(socket.followed, '/topic/group/7');
  assert.equal(socket.also, null);
  thread.destroy();
});

test('without the line\'s element, or an api that can send typing, the pane is as it was', async () => {
  const noElement = makePane({ withLiveElement: false });
  noElement.thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  assert.equal(noElement.socket.also, null);
  noElement.thread.destroy();

  const api = paneApi();
  delete api.dmTyping;
  const oldHost = makePane({ api });
  oldHost.thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  assert.equal(oldHost.socket.also, null);
  oldHost.composer.setHTML('typing');
  oldHost.composer.element.dispatchEvent(fakeEvent('input'));
  assert.equal(api.calls.some(call => call[0] === 'dmReadState'), false);
  oldHost.thread.destroy();
});

test('status frames update the line, and a message from the typist clears it', async () => {
  const { thread, elements, socket } = makePane();
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  await settle();

  socket.also.onEvent({ type: 'typing', conversationId: 5, uid: 'grace', name: 'Grace' });
  assert.equal(elements.liveStatus.textContent, 'Grace is typing…');
  assert.equal(elements.liveStatus.hidden, false);
  // Status frames are never drawn as messages.
  assert.doesNotMatch(elements.messages.textContent, /typing/);

  socket.handler(dmFrame(3, 'grace', 'Grace', 'done typing'));
  assert.equal(elements.liveStatus.hidden, true);
  assert.match(elements.messages.textContent, /done typing/);
  thread.destroy();
});

test('Seen shows under my newest message, updates live, and goes when I send another or delete it', async () => {
  const readAt = new Date().toISOString();
  const api = paneApi({
    dmMessages: [savedDm(1, 'grace', 'Grace'), savedDm(2, 'ada', 'Ada Lovelace', 'mine')],
    readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: 1, readAt: null }],
  });
  api.deleteDm = async (id, messageId) => { api.calls.push(['deleteDm', id, messageId]); };
  const { thread, elements, socket } = makePane({ api });
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  await settle();
  assert.equal(elements.liveStatus.hidden, true, 'Grace has not read message 2');

  socket.also.onEvent({ type: 'read', conversationId: 5, uid: 'grace', name: 'Grace', lastReadMessageId: 2, readAt });
  assert.match(elements.liveStatus.textContent, /^Seen \d{1,2}:\d{2} (AM|PM)$/);

  // Her message arrives after mine: the newest on screen is hers, so no Seen.
  socket.handler(dmFrame(3, 'grace', 'Grace', 'thanks'));
  assert.equal(elements.liveStatus.hidden, true);
  thread.destroy();
});

test('deleting my newest message takes Seen away', async () => {
  const api = paneApi({
    dmMessages: [savedDm(2, 'ada', 'Ada Lovelace', 'mine')],
    readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: 2, readAt: new Date().toISOString() }],
  });
  api.deleteDm = async () => {};
  const { thread, elements, socket } = makePane({ api });
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  await settle();
  assert.match(elements.liveStatus.textContent, /^Seen /);

  socket.handler({ id: 2, conversationId: 5, type: 'deleted', deleted: true, senderUid: 'ada' });
  assert.equal(elements.liveStatus.hidden, true);
  thread.destroy();
});

test('typing in the composer sends one throttled signal', async () => {
  const { thread, api, composer } = makePane();
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  await settle();

  composer.setHTML('hel');
  composer.element.dispatchEvent(fakeEvent('input'));
  composer.setHTML('hell');
  composer.element.dispatchEvent(fakeEvent('input'));
  composer.setHTML('hello');
  composer.element.dispatchEvent(fakeEvent('input'));
  assert.equal(api.calls.filter(call => call[0] === 'dmTyping').length, 1);
  assert.deepEqual(api.calls.find(call => call[0] === 'dmTyping'), ['dmTyping', 5]);
  thread.destroy();
});

test('after sending, the next keystroke signals again at once', async () => {
  const { thread, api, composer } = makePane();
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  await settle();

  composer.setHTML('hello');
  composer.element.dispatchEvent(fakeEvent('input'));
  composer.options.onSubmit();
  await settle();
  assert.ok(api.calls.some(call => call[0] === 'sendDm'));

  composer.setHTML('n');
  composer.element.dispatchEvent(fakeEvent('input'));
  assert.equal(api.calls.filter(call => call[0] === 'dmTyping').length, 2);
  thread.destroy();
});

test('no typing signal for an empty composer, a group, or a conversation still loading', async () => {
  const { thread, api, composer } = makePane();
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  composer.setHTML('early');
  composer.element.dispatchEvent(fakeEvent('input'));
  assert.equal(api.calls.some(call => call[0] === 'dmTyping'), false, 'still loading');
  await settle();

  composer.setHTML('');
  composer.element.dispatchEvent(fakeEvent('input'));
  assert.equal(api.calls.some(call => call[0] === 'dmTyping'), false, 'empty (the text was deleted)');

  thread.open('group', 7, { title: 'Team', subtitle: '' });
  await settle();
  composer.setHTML('hello team');
  composer.element.dispatchEvent(fakeEvent('input'));
  assert.equal(api.calls.some(call => call[0] === 'dmTyping'), false, 'a group');
  thread.destroy();
});

test('no typing signal while editing a message', async () => {
  const api = paneApi({ dmMessages: [savedDm(2, 'ada', 'Ada Lovelace', 'mine')] });
  api.editDm = async () => {};
  const { thread, api: usedApi, composer, elements } = makePane({ api });
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  await settle();

  elements.messages.querySelector('[aria-label="Edit message"]').dispatchEvent(fakeEvent('click'));
  composer.setHTML('mine, edited');
  composer.element.dispatchEvent(fakeEvent('input'));
  assert.equal(usedApi.calls.some(call => call[0] === 'dmTyping'), false);
  thread.destroy();
});

test('resuming (the socket reconnected) asks for the read state again; closing clears the line', async () => {
  const api = paneApi({
    dmMessages: [savedDm(2, 'ada', 'Ada Lovelace', 'mine')],
    readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: 2, readAt: new Date().toISOString() }],
  });
  const { thread, elements, socket } = makePane({ api });
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  await settle();
  const asked = () => api.calls.filter(call => call[0] === 'dmReadState').length;
  assert.equal(asked(), 1);

  thread.resume();
  await settle();
  assert.equal(asked(), 2);
  assert.equal(socket.follows.at(-1).also.topic, '/topic/dm/5/status');

  thread.close();
  assert.equal(elements.liveStatus.hidden, true);
  thread.destroy();
});

test('opening a group after a DM removes the DM\'s line', async () => {
  const { thread, elements, socket } = makePane();
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  await settle();
  socket.also.onEvent({ type: 'typing', conversationId: 5, uid: 'grace', name: 'Grace' });
  assert.equal(elements.liveStatus.hidden, false);

  thread.open('group', 7, { title: 'Team', subtitle: '' });
  assert.equal(elements.liveStatus.hidden, true);
  thread.destroy();
});

// ── What counts as read, and what Seen sits under ──────────────────────────────

test('a conversation loaded in a hidden tab is marked read only once the tab shows', async () => {
  const api = paneApi({ dmMessages: [savedDm(1, 'grace', 'Grace')] });
  const { thread } = makePane({ api });
  const marked = () => api.calls.filter(call => call[0] === 'markDmRead').length;
  document.visibilityState = 'hidden';
  try {
    thread.open('dm', 5, { title: 'Grace', subtitle: '' });
    await settle();
    assert.equal(marked(), 0, 'nobody has seen it yet');

    document.visibilityState = 'visible';
    document.dispatchEvent(fakeEvent('visibilitychange'));
    await settle();
    assert.equal(marked(), 1);
  } finally {
    document.visibilityState = 'visible';
    thread.destroy();
  }
});

test('messages fetched after a reconnect move Seen, even when the read state answers first', async () => {
  const mine = savedDm(2, 'ada', 'Ada Lovelace', 'mine');
  const late = deferred();
  const api = paneApi({
    dmMessages: [mine],
    readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: 2, readAt: new Date().toISOString() }],
  });
  const { thread, elements } = makePane({ api });
  thread.open('dm', 5, { title: 'Grace', subtitle: '' });
  await settle();
  assert.match(elements.liveStatus.textContent, /^Seen /);

  api.dmMessages = () => late.promise;
  thread.resume();
  await settle(); // the read state is back; the missed message is not yet
  late.resolve([mine, savedDm(3, 'grace', 'Grace', 'sent while you were offline')]);
  await settle();

  assert.match(elements.messages.textContent, /sent while you were offline/);
  assert.equal(elements.liveStatus.hidden, true, 'the newest message is hers');
  thread.destroy();
});

['grace', 'ada'].forEach(pinner => {
  test(`a pin note from ${pinner} leaves Seen under my newest message`, async () => {
    const api = paneApi({
      dmMessages: [
        savedDm(2, 'ada', 'Ada Lovelace', 'mine'),
        savedDm(3, pinner, pinner, Conversation.pinMarker('2')),
      ],
      readState: [{ uid: 'grace', name: 'Grace', lastReadMessageId: 2, readAt: new Date().toISOString() }],
    });
    const { thread, elements } = makePane({ api });
    thread.open('dm', 5, { title: 'Grace', subtitle: '' });
    await settle();

    assert.match(elements.messages.textContent, /pinned a message/);
    assert.match(elements.liveStatus.textContent, /^Seen /);
    thread.destroy();
  });
});
