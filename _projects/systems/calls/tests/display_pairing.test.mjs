// The TV's pairing layer (UI-DIRECTION 6.3, MOTION 5.1): the code at figure size in groups of
// three, a QR whose address carries the code in its #fragment, a countdown to a new code, and the
// pair moment when a teacher claims the screen: the code flaps to PAIRED, the room's name rises, a
// two-second hold, then the layer lets the idle board take over. No view transition on a TV.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayPairing, PairingQr } from '../js/display-pairing.js';
import { ScreenClock } from '../js/display-page.js';
import { clockTimers, recordingMotion, vendoredQr } from './room-tv-harness.mjs';

const TEXT = {
  title: 'Pair this screen',
  getting_code: 'Getting a code…',
  steps: 'Scan with your phone, or go to {address} and type the code.',
  new_code_in: 'New code in',
  code_label: 'Pairing code {code}',
  paired_word: 'PAIRED',
  paired_label: 'Paired with {room}',
  paired_reduced: 'Paired · {room}',
  busy: 'Lots of screens are pairing right now. Trying again in a minute.',
  unreachable: 'Can’t reach OCS. Trying again in {seconds} seconds.',
  ended: 'Pairing ended at {time}',
  qr_label: 'QR code for the pairing page',
};

function pairingLayer({ reduced = false, tier = 'full' } = {}) {
  const { document, window } = installFakeDom();
  window.qrcode = vendoredQr();
  const timers = clockTimers();
  const motion = recordingMotion({ reduced, tier });
  const layer = document.createElement('section');
  layer.className = 'ocs__screen-layer';
  document.body.appendChild(layer);
  const clock = new ScreenClock({ timers, timeZone: 'America/Los_Angeles' });
  let refreshed = 0;
  const handle = DisplayPairing.mount(layer, {
    text: TEXT, motion, clock, timers, baseurl: '', siteTitle: 'Open Coding Society',
    claimUrl: 'https://pages.example.org/calls/display/claim/', refresh: () => { refreshed += 1; },
  });
  return { document, layer, handle, motion, timers, refreshed: () => refreshed };
}

const UNPAIRED = { kind: 'unpaired', serverTime: '2026-12-16T21:00:00Z', code: { value: 'K7Q4M2', expiresAt: '2026-12-16T21:08:12Z' }, problem: null };
const find = (root, selector) => root.querySelector(selector);

test('it wants the screen while there is a code to show, and not once the TV has its room', () => {
  const tv = pairingLayer();
  assert.equal(tv.handle.wants({ kind: 'starting' }), false);
  assert.equal(tv.handle.wants({ kind: 'pairing-off' }), false);
  assert.equal(tv.handle.wants(UNPAIRED), true);
  assert.equal(tv.handle.wants({ kind: 'pairing-ended', endedAt: '2026-12-17T00:00:00Z' }), true);
  assert.equal(tv.handle.wants({ kind: 'paired', room: { name: 'CSA' } }), false, 'a TV turned on already paired never shows the moment');
});

test('the code shows in two groups of three, spelled out for a screen reader, with the QR and its address', async () => {
  const tv = pairingLayer();
  tv.handle.update(UNPAIRED);
  await PairingQr.ready;
  const code = find(tv.layer, '.ocs__code');
  assert.deepEqual(code.querySelectorAll('b').map((group) => group.textContent), ['K7Q', '4M2']);
  assert.equal(code.getAttribute('aria-label'), 'Pairing code K 7 Q 4 M 2');
  assert.equal(find(tv.layer, 'h3').textContent, 'Pair this screen');
  assert.match(tv.layer.textContent, /go to pages\.example\.org\/calls\/display\/claim and type the code\./);
  const qr = find(tv.layer, '.ocs__qr');
  assert.equal(find(qr, 'figcaption').textContent, 'pages.example.org/calls/display/claim');
  const svg = find(qr, 'svg');
  assert.equal(svg.getAttribute('aria-label'), 'QR code for the pairing page');
  assert.equal(svg.getAttribute('fill'), 'currentColor');
  assert.ok(find(svg, 'path').getAttribute('d').length > 100);
  assert.equal(tv.layer.classList.contains('ocs__screen'), true, 'the layer is a screen of its own, so its header reads at room size');
  assert.equal(find(tv.layer, '.ocs__section-title').textContent, 'Open Coding Society');
});

test('the QR carries the code only in the #fragment, which no server log sees', () => {
  installFakeDom();
  const text = PairingQr.address('https://pages.example.org/calls/display/claim/', 'K7Q4M2');
  assert.equal(text, 'https://pages.example.org/calls/display/claim/#code=K7Q4M2');
});

test('the countdown runs to the code\'s expiry, and an expired code leaves the screen before a new one comes', async () => {
  const tv = pairingLayer();
  tv.handle.update(UNPAIRED);
  assert.equal(find(tv.layer, '.ocs__countdown').textContent, '8:12');
  await tv.timers.advance(12000);
  assert.equal(find(tv.layer, '.ocs__countdown').textContent, '8:00');
  await tv.timers.advance(8 * 60 * 1000);
  assert.equal(find(tv.layer, '.ocs__code'), null, 'no code that can no longer be claimed');
  assert.match(tv.layer.textContent, /Getting a code…/);
});

test('a new code turns over only the characters that changed, with no shuffle, and the QR is redrawn', async () => {
  const tv = pairingLayer();
  tv.handle.update(UNPAIRED);
  const before = find(find(tv.layer, '.ocs__qr'), 'path').getAttribute('d');
  tv.motion.flaps.length = 0;
  tv.handle.update({ ...UNPAIRED, code: { value: 'K7Q9X3', expiresAt: '2026-12-16T21:20:00Z' } });
  assert.deepEqual(tv.motion.flaps.map((flap) => [flap.text, flap.options.shuffle ?? 0]), [['K7Q', 0], ['9X3', 0]]);
  assert.notEqual(find(find(tv.layer, '.ocs__qr'), 'path').getAttribute('d'), before);
});

test('the claim flaps the code to PAIRED, says the room first to a screen reader, raises its name, holds two seconds and hands over', async () => {
  const tv = pairingLayer();
  tv.handle.update(UNPAIRED);
  tv.motion.flaps.length = 0;
  const paired = { kind: 'paired', serverTime: '2026-12-16T21:01:00Z', room: { name: 'CSA' }, screen: { name: 'Room 210 TV' } };
  assert.equal(tv.handle.wants(paired), true, 'the moment keeps the screen');
  tv.handle.update(paired);
  const code = find(tv.layer, '.ocs__code');
  assert.equal(code.getAttribute('aria-label'), 'Paired with CSA');
  assert.deepEqual(tv.motion.flaps.map((flap) => [flap.text, flap.options.shuffle, flap.options.stagger]), [['PAI', 2, 30], ['RED', 2, 30]]);
  assert.equal(tv.motion.leaves.length, 3, 'the steps, the countdown and the QR fade out');
  assert.equal(tv.motion.transitions.length, 0, 'a TV starts no view transition');
  await tv.timers.advance(600);
  const title = find(tv.layer, '.ocs__section-title');
  assert.equal(title.textContent, 'CSA');
  assert.equal(tv.layer.classList.contains('ocs__screen--compact'), false, 'the name rises at title size');
  await tv.timers.advance(2000);
  assert.equal(tv.refreshed(), 0, 'still holding');
  await tv.timers.advance(800);
  assert.equal(tv.refreshed(), 1);
  assert.equal(tv.handle.wants(paired), false, 'the idle board takes over');
});

test('under reduced motion the code crosses to "Paired · CSA" with no flips or shuffles', async () => {
  const tv = pairingLayer({ reduced: true });
  tv.handle.update(UNPAIRED);
  tv.motion.flaps.length = 0;
  tv.handle.update({ kind: 'paired', room: { name: 'CSA' } });
  assert.deepEqual(tv.motion.flaps.map((flap) => [flap.text, flap.options.unit, flap.options.shuffle ?? 0]), [['Paired · CSA', 'word', 0]]);
  await tv.timers.advance(2800);
  assert.equal(tv.refreshed(), 1);
});

test('a lite TV flips once without a shuffle', () => {
  const tv = pairingLayer({ tier: 'lite' });
  tv.handle.update(UNPAIRED);
  tv.motion.flaps.length = 0;
  tv.handle.update({ kind: 'paired', room: { name: 'CSA' } });
  assert.deepEqual(tv.motion.flaps.map((flap) => flap.options.shuffle ?? 0), [0, 0]);
});

test('busy and unreachable answers say so without a code; a pairing that ran out says when', () => {
  const tv = pairingLayer();
  tv.handle.update({ kind: 'unpaired', code: null, problem: 'busy', retryInSeconds: 60 });
  assert.match(tv.layer.textContent, /Lots of screens are pairing right now/);
  assert.equal(find(tv.layer, '.ocs__code'), null);
  tv.handle.update({ kind: 'unpaired', code: null, problem: 'unreachable', retryInSeconds: 15 });
  assert.match(tv.layer.textContent, /Can’t reach OCS\. Trying again in 15 seconds\./);
  tv.handle.update({ kind: 'pairing-ended', endedAt: '2026-12-17T00:00:00Z' });
  assert.match(tv.layer.textContent, /Pairing ended at 4:00 PM/);
});

test('words from the feed go in as text, never as markup', () => {
  const tv = pairingLayer();
  tv.handle.update(UNPAIRED);
  tv.handle.update({ kind: 'paired', room: { name: '<img src=x onerror=alert(1)>' } });
  assert.equal(tv.layer.querySelectorAll('img').length, 0);
  assert.match(find(tv.layer, '.ocs__code').getAttribute('aria-label'), /<img src=x/);
});

test('destroy stops the countdown', async () => {
  const tv = pairingLayer();
  tv.handle.update(UNPAIRED);
  tv.handle.destroy();
  assert.equal(tv.timers.pending.size, 0);
});
