// TeacherBadge: the header's pill that says whether a teacher is in a mentor hour (or any call a
// mentor is in), on both room classes: Spring's people reach CallState from Galène's group data and
// from a mesh room frame, and the pill flips (ring to dot, words turned over) when a teacher comes
// or goes. Under reduced motion only the colour and the words change.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { Flap } from '../../../../assets/js/motion/flap.js';
import { Motion } from '../../../../assets/js/motion/motion.js';
import { CallRoom } from '../js/call-room.js';
import { CallState } from '../js/call-state.js';
import { MeshRoom } from '../js/mesh-room.js';
import { TeacherBadge } from '../js/panel-teacher-badge.js';
import { allowPlayback, createFakeGalene } from './fake-galene.mjs';
import { FakeMediaStream, FakeRTCPeerConnection, FakeTrack, createFakeMeshApi, createFakeSocketMaker, flush, manualMeshTimers } from './fake-mesh.mjs';
import { readRegistry } from './helpers.mjs';

const ENTRY = readRegistry().call_panels.find((item) => item.id === 'teacher-badge').entry;
const WORDS = ENTRY.text;
const person = (name, extra = {}) => ({ name, roles: ['ROLE_STUDENT'], paused: false, onDisplay: false, supervisor: false, service: false, shareOnly: false, ...extra });
const envelope = (seq, people) => ({ v: 1, seq, serverTime: '2026-12-16T18:00:00Z', people, hands: [], display: { shown: [], asking: [], destinations: [] } });
const TEAM = { 'ada-1': person('Ada Lovelace'), 'grace-2': person('Grace Hopper') };
const MS_LEE = { 'lee-9': person('Ms. Lee', { roles: ['ROLE_TEACHER'], supervisor: true }) };
const MENTOR = { 'morgan-5': person('Morgan Lee', { roles: ['ROLE_MENTOR', 'ROLE_STUDENT'] }) };

afterEach(() => { delete globalThis.matchMedia; });

// Galène: Spring's group data (setdata) is the room's state.
async function galene() {
  const { document } = installFakeDom();
  const kit = createFakeGalene();
  allowPlayback(document, kit.galene);
  const room = new CallRoom({ ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: document.createElement('div'), onChange: () => {} });
  await room.connect('ws://localhost:8443/ws', 'ocs/call-7', 'pass', {});
  const sc = kit.galene.connections.at(-1);
  await settle();
  return { room, send: (seq, people) => sc.setGroupData(envelope(seq, people)) };
}

// Mesh: Spring's room frames over the chat socket are the room's state.
async function mesh() {
  const { document } = installFakeDom();
  allowPlayback(document, { plays: 0, failures: {} });
  const sockets = createFakeSocketMaker();
  const api = createFakeMeshApi(sockets, { peers: [], people: { 'me-id': person('Me') }, room: null });
  FakeRTCPeerConnection.made = [];
  const devices = { async getUserMedia() { return new FakeMediaStream([new FakeTrack('video')]); }, async getDisplayMedia() { return new FakeMediaStream([]); } };
  const room = new MeshRoom({
    api, callId: 7, createSocket: sockets.make, socketURI: 'http://localhost:8589', RTCPeerConnection: FakeRTCPeerConnection,
    devices, MediaStream: FakeMediaStream, audioSink: document.createElement('div'), onChange: () => {}, timers: manualMeshTimers(), windowTarget: null,
  });
  await room.connect('mesh', '7', 'pass', { audio: new FakeTrack('audio'), video: new FakeTrack('video') });
  await flush();
  const socket = sockets.sockets[0];
  return { room, send: (seq, people) => socket.emit({ type: 'room', room: envelope(seq, people) }) };
}

// The badge in a header slot, following the room's state as CallSession hands it in.
function badge(room, { purpose = 'board' } = {}) {
  const state = new CallState();
  state.follow(room);
  const toasts = [];
  const slot = document.createElement('div');
  const handle = TeacherBadge.mount(slot, {
    room: { id: 7, purpose, contextType: 'GROUP', contextKey: '12' },
    state: { section: (name) => state.section(name), subscribe: (name, fn) => state.subscribe(name, fn) },
    entry: ENTRY,
    text: WORDS,
    motion: { Motion, Flap, Toasts: { show: (text) => toasts.push(text) } },
  });
  return { slot, handle, toasts, pill: () => slot.querySelector('[data-call="teacher-badge"]') };
}

const words = (pill) => pill.getAttribute('aria-label');
const cells = (pill) => pill.querySelectorAll('.ocs__flap-cell');

for (const [media, open] of [['galene', galene], ['mesh', mesh]]) {
  test(`${media}: a board call says it waits for a teacher, then flips when Ms. Lee joins`, async () => {
    const { room, send } = await open();
    const { pill, toasts } = badge(room);
    send(1, TEAM);
    assert.equal(pill().className, 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting');
    assert.equal(words(pill()), WORDS.waiting);
    assert.equal(pill().getAttribute('role'), 'status');
    assert.ok(pill().hasAttribute('data-call-supervision'), 'the kit can tell a supervision pill is on the page');
    assert.deepEqual(toasts, [], 'the first state is not news');
    send(2, { ...TEAM, ...MS_LEE });
    assert.equal(pill().className, 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live', 'the ring becomes the live dot');
    assert.equal(words(pill()), 'Teacher here: Ms. Lee');
    // The words turn over a word at a time; only the words that changed flap.
    const flap = pill().querySelector('.ocs__flap');
    assert.equal(flap.getAttribute('aria-hidden'), 'true');
    assert.equal(cells(pill()).map((cell) => cell.textContent).join(''), 'Teacher here: Ms. Lee');
    assert.ok(cells(pill()).every((cell) => cell.hasAttribute('data-changed')));
    assert.deepEqual(toasts, ['Ms. Lee joined. A teacher is in the call.']);
    // The same people again is no news.
    send(3, { ...TEAM, ...MS_LEE });
    assert.equal(toasts.length, 1);
    // She leaves: back to waiting, said once.
    send(4, TEAM);
    assert.equal(words(pill()), WORDS.waiting);
    assert.equal(pill().className, 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting');
    assert.deepEqual(toasts.at(-1), WORDS.left);
  });

  test(`${media}: under reduced motion the colour and the words change, and nothing turns over`, async () => {
    globalThis.matchMedia = (query) => ({ matches: query.includes('reduce') });
    const { room, send } = await open();
    const { pill } = badge(room);
    send(1, TEAM);
    send(2, { ...TEAM, ...MS_LEE });
    assert.equal(pill().className, 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live');
    assert.equal(pill().querySelector('.ocs__flap').textContent, 'Teacher here: Ms. Lee');
    assert.equal(cells(pill()).length, 0);
  });
}

test('two teachers: the first by name and how many more; a teacher with no name is still a teacher', async () => {
  const { room, send } = await galene();
  const { pill } = badge(room);
  send(1, { ...TEAM, ...MS_LEE, 'mort-1': person('Mr. Mortensen', { roles: ['ROLE_TEACHER'], supervisor: true }) });
  assert.equal(words(pill()), 'Teacher here: Ms. Lee and 1 more');
  send(2, { ...TEAM, 'x-1': person('', { roles: ['ROLE_TEACHER'], supervisor: true }) });
  assert.equal(words(pill()), WORDS.here_unnamed);
});

test('a teacher\'s name is a word: markup in it stays text', async () => {
  const { room, send } = await mesh();
  const { slot, pill } = badge(room);
  send(1, { ...TEAM, 'x-1': person('<img src=x onerror=alert(1)>', { roles: ['ROLE_TEACHER'], supervisor: true }) });
  assert.equal(slot.querySelectorAll('img').length, 0);
  assert.equal(words(pill()), 'Teacher here: <img src=x onerror=alert(1)>');
});

test('a meeting shows the badge only while a mentor is in it', async () => {
  const { room, send } = await galene();
  const { slot, pill } = badge(room, { purpose: 'meeting' });
  send(1, { ...TEAM, ...MS_LEE });
  assert.equal(pill(), null, 'no mentor: the kit\'s own pill is enough');
  assert.equal(slot.textContent, '');
  send(2, { ...TEAM, ...MS_LEE, ...MENTOR });
  assert.equal(words(pill()), 'Teacher here: Ms. Lee', 'a mentor who is also a student still counts as a mentor');
  send(3, { ...TEAM, ...MS_LEE });
  assert.equal(pill(), null);
});

test('a service in the call (the caption bot) is never the teacher, and the badge reads the state it joins with', async () => {
  const { room, send } = await galene();
  send(1, { ...TEAM, 'bot-1': person('Captions', { roles: ['ROLE_TEACHER'], supervisor: true, service: true }) });
  const { pill } = badge(room);
  assert.equal(words(pill()), WORDS.waiting, 'the state that was there before the badge mounted is read');
});

test('destroy() stops listening and takes the pill away', async () => {
  const { room, send } = await galene();
  const { slot, handle, toasts, pill } = badge(room);
  send(1, TEAM);
  handle.destroy();
  send(2, { ...TEAM, ...MS_LEE });
  assert.equal(pill(), null);
  assert.deepEqual(toasts, []);
  assert.equal(slot.textContent, '');
});
