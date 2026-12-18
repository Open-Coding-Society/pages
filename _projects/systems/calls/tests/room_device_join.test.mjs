// The room joins its own call: a paired TV on Galène asks for the room device's pass while its room is live
// and the setting is on, sends its camera and microphone with it, asks for the call's sound only, leaves when
// the call stops being live or Spring sends it out, and asks again later.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RoomDeviceJoin } from '../js/room-device-join.js';
import { createFakeGalene } from './fake-galene.mjs';
import { tvFeed } from './room-tv-harness.mjs';

const PASS = { url: 'wss://galene.test/ws', group: 'ocs/room-41', token: 'room-pass', media: 'galene' };

function room({ pass = () => PASS, hasSource = true } = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ identity: 'room-device-id' });
  const connections = [];
  const ServerConnection = class extends kit.ServerConnection {
    constructor() { super(); connections.push(this); }
  };
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const clock = { at: 1000000 };
  const asked = [];
  const handle = RoomDeviceJoin.mount(layer, {
    source: hasSource ? { roomPass: async () => { asked.push(clock.at); return pass(); } } : {},
    loadGalene: async () => ServerConnection,
    devices: kit.devices,
    MediaStream: kit.MediaStream,
    now: () => clock.at,
  });
  return { handle, kit, connections, asked, clock, layer };
}

const live = (changes = {}) => ({
  ...tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'galene' }, sections: { tv: {}, 'room-device': { live: false } }, ...changes }),
  kind: 'paired',
});

async function joined(tv, feed = live()) {
  tv.handle.update(feed);
  for (let i = 0; i < 6; i += 1) await settle();
  const sc = tv.connections.at(-1);
  sc?.list?.({ 'room-device-id': { name: 'Room 210', roles: [], paused: false } });
  await settle();
  return sc;
}

test('it draws nothing of its own and never asks to take over the stage', () => {
  const tv = room();
  assert.equal(tv.handle.wants(live()), false);
});

test('a live room with the setting on joins with the room pass, sends camera and microphone and asks for sound only', async () => {
  const tv = room();
  const sc = await joined(tv);
  const join = sc.sent.find((message) => message.type === 'join');
  assert.equal(join.group, 'ocs/room-41');
  assert.equal(join.token, 'room-pass');
  assert.deepEqual(sc.sent.filter((message) => message.type === 'request').at(-1).request, { '': ['audio'] });
  const camera = Object.values(sc.up).find((stream) => stream.label === 'camera');
  assert.deepEqual(camera.stream.getTracks().map((track) => track.kind).sort(), ['audio', 'video']);
});

test('it asks for nothing while the call is not live, the setting is off, or the TV is not paired', async () => {
  const tv = room();
  tv.handle.update(live({ room: { id: 41, name: 'CSA', live: false, media: 'galene' } }));
  tv.handle.update({ ...live(), sections: { tv: {} } });
  tv.handle.update({ ...live(), room: { id: 41, name: 'CSA', live: true, media: 'mesh' } });
  tv.handle.update({ kind: 'unpaired' });
  await settle();
  assert.equal(tv.asked.length, 0);
});

test('a source that cannot ask for a room pass (a teacher\'s laptop) never joins', async () => {
  const tv = room({ hasSource: false });
  tv.handle.update(live());
  await settle();
  assert.equal(tv.connections.length, 0);
});

test('with no pass yet (a teacher is not in the call, or the TV is off) it asks again later, not on every feed', async () => {
  let pass = null;
  const tv = room({ pass: () => pass });
  tv.handle.update(live());
  await settle();
  tv.handle.update(live());
  await settle();
  assert.equal(tv.asked.length, 1, 'once, not on every feed');
  tv.clock.at += 16000;
  pass = PASS;
  const sc = await joined(tv);
  assert.equal(tv.asked.length, 2);
  assert.ok(sc.sent.some((message) => message.type === 'join'));
});

test('it leaves, stopping its camera and microphone, when the call stops being live', async () => {
  const tv = room();
  await joined(tv);
  const tracks = tv.kit.galene.previews.slice();
  assert.ok(tracks.length >= 2);
  tv.handle.update(live({ room: { id: 41, name: 'CSA', live: false, media: 'galene' } }));
  await settle();
  assert.ok(tracks.every((track) => track.stopped), 'its camera and microphone are off');
  assert.ok(tv.connections.at(-1).closes >= 1, 'it let go of the call');
});

test('sent out with the last supervisor, it asks again after a pause and joins again when Spring gives a pass', async () => {
  const tv = room();
  const sc = await joined(tv);
  sc.kick('WAITING_FOR_SUPERVISOR');
  await settle();
  const connections = tv.connections.length;
  tv.handle.update(live());
  await settle();
  assert.equal(tv.connections.length, connections, 'not at once');
  tv.clock.at += 16000;
  await joined(tv);
  assert.equal(tv.connections.length, connections + 1, 'after the pause it joins again');
});

test('a TV with neither camera nor microphone does not join', async () => {
  const tv = room();
  tv.kit.devices.getUserMedia = async () => { throw Object.assign(new Error('no device'), { name: 'NotFoundError' }); };
  tv.handle.update(live());
  for (let i = 0; i < 6; i += 1) await settle();
  assert.equal(tv.connections.length, 0);
});

test('destroy() leaves the call', async () => {
  const tv = room();
  const sc = await joined(tv);
  tv.handle.destroy();
  await settle();
  assert.ok(sc.closes >= 1);
  tv.handle.update(live());
  await settle();
  assert.equal(tv.connections.length, 1, 'it does not join again once destroyed');
});
