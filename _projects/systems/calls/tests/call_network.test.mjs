// CallNetwork: "Weak connection" on a tile when its packet loss stays over 5% or its round trip over
// 400 ms for 5 seconds, and off again once it is better for as long.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallNetwork } from '../js/call-network.js';

test('a tile is weak only after 5 seconds of loss over 5% or a round trip over 400 ms', () => {
  const network = new CallNetwork();
  network.sample('ada-1', { loss: 0.06, rttMs: 100 }, 0);
  network.sample('ada-1', { loss: 0.06, rttMs: 100 }, 4999);
  assert.equal(network.isWeak('ada-1'), false);
  network.sample('ada-1', { loss: 0.06, rttMs: 100 }, 5000);
  assert.equal(network.isWeak('ada-1'), true);
  network.sample('bo-2', { loss: 0, rttMs: 450 }, 0);
  network.sample('bo-2', { loss: 0, rttMs: 450 }, 5000);
  assert.equal(network.isWeak('bo-2'), true);
  network.sample('cy-3', { loss: 0.05, rttMs: 400 }, 0);
  network.sample('cy-3', { loss: 0.05, rttMs: 400 }, 9000);
  assert.equal(network.isWeak('cy-3'), false, 'exactly at the line is fine');
});

test('a good sample in between starts the count again, and it clears after 5 good seconds', () => {
  const network = new CallNetwork();
  network.sample('ada-1', { loss: 0.2, rttMs: 0 }, 0);
  network.sample('ada-1', { loss: 0, rttMs: 50 }, 3000);
  network.sample('ada-1', { loss: 0.2, rttMs: 0 }, 4000);
  network.sample('ada-1', { loss: 0.2, rttMs: 0 }, 8000);
  assert.equal(network.isWeak('ada-1'), false);
  network.sample('ada-1', { loss: 0.2, rttMs: 0 }, 9000);
  assert.equal(network.isWeak('ada-1'), true);
  network.sample('ada-1', { loss: 0, rttMs: 50 }, 10000);
  assert.equal(network.isWeak('ada-1'), true, 'one good sample isn\'t enough');
  network.sample('ada-1', { loss: 0, rttMs: 50 }, 15000);
  assert.equal(network.isWeak('ada-1'), false);
  network.forget('ada-1');
  assert.deepEqual(network.weak(), []);
});

test('loss comes from packet counts between two stats reports', () => {
  assert.equal(CallNetwork.lossBetween({ packetsLost: 10, packetsReceived: 90 }, { packetsLost: 20, packetsReceived: 180 }), 0.1);
  assert.equal(CallNetwork.lossBetween(null, { packetsLost: 20, packetsReceived: 180 }), 0);
  assert.equal(CallNetwork.lossBetween({ packetsLost: 5, packetsReceived: 5 }, { packetsLost: 5, packetsReceived: 5 }), 0);
});
