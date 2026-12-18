// CallState: the room's data from either room class, newest seq only.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallState } from '../js/call-state.js';

const envelope = (seq, extra = {}) => ({
  v: 1,
  seq,
  serverTime: '2026-12-16T18:00:00Z',
  people: { 'ada-1': { name: 'Ada', roles: ['ROLE_STUDENT'], paused: false, onDisplay: false, supervisor: false, service: false, shareOnly: false } },
  hands: [],
  watchers: { counts: { students: 0, guests: 0 }, named: [] },
  display: { shown: [], max: 4, consent: 'ASK_FIRST', asking: [], destinations: [] },
  ...extra,
});

test('the newest seq wins and an older one is ignored', () => {
  const state = new CallState({ now: () => Date.parse('2026-12-16T18:00:02Z') });
  assert.equal(state.apply(envelope(3, { hands: ['ada-1'] })), true);
  assert.equal(state.apply(envelope(2)), false);
  assert.equal(state.apply(envelope(3)), false);
  assert.deepEqual(state.hands, ['ada-1']);
  assert.equal(state.apply(envelope(4, { hands: [] })), true);
  assert.deepEqual(state.hands, []);
  assert.equal(state.serverOffset, -2000);
});

test('anything that is not an envelope is ignored', () => {
  const state = new CallState();
  for (const bad of [null, 'x', [], { seq: 'a' }, { v: 2, seq: 1 }, { v: 1 }]) assert.equal(state.apply(bad), false, JSON.stringify(bad));
  assert.equal(state.get(), null);
  assert.deepEqual(state.hands, []);
  assert.deepEqual(state.destinations, []);
  assert.equal(state.section('display'), null);
});

test('a section subscriber hears only changes to its section; * hears every new envelope', () => {
  const state = new CallState();
  const heard = { hands: [], display: [], all: 0 };
  const stopHands = state.subscribe('hands', (hands) => heard.hands.push(hands));
  state.subscribe('display', (display) => heard.display.push(display.destinations));
  state.subscribe('*', () => { heard.all += 1; });
  state.apply(envelope(1));
  state.apply(envelope(2, { hands: ['ada-1'] }));
  state.apply(envelope(3, { hands: ['ada-1'], display: { ...envelope(0).display, destinations: ['room-tv'] } }));
  stopHands();
  state.apply(envelope(4, { hands: [] }));
  assert.deepEqual(heard.hands, [[], ['ada-1']]);
  assert.deepEqual(heard.display, [[], ['room-tv'], []], 'the TV left with the fourth');
  assert.equal(heard.all, 4);
  assert.deepEqual(state.destinations, []);
});

test('a lane\'s own section reads like any other, and a throwing subscriber doesn\'t stop the rest', () => {
  const state = new CallState({ warn: () => {} });
  let heard = null;
  state.subscribe('stage', () => { throw new Error('boom'); });
  state.subscribe('stage', (stage) => { heard = stage; });
  state.apply(envelope(1, { stage: { on: 'ada-1' } }));
  assert.deepEqual(heard, { on: 'ada-1' });
  assert.deepEqual(state.section('stage'), { on: 'ada-1' });
});

test('the store follows a room class through its state events', () => {
  const listeners = new Map();
  const room = { on: (event, fn) => { listeners.set(event, fn); return () => listeners.delete(event); } };
  const state = new CallState();
  const stop = state.follow(room);
  listeners.get('state')(envelope(5));
  assert.equal(state.get().seq, 5);
  stop();
  assert.equal(listeners.has('state'), false);
});

// A mesh page's join answer holds the room's envelope (MeshRoom.lastState) before the call's session follows the
// room, and the last one in hears no room frame until something changes: without it every section read empty, so
// the first ship moment looked like one that was already there and never showed.
test('the store starts from the envelope the room already holds, then follows it', () => {
  const listeners = new Map();
  const room = {
    lastState: envelope(10, { ship: { seq: 0 } }),
    on: (event, fn) => { listeners.set(event, fn); return () => listeners.delete(event); },
  };
  const state = new CallState();
  state.follow(room);
  assert.equal(state.get().seq, 10);
  assert.deepEqual(state.section('ship'), { seq: 0 });
  listeners.get('state')(envelope(11, { ship: { seq: 1 } }));
  assert.deepEqual(state.section('ship'), { seq: 1 });
});

test('sectionOf reads a section from the store or from the envelope a panel\'s update() is handed', () => {
  const state = new CallState();
  state.apply(envelope(1, { lap: { open: true } }));
  assert.deepEqual(CallState.sectionOf(state, 'lap'), { open: true });
  assert.deepEqual(CallState.sectionOf(state.get(), 'lap'), { open: true });
  assert.equal(CallState.sectionOf(state.get(), 'stage'), null);
  assert.equal(CallState.sectionOf(null, 'lap'), null);
});
