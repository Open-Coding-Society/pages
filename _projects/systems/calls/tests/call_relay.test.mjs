// CallRelay: app messages in a call. send() posts through Spring; fast() rides the call's own
// channel when it can; on(channel) hears both, from either room class.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallsApiError } from '../js/calls-api.js';
import { CallRelay } from '../js/call-relay.js';

function fakeRoom({ fast = true } = {}) {
  const listeners = { relay: new Set(), fast: new Set() };
  return {
    sentFast: [],
    on(event, fn) { listeners[event].add(fn); return () => listeners[event].delete(fn); },
    sendFast(channel, data) { this.sentFast.push({ channel, data }); return fast; },
    emit(event, message) { listeners[event].forEach((fn) => fn(message)); },
    listeners,
  };
}

function fakeApi(answers = []) {
  const sent = [];
  return {
    sent,
    async relay(callId, channel, payload, to = null) {
      sent.push({ callId, channel, payload, to });
      const next = answers.shift();
      if (next) throw next;
    },
  };
}

const clock = () => {
  let now = 1_000_000;
  return { now: () => now, advance: (ms) => { now += ms; } };
};

test('send posts the call, channel, payload and who it is for', async () => {
  const api = fakeApi();
  const relay = new CallRelay({ api, callId: 7 });
  await relay.send('hand', { action: 'raise' });
  await relay.send('hand', { action: 'lower', identity: 'ada-1' }, { to: 'ada-1' });
  assert.deepEqual(api.sent, [
    { callId: 7, channel: 'hand', payload: { action: 'raise' }, to: null },
    { callId: 7, channel: 'hand', payload: { action: 'lower', identity: 'ada-1' }, to: 'ada-1' },
  ]);
});

test('a plain 429 from the global filter pauses sending for 5 seconds', async () => {
  const time = clock();
  const api = fakeApi([new CallsApiError(429, null, null)]);
  const relay = new CallRelay({ api, callId: 7, now: time.now });
  await assert.rejects(relay.send('react', { emoji: 'clap' }), (error) => error.status === 429);
  await assert.rejects(relay.send('react', { emoji: 'clap' }), (error) => error.reason === 'SLOW_DOWN' && error.retryAfter === 5);
  assert.equal(api.sent.length, 1, 'the second never reached Spring');
  time.advance(5000);
  await relay.send('react', { emoji: 'clap' });
  assert.equal(api.sent.length, 2);
});

test('429 SLOW_DOWN honours Retry-After', async () => {
  const time = clock();
  const api = fakeApi([new CallsApiError(429, 'SLOW_DOWN', 2)]);
  const relay = new CallRelay({ api, callId: 7, now: time.now });
  await assert.rejects(relay.send('hand', { action: 'raise' }));
  time.advance(1999);
  await assert.rejects(relay.send('hand', { action: 'raise' }), (error) => error.retryAfter === 1);
  time.advance(1);
  await relay.send('hand', { action: 'raise' });
  assert.equal(api.sent.length, 2);
});

test('fast rides the room\'s own channel, and falls back to send when it can\'t', async () => {
  const api = fakeApi();
  const room = fakeRoom();
  const relay = new CallRelay({ api, callId: 7 });
  relay.attach(room);
  await relay.fast('react', { emoji: 'clap' });
  assert.deepEqual(room.sentFast, [{ channel: 'react', data: { emoji: 'clap' } }]);
  assert.equal(api.sent.length, 0);
  const slow = fakeRoom({ fast: false });
  const other = new CallRelay({ api, callId: 7 });
  other.attach(slow);
  await other.fast('react', { emoji: 'wave' });
  assert.deepEqual(api.sent.map((message) => message.channel), ['react']);
  const none = new CallRelay({ api, callId: 7 });
  await none.fast('react', { emoji: 'heart' });
  assert.equal(api.sent.length, 2);
});

test('on(channel) hears Spring\'s relay and fast frames, from either transport, and stops when asked', () => {
  const room = fakeRoom();
  const relay = new CallRelay({ api: fakeApi(), callId: 7, warn: () => {} });
  relay.attach(room);
  const heard = [];
  const stop = relay.on('react', (message) => heard.push(message));
  relay.on('pointer', () => { throw new Error('a broken listener'); });
  room.emit('relay', { channel: 'react', from: 'ada-1', data: { emoji: 'clap' }, sentAt: '2026-12-16T18:00:00Z' });
  room.emit('fast', { channel: 'react', from: 'bo-2', data: { emoji: 'wave' } });
  room.emit('fast', { channel: 'pointer', from: 'bo-2', data: { x: 1 } });
  room.emit('relay', { channel: 'hand', from: 'ada-1', data: {} });
  room.emit('relay', null);
  stop();
  room.emit('fast', { channel: 'react', from: 'bo-2', data: { emoji: 'heart' } });
  assert.deepEqual(heard.map((message) => [message.from, message.data.emoji, message.fast]), [['ada-1', 'clap', false], ['bo-2', 'wave', true]]);
  relay.destroy();
  assert.equal(room.listeners.relay.size, 0);
  assert.equal(room.listeners.fast.size, 0);
});
