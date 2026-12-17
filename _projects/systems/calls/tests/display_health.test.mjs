// The TV's overlay: hidden while the TV is well; "Reconnecting…" while the feed is lost (the board
// below keeps its last state); the room device banner while the room's camera and mic are in the call.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayHealth } from '../js/display-health.js';
import { tvFeed } from './room-tv-harness.mjs';

function overlay() {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const handle = DisplayHealth.mount(layer, { text: { reconnecting: 'Reconnecting…', room_device: 'This room’s camera and mic are in the call' } });
  return { layer, handle };
}

test('a well TV shows nothing over its layers', () => {
  const tv = overlay();
  assert.equal(tv.layer.hidden, true);
  tv.handle.update({ ...tvFeed(), kind: 'paired', connection: 'ok' });
  assert.equal(tv.layer.hidden, true);
  assert.equal(tv.handle.wants(tvFeed()), false);
});

test('a lost feed says Reconnecting until the next answer', () => {
  const tv = overlay();
  tv.handle.update({ ...tvFeed(), kind: 'paired', connection: 'lost' });
  assert.equal(tv.layer.hidden, false);
  assert.equal(tv.layer.textContent, 'Reconnecting…');
  assert.equal(tv.layer.querySelector('[role]'), null, 'no live region on a TV');
  tv.handle.update({ ...tvFeed(), kind: 'paired', connection: 'ok' });
  assert.equal(tv.layer.hidden, true);
  assert.equal(tv.layer.textContent, '');
});

test('the room device banner stays up while the room\'s camera and mic are in the call', () => {
  const tv = overlay();
  const live = tvFeed();
  live.sections['room-device'] = { live: true };
  tv.handle.update({ ...live, kind: 'paired' });
  tv.handle.update({ ...live, kind: 'paired' });
  assert.equal(tv.layer.querySelectorAll('.ocs__banner--live').length, 1);
  assert.match(tv.layer.textContent, /camera and mic are in the call/);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  assert.equal(tv.layer.querySelectorAll('.ocs__banner').length, 0);
});
