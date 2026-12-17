// The student's Show it: the ask appears only when Spring lists them in display.asking, Show it goes
// through the one ask path (and the share-only connection under Galène), Not now and Take my screen
// off clear the Allow and say "Your screen stays private". Focus never moves to the banner.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { ConsentPanel } from '../js/panel-consent.js';
import { clockTimers, recordingMotion } from './room-tv-harness.mjs';

const TEXT = {
  ask: 'The teacher wants to show your screen on the room TV', ask_lap: ' and classmates’ laptops', not_now: 'Not now', show_it: 'Show it',
  showing: 'Showing…', shown: 'You’re on the room TV', take_off: 'Take my screen off', private: 'Your screen stays private',
  share_first: 'Share your screen first, then press Show it.', failed: 'That didn’t go through. Try again.', tab_title: 'The teacher wants to show your screen',
};
const state = (display) => ({ section: (name) => (name === 'display' ? display : null), get: () => ({}) });
const asking = (destinations = ['room-tv']) => state({ shown: [], asking: ['ada'], destinations, max: 4 });
const shown = state({ shown: [{ identity: 'ada', name: 'Ada', allowed: true }], asking: [], destinations: ['room-tv'] });
const quiet = state({ shown: [], asking: [], destinations: ['room-tv'] });

function panel({ pass = null, sharing = true, hidden = false } = {}) {
  const { document } = installFakeDom();
  document.hidden = hidden;
  document.title = 'CSA call';
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const calls = [];
  const shares = [];
  const timers = clockTimers();
  const consent = { allow: async () => { calls.push('allow'); return pass ? { pass } : null; }, leave: async () => { calls.push('leave'); } };
  const handle = ConsentPanel.mount(slot, {
    text: TEXT, self: { identity: 'ada' }, consent, motion: recordingMotion(), timers, document,
    people: { snapshot: () => ({ screens: sharing ? [{ identity: 'ada', isSelf: true, stream: { id: 'screen' } }] : [] }) },
    openShareOnly: async (stream, given) => { const share = { stream, pass: given, left: 0, leave() { this.left += 1; } }; shares.push(share); return share; },
  });
  return { slot, handle, calls, shares, timers, document };
}

const button = (slot, hook) => slot.querySelector(`[data-call="${hook}"]`);

test('nothing shows until Spring asks', () => {
  const view = panel();
  view.handle.update(quiet);
  assert.equal(view.slot.childNodes.length, 0);
});

test('the ask names the room TV, with Not now and Show it, as a status line that takes no focus', () => {
  const view = panel();
  const before = view.document.activeElement;
  view.handle.update(asking());
  const banner = view.slot.querySelector('.ocs__banner');
  assert.equal(banner.getAttribute('role'), 'status');
  assert.equal(banner.querySelector('.ocs__banner-text').textContent, 'The teacher wants to show your screen on the room TV');
  assert.deepEqual(banner.querySelectorAll('button').map((each) => each.textContent), ['Not now', 'Show it']);
  assert.equal(view.document.activeElement, before);
});

test('while the lap screen is open the ask says classmates\' laptops too', () => {
  const view = panel();
  view.handle.update(asking(['room-tv', 'lap-screen']));
  assert.equal(view.slot.querySelector('.ocs__banner-text').textContent, 'The teacher wants to show your screen on the room TV and classmates’ laptops');
});

test('Show it under Galène allows, then sends this screen on its own connection with the pass', async () => {
  const view = panel({ pass: { url: 'wss://g', group: 'ocs/room-41/screen', token: 't' } });
  view.handle.update(asking());
  button(view.slot, 'consent-show').click();
  await settle();
  await settle();
  assert.deepEqual(view.calls, ['allow']);
  assert.equal(view.shares.length, 1);
  assert.deepEqual(view.shares[0].stream, { id: 'screen' });
  assert.equal(view.shares[0].pass.group, 'ocs/room-41/screen');
});

test('Show it before sharing asks the student to share first and takes the Allow back', async () => {
  const view = panel({ pass: { url: 'wss://g', group: 'g/screen', token: 't' }, sharing: false });
  view.handle.update(asking());
  button(view.slot, 'consent-show').click();
  await settle();
  await settle();
  assert.deepEqual(view.calls, ['allow', 'leave']);
  assert.match(view.slot.textContent, /Share your screen first/);
});

test('Not now keeps the screen private and says so', async () => {
  const view = panel();
  view.handle.update(asking());
  button(view.slot, 'consent-not-now').click();
  await settle();
  assert.deepEqual(view.calls, ['leave']);
  assert.equal(view.slot.textContent, 'Your screen stays private');
  view.handle.update(quiet);
  await view.timers.advance(ConsentPanel.NOTE_MS);
  assert.equal(view.slot.childNodes.length, 0);
});

test('while shown, the banner stays with Take my screen off, which ends the share and the Allow', async () => {
  const view = panel({ pass: { url: 'wss://g', group: 'g/screen', token: 't' } });
  view.handle.update(asking());
  button(view.slot, 'consent-show').click();
  await settle();
  await settle();
  view.handle.update(shown);
  assert.equal(view.slot.querySelector('.ocs__banner-text').textContent, 'You’re on the room TV');
  button(view.slot, 'consent-take-off').click();
  await settle();
  assert.equal(view.shares[0].left, 1);
  assert.deepEqual(view.calls, ['allow', 'leave']);
  assert.equal(view.slot.textContent, 'Your screen stays private');
});

test('a hidden tab shows the ask in its title until it is answered', () => {
  const view = panel({ hidden: true });
  view.handle.update(asking());
  assert.equal(view.document.title, 'The teacher wants to show your screen · CSA call');
  view.handle.update(quiet);
  assert.equal(view.document.title, 'CSA call');
});

test('the call page hands update() the room\'s envelope, and the ask still comes', () => {
  const view = panel();
  view.handle.update({ v: 1, seq: 4, display: { shown: [], asking: ['ada'], destinations: ['room-tv'], max: 4 } });
  assert.equal(view.slot.querySelector('.ocs__banner-text').textContent, 'The teacher wants to show your screen on the room TV');
});

test('who the page is is read at each update, since on Galène the room names you a moment after the join', () => {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  const self = { identity: null };
  const handle = ConsentPanel.mount(slot, { text: TEXT, self, consent: {}, motion: recordingMotion(), timers: clockTimers(), document });
  handle.update(asking());
  assert.equal(slot.childNodes.length, 0);
  self.identity = 'ada';
  handle.update(asking(['room-tv', 'lap-screen']));
  assert.equal(slot.querySelector('.ocs__banner-text').textContent, 'The teacher wants to show your screen on the room TV and classmates’ laptops');
});
