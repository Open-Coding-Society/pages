// Both room classes say the same things the same way: the room's state, its people, Spring's relay,
// fast frames and (Galène only) captions, as on(event, fn); the envelope's onDisplay, supervisor,
// service and shareOnly in each person; and the share-only second connection. Mesh cases mirror the
// Galène ones.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallRoom } from '../js/call-room.js';
import { MeshRoom } from '../js/mesh-room.js';
import { allowPlayback, createFakeGalene } from './fake-galene.mjs';
import { FakeMediaStream, FakeRTCPeerConnection, FakeTrack, createFakeMeshApi, createFakeSocketMaker, flush, manualMeshTimers } from './fake-mesh.mjs';

const ENTRY = (name, extra = {}) => ({ name, roles: [], paused: false, onDisplay: false, supervisor: false, service: false, shareOnly: false, ...extra });
const envelope = (seq, people, extra = {}) => ({ v: 1, seq, serverTime: '2026-12-16T18:00:00Z', people, hands: [], display: { shown: [], asking: [], destinations: [] }, ...extra });

async function galeneRoom() {
  const { document } = installFakeDom();
  const kit = createFakeGalene();
  allowPlayback(document, kit.galene);
  const room = new CallRoom({ ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: document.createElement('div'), onChange: () => {} });
  await room.connect('ws://localhost:8443/ws', 'ocs/call-7', 'pass', {});
  const sc = kit.galene.connections.at(-1);
  await settle();
  return { kit, room, sc };
}

async function meshRoom({ peers = [], people = { 'me-id': ENTRY('Me') }, room: envelopeAtJoin = null, onChange = () => {} } = {}) {
  const { document } = installFakeDom();
  allowPlayback(document, { plays: 0, failures: {} });
  const sockets = createFakeSocketMaker();
  const api = createFakeMeshApi(sockets, { peers, people, room: envelopeAtJoin });
  FakeRTCPeerConnection.made = [];
  const devices = { async getUserMedia() { return new FakeMediaStream([new FakeTrack('video')]); }, async getDisplayMedia() { return new FakeMediaStream([new FakeTrack('video', 'screen')]); } };
  const room = new MeshRoom({
    api, callId: 7, createSocket: sockets.make, socketURI: 'http://localhost:8589', RTCPeerConnection: FakeRTCPeerConnection,
    devices, MediaStream: FakeMediaStream, audioSink: document.createElement('div'), onChange, timers: manualMeshTimers(), windowTarget: null,
  });
  const camera = new FakeTrack('video');
  await room.connect('mesh', '7', 'pass', { audio: new FakeTrack('audio'), video: camera });
  await flush();
  return { api, sockets, room, camera, socket: sockets.sockets[0] };
}

const record = (room) => {
  const heard = { state: [], people: [], relay: [], fast: [], caption: [] };
  Object.keys(heard).forEach((event) => room.on(event, (value) => heard[event].push(value)));
  return heard;
};

test('Galène: the group data is the room\'s state, and its people carry onDisplay, supervisor, service and shareOnly', async () => {
  const { room, sc } = await galeneRoom();
  const heard = record(room);
  const people = { 'me-id': ENTRY('Me', { onDisplay: true }), 'ms-lee': ENTRY('Ms. Lee', { roles: ['ROLE_TEACHER'], supervisor: true }) };
  sc.setGroupData(envelope(4, people));
  sc.someoneJoins({ identity: 'ms-lee', name: 'Ms. Lee', roles: ['ROLE_TEACHER'], listed: false });
  sc.setGroupData(envelope(5, people));
  assert.deepEqual(heard.state.map((state) => state.seq), [4, 5]);
  assert.equal(heard.people.at(-1)['ms-lee'].supervisor, true);
  const snapshot = room.snapshot();
  assert.equal(snapshot.supervisorPresent, true);
  assert.equal(snapshot.people.find((person) => person.isSelf).onDisplay, true);
  assert.equal(snapshot.people.find((person) => person.identity === 'ms-lee').supervisor, true);
  sc.setGroupData({ people });
  assert.equal(heard.state.length, 2, 'group data with no seq is not an envelope');
});

test('mesh: the join\'s room and each room frame are the state, and people frames the people', async () => {
  const people = { 'me-id': ENTRY('Me', { onDisplay: true }), 'ms-lee': ENTRY('Ms. Lee', { supervisor: true }) };
  const heardAtJoin = [];
  const { room, socket } = await meshRoom({ people, room: envelope(4, people) });
  room.on('state', (state) => heardAtJoin.push(state.seq));
  const heard = record(room);
  socket.emit({ type: 'room', room: envelope(5, people) });
  socket.emit({ type: 'people', people });
  assert.deepEqual(heard.state.map((state) => state.seq), [5]);
  assert.equal(room.lastState.seq, 5);
  assert.equal(heard.people.at(-1)['ms-lee'].supervisor, true);
  assert.equal(room.snapshot().supervisorPresent, true);
  assert.equal(room.snapshot().people.find((person) => person.isSelf).onDisplay, true);
  assert.deepEqual(heardAtJoin, [5]);
  assert.equal(room.joinedState.seq, 4, 'the join\'s envelope is kept for a listener added after it');
});

test('mesh: a room frame tells the page the room changed once its state is in, as Galène\'s group data does', async () => {
  const people = { 'me-id': ENTRY('Me') };
  const seen = [];
  let room = null; // onChange fires while the room connects, before meshRoom gives it back
  const made = await meshRoom({ people, room: envelope(4, people), onChange: (event) => seen.push({ type: event.type, seq: room?.lastState?.seq }) });
  room = made.room;
  const { socket } = made;
  // Spring sends people, then the room: a section like notes changes only in the room frame.
  socket.emit({ type: 'people', people });
  seen.length = 0;
  socket.emit({ type: 'room', room: envelope(5, people, { notes: { running: true, ok: [] } }) });
  assert.deepEqual(seen, [{ type: 'people', seq: 5 }], 'the page redraws with the new envelope, so its panels see notes start');
  socket.emit({ type: 'room', room: { people } });
  assert.equal(seen.length, 1, 'a room frame that is not an envelope changes nothing');
});

test('Galène: Spring\'s relay messages and others\' fast frames are heard; only Spring\'s count as relay', async () => {
  const { room, sc } = await galeneRoom();
  const heard = record(room);
  const ada = sc.someoneJoins({ identity: 'ada-1', name: 'Ada' });
  sc.relayFromSpring({ channel: 'hand', from: 'ada-1', data: { action: 'raise' }, sentAt: '2026-12-16T18:00:00Z' });
  sc.relayFromSpring({ channel: 'hand', from: 'ada-1', data: {} }, { privileged: false });
  sc.fastFrom(ada, { channel: 'react', data: { emoji: 'clap' } });
  sc.fastFrom(ada, 'not an object');
  assert.deepEqual(heard.relay, [{ channel: 'hand', from: 'ada-1', data: { action: 'raise' }, sentAt: '2026-12-16T18:00:00Z' }]);
  assert.deepEqual(heard.fast, [{ channel: 'react', from: 'ada-1', data: { emoji: 'clap' } }]);
});

test('Galène: a fast frame goes to everyone as a user message, and captions are heard', async () => {
  const { room, sc, kit } = await galeneRoom();
  const heard = record(room);
  assert.equal(room.sendFast('react', { emoji: 'wave' }), true);
  assert.deepEqual(sc.sent.at(-1), { type: 'usermessage', kind: 'ocs-fast', dest: '', value: { channel: 'react', data: { emoji: 'wave' } }, noecho: true });
  kit.galene.failures.userMessage = new Error('not authorised');
  assert.equal(room.sendFast('react', { emoji: 'wave' }), false, 'a refused frame falls back to Spring');
  sc.caption('Captions', 'Hello everyone');
  sc.caption('Ada', 'not a caption', { kind: '' });
  assert.deepEqual(heard.caption.map((line) => [line.from, line.text]), [['Captions', 'Hello everyone']]);
});

test('mesh: Spring\'s relay frames and the peers\' data channels are heard, and fast frames go over every open channel', async () => {
  const { room, socket } = await meshRoom({ peers: [{ connection: 'conn-ada', identity: 'ada-1', state: {} }], people: { 'me-id': ENTRY('Me'), 'ada-1': ENTRY('Ada') } });
  const heard = record(room);
  socket.emit({ type: 'relay', channel: 'hand', from: 'ada-1', data: { action: 'raise' }, sentAt: '2026-12-16T18:00:00Z' });
  const channel = room.peers.get('conn-ada').channel;
  assert.equal(room.sendFast('react', { emoji: 'wave' }), false, 'no channel is open yet');
  channel.open();
  assert.equal(room.sendFast('react', { emoji: 'wave' }), true);
  assert.deepEqual(channel.sent, [{ channel: 'react', data: { emoji: 'wave' } }]);
  channel.receive({ channel: 'react', data: { emoji: 'clap' } });
  channel.receive('garbage');
  assert.deepEqual(heard.relay, [{ channel: 'hand', from: 'ada-1', data: { action: 'raise' }, sentAt: '2026-12-16T18:00:00Z' }]);
  assert.deepEqual(heard.fast, [{ channel: 'react', from: 'ada-1', data: { emoji: 'clap' } }]);
});

test('on() gives back a way to stop, and nothing is heard after the call ends', async () => {
  const { room, sc } = await galeneRoom();
  const heard = [];
  const stop = room.on('relay', (message) => heard.push(message));
  sc.relayFromSpring({ channel: 'hand', from: 'a', data: {} });
  stop();
  sc.relayFromSpring({ channel: 'hand', from: 'b', data: {} });
  assert.equal(heard.length, 1);
  assert.throws(() => room.on('everything', () => {}), /no room event called everything/);
});

test('mesh media care: at five people every camera sender is capped at 360p, and lifted below it', async () => {
  const peers = ['a', 'b', 'c'].map((name) => ({ connection: `conn-${name}`, identity: `${name}-1`, state: {} }));
  const people = Object.fromEntries([['me-id', ENTRY('Me')], ...peers.map((peer) => [peer.identity, ENTRY(peer.identity)])]);
  const { room, socket, camera } = await meshRoom({ peers, people });
  const cameraSender = (connection) => room.peers.get(connection).senders.get(camera);
  assert.equal(cameraSender('conn-a').parameters.encodings[0].scaleResolutionDownBy ?? 1, 1, 'four people: full size');
  socket.emit({ type: 'peer-joined', connection: 'conn-d', identity: 'd-1', state: {} });
  socket.emit({ type: 'people', people: { ...people, 'd-1': ENTRY('D') } });
  await flush();
  assert.equal(cameraSender('conn-a').parameters.encodings[0].scaleResolutionDownBy, 1.5);
  assert.equal(cameraSender('conn-a').parameters.encodings[0].maxBitrate, 450000);
  socket.emit({ type: 'peer-left', connection: 'conn-d' });
  await flush();
  assert.equal(cameraSender('conn-a').parameters.encodings[0].scaleResolutionDownBy, 1);
});

test('mesh: a tile off screen asks that peer to pause its video to you, and turning off incoming video asks everyone', async () => {
  const peers = [{ connection: 'conn-a', identity: 'a-1', state: {} }, { connection: 'conn-b', identity: 'b-1', state: {} }];
  const { room, camera } = await meshRoom({ peers, people: { 'me-id': ENTRY('Me'), 'a-1': ENTRY('A'), 'b-1': ENTRY('B') } });
  const a = room.peers.get('conn-a');
  const b = room.peers.get('conn-b');
  a.channel.open();
  b.channel.open();
  room.pauseVideoFrom('a-1', true);
  assert.deepEqual(a.channel.sent, [{ channel: 'ocs-video', data: { paused: true } }]);
  assert.deepEqual(b.channel.sent, []);
  room.setIncomingVideo(false);
  assert.deepEqual(b.channel.sent, [{ channel: 'ocs-video', data: { paused: true } }]);
  // The other side of it: a peer asks this page to pause its camera to them.
  a.channel.receive({ channel: 'ocs-video', data: { paused: true } });
  await flush();
  assert.equal(a.senders.get(camera).track, null);
  a.channel.receive({ channel: 'ocs-video', data: { paused: false } });
  await flush();
  assert.equal(a.senders.get(camera).track, camera);
});

test('mesh: a share-only connection joins as the same person, sends only the screen, and ends with the call', async () => {
  const { room, api, sockets } = await meshRoom({ peers: [{ connection: 'conn-ada', identity: 'ada-1', state: {} }], people: { 'me-id': ENTRY('Me'), 'ada-1': ENTRY('Ada') } });
  const screen = new FakeMediaStream([new FakeTrack('video', 'screen')]);
  const share = await room.openShareOnly(screen);
  await flush();
  const join = api.sent('join').at(-1).args;
  assert.equal(join.shareOnly, true);
  assert.equal(join.token, 'pass-2');
  assert.equal(share.shareOnly, true);
  const pc = share.peers.get('conn-ada').pc;
  assert.deepEqual(pc.sending(), screen.getTracks());
  assert.equal((pc.transceivers ?? []).length, 0, 'it receives nothing');
  await room.disconnect();
  await flush();
  assert.equal(share.ended, true);
  assert.equal(sockets.sockets.every((socket) => socket.disconnected), true);
});

test('Galène: a share-only connection joins the screen group with its own pass and ends with the call', async () => {
  const { room, kit } = await galeneRoom();
  const screen = new FakeMediaStream([new FakeTrack('video', 'screen')]);
  const share = await room.openShareOnly({ url: 'ws://localhost:8443/ws', group: 'ocs/call-7/screen', token: 'screen-pass' }, screen);
  const sc2 = kit.galene.connections.at(-1);
  await settle();
  assert.equal(sc2.group, 'ocs/call-7/screen');
  assert.equal(sc2.sent.find((message) => message.type === 'join').token, 'screen-pass');
  assert.deepEqual(Object.values(sc2.up).map((c) => c.label), ['screenshare']);
  await room.disconnect();
  await settle();
  assert.equal(share.ended, true);
  assert.equal(sc2.socket, null);
});

test('both rooms list their peer connections the same way, for the connection cue', async () => {
  const galene = await galeneRoom();
  galene.sc.list({ 'me-id': ENTRY('Me'), 'ada-1': ENTRY('Ada') });
  galene.sc.someoneJoins({ identity: 'ada-1', name: 'Ada' });
  await galene.room.setCamera(true);
  await settle();
  const fromGalene = galene.room.connections();
  assert.deepEqual(fromGalene.map(({ identity, self }) => [identity, self]).sort(), [['ada-1', false], ['me-id', true]]);
  assert.ok(fromGalene.every(({ pc }) => pc && typeof pc === 'object'));
  galene.room.disconnect();
  assert.deepEqual(galene.room.connections(), [], 'nothing once the call is over');

  const mesh = await meshRoom({ peers: [{ connection: 'conn-ada', identity: 'ada-1', state: {} }], people: { 'me-id': ENTRY('Me'), 'ada-1': ENTRY('Ada') } });
  const fromMesh = mesh.room.connections();
  assert.deepEqual(fromMesh.map(({ identity, self }) => [identity, self]).sort(), [['ada-1', false], ['me-id', true]]);
  assert.equal(fromMesh[0].pc, fromMesh[1].pc, 'one connection per peer carries both ways');
  mesh.room.disconnect();
  assert.deepEqual(mesh.room.connections(), []);
});
