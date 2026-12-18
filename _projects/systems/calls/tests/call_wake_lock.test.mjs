import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallWakeLock } from '../js/call-wake-lock.js';

function setUp({ withLock = true } = {}) {
  const requests = [];
  const sentinels = [];
  const wakeLock = {
    async request(type) {
      requests.push(type);
      const sentinel = { released: false, listeners: {}, release() { this.released = true; this.listeners.release?.(); }, addEventListener(name, fn) { this.listeners[name] = fn; } };
      sentinels.push(sentinel);
      return sentinel;
    },
  };
  const listeners = {};
  const document = {
    visibilityState: 'visible',
    addEventListener: (type, fn) => { listeners[type] = fn; },
    removeEventListener: (type, fn) => { if (listeners[type] === fn) delete listeners[type]; },
  };
  const lock = new CallWakeLock({ navigator: withLock ? { wakeLock } : {}, document });
  return { lock, requests, sentinels, document, listeners };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('sharing holds a screen wake lock and stopping lets it go', async () => {
  const env = setUp();
  env.lock.hold(true);
  await tick();
  assert.deepEqual(env.requests, ['screen']);
  env.lock.hold(false);
  assert.equal(env.sentinels[0].released, true);
  assert.equal(env.listeners.visibilitychange, undefined);
});

test('the lock is taken again when the tab comes back', async () => {
  const env = setUp();
  env.lock.hold(true);
  await tick();
  env.document.visibilityState = 'hidden';
  env.sentinels[0].release(); // the browser drops it with the tab hidden
  env.document.visibilityState = 'visible';
  env.listeners.visibilitychange();
  await tick();
  assert.equal(env.requests.length, 2);
  assert.equal(env.sentinels[1].released, false);
});

test('a share that stopped while the lock was being asked for leaves none held', async () => {
  const env = setUp();
  env.lock.hold(true);
  env.lock.hold(false);
  await tick();
  assert.ok(env.sentinels.every((sentinel) => sentinel.released));
});

test('a browser without wake lock shares as usual', () => {
  const env = setUp({ withLock: false });
  env.lock.hold(true);
  env.lock.hold(false);
  assert.deepEqual(env.requests, []);
});
