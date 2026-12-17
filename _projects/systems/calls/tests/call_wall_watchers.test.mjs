// A room on the supervision wall says so (the lane spec's item 6): "Ms. Lee is watching from the
// wall", or listening, from the envelope's wall section, as a pill in the call's header; adults are
// named, and names are text. With no one on the wall the panel draws nothing. It never sets hidden on
// its slot: the panel host's wrapper is an ocs__stack, whose display beats [hidden] (hidden_parts).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallWallWatchers } from '../js/call-wall-watchers.js';

const TEXT = { watching: '{names} is watching from the wall', watching_many: '{names} are watching from the wall', listening: '{names} is listening from the wall', listening_many: '{names} are listening from the wall', and: ' and ' };

function mount(first = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const handle = CallWallWatchers.mount(slot, { text: TEXT, state: first });
  return { slot, set: (wall) => handle.update(wall === undefined ? {} : { wall }) };
}

const pills = (slot) => slot.querySelectorAll('b').map((pill) => pill.textContent);

test('the room is told who watches and who listens from the wall, in the header', () => {
  const room = mount();
  assert.equal(room.slot.children.length, 0, 'no one on the wall: no pill');
  room.set({ watching: ['Ms. Lee'], listening: [] });
  assert.deepEqual(pills(room.slot), ['Ms. Lee is watching from the wall']);
  assert.ok(room.slot.querySelector('b').classList.contains('ocs__status-pill'));
  room.set({ watching: ['Ms. Lee', 'Mr. Park'], listening: ['Ms. Lee'] });
  assert.deepEqual(pills(room.slot), ['Ms. Lee is listening from the wall', 'Mr. Park is watching from the wall'], 'a listener is named once, as listening');
  room.set({ watching: ['Mr. Park', 'Ms. Diaz'], listening: [] });
  assert.deepEqual(pills(room.slot), ['Mr. Park and Ms. Diaz are watching from the wall']);
  room.set({ watching: ['<img src=x onerror=alert(1)>'], listening: [] });
  assert.equal(room.slot.querySelectorAll('img').length, 0);
  room.set(null);
  assert.deepEqual(pills(room.slot), []);
  assert.equal(room.slot.hasAttribute('hidden'), false);
});
