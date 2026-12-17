// What the room should know whatever the TV shows, as status pills for the header of the layer that has
// the screen: "Reconnecting…" while the feed is lost (the layer keeps its last state, so the TV is never
// blank) and the room device's line while the room's camera and mic are in the call. A room TV's layer
// is a whole screen and never shows a toast, so nothing goes over the board or the shared screens.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayHealth } from '../js/display-health.js';
import { tvFeed } from './room-tv-harness.mjs';

const WORDS = { reconnecting: 'Reconnecting…', room_device: 'This room’s camera and mic are in the call' };
const pills = (feed) => {
  const { document } = installFakeDom();
  return DisplayHealth.pills(feed, WORDS, document);
};
const read = (list) => list.map((pill) => [pill.textContent, pill.className]);

test('a well TV has nothing to say', () => {
  assert.deepEqual(pills({ ...tvFeed(), kind: 'paired', connection: 'ok' }), []);
});

test('a lost feed says Reconnecting, with no live region', () => {
  const list = pills({ ...tvFeed(), kind: 'paired', connection: 'lost' });
  assert.deepEqual(read(list), [['Reconnecting…', 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting']]);
  assert.equal(list[0].getAttribute('role'), null);
});

test('the room device line shows while the room\'s camera and mic are in the call, before Reconnecting', () => {
  const feed = tvFeed();
  feed.sections['room-device'] = { live: true };
  assert.deepEqual(read(pills({ ...feed, kind: 'paired', connection: 'lost' })), [
    ['This room’s camera and mic are in the call', 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live'],
    ['Reconnecting…', 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting'],
  ]);
});

test('a TV without its room says nothing here: the pairing layer has its own lines', () => {
  assert.deepEqual(pills({ kind: 'unpaired', code: null, problem: 'unreachable' }), []);
  assert.deepEqual(pills(null), []);
});
