// A visitor who isn't signed in gets /dm as a guest: an account, groups, direct messages,
// reactions and small files, all kept in this browser's storage, answered in Spring's shapes
// and announced on the topics Spring's socket would use.
import assert from 'node:assert/strict';
import test from 'node:test';

import { settle } from './fake-dom.mjs';

const { GuestStore } = await import('../js/guest-store.js');
const { GuestApi } = await import('../js/guest-api.js');
const { GuestRelay, GuestSocket } = await import('../js/guest-socket.js');
const { GuestMode } = await import('../js/guest-mode.js');
const { dmMessage, groupMessage, classifyDmEvent, classifyGroupEvent } = await import('../js/messages-model.js');
const { Reactions } = await import('../js/reactions.js');

class MemoryStorage {
  constructor({ full = false } = {}) {
    this.items = new Map();
    this.full = full;
  }

  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }

  setItem(key, value) {
    if (this.full && key === GuestStore.KEY) throw new Error('QuotaExceededError');
    this.items.set(key, String(value));
  }

  removeItem(key) { this.items.delete(key); }
}

// A fixed clock that ticks a minute per call, and a fixed "random", so names and times repeat.
function clock() {
  let minutes = 0;
  return () => new Date(Date.UTC(2026, 11, 1, 9, minutes++));
}

// Tabs of one browser: one localStorage, a sessionStorage each, and one relay between them
// (standing in for the BroadcastChannel). A new tab is the same guest until it asks for a new one.
function browser({ full = false } = {}) {
  const storage = new MemoryStorage({ full });
  const relay = new GuestRelay();
  const timers = [];
  let tabs = 0;
  const tab = ({ newGuest = tabs > 0 } = {}) => {
    tabs += 1;
    const store = new GuestStore({ storage, session: new MemoryStorage(), now: clock(), random: () => 0.42 });
    const me = newGuest ? store.newIdentity() : store.identity();
    const api = new GuestApi({ store, relay, me, now: clock(), setTimer: fn => timers.push(fn) });
    return { me, api, socket: new GuestSocket({ relay }) };
  };
  return { storage, relay, timers, tab };
}

test('GuestMode makes the guest, its api and its socket together', async () => {
  const mode = new GuestMode({ storage: new MemoryStorage(), session: new MemoryStorage(), random: () => 0.1, setTimer: () => {} });
  assert.equal((await mode.api.currentPerson()).uid, mode.me.uid);
  assert.equal(await mode.socket.connect(), true);
  const heard = [];
  const stop = mode.onActivity(packet => heard.push(packet.topic));
  const [chat] = await mode.api.conversations();
  await mode.api.sendDm(chat.id, 'hi');
  await settle();
  assert.deepEqual(heard, [`/topic/dm/${chat.id}`]);
  stop();
});

test('a guest gets a random name, the lounge and a chat with the helper, and keeps them on the next visit', async () => {
  const { tab, storage } = browser();
  const first = tab();
  assert.match(first.me.name, /^Guest [A-Z][a-z]+ \d{4}$/);
  assert.deepEqual(first.me.roles, []);
  assert.equal(first.me.guest, true);

  const groups = await first.api.myGroups(first.me.id);
  assert.deepEqual(groups.map(group => group.name), [GuestStore.LOUNGE_NAME]);
  assert.ok(groups[0].members.some(member => member.uid === first.me.uid));

  const conversations = await first.api.conversations();
  assert.equal(conversations.length, 1);
  assert.deepEqual(conversations[0].participants.map(person => person.name), [GuestStore.HELPER.name]);
  assert.equal(conversations[0].unreadCount, 1, 'the helper’s welcome waits unread');

  // The same browser opens /dm again: the same guest, not a new one.
  const again = new GuestStore({ storage, session: null }).identity();
  assert.equal(again.uid, first.me.uid);
  // New guest makes another, and the first stays in the directory.
  const second = tab({ newGuest: true });
  assert.notEqual(second.me.uid, first.me.uid);
  assert.ok((await second.api.searchPeople('guest')).some(person => person.uid === first.me.uid));
});

test('a direct message is saved in Spring’s shape, announced on its topic, and counted unread for the other guest', async () => {
  const { tab } = browser();
  const ada = tab();
  const ben = tab();
  assert.notEqual(ada.me.uid, ben.me.uid, 'a second tab can be another guest');

  const found = await ada.api.searchPeople(ben.me.name.split(' ')[1]);
  assert.ok(found.some(person => person.uid === ben.me.uid), 'the other guest is in the directory');
  const { id } = await ada.api.startConversation([ben.me.id]);
  assert.equal((await ada.api.startConversation([ben.me.id])).id, id, 'the same people make the same conversation');

  const frames = [];
  ben.socket.connect();
  ben.socket.follow(`/topic/dm/${id}`, frame => frames.push(frame));
  const saved = await ada.api.sendDm(id, '<p>hello Ben</p>');
  assert.equal(saved.type, 'message');
  await settle();

  assert.equal(frames.length, 1);
  const change = classifyDmEvent(frames[0], id, () => false);
  assert.equal(change.type, 'message');
  assert.equal(change.message.body, '<p>hello Ben</p>');
  assert.equal(change.message.senderKey, ada.me.uid);

  const benSees = (await ben.api.conversations()).find(conversation => conversation.id === id);
  assert.equal(benSees.unreadCount, 1);
  assert.deepEqual(benSees.participants.map(person => person.uid), [ada.me.uid], 'a conversation lists the others');
  await ben.api.markDmRead(id);
  assert.equal((await ben.api.conversations()).find(conversation => conversation.id === id).unreadCount, 0);

  const history = (await ben.api.dmMessages(id)).map(dmMessage);
  assert.deepEqual(history.map(message => message.body), ['<p>hello Ben</p>']);
});

test('only the sender edits or deletes a message, and a deleted direct message stays as deleted', async () => {
  const { tab } = browser();
  const ada = tab();
  const ben = tab();
  const { id } = await ada.api.startConversation([ben.me.id]);
  const saved = await ada.api.sendDm(id, 'first');

  await assert.rejects(ben.api.editDm(id, saved.id, 'not yours'), error => error.status === 403);
  await ada.api.editDm(id, saved.id, 'first (fixed)');
  assert.deepEqual((await ben.api.dmMessages(id)).map(dmMessage).map(m => [m.body, m.edited]), [['first (fixed)', true]]);

  await assert.rejects(ben.api.deleteDm(id, saved.id), error => error.status === 403);
  await ada.api.deleteDm(id, saved.id);
  const [gone] = (await ben.api.dmMessages(id)).map(dmMessage);
  assert.equal(gone.deleted, true);
  assert.equal(gone.body, '');
});

test('a stranger’s conversation is refused', async () => {
  const { tab } = browser();
  const ada = tab();
  const ben = tab();
  const cy = tab();
  const { id } = await ada.api.startConversation([ben.me.id]);
  await assert.rejects(cy.api.dmMessages(id), error => error.status === 403);
});

test('reactions read the way Spring’s do, and are announced on the topic', async () => {
  const { tab, relay } = browser();
  const ada = tab();
  const [lounge] = await ada.api.myGroups(ada.me.id);
  const [welcome] = await ada.api.groupMessages(lounge.id);
  const packets = [];
  relay.subscribe(packet => packets.push(packet));

  const answer = await ada.api.setGroupReaction(lounge.id, welcome.id, 'celebrate', true);
  assert.deepEqual(Reactions.normalize(answer.reactions), [{ reaction: 'celebrate', people: [{ uid: ada.me.uid, name: ada.me.name }] }]);
  const all = Reactions.normalizeMap(await ada.api.groupReactions(lounge.id));
  assert.equal(all.get(String(welcome.id))[0].reaction, 'celebrate');

  await settle();
  const change = classifyGroupEvent(packets.at(-1).frame);
  assert.equal(change.type, 'reactions');

  await ada.api.setGroupReaction(lounge.id, welcome.id, 'celebrate', false);
  assert.equal(Reactions.normalizeMap(await ada.api.groupReactions(lounge.id)).size, 0);
  await assert.rejects(ada.api.setGroupReaction(lounge.id, welcome.id, 'shrug', true), error => error.status === 400);
});

test('groups: make one (a taken name is 409), add someone, send, and read it in Spring’s group shape', async () => {
  const { tab } = browser();
  const ada = tab();
  const ben = tab();
  const group = await ada.api.createGroup({ name: 'Team Turing', course: 'CSA', period: '3', memberIds: [ada.me.id] });
  await assert.rejects(ada.api.createGroup({ name: 'team turing' }), error => error.status === 409);
  const added = await ada.api.addMember(group.id, ben.me.id);
  assert.deepEqual(added.members.map(member => member.uid).sort(), [ada.me.uid, ben.me.uid].sort());
  assert.ok((await ben.api.myGroups(ben.me.id)).some(each => each.id === group.id));

  const all = await ada.api.sendGroupMessage(group.id, '<p>kickoff</p>');
  const shown = all.map(groupMessage);
  assert.equal(shown.at(-1).senderKey, ada.me.name, 'a group message is yours by name, as in Spring');
  assert.equal((await ben.api.groupUnread()).unreadByGroup[group.id], 1);
  await ben.api.markGroupRead(group.id);
  assert.equal((await ben.api.groupUnread()).unreadByGroup[group.id], undefined);

  const left = await ben.api.removeMember(group.id, ben.me.id);
  assert.ok(!left.members.some(member => member.uid === ben.me.uid));
});

test('the helper answers a direct message with a tip, and a mention in a group in a thread', async () => {
  const { tab, timers } = browser();
  const ada = tab();
  const [helperChat] = await ada.api.conversations();
  await ada.api.sendDm(helperChat.id, 'how do threads work?');
  assert.equal(timers.length, 1, 'the helper answers a moment later');
  timers.shift()();
  const replies = (await ada.api.dmMessages(helperChat.id)).map(dmMessage);
  assert.equal(replies.at(-1).senderKey, GuestStore.HELPER.uid);
  assert.match(replies.at(-1).body, /thread/i);

  const [lounge] = await ada.api.myGroups(ada.me.id);
  const sent = await ada.api.sendGroupMessage(lounge.id, `hey @${GuestStore.HELPER.name} what can I do?`);
  timers.shift()();
  const last = (await ada.api.groupMessages(lounge.id)).at(-1);
  assert.equal(last.author, GuestStore.HELPER.name);
  assert.match(last.message, new RegExp(`^\\[\\[thread:${sent.at(-1).id}\\]\\]`), 'it answers in the thread of the mention');
});

test('a guest shares small files in a group: listed without bytes, read back, a taken path is 409, a big file 413', async () => {
  const { tab } = browser();
  const ada = tab();
  const [lounge] = await ada.api.myGroups(ada.me.id);
  const progress = [];
  const base64 = Buffer.from('hello files').toString('base64');
  await ada.api.uploadGroupFileWithProgress(lounge.id, 'notes/hello.txt', base64, { onProgress: (loaded, total) => progress.push([loaded, total]) });
  assert.equal(progress.length, 1);

  const [file] = await ada.api.groupFileIndex(lounge.id);
  assert.deepEqual(Object.keys(file).sort(), ['path', 'size', 'uploadedAt', 'uploadedBy']);
  assert.equal(file.uploadedBy, ada.me.name);
  const blob = await ada.api.groupFileContent(lounge.id, 'notes/hello.txt');
  assert.equal(await blob.text(), 'hello files');

  await assert.rejects(ada.api.uploadGroupFileWithProgress(lounge.id, 'notes/hello.txt', base64), error => error.status === 409);
  const big = Buffer.alloc(GuestApi.MAX_FILE_BYTES + 10).toString('base64');
  await assert.rejects(ada.api.uploadGroupFileWithProgress(lounge.id, 'big.bin', big), error => error.status === 413);
});

test('search finds a guest’s own direct messages, newest first, and wants two characters', async () => {
  const { tab } = browser();
  const ada = tab();
  const ben = tab();
  const { id } = await ada.api.startConversation([ben.me.id]);
  await ada.api.sendDm(id, '<p>The review is <b>Friday</b></p>');
  await ben.api.sendDm(id, 'friday works');
  const hits = await ada.api.searchDms('friday', id);
  assert.deepEqual(hits.map(hit => hit.excerpt), ['friday works', 'The review is Friday']);
  await assert.rejects(ada.api.searchDms('f', id), error => error.status === 400);
});

test('a guest\'s search reads a note as the line the chat shows', async () => {
  const { tab } = browser();
  const ada = tab();
  const ben = tab();
  const { id } = await ada.api.startConversation([ben.me.id]);
  await ada.api.sendDm(id, '[[agenda]] Friday demo');
  const hits = await ada.api.searchDms('friday', id);
  assert.deepEqual(hits.map(hit => hit.excerpt), ['Agenda · Friday demo']);
});

test('a full browser storage fails the send with a reason the pane can word', async () => {
  const storage = new MemoryStorage();
  const store = new GuestStore({ storage, session: null });
  const me = store.identity();
  const api = new GuestApi({ store, relay: new GuestRelay(), me, setTimer: () => {} });
  const [chat] = await api.conversations();
  storage.full = true;
  await assert.rejects(api.sendDm(chat.id, 'hello'), error => error.status === 507 && error.reason === 'guest_storage_full');
});

test('the guest socket follows one topic at a time, and nothing before connect', async () => {
  const relay = new GuestRelay();
  const socket = new GuestSocket({ relay });
  const heard = [];
  socket.follow('/topic/group/1', frame => heard.push(['early', frame]));
  relay.publish('/topic/group/1', { n: 0 });
  await settle();
  assert.deepEqual(heard, [], 'not connected yet');

  assert.equal(await socket.connect(), true);
  socket.follow('/topic/group/1', frame => heard.push(['one', frame.n]));
  socket.follow('/topic/group/2', frame => heard.push(['two', frame.n]));
  relay.publish('/topic/group/1', { n: 1 });
  relay.publish('/topic/group/2', { n: 2 });
  await settle();
  assert.deepEqual(heard, [['two', 2]]);
  socket.disconnect();
  assert.equal(socket.isConnected(), false);
});

test('guest calls that need an account are refused, not attempted', async () => {
  const { tab } = browser();
  const ada = tab();
  await assert.rejects(ada.api.runCode('python', 'print(1)'), error => error.status === 401);
  await assert.rejects(ada.api.readGist('abc'), error => error.status === 401);
  assert.equal(typeof ada.api.createGist, 'undefined', 'no gist button for a guest');
  assert.equal(typeof ada.api.addCalendarEvent, 'undefined');
});
