// A mesh call (MeshRoom and MeshPeer) over fake WebRTC, a fake chat socket and a fake Spring:
// joining and calling those already there, answering a newcomer, what each side sends and shows,
// being sent out, going quiet, and leaving without leaving anything behind.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallsApiError } from '../js/calls-api.js';
import { MeshPeer } from '../js/mesh-peer.js';
import { MeshRoom } from '../js/mesh-room.js';
import { allowPlayback } from './fake-galene.mjs';
import {
  FakeMediaStream, FakeRTCPeerConnection, FakeTrack, createFakeMeshApi, createFakeSocketMaker, flush, manualMeshTimers,
} from './fake-mesh.mjs';

const ME = Object.freeze({ name: 'Me Myself', roles: [], paused: false });
const ADA = Object.freeze({ name: 'Ada Lovelace', roles: [], paused: false });
const PEOPLE = Object.freeze({ 'me-id': ME, 'ada-id': ADA });
const ICE = Object.freeze([{ urls: 'stun:stun.example.test' }]);

function setUp({ peers = [], people = PEOPLE, joinError = null, answerHello = true, connects = true } = {}) {
  const { document } = installFakeDom();
  const playback = { plays: 0, failures: {} };
  allowPlayback(document, playback);
  const sink = document.createElement('div');
  const sockets = createFakeSocketMaker({ connects });
  const api = createFakeMeshApi(sockets, { peers, people, joinError, answerHello });
  const timers = manualMeshTimers();
  const events = [];
  const camera = new FakeTrack('video');
  const microphone = new FakeTrack('audio');
  const listeners = {};
  const windowTarget = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    removeEventListener: (type, fn) => { if (listeners[type] === fn) delete listeners[type]; },
  };
  FakeRTCPeerConnection.made = [];
  const devices = {
    async getUserMedia(constraints) { return new FakeMediaStream([new FakeTrack(constraints.audio ? 'audio' : 'video')]); },
    async getDisplayMedia() { return new FakeMediaStream([new FakeTrack('video', 'screen')]); },
  };
  const room = new MeshRoom({
    api, callId: 7, createSocket: sockets.make, socketURI: 'http://localhost:8589', RTCPeerConnection: FakeRTCPeerConnection,
    iceServers: ICE, devices, MediaStream: FakeMediaStream, audioSink: sink, onChange: (event) => events.push(event),
    timers, windowTarget, now: () => clock.now,
  });
  const clock = { now: 0 };
  return { room, api, sockets, timers, events, sink, camera, microphone, listeners, clock, playback };
}

async function joined(options = {}) {
  const env = setUp(options);
  await env.room.connect('mesh', '7', 'pass', { audio: env.microphone, video: env.camera });
  await flush();
  return env;
}

const lastState = (env) => env.api.sent('state').at(-1).args;
const signalsTo = (env, to) => env.api.sent('signal').filter((request) => request.args.to === to).map((request) => request.args.signal);
const pcOf = (env, connection) => env.room.peers.get(connection).pc;

test('joining follows the page\'s own inbox, waits for hello, and calls everyone already there', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: { muted: false, camera: null, screen: null } }] });

  assert.equal(env.sockets.last().uri, 'http://localhost:8589');
  assert.equal(env.sockets.last().topic, '/topic/call-mesh/inbox-me');
  assert.deepEqual(env.api.sent('join')[0].args, { id: 7, token: 'pass' });
  assert.equal(env.api.sent('hello').length, 1);
  // One connection, to Ada, sending the lobby's camera and microphone, and an offer through Spring.
  assert.equal(FakeRTCPeerConnection.made.length, 1);
  assert.deepEqual(FakeRTCPeerConnection.made[0].config, { iceServers: ICE });
  assert.deepEqual(pcOf(env, 'conn-ada').sending(), [env.microphone, env.camera]);
  assert.equal(signalsTo(env, 'conn-ada')[0].description.type, 'offer');
  // The others learn the camera stream's id and that the microphone is on.
  assert.deepEqual(lastState(env), { id: 7, connection: 'conn-me', muted: false, camera: env.room.camera.id, screen: null, hand: false });
  assert.equal(env.events.at(-1).type, 'people');
});

test('someone joining with no camera or microphone still asks to receive both', async () => {
  const env = setUp({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });
  await env.room.connect('mesh', '7', 'pass', {});
  await flush();

  const pc = pcOf(env, 'conn-ada');
  assert.deepEqual(pc.sending(), []);
  assert.deepEqual(pc.transceivers, [{ kind: 'audio', direction: 'recvonly' }, { kind: 'video', direction: 'recvonly' }]);
  assert.equal(signalsTo(env, 'conn-ada')[0].description.type, 'offer');
});

test('a join Spring refuses rejects with its reason and lets go of the socket', async () => {
  const env = setUp({ joinError: new CallsApiError(403, 'PAUSED') });

  await assert.rejects(env.room.connect('mesh', '7', 'pass', {}), (error) => error.reason === 'PAUSED');
  assert.equal(env.sockets.last().disconnected, true);
  assert.equal(env.room.connected, false);
});

test('no chat socket, or an inbox that never answers, is a join that failed', async () => {
  const offline = setUp({ connects: false });
  await assert.rejects(offline.room.connect('mesh', '7', 'pass', {}), /reach the call server/);
  assert.equal(offline.api.sent('join').length, 0);

  const silent = setUp({ answerHello: false });
  const outcome = assert.rejects(silent.room.connect('mesh', '7', 'pass', {}), /did not answer/);
  await flush();
  for (let i = 0; i < 5; i += 1) {
    silent.timers.runOnce();
    await flush();
  }
  await outcome;
  assert.equal(silent.api.sent('hello').length, 5);
  assert.equal(silent.api.sent('leave').length, 1);
  assert.equal(silent.sockets.last().disconnected, true);
});

test('a newcomer\'s offer is answered with this page\'s tracks, and its candidates are kept', async () => {
  const env = await joined();
  env.sockets.last().emit({ type: 'peer-joined', connection: 'conn-zed', identity: 'ada-id', state: {} });
  env.sockets.last().emit({ type: 'signal', from: 'conn-zed', identity: 'ada-id', signal: { description: { type: 'offer', sdp: 'their-offer' } } });
  await flush();

  const pc = pcOf(env, 'conn-zed');
  assert.equal(pc.remoteDescription.sdp, 'their-offer');
  assert.deepEqual(pc.sending(), [env.microphone, env.camera]);
  assert.equal(signalsTo(env, 'conn-zed').at(-1).description.type, 'answer');
  // conn-me < conn-zed, so this page is the polite one.
  assert.equal(env.room.peers.get('conn-zed').polite, true);

  env.sockets.last().emit({ type: 'signal', from: 'conn-zed', identity: 'ada-id', signal: { candidate: { candidate: 'c1' } } });
  await flush();
  assert.deepEqual(pc.candidates, [{ candidate: 'c1' }]);
  pc.found('mine');
  await flush();
  assert.equal(signalsTo(env, 'conn-zed').at(-1).candidate.candidate, 'mine');
});

test('signals go to Spring one at a time, in order', async () => {
  const env = await joined();
  const order = [];
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  env.api.meshSignal = async (id, connection, to, signal) => {
    order.push(signal.n);
    if (signal.n === 1) await gate;
  };
  env.room.signal('conn-ada', { n: 1 });
  env.room.signal('conn-ada', { n: 2 });
  await flush();
  assert.deepEqual(order, [1]);
  release();
  await flush();
  assert.deepEqual(order, [1, 2]);
});

test('someone else shows once Spring lists them, with their camera and screen told apart', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });
  const pc = pcOf(env, 'conn-ada');
  const theirCamera = new FakeMediaStream([new FakeTrack('audio'), new FakeTrack('video')]);
  const theirScreen = new FakeMediaStream([new FakeTrack('video', 'screen')]);
  pc.deliver(theirCamera.getAudioTracks()[0], theirCamera);
  pc.deliver(theirCamera.getVideoTracks()[0], theirCamera);
  pc.deliver(theirScreen.getVideoTracks()[0], theirScreen);
  env.sockets.last().emit({ type: 'state', connection: 'conn-ada', state: { muted: true, camera: theirCamera.id, screen: theirScreen.id } });
  await flush();

  const snapshot = env.room.snapshot();
  assert.deepEqual(snapshot.people.map((person) => person.name), ['Me Myself', 'Ada Lovelace']);
  const ada = snapshot.people[1];
  assert.equal(ada.camera, theirCamera);
  assert.equal(ada.screen, theirScreen);
  assert.equal(ada.micOn, false); // muted
  assert.deepEqual(snapshot.screens.map((screen) => screen.name), ['Ada Lovelace']);
  // Their sound plays from one <audio> in the sink: the camera stream has the microphone.
  assert.equal(env.sink.querySelectorAll('audio').length, 1);
  assert.equal(env.sink.querySelector('audio').srcObject, theirCamera);

  // Spring hasn't listed this page: it stays off the stage.
  env.sockets.last().emit({ type: 'people', people: { 'me-id': ME } });
  assert.deepEqual(env.room.snapshot().people.map((person) => person.name), ['Me Myself']);
});

test('a teacher\'s pause lists the person as paused instead of in the call', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });
  env.sockets.last().emit({ type: 'people', people: { 'me-id': ME, 'ada-id': { ...ADA, paused: true } } });

  const snapshot = env.room.snapshot();
  assert.deepEqual(snapshot.people.map((person) => person.identity), ['me-id']);
  assert.deepEqual(snapshot.paused.map((person) => person.identity), ['ada-id']);
});

test('the microphone mutes at once and tells the others', async () => {
  const env = await joined();

  await env.room.setMicrophone(false);
  assert.equal(env.microphone.enabled, false);
  assert.equal(lastState(env).muted, true);
  assert.equal(env.room.snapshot().people[0].micOn, false);
  assert.deepEqual(env.room.sending(), { audio: false, video: true });
});

test('turning the camera off stops it, takes it out of every connection and tells the others', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });

  const answer = () => env.sockets.last().emit({ type: 'signal', from: 'conn-ada', identity: 'ada-id', signal: { description: { type: 'answer', sdp: 'ok' } } });
  answer(); // to the first offer
  await flush();
  await env.room.setCamera(false);
  await flush();
  answer();
  await flush();
  assert.equal(env.camera.stopped, true);
  assert.deepEqual(pcOf(env, 'conn-ada').sending(), [env.microphone]);
  assert.equal(lastState(env).camera, null);
  assert.equal(env.room.snapshot().people[0].cameraOn, false);

  await env.room.setCamera(true);
  await flush();
  assert.equal(pcOf(env, 'conn-ada').sending().length, 2);
  assert.equal(lastState(env).camera, env.room.camera.id);
  // Each change renegotiated with an offer through Spring.
  assert.equal(signalsTo(env, 'conn-ada').filter((signal) => signal.description?.type === 'offer').length, 3);
});

test('sharing a screen sends it as its own stream until the browser\'s Stop sharing ends it', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });

  await env.room.setScreenShare(true);
  await flush();
  const screenTrack = env.room.screen.getVideoTracks()[0];
  assert.ok(pcOf(env, 'conn-ada').sending().includes(screenTrack));
  assert.equal(lastState(env).screen, env.room.screen.id);
  assert.equal(env.room.snapshot().screens.length, 1);

  screenTrack.end();
  await flush();
  assert.equal(env.room.screen, null);
  assert.ok(!pcOf(env, 'conn-ada').sending().includes(screenTrack));
  assert.equal(lastState(env).screen, null);
});

test('someone leaving closes their connection and silences them', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });
  const pc = pcOf(env, 'conn-ada');
  const theirs = new FakeMediaStream([new FakeTrack('audio')]);
  pc.deliver(theirs.getAudioTracks()[0], theirs);

  env.sockets.last().emit({ type: 'peer-left', connection: 'conn-ada' });

  assert.equal(pc.closed, true);
  assert.equal(env.room.peers.size, 0);
  assert.equal(env.sink.querySelectorAll('audio').length, 0);
  assert.deepEqual(env.room.snapshot().people.map((person) => person.identity), ['me-id']);
});

test('Spring sending the page out ends the call with its reason', async () => {
  for (const [reason, expected] of [['REMOVED', 'removed'], ['ENDED', 'ended'], ['PAUSED', 'waiting'], ['WAITING_FOR_SUPERVISOR', 'waiting'], ['REJOIN', 'lost']]) {
    const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });
    const pc = pcOf(env, 'conn-ada');
    env.sockets.last().emit({ type: 'kicked', reason });

    assert.deepEqual(env.events.at(-1), { type: 'disconnected', reason: expected, why: reason });
    assert.equal(pc.closed, true);
    assert.equal(env.camera.stopped, true);
    assert.equal(env.sockets.last().disconnected, true);
    assert.equal(env.timers.repeating.size, 0);
    // A lobby the page goes back to can open what it had on.
    assert.deepEqual(env.room.sending(), { audio: true, video: true });
  }
});

test('heartbeats keep the page in; Spring forgetting it, or a dropped socket, ends the call as lost', async () => {
  const env = await joined();
  env.timers.tick(10000);
  await flush();
  assert.equal(env.api.sent('beat').length, 1);

  env.api.failures.beat = new CallsApiError(404, 'NOT_IN_CALL');
  env.timers.tick(10000);
  await flush();
  assert.deepEqual(env.events.at(-1), { type: 'disconnected', reason: 'lost', why: null });

  const dropped = await joined();
  dropped.sockets.last().drop();
  assert.equal(dropped.events.at(-1).reason, 'lost');
});

test('a network blip skips a heartbeat or two without ending the call', async () => {
  const env = await joined();
  env.api.failures.beat = new CallsApiError(0, 'NETWORK');
  env.timers.tick(10000);
  await flush();
  env.timers.tick(10000);
  await flush();
  assert.equal(env.room.ended, false);
  env.timers.tick(10000);
  await flush();
  assert.equal(env.events.at(-1).reason, 'lost');
});

test('Leave tells Spring and takes back the tracks, connections and listeners', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });
  assert.equal(typeof env.listeners.pagehide, 'function');

  await env.room.disconnect();

  assert.deepEqual(env.api.sent('leave')[0].args, { id: 7, connection: 'conn-me' });
  assert.deepEqual(env.events.at(-1), { type: 'disconnected', reason: 'left', why: null });
  assert.equal(env.microphone.stopped, true);
  assert.equal(pcOf.length >= 0 && FakeRTCPeerConnection.made[0].closed, true);
  assert.equal(env.listeners.pagehide, undefined);
  await env.room.disconnect();
  assert.equal(env.api.sent('leave').length, 1);
});

test('closing the tab leaves with keepalive', async () => {
  const env = await joined();
  env.listeners.pagehide();
  assert.deepEqual(env.api.sent('leave')[0].args, { id: 7, connection: 'conn-me', keepalive: true });
});

test('a remote voice above the level marks them as speaking, until it has been quiet a while', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });
  let level = 0.3;
  pcOf(env, 'conn-ada').receivers = [{ track: { kind: 'audio' }, getSynchronizationSources: () => [{ audioLevel: level }] }];

  env.timers.tick(MeshRoom.SPEAKING.every);
  assert.equal(env.room.snapshot().people[1].speaking, true);
  level = 0;
  env.clock.now = 500;
  env.timers.tick(MeshRoom.SPEAKING.every);
  assert.equal(env.room.snapshot().people[1].speaking, true);
  env.clock.now = 800;
  env.timers.tick(MeshRoom.SPEAKING.every);
  assert.equal(env.room.snapshot().people[1].speaking, false);
});

test('two offers that cross: the impolite side ignores theirs, the polite side gives way', async () => {
  const sent = [];
  const make = (id, polite) => new MeshPeer({
    id, identity: 'x', polite, RTCPeerConnection: FakeRTCPeerConnection, send: (signal) => sent.push([id, signal]), onChange() {},
  });
  const impolite = make('a', false);
  const polite = make('b', true);
  impolite.setTracks([{ track: new FakeTrack('audio'), stream: new FakeMediaStream() }]);
  polite.setTracks([{ track: new FakeTrack('audio'), stream: new FakeMediaStream() }]);
  await flush();
  assert.equal(impolite.pc.signalingState, 'have-local-offer');
  assert.equal(polite.pc.signalingState, 'have-local-offer');

  await impolite.receive({ description: { type: 'offer', sdp: 'from-polite' } });
  assert.equal(impolite.pc.signalingState, 'have-local-offer'); // ignored
  await polite.receive({ description: { type: 'offer', sdp: 'from-impolite' } });
  assert.equal(polite.pc.remoteDescription.sdp, 'from-impolite');
  assert.equal(sent.at(-1)[1].description.type, 'answer');

  // A candidate for the offer it ignored is dropped quietly.
  impolite.pc.addIceCandidate = async () => { throw new Error('no such offer'); };
  impolite.pc.remoteDescription = { type: 'offer' };
  await impolite.receive({ candidate: { candidate: 'late' } });
});

test('a failed connection searches the network again', () => {
  const peer = new MeshPeer({ id: 'a', identity: 'x', polite: true, RTCPeerConnection: FakeRTCPeerConnection, send() {}, onChange() {} });
  peer.pc.connectionState = 'failed';
  peer.pc.onconnectionstatechange();
  assert.equal(peer.pc.restarts, 1);
  peer.close();
  assert.equal(peer.pc.closed, true);
  assert.equal(peer.pc.onconnectionstatechange, null);
});

test('a raised hand goes to the others, and theirs show in the order they went up', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: { muted: false, camera: null, screen: null } }] });
  env.clock.now = 5;
  env.room.setHand(true);
  assert.equal(lastState(env).hand, true);
  const me = () => env.room.snapshot().people.find((person) => person.isSelf);
  assert.equal(me().hand, true);
  assert.equal(me().handSince, 5);

  env.clock.now = 9;
  env.sockets.last().emit({ type: 'state', connection: 'conn-ada', state: { muted: false, camera: null, screen: null, hand: true } });
  const ada = () => env.room.snapshot().people.find((person) => person.identity === 'ada-id');
  assert.equal(ada().hand, true);
  assert.equal(ada().handSince, 9);
  env.sockets.last().emit({ type: 'state', connection: 'conn-ada', state: { muted: false, camera: null, screen: null } });
  assert.equal(ada().hand, false);
  assert.equal(ada().handSince, null);

  env.room.setHand(false);
  assert.equal(lastState(env).hand, false);
  assert.equal(me().handSince, null);
});

test('a reaction shows at once for you, goes to Spring, and theirs arrive as events', async () => {
  const env = await joined({ peers: [{ connection: 'conn-ada', identity: 'ada-id', state: {} }] });
  await env.room.react('clap');
  assert.deepEqual(env.events.at(-1), { type: 'reaction', identity: 'me-id', reaction: 'clap' });
  assert.deepEqual(env.api.sent('react').at(-1).args, { id: 7, connection: 'conn-me', reaction: 'clap' });

  env.sockets.last().emit({ type: 'reaction', connection: 'conn-ada', identity: 'ada-id', reaction: 'heart' });
  assert.deepEqual(env.events.at(-1), { type: 'reaction', identity: 'ada-id', reaction: 'heart' });
  const count = env.events.length;
  env.sockets.last().emit({ type: 'reaction', connection: 'conn-nobody', identity: 'x', reaction: 'heart' });
  assert.equal(env.events.length, count);
  assert.equal(env.room.canReact, true);
});

test('a shared screen is asked for without this tab, at a calm frame rate, and keeps text sharp', async () => {
  const env = await joined();
  let asked = null;
  env.room.devices.getDisplayMedia = async (constraints) => {
    asked = constraints;
    return new FakeMediaStream([new FakeTrack('video', 'screen')]);
  };
  await env.room.setScreenShare(true);
  assert.equal(asked.selfBrowserSurface, 'exclude');
  assert.equal(asked.audio, false);
  assert.deepEqual(asked.video, { frameRate: { ideal: 15, max: 30 } });
  assert.equal(env.room.screen.getVideoTracks()[0].contentHint, 'detail');
});
