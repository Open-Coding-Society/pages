// CallSpeaker: who Speaker view shows. The newest person talking for at least a moment, held for a
// moment after they stop; a shared screen always wins; you never are.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallSpeaker } from '../js/call-speaker.js';

const person = (identity, speaking = false, extra = {}) => ({ identity, isSelf: identity === 'me', speaking, ...extra });

test('the speaker changes only after the new one has talked for a moment, and holds after they stop', () => {
  const speaker = new CallSpeaker({ settleMs: 600, holdMs: 1500 });
  assert.equal(speaker.pick([person('me'), person('ada'), person('bo')], 0), 'ada', 'someone else first, before anyone talks');
  assert.equal(speaker.pick([person('me'), person('ada'), person('bo', true)], 100), 'ada');
  assert.equal(speaker.pick([person('me'), person('ada'), person('bo', true)], 700), 'bo');
  assert.equal(speaker.pick([person('me'), person('ada'), person('bo')], 1500), 'bo');
  assert.equal(speaker.pick([person('me', true), person('ada'), person('bo')], 2500), 'bo', 'you never are');
  assert.equal(speaker.pick([person('me'), person('ada', true), person('bo')], 2600), 'bo');
  assert.equal(speaker.pick([person('me'), person('ada', true), person('bo')], 3300), 'ada');
});

test('a shared screen is on the big pane, and someone who left is replaced at once', () => {
  const speaker = new CallSpeaker();
  speaker.pick([person('me'), person('ada', true)], 0);
  assert.equal(speaker.pick([person('me'), person('ada', true), person('bo', false, { screen: {} })], 10), 'bo');
  assert.equal(speaker.pick([person('me'), person('cy')], 20), 'cy');
  assert.equal(speaker.pick([person('me')], 30), 'me', 'alone: yourself');
});
