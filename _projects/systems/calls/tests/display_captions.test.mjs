// Captions on the room TV: only while a moderator shows them there (the feed's captions section),
// the lines the ticking moderator's page forwards on the relay, the last two at caption size along
// the foot of the screen, as text; a quiet spell clears the words (the band keeps its place); off
// takes the band away.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayCaptions } from '../js/display-captions.js';
import { clockTimers } from './room-tv-harness.mjs';

const on = { serverTime: '2026-12-17T18:00:00Z', sections: { captions: { on: true, language: 'en' } } };
const off = { serverTime: '2026-12-17T18:00:00Z', sections: {} };

function mount() {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  const timers = clockTimers(Date.parse('2026-12-17T18:00:00Z'));
  let heard = null;
  const handle = DisplayCaptions.mount(layer, { text: { label: 'Captions' }, document, timers, relay: { on: (channel, fn) => { heard = [channel, fn]; return () => {}; } } });
  return { layer, handle, timers, say: (text) => heard[1]({ channel: 'captions', data: { text } }), channel: () => heard?.[0] };
}

test('lines show only while the feed says captions are on the TV', () => {
  const tv = mount();
  assert.equal(tv.channel(), 'captions');
  tv.say('before');
  assert.equal(tv.layer.querySelector('.ocs__captions'), null);
  tv.handle.update(on);
  tv.say('so the loop stops');
  tv.say('when the index');
  tv.say('reaches the length.');
  const lines = tv.layer.querySelector('.ocs__captions').querySelectorAll('p');
  assert.deepEqual(Array.from(lines).map((line) => line.textContent), ['when the index', 'reaches the length.']);
  tv.handle.update(off);
  assert.equal(tv.layer.querySelector('.ocs__captions'), null);
});

// The box is the band's place (the grammar keeps every other layer clear of it while it is there):
// it comes when captions come on the TV and goes when they leave, so a pause never moves the board.
test('a quiet spell clears the words but keeps the band, so old words don’t hang and nothing jumps', async () => {
  const tv = mount();
  tv.handle.update(on);
  assert.ok(tv.layer.querySelector('.ocs__captions'), 'the band is kept from the moment captions are on');
  assert.equal(tv.layer.querySelector('.ocs__captions').querySelectorAll('p').length, 0);
  tv.say('a line');
  await tv.timers.advance(DisplayCaptions.QUIET_MS - 1);
  assert.equal(tv.layer.querySelector('.ocs__captions').textContent, 'a line');
  await tv.timers.advance(1);
  assert.ok(tv.layer.querySelector('.ocs__captions'), 'still holding the band');
  assert.equal(tv.layer.querySelector('.ocs__captions').textContent, '');
  tv.handle.update(off);
  assert.equal(tv.layer.querySelector('.ocs__captions'), null, 'gone with captions');
});

test('a line is text', () => {
  const tv = mount();
  tv.handle.update(on);
  tv.say('<img src=x onerror=alert(1)>');
  assert.equal(tv.layer.querySelectorAll('img').length, 0);
  assert.equal(tv.layer.querySelector('p').textContent, '<img src=x onerror=alert(1)>');
});
