// What the room should know whatever the TV shows, drawn inside the layer that has the screen (a room TV's
// layer is a whole screen and never shows a toast, so nothing goes over the board or the shared screens):
// "Reconnecting…" as a pill in the corner while the feed is lost (the layer keeps its last state, so the
// TV is never blank), and the room device's banner across the top while the room's camera and mic are in
// the call. The banner is kept from feed to feed, so it drops in once.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayHealth } from '../js/display-health.js';
import { tvFeed } from './room-tv-harness.mjs';

const WORDS = { reconnecting: 'Reconnecting…', room_device: 'This room’s camera and mic are in the call' };
const paired = (extra = {}) => ({ ...tvFeed(), kind: 'paired', ...extra });
const withRoomDevice = (extra = {}) => {
  const feed = paired(extra);
  feed.sections['room-device'] = { live: true };
  return feed;
};

test('a well TV has nothing to say', () => {
  const { document } = installFakeDom();
  assert.deepEqual(DisplayHealth.pills(paired({ connection: 'ok' }), WORDS, document), []);
  assert.equal(DisplayHealth.banner(paired(), WORDS, null, document), null);
});

test('a lost feed says Reconnecting in a warning pill, with no live region', () => {
  const { document } = installFakeDom();
  const pills = DisplayHealth.pills(paired({ connection: 'lost' }), WORDS, document);
  assert.deepEqual(pills.map((pill) => [pill.textContent, pill.className]), [['Reconnecting…', 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting']]);
  assert.equal(pills[0].getAttribute('role'), null);
});

test('the room device\'s banner is the live banner, and the same one while the camera and mic stay in', () => {
  const { document } = installFakeDom();
  const banner = DisplayHealth.banner(withRoomDevice(), WORDS, null, document);
  assert.equal(banner.className, 'ocs__banner ocs__banner--live');
  assert.equal(banner.querySelector('.ocs__banner-text').textContent, 'This room’s camera and mic are in the call');
  assert.equal(banner.getAttribute('role'), null, 'no live region on a TV');
  assert.equal(DisplayHealth.banner(withRoomDevice({ connection: 'lost' }), WORDS, banner, document), banner);
  assert.equal(DisplayHealth.banner(paired(), WORDS, banner, document), null);
});

test('a TV without its room says nothing here: the pairing layer has its own lines', () => {
  const { document } = installFakeDom();
  assert.deepEqual(DisplayHealth.pills({ kind: 'unpaired', code: null, problem: 'unreachable' }, WORDS, document), []);
  assert.deepEqual(DisplayHealth.pills(null, WORDS, document), []);
  assert.equal(DisplayHealth.banner({ kind: 'unpaired', sections: { 'room-device': { live: true } } }, WORDS, null, document), null);
});
