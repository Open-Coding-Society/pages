// CallDevices: the lobby's pickers, the mic meter, and which reason a device error is.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallDevices } from '../js/call-devices.js';

test('a browser\'s device errors become the lobby\'s media states', () => {
  assert.equal(CallDevices.reasonFor({ name: 'NotAllowedError' }), 'MEDIA_BLOCKED');
  assert.equal(CallDevices.reasonFor({ name: 'SecurityError' }), 'MEDIA_BLOCKED');
  assert.equal(CallDevices.reasonFor({ name: 'NotFoundError' }), 'MEDIA_NOT_FOUND');
  assert.equal(CallDevices.reasonFor({ name: 'OverconstrainedError' }), 'MEDIA_NOT_FOUND');
  assert.equal(CallDevices.reasonFor({ name: 'NotReadableError' }), 'MEDIA_IN_USE');
  assert.equal(CallDevices.reasonFor({ name: 'AbortError' }), 'MEDIA_IN_USE');
  assert.equal(CallDevices.reasonFor(new Error('no devices at all')), 'MEDIA_NOT_FOUND');
});

test('which browser\'s unblock steps to show', () => {
  assert.equal(CallDevices.browser('Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'), 'safari');
  assert.equal(CallDevices.browser('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'), 'chrome');
  assert.equal(CallDevices.browser('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0'), 'edge');
  assert.equal(CallDevices.browser('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0'), 'firefox');
  assert.equal(CallDevices.browser(''), 'default');
});

test('the pickers list each kind of device with a fallback name, and remember the choice', async () => {
  const stored = new Map();
  const devices = new CallDevices({
    mediaDevices: { enumerateDevices: async () => [
      { kind: 'videoinput', deviceId: 'cam-1', label: 'FaceTime HD Camera' },
      { kind: 'audioinput', deviceId: 'default', label: '' },
      { kind: 'audioinput', deviceId: 'mic-2', label: 'USB Mic' },
      { kind: 'audiooutput', deviceId: 'spk-1', label: 'Speakers' },
    ] },
    storage: { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
  });
  const lists = await devices.list();
  assert.deepEqual(lists.videoinput.map((device) => device.deviceId), ['cam-1']);
  assert.deepEqual(lists.audioinput.map((device) => device.label), ['', 'USB Mic']);
  devices.choose('audioinput', 'mic-2');
  assert.equal(devices.chosen('audioinput'), 'mic-2');
  assert.deepEqual(devices.constraints('audio'), { audio: { deviceId: { exact: 'mic-2' } } });
  assert.deepEqual(devices.constraints('video').video.deviceId, undefined);
  assert.equal(CallDevices.canPickSpeaker({ setSinkId() {} }), true);
  assert.equal(CallDevices.canPickSpeaker({}), false);
});

test('the meter reads the loudest sample of the microphone, 0 to 1', () => {
  const samples = new Uint8Array([128, 128, 192, 64, 128]);
  const analyser = { fftSize: 32, getByteTimeDomainData: (array) => { array.fill(128); array.set(samples); } };
  const level = CallDevices.levelOf(analyser);
  assert.equal(Math.round(level * 100), 50);
});
