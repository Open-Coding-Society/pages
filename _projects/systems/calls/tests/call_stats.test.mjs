// CallStats: every second while the page is visible, the room's peer connections' getStats() become
// CallNetwork samples, for others (what arrives) and for you (what the far end says it received).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallNetwork } from '../js/call-network.js';
import { CallStats } from '../js/call-stats.js';

const report = (entries) => new Map(entries.map((entry, index) => [`s${index}`, entry]));

function fakePc(reports) {
  let index = 0;
  return { getStats: async () => reports[Math.min(index++, reports.length - 1)] };
}

test('inbound loss and the pair\'s round trip, and the far end\'s view of what you send', () => {
  const before = CallStats.inbound(report([{ type: 'inbound-rtp', kind: 'audio', packetsLost: 0, packetsReceived: 100 }]));
  const after = CallStats.inbound(report([
    { type: 'inbound-rtp', kind: 'audio', packetsLost: 10, packetsReceived: 190 },
    { type: 'candidate-pair', nominated: true, state: 'succeeded', currentRoundTripTime: 0.45 },
  ]), before.totals);
  assert.equal(after.loss, 0.1);
  assert.equal(after.rttMs, 450);
  const outbound = CallStats.outbound(report([{ type: 'remote-inbound-rtp', kind: 'video', fractionLost: 0.08, roundTripTime: 0.12 }]));
  assert.deepEqual({ loss: outbound.loss, rttMs: outbound.rttMs }, { loss: 0.08, rttMs: 120 });
});

test('a poll samples every connection and says which tiles turned weak or recovered', async () => {
  let now = 0;
  const bad = report([{ type: 'remote-inbound-rtp', fractionLost: 0.2, roundTripTime: 0.1 }]);
  const room = { connections: () => [{ identity: 'me-id', pc: fakePc([bad]), self: true }] };
  const changes = [];
  const stats = new CallStats({ room, network: new CallNetwork(), now: () => now, onChange: (weak) => changes.push(weak) });
  await stats.poll();
  now = 5000;
  await stats.poll();
  assert.deepEqual(changes, [['me-id']]);
  await stats.poll();
  assert.equal(changes.length, 1, 'nothing new, nothing said');
});

test('a connection whose stats fail is skipped, and polling stops while the page is hidden', async () => {
  const room = { connections: () => [{ identity: 'ada-1', pc: { getStats: async () => { throw new Error('closed'); } }, self: false }] };
  const listeners = new Map();
  const document = { hidden: false, addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: (type) => listeners.delete(type) };
  const scheduled = [];
  const timers = { set: (fn, ms) => { scheduled.push(ms); return scheduled.length; }, clear() {} };
  const stats = new CallStats({ room, network: new CallNetwork(), timers, document, onChange() {} });
  await stats.poll();
  stats.start();
  assert.deepEqual(scheduled, [CallStats.EVERY_MS]);
  document.hidden = true;
  listeners.get('visibilitychange')();
  stats.stop();
  assert.equal(listeners.has('visibilitychange'), false);
});
