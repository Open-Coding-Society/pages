// BroadcastSources, BroadcastSender and EncoderKey: what a broadcast sends from the console. A screen
// or camera is captured in this browser before Go live, then sent to the broadcast's Galène room with
// the present pass Spring gives its owner; an encoder gets a WHIP address and a key that stays masked
// (out of the page's text and attributes) until the teacher asks to see it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { BroadcastSender, BroadcastSources, EncoderKey } from '../js/broadcast-sources.js';
import { CallModel } from '../js/call-model.js';
import { createFakeGalene, mediaError } from './fake-galene.mjs';

const words = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/broadcasts.yml', import.meta.url))], { encoding: 'utf8' }));
const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-AAAAAAAAAAAAAAAA', token: 'present-token', expiresIn: 60, canModerate: false, media: 'galene' };
const KEY = 'eyJhbGciOiJIUzI1NiJ9.station-key.signature';

test('a screen is what the browser\'s share picker gives, with sound only when asked', async () => {
  const kit = createFakeGalene();
  const asked = [];
  const devices = { ...kit.devices, getDisplayMedia: async (constraints) => { asked.push(constraints); return kit.devices.getDisplayMedia(constraints); } };
  const stream = await BroadcastSources.capture('SCREEN', devices, { audio: false, MediaStream: kit.MediaStream });
  assert.deepEqual(asked, [{ video: true, audio: false }]);
  assert.equal(stream.getVideoTracks()[0].label, 'screen');
  await BroadcastSources.capture('SCREEN', devices, { audio: true, MediaStream: kit.MediaStream });
  assert.deepEqual(asked[1], { video: true, audio: true });
});

test('a camera asks for the picture and, when sound goes to the TVs, the microphone on its own', async () => {
  const kit = createFakeGalene();
  const quiet = await BroadcastSources.capture('CAMERA', kit.devices, { audio: false, MediaStream: kit.MediaStream });
  assert.deepEqual(kit.galene.asked, [{ video: CallModel.CAMERA }]);
  assert.deepEqual(quiet.getTracks().map((track) => track.kind), ['video']);
  const loud = await BroadcastSources.capture('CAMERA', kit.devices, { audio: true, MediaStream: kit.MediaStream });
  assert.deepEqual(kit.galene.asked.slice(1), [{ video: CallModel.CAMERA }, { audio: true }]);
  assert.deepEqual(loud.getTracks().map((track) => track.kind), ['video', 'audio']);
});

test('a refused picker is the browser\'s own error, and a camera whose microphone fails stops its picture', async () => {
  const kit = createFakeGalene({ failures: { screen: mediaError('NotAllowedError') } });
  await assert.rejects(BroadcastSources.capture('SCREEN', kit.devices, { MediaStream: kit.MediaStream }), { name: 'NotAllowedError' });
  const noMic = createFakeGalene({ failures: { microphone: mediaError('NotFoundError') } });
  await assert.rejects(BroadcastSources.capture('CAMERA', noMic.devices, { audio: true, MediaStream: noMic.MediaStream }), { name: 'NotFoundError' });
  assert.equal(noMic.galene.previews[0].stopped, true, 'the camera goes off again');
  await assert.rejects(BroadcastSources.capture('CARD', kit.devices), /CARD/);
});

test('stop ends every track of a captured source', async () => {
  const kit = createFakeGalene();
  const stream = await BroadcastSources.capture('CAMERA', kit.devices, { audio: true, MediaStream: kit.MediaStream });
  BroadcastSources.stop(stream);
  assert.ok(stream.getTracks().every((track) => track.stopped));
  BroadcastSources.stop(null);
});

test('the sender joins the broadcast\'s room with its pass and sends the stream, labelled, send-only', async () => {
  installFakeDom();
  const kit = createFakeGalene();
  const stream = await BroadcastSources.capture('SCREEN', kit.devices, { MediaStream: kit.MediaStream });
  const sender = new BroadcastSender({ ServerConnection: kit.ServerConnection });
  await sender.send(pass, stream, 'screenshare');
  const sc = kit.galene.connections[0];
  assert.equal(sc.url, pass.url);
  assert.equal(sc.sent.find((message) => message.type === 'join').token, 'present-token');
  const [up] = Object.values(sc.up);
  assert.equal(up.label, 'screenshare');
  assert.equal(up.stream, stream);
  assert.deepEqual(up.pc.getTransceivers().map((each) => each.direction), ['sendonly']);
  sender.close();
  assert.equal(sc.closes, 1);
  sender.close();
  assert.equal(sc.closes, 1, 'closing twice is harmless');
});

test('a refused pass, or a room that can\'t be reached, rejects and leaves nothing open', async () => {
  const refused = createFakeGalene({ failures: { join: 'not authorised' } });
  const stream = new refused.MediaStream([]);
  await assert.rejects(new BroadcastSender({ ServerConnection: refused.ServerConnection }).send(pass, stream, 'camera'), /refused/);
  assert.equal(refused.galene.connections[0].closes, 1);
  const unreachable = createFakeGalene({ failures: { connect: true } });
  await assert.rejects(new BroadcastSender({ ServerConnection: unreachable.ServerConnection }).send(pass, stream, 'camera'), /reach/);
});

test('the room dropping a sender that was sending says so once', async () => {
  const kit = createFakeGalene();
  const dropped = [];
  const sender = new BroadcastSender({ ServerConnection: kit.ServerConnection, onClosed: () => dropped.push(true) });
  await sender.send(pass, new kit.MediaStream([]), 'camera');
  kit.galene.connections[0].drop();
  assert.equal(dropped.length, 1);
});

function mountKey({ key = { whipUrl: 'https://galene.test/group/ocs-ingest/tv-AAAAAAAAAAAAAAAA.whip', token: KEY, expiresIn: 60 }, onNewKey = async () => null, timers } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const copied = [];
  const handle = EncoderKey.mount(slot, { text: words.text, key, onNewKey, clipboard: { writeText: async (value) => { copied.push(value); } }, timers });
  return { slot, handle, copied };
}

const everything = (slot) => slot.innerHTML; // text and attributes, as serialized
const button = (slot, name) => slot.querySelector(`[data-broadcast="${name}"]`);

test('the encoder\'s key stays out of the page until the teacher shows it, and Copy needs no showing', async () => {
  const { slot, copied } = mountKey();
  assert.ok(slot.textContent.includes('https://galene.test/group/ocs-ingest/tv-AAAAAAAAAAAAAAAA.whip'), 'the address is plain to see');
  assert.equal(everything(slot).includes(KEY), false, 'masked: not in the text, not in an attribute');
  assert.equal(everything(slot).includes('station-key'), false);
  button(slot, 'copy-key').click();
  await settle();
  assert.deepEqual(copied, [KEY]);
  assert.equal(button(slot, 'copy-key').textContent, words.text.copied);
  button(slot, 'show-key').click();
  assert.ok(slot.textContent.includes(KEY));
  assert.equal(button(slot, 'show-key').getAttribute('aria-pressed'), 'true');
  assert.equal(button(slot, 'show-key').textContent, words.text.hide_key);
  button(slot, 'show-key').click();
  assert.equal(everything(slot).includes(KEY), false, 'hidden again');
});

test('the key says how long it works, says when it has run out, and New key replaces it', async () => {
  const pending = [];
  const timers = { setTimeout: (fn, ms) => { pending.push({ fn, ms }); return pending.length; }, clearTimeout: () => {} };
  const fresh = { whipUrl: 'https://galene.test/group/ocs-ingest/tv-AAAAAAAAAAAAAAAA.whip', token: 'second-key', expiresIn: 60 };
  let asked = 0;
  const { slot, copied } = mountKey({ timers, onNewKey: async () => { asked += 1; return fresh; } });
  assert.ok(slot.textContent.includes(CallModel.format(words.text.encoder_steps, { seconds: 60 })));
  assert.equal(pending[0].ms, 60000);
  pending[0].fn();
  assert.ok(slot.textContent.includes(words.text.key_expired));
  button(slot, 'new-key').click();
  await settle();
  assert.equal(asked, 1);
  assert.equal(slot.textContent.includes(words.text.key_expired), false);
  button(slot, 'copy-key').click();
  await settle();
  assert.deepEqual(copied, ['second-key']);
});

test('destroy empties the slot and forgets the key', () => {
  const { slot, handle } = mountKey();
  handle.destroy();
  assert.equal(slot.childNodes.length, 0);
});
