// CallReactions: five reactions over the fast channel; a pill on the sender's tile for 3 seconds;
// People's live region says who reacted at most once every 10 seconds.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallReactions } from '../js/call-reactions.js';
import { readStrings } from './helpers.mjs';

const t = readStrings().text;

function setUp() {
  let now = 0;
  const timers = new Map();
  let next = 0;
  const clock = {
    now: () => now,
    set: (fn, ms) => { next += 1; timers.set(next, { fn, at: now + ms }); return next; },
    clear: (id) => timers.delete(id),
    advance(ms) { now += ms; [...timers].filter(([, timer]) => timer.at <= now).forEach(([id, timer]) => { timers.delete(id); timer.fn(); }); },
  };
  const fast = [];
  const relay = { fast: async (channel, data) => { fast.push([channel, data]); }, on: (channel, fn) => { relay.listener = fn; return () => { relay.listener = null; }; } };
  const shown = [];
  const announced = [];
  const reactions = new CallReactions({
    relay, self: 'me-id', strings: readStrings(), timers: clock, now: clock.now,
    show: (identity, reaction) => shown.push(['show', identity, reaction.id]),
    hide: (identity) => shown.push(['hide', identity]),
    announce: (text) => announced.push(text),
    nameOf: (identity) => ({ 'ada-1': 'Ada', 'bo-2': 'Bo' })[identity] ?? identity,
  });
  return { reactions, relay, fast, shown, announced, clock };
}

test('there are five reactions, each with its words', () => {
  assert.equal(CallReactions.LIST.length, 5);
  CallReactions.LIST.forEach((reaction) => assert.equal(typeof t.reactions[reaction.id], 'string', reaction.id));
});

test('sending shows your own pill at once and goes over the fast channel', async () => {
  const { reactions, fast, shown, clock } = setUp();
  await reactions.send('clap');
  assert.deepEqual(fast, [['react', { id: 'clap' }]]);
  assert.deepEqual(shown, [['show', 'me-id', 'clap']]);
  clock.advance(2999);
  assert.equal(shown.length, 1);
  clock.advance(1);
  assert.deepEqual(shown.at(-1), ['hide', 'me-id']);
  await assert.rejects(reactions.send('confetti'), /no reaction called confetti/);
});

test('someone else\'s reaction shows on their tile; a new one restarts the 3 seconds', () => {
  const { relay, shown, clock } = setUp();
  relay.listener({ from: 'ada-1', data: { id: 'heart' } });
  clock.advance(2000);
  relay.listener({ from: 'ada-1', data: { id: 'laugh' } });
  clock.advance(2000);
  assert.deepEqual(shown, [['show', 'ada-1', 'heart'], ['show', 'ada-1', 'laugh']]);
  clock.advance(1000);
  assert.deepEqual(shown.at(-1), ['hide', 'ada-1']);
  relay.listener({ from: 'ada-1', data: { id: 'not-a-reaction' } });
  relay.listener({ from: null, data: { id: 'clap' } });
  relay.listener({ from: 'me-id', data: { id: 'clap' } });
  assert.equal(shown.length, 3, 'a bad reaction, no sender, or your own echo shows nothing');
});

test('the live region says who reacted at most once every 10 seconds', () => {
  const { relay, announced, clock } = setUp();
  relay.listener({ from: 'ada-1', data: { id: 'clap' } });
  relay.listener({ from: 'bo-2', data: { id: 'clap' } });
  clock.advance(9999);
  relay.listener({ from: 'bo-2', data: { id: 'clap' } });
  clock.advance(1);
  relay.listener({ from: 'bo-2', data: { id: 'heart' } });
  assert.deepEqual(announced, [t.reacted.replace('{name}', 'Ada'), t.reacted.replace('{name}', 'Bo')]);
});
