// SiteUser: whether the site header found someone signed in, read from window.user or its ocs:user event.
import assert from 'node:assert/strict';
import test from 'node:test';

import { FakeEventTarget, fakeEvent } from '../../messages/tests/fake-dom.mjs';
import { SiteUser } from '../js/site-user.js';

const clock = () => {
  const pending = [];
  return {
    pending,
    setTimeout: callback => pending.push(callback) && pending.length,
    clearTimeout: id => { pending[id - 1] = null; },
    fire: () => pending.forEach(callback => callback?.()),
  };
};

test('the header already answered: window.user says it, with no waiting', async () => {
  assert.equal(await SiteUser.signedIn({ window: { user: { uid: 'ana' } } }), true);
  assert.equal(await SiteUser.signedIn({ window: { user: null } }), false);
});

test('before the header answers it waits for ocs:user and stops listening', async () => {
  const document = new FakeEventTarget();
  const timers = clock();
  const waiting = SiteUser.signedIn({ window: {}, document, timers });
  assert.equal(document.listenerCount(SiteUser.EVENT), 1);
  document.dispatchEvent(fakeEvent(SiteUser.EVENT, { detail: null }));
  assert.equal(await waiting, false);
  assert.equal(document.listenerCount(SiteUser.EVENT), 0);
});

test('a header that never answers leaves the page asking Spring, as before', async () => {
  const document = new FakeEventTarget();
  const timers = clock();
  const waiting = SiteUser.signedIn({ window: {}, document, timers });
  timers.fire();
  assert.equal(await waiting, true);
  assert.equal(document.listenerCount(SiteUser.EVENT), 0);
});
