// CallConsent: a student's Allow before their screen goes on a TV (ASK_FIRST), read from the envelope.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallConsent } from '../js/call-consent.js';

const state = (display) => ({ section: (name) => (name === 'display' ? display : null) });

test('asking, shown and where the screen would go come from the envelope', () => {
  const display = { shown: [{ identity: 'ada-1', name: 'Ada', allowed: true }, { identity: 'bo-2', name: 'Bo', allowed: false }], asking: ['bo-2'], destinations: ['room-tv', 'lap-screen'], consent: 'ASK_FIRST' };
  assert.equal(CallConsent.isAsking(state(display), 'bo-2'), true);
  assert.equal(CallConsent.isAsking(state(display), 'ada-1'), false);
  assert.equal(CallConsent.isShown(state(display), 'ada-1'), true);
  assert.equal(CallConsent.isShown(state(display), 'bo-2'), false);
  assert.deepEqual(CallConsent.destinations(state(display)), ['room-tv', 'lap-screen']);
  assert.equal(CallConsent.isAsking(state(null), 'ada-1'), false);
  assert.deepEqual(CallConsent.destinations(state(null)), []);
});

test('Allow and leave go to Spring for this call', async () => {
  const calls = [];
  const api = { allowDisplay: async (id) => { calls.push(['allow', id]); return { pass: null }; }, leaveDisplay: async (id) => { calls.push(['leave', id]); } };
  const consent = new CallConsent({ api, callId: 7 });
  assert.deepEqual(await consent.allow(), { pass: null });
  await consent.leave();
  assert.deepEqual(calls, [['allow', 7], ['leave', 7]]);
});
