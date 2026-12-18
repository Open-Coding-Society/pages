import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallRoom } from '../js/call-room.js';
import { FakeMediaStream, FakeTrack, allowPlayback, createFakeGalene, mediaError } from './fake-galene.mjs';

const TEACHER = ['ROLE_TEACHER'];

async function lobbyTracks(devices, { audio, video }) {
  return {
    audio: audio ? (await devices.getUserMedia({ audio: true })).getAudioTracks()[0] : null,
    video: video ? (await devices.getUserMedia({ video: {} })).getVideoTracks()[0] : null,
  };
}

async function joined({ failures, audio = true, video = true, now } = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ failures });
  allowPlayback(document, kit.galene);
  const events = [];
  const sink = document.createElement('div');
  const room = new CallRoom({
    ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: sink,
    onChange: (event) => events.push(event), now,
  });
  const tracks = await lobbyTracks(kit.devices, { audio, video });
  await room.connect('ws://localhost:8443/ws', 'ocs/call-7', 'pass', tracks);
  const sc = kit.galene.connections.at(-1);
  // Spring hears the join and lists this person, as CallDirectory does.
  sc.list({ 'me-id': { name: 'Me Myself', roles: [], paused: false } });
  await settle();
  return { ...kit, sc, room, events, sink, tracks };
}

const self = (room) => room.snapshot().people.find((p) => p.isSelf);
const person = (room, identity) => room.snapshot().people.find((p) => p.identity === identity);
const camera = (sc) => Object.values(sc.up).find((c) => c.label === 'camera');

test('joining connects with the pass, asks for everyone\'s sound and video, and sends the lobby\'s camera and microphone', async () => {
  const { sc, room, tracks } = await joined();
  assert.equal(sc.url, 'ws://localhost:8443/ws');
  const join = sc.sent.find((m) => m.type === 'join');
  assert.equal(join.group, 'ocs/call-7');
  assert.equal(join.token, 'pass');
  assert.equal(join.username, undefined, 'Galène names the person from the pass');
  assert.deepEqual(sc.sent.find((m) => m.type === 'request').request, { '': ['audio', 'video'] });
  const up = camera(sc);
  assert.deepEqual(up.stream.getTracks(), [tracks.audio, tracks.video]);
  assert.deepEqual(up.pc.transceivers.map((t) => [t.sender.track, t.direction]), [[tracks.audio, 'sendonly'], [tracks.video, 'sendonly']]);
  const me = self(room);
  assert.equal(me.identity, 'me-id');
  assert.equal(me.name, 'Me Myself');
  assert.equal(me.micOn, true);
  assert.equal(me.cameraOn, true);
  assert.equal(me.camera, up.stream);
});

test('joining with no devices still joins, to listen', async () => {
  const { sc, room } = await joined({ audio: false, video: false });
  assert.equal(sc.socket, 'open');
  assert.equal(camera(sc), undefined, 'nothing to send');
  assert.equal(self(room).micOn, false);
  assert.equal(self(room).cameraOn, false);
});

test('your camera and microphone go up only once Galène has added you, so protocol.js has nothing to warn about', async () => {
  const { sc, galene } = await joined();
  assert.ok(camera(sc), 'the lobby\'s camera and microphone went up');
  assert.deepEqual(galene.warnings, []);
});

test('a join whose request can\'t be sent rejects and leaves the lobby its camera and microphone', async () => {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ failures: { request: new Error('Connection is not open') } });
  const events = [];
  const room = new CallRoom({ ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: document.createElement('div'), onChange: (event) => events.push(event) });
  const tracks = await lobbyTracks(kit.devices, { audio: true, video: true });
  const outcome = room.connect('ws://x/ws', 'ocs/call-7', 'pass', tracks).then(() => 'joined', (error) => error.message);
  await settle();
  assert.equal(await Promise.race([outcome, Promise.resolve('still waiting')]), 'Connection is not open');
  assert.equal(kit.galene.connections[0].socket, null, 'the connection is let go');
  assert.equal(tracks.video.stopped, false, 'the lobby still owns its preview');
  assert.equal(events.some((e) => e.type === 'disconnected'), false);
});

test('someone Spring lists shows with their name, roles and camera, and their voice plays from the sink', async () => {
  const { sc, room, events, sink, galene } = await joined();
  const ada = sc.someoneJoins({ identity: 'ada-id', name: 'Ada Lovelace', roles: TEACHER });
  await settle();
  const view = person(room, 'ada-id');
  assert.equal(view.name, 'Ada Lovelace');
  assert.deepEqual(view.roles, TEACHER);
  assert.equal(view.cameraOn, true);
  assert.equal(view.camera, sc.streamsOf(ada, 'camera')[0].stream);
  assert.equal(view.micOn, true);
  const audio = sink.querySelectorAll('audio');
  assert.equal(audio.length, 1);
  assert.equal(audio[0].srcObject, sc.streamsOf(ada, 'camera')[0].stream);
  assert.ok(galene.plays >= 1);
  assert.ok(events.some((e) => e.type === 'people'));

  sc.leaves(ada);
  await settle();
  assert.equal(person(room, 'ada-id'), undefined);
  assert.equal(sink.querySelectorAll('audio').length, 0);
});

test('a connection Spring hasn\'t listed shows nobody: Spring\'s own, or someone it is sending out', async () => {
  const { sc, room } = await joined();
  sc.addUser('spring-conn', 'spring');
  sc.someoneJoins({ identity: 'eve-id', listed: false });
  await settle();
  assert.deepEqual(room.snapshot().people.map((p) => p.identity), ['me-id']);
});

test('you show before Spring names you, with no name yet', async () => {
  const { document } = installFakeDom();
  const kit = createFakeGalene();
  allowPlayback(document, kit.galene);
  const room = new CallRoom({ ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: document.createElement('div'), onChange() {} });
  await room.connect('ws://x/ws', 'ocs/call-7', 'pass', {});
  assert.deepEqual(room.snapshot().people.map((p) => [p.identity, p.name, p.isSelf]), [['me-id', '', true]]);
});

test('your other tab is you, not someone else', async () => {
  const { sc, room } = await joined();
  sc.someoneJoins({ identity: 'me-id', name: 'Me Myself' });
  await settle();
  assert.equal(room.snapshot().people.length, 1);
});

test('someone paused waits in the lobby: off the call, on the paused list', async () => {
  const { sc, room } = await joined();
  sc.someoneJoins({ identity: 'ada-id', name: 'Ada' });
  // Spring may list Bo as paused a moment before its kick closes his connection.
  sc.someoneJoins({ identity: 'bo-id', name: 'Bo' });
  sc.list({ ...sc.people, 'bo-id': { name: 'Bo', roles: [], paused: true } });
  await settle();
  assert.deepEqual(room.snapshot().people.map((p) => p.identity).sort(), ['ada-id', 'me-id']);
  assert.deepEqual(room.snapshot().paused.map((p) => [p.identity, p.name, p.paused]), [['bo-id', 'Bo', true]]);
});

test('someone muted shows muted; their own data says so', async () => {
  const { sc, room } = await joined();
  const ada = sc.someoneJoins({ identity: 'ada-id', name: 'Ada', muted: true });
  await settle();
  assert.equal(person(room, 'ada-id').micOn, false);
  sc.setUserData(ada, {});
  await settle();
  assert.equal(person(room, 'ada-id').micOn, true);
});

test('loud enough counts as speaking, and it stops a moment after they go quiet', async () => {
  let clock = 1000;
  const { sc, room } = await joined({ now: () => clock });
  const ada = sc.someoneJoins({ identity: 'ada-id', name: 'Ada' });
  assert.equal(sc.streamsOf(ada, 'camera')[0].statsInterval, CallRoom.SPEAKING.every);
  sc.speak(ada, 0.5);
  assert.equal(person(room, 'ada-id').speaking, true);
  clock += 100;
  sc.speak(ada, 0);
  assert.equal(person(room, 'ada-id').speaking, true, 'a short pause still counts');
  clock += CallRoom.SPEAKING.holdMs + 1;
  sc.speak(ada, 0);
  assert.equal(person(room, 'ada-id').speaking, false);
  assert.equal(self(room).speaking, false);
});

test('the mic button mutes the microphone at once and tells the room', async () => {
  const { sc, room, tracks } = await joined();
  await room.setMicrophone(false);
  assert.equal(tracks.audio.enabled, false);
  assert.equal(tracks.audio.stopped, false, 'muted, not stopped, so unmuting is instant');
  assert.equal(self(room).micOn, false);
  assert.deepEqual(sc.users[sc.id].data, { muted: true });
  await room.setMicrophone(true);
  assert.equal(tracks.audio.enabled, true);
  assert.deepEqual(sc.users[sc.id].data, {});
  assert.equal(self(room).micOn, true);
});

test('turning the camera off stops it and sends a new stream with only the microphone', async () => {
  const { sc, room, tracks } = await joined();
  const before = camera(sc);
  await room.setCamera(false);
  assert.equal(tracks.video.stopped, true, 'the camera light goes off');
  const after = camera(sc);
  assert.notEqual(after, before);
  assert.equal(after.replace, before.id, 'the new stream replaces the old one for everyone');
  assert.deepEqual(after.stream.getTracks(), [tracks.audio]);
  assert.equal(self(room).cameraOn, false);
  assert.equal(self(room).camera, null);
  await room.setCamera(true);
  assert.equal(camera(sc).stream.getVideoTracks().length, 1);
  assert.equal(self(room).cameraOn, true);
});

test('with the camera and microphone both gone, nothing is sent', async () => {
  const { sc, room } = await joined({ audio: false });
  await room.setCamera(false);
  assert.equal(camera(sc), undefined);
  await room.setMicrophone(true);
  assert.equal(camera(sc).stream.getAudioTracks().length, 1, 'a microphone the lobby never had is asked for');
});

test('after Galène drops your camera stream, the camera button sends it again', async () => {
  const { sc, room, tracks } = await joined();
  sc.abortUp('camera');
  assert.equal(self(room).cameraOn, false, 'nothing is sent, so nothing shows as on');
  assert.equal(self(room).micOn, false);
  await room.setCamera(true);
  assert.deepEqual(camera(sc).stream.getTracks(), [tracks.audio, tracks.video]);
  assert.equal(self(room).cameraOn, true);
  assert.equal(self(room).micOn, true);
});

test('after Galène drops your camera stream, the mic button sends it again', async () => {
  const { sc, room, tracks } = await joined();
  sc.abortUp('camera');
  await room.setMicrophone(true);
  assert.deepEqual(camera(sc).stream.getTracks(), [tracks.audio, tracks.video]);
  assert.equal(self(room).micOn, true);
});

test('a camera stream Galène can\'t take leaves nothing half made and shows nothing sent', async () => {
  const { sc, room, galene } = await joined();
  galene.failures.transceiver = new Error('no transceiver');
  await assert.rejects(room.setCamera(false), /no transceiver/);
  assert.equal(camera(sc), undefined);
  assert.equal(self(room).micOn, false, 'the microphone isn\'t going anywhere');
  galene.failures.transceiver = null;
  await room.setMicrophone(true);
  assert.equal(camera(sc).stream.getAudioTracks().length, 1, 'the mic button sends it again');
});

test('a camera Galène can\'t make a stream for leaves the microphone going and shown, and the camera off', async () => {
  const { sc, room, galene } = await joined({ video: false });
  const sending = camera(sc);
  // protocol.js makes the new stream's connection before it closes the one being replaced.
  galene.failures.upstream = new Error('no peer connection');
  await assert.rejects(room.setCamera(true), /no peer connection/);
  assert.equal(camera(sc), sending, 'the microphone\'s stream is still up');
  assert.equal(self(room).micOn, true, 'so the mic shows on, and the mic button mutes it');
  assert.equal(self(room).cameraOn, false);
  assert.equal(galene.previews.at(-1).stopped, true, 'the camera light goes off');
});

test('a device the browser refuses rejects, and nothing changes', async () => {
  const { room } = await joined({ failures: { camera: mediaError('NotAllowedError') }, video: false });
  await assert.rejects(room.setCamera(true), /NotAllowedError/);
  assert.equal(self(room).cameraOn, false);
});

test('a screen share goes as its own stream and shows as a screen, and stops', async () => {
  const { sc, room, galene } = await joined();
  await room.setScreenShare(true);
  const share = Object.values(sc.up).find((c) => c.label === 'screenshare');
  assert.ok(share);
  const screens = room.snapshot().screens;
  assert.equal(screens.length, 1);
  assert.equal(screens[0].identity, 'me-id');
  assert.equal(screens[0].stream, share.stream);
  await room.setScreenShare(false);
  assert.equal(room.snapshot().screens.length, 0);
  assert.equal(galene.screens[0].stopped, true);
  assert.equal(share.closed, true);
});

test('stopping the share from the browser\'s own bar stops it here too', async () => {
  const { room, galene, events } = await joined();
  await room.setScreenShare(true);
  galene.screens[0].end();
  assert.equal(room.snapshot().screens.length, 0);
  assert.equal(events.at(-1).type, 'people');
});

test('someone else\'s shared screen shows as theirs', async () => {
  const { sc, room } = await joined();
  const ada = sc.someoneJoins({ identity: 'ada-id', name: 'Ada' });
  const share = sc.offer(ada, 'screenshare', ['video']);
  await settle();
  assert.deepEqual(room.snapshot().screens.map((s) => [s.identity, s.name, s.stream]), [['ada-id', 'Ada', share.stream]]);
});

test('a screen share Galène can\'t take stops the screen and leaves no stream half made', async () => {
  const { sc, room, galene } = await joined();
  galene.failures.transceiver = new Error('no transceiver');
  await assert.rejects(room.setScreenShare(true), /no transceiver/);
  assert.equal(galene.screens[0].stopped, true, 'the browser stops sharing the screen');
  assert.deepEqual(Object.values(sc.up).filter((c) => c.label === 'screenshare'), []);
  assert.equal(room.snapshot().screens.length, 0);
});

test('a refused screen share rejects', async () => {
  const { room } = await joined({ failures: { screen: mediaError('NotAllowedError') } });
  await assert.rejects(room.setScreenShare(true));
  assert.equal(room.snapshot().screens.length, 0);
});

test('each reason Spring sends someone out with says how the call ended', async () => {
  const cases = [
    ['REMOVED', { type: 'disconnected', reason: 'removed', why: 'REMOVED' }],
    ['ENDED', { type: 'disconnected', reason: 'ended', why: 'ENDED' }],
    ['PAUSED', { type: 'disconnected', reason: 'waiting', why: 'PAUSED' }],
    ['WAITING_FOR_SUPERVISOR', { type: 'disconnected', reason: 'waiting', why: 'WAITING_FOR_SUPERVISOR' }],
    ['WAITING_FOR_SECOND_ADULT', { type: 'disconnected', reason: 'waiting', why: 'WAITING_FOR_SECOND_ADULT' }],
    ['REJOIN', { type: 'disconnected', reason: 'lost', why: 'REJOIN' }],
  ];
  for (const [why, ending] of cases) {
    const { sc, events } = await joined();
    sc.kick(why);
    assert.deepEqual(events.at(-1), ending, why);
  }
});

test('what you were sending is kept after Spring sends you out, for the lobby to open again', async () => {
  const { sc, room } = await joined();
  await room.setMicrophone(false);
  sc.kick('PAUSED');
  assert.deepEqual(room.sending(), { audio: false, video: true });
});

test('a dropped connection is lost, and a "kicked" message from someone without op counts for nothing', async () => {
  const lost = await joined();
  lost.sc.drop();
  assert.deepEqual(lost.events.at(-1), { type: 'disconnected', reason: 'lost', why: null });
  const faked = await joined();
  faked.sc.kick('ENDED', { privileged: false });
  assert.deepEqual(faked.events.at(-1), { type: 'disconnected', reason: 'lost', why: null });
});

test('leaving says you left, stops every track, plays nothing and takes back every handler', async () => {
  const { sc, room, events, sink, tracks, galene } = await joined();
  sc.someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await room.setScreenShare(true);
  await room.disconnect();
  assert.deepEqual(events.at(-1), { type: 'disconnected', reason: 'left', why: null });
  assert.equal(tracks.audio.stopped, true);
  assert.equal(tracks.video.stopped, true);
  assert.equal(galene.screens[0].stopped, true);
  assert.equal(sink.querySelectorAll('audio').length, 0);
  ['onconnected', 'onjoined', 'onuser', 'ondownstream', 'onusermessage', 'onclose'].forEach((name) => assert.equal(sc[name], null, name));
  await settle();
  assert.equal(sc.socket, null, 'the socket closes');
  assert.deepEqual(galene.warnings, [], 'no stream is closed twice');
  const count = events.length;
  await room.disconnect();
  assert.equal(sc.closes, 1, 'a second disconnect does nothing');
  assert.equal(events.length, count);
});

test('sound the browser holds back is reported, and a click starts it', async () => {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ failures: { audio: mediaError('NotAllowedError') } });
  allowPlayback(document, kit.galene);
  const events = [];
  const room = new CallRoom({ ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: document.createElement('div'), onChange: (event) => events.push(event) });
  await room.connect('ws://x/ws', 'ocs/call-7', 'pass', {});
  kit.galene.connections[0].someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  assert.equal(room.snapshot().audioBlocked, true);
  assert.ok(events.some((e) => e.type === 'audio'));
  await assert.rejects(room.startAudio(), /NotAllowedError/);
  assert.equal(room.snapshot().audioBlocked, true, 'still held back after a failed try');
  kit.galene.failures.audio = null;
  await room.startAudio();
  assert.equal(room.snapshot().audioBlocked, false);
  assert.equal(events.at(-1).type, 'audio');
});

test('a server that can\'t be reached rejects, and the lobby\'s tracks keep running', async () => {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ failures: { connect: new Error('refused') } });
  const events = [];
  const room = new CallRoom({ ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: document.createElement('div'), onChange: (event) => events.push(event) });
  const tracks = await lobbyTracks(kit.devices, { audio: true, video: true });
  await assert.rejects(room.connect('ws://x/ws', 'ocs/call-7', 'pass', tracks), /could not reach/i);
  assert.equal(tracks.video.stopped, false, 'the lobby still owns its preview until a join works');
  assert.deepEqual(events, [], 'a join that never connected is not a call that disconnected');
});

test('a pass Galène refuses rejects and closes the connection', async () => {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ failures: { join: 'token expired' } });
  const room = new CallRoom({ ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: document.createElement('div'), onChange() {} });
  await assert.rejects(room.connect('ws://x/ws', 'ocs/call-7', 'pass', {}), /token expired/);
  await settle();
  assert.equal(kit.galene.connections[0].socket, null);
});

test('a camera that can\'t be sent is reported, and the call goes on to listen', async () => {
  const { sc, room, events, tracks } = await joined({ failures: { upstream: new Error('no WebRTC') } });
  assert.ok(events.some((e) => e.type === 'device'));
  assert.equal(camera(sc), undefined);
  assert.equal(tracks.video.stopped, true, 'the devices are let go');
  assert.equal(self(room).cameraOn, false);
});

test('a shared screen asks for sound and sends it with the picture, and stops both', async () => {
  const { sc, room } = await joined();
  const asked = [];
  const picture = new FakeTrack('video', 'screen');
  const sound = new FakeTrack('audio', 'tab');
  room.devices.getDisplayMedia = async (constraints) => { asked.push(constraints); return new FakeMediaStream([picture, sound]); };
  await room.setScreenShare(true);
  assert.deepEqual(asked, [{ video: true, audio: true }]);
  const share = Object.values(sc.up).find((c) => c.label === 'screenshare');
  assert.deepEqual(share.stream.getTracks(), [picture, sound]);
  await room.setScreenShare(false);
  assert.equal(picture.stopped, true);
  assert.equal(sound.stopped, true);
});

test('a browser that shares only the picture still shares it', async () => {
  const { sc, room, galene } = await joined();
  await room.setScreenShare(true);
  const share = Object.values(sc.up).find((c) => c.label === 'screenshare');
  assert.deepEqual(share.stream.getTracks(), [galene.screens[0]]);
});
