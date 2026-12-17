// CallNudges: "You're muted" when your mic is off and your voice stays above the line for 2 seconds;
// at most once a minute; dismissable.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallNudges } from '../js/call-nudges.js';

test('two seconds of talking while muted nudges once, and not again within a minute', () => {
  const nudged = [];
  const nudges = new CallNudges({ onNudge: () => nudged.push('muted') });
  nudges.level(0.2, { muted: true }, 0);
  nudges.level(0.2, { muted: true }, 1999);
  assert.equal(nudged.length, 0);
  nudges.level(0.2, { muted: true }, 2000);
  assert.equal(nudged.length, 1);
  nudges.level(0.2, { muted: true }, 30000);
  nudges.level(0.2, { muted: true }, 32000);
  assert.equal(nudged.length, 1, 'once a minute at most');
  nudges.level(0.2, { muted: true }, 62000);
  nudges.level(0.2, { muted: true }, 64000);
  assert.equal(nudged.length, 2);
});

test('quiet, unmuted or a break in talking starts the count again', () => {
  const nudged = [];
  const nudges = new CallNudges({ onNudge: () => nudged.push('muted') });
  nudges.level(0.2, { muted: false }, 0);
  nudges.level(0.2, { muted: false }, 3000);
  nudges.level(0.2, { muted: true }, 3000);
  nudges.level(0.001, { muted: true }, 4000);
  nudges.level(0.2, { muted: true }, 4500);
  nudges.level(0.2, { muted: true }, 6000);
  assert.equal(nudged.length, 0);
  nudges.level(0.2, { muted: true }, 6500);
  assert.equal(nudged.length, 1);
});

test('dismissed keeps it away for the minute too', () => {
  const nudged = [];
  const nudges = new CallNudges({ onNudge: () => nudged.push('muted') });
  nudges.dismiss(0);
  nudges.level(0.2, { muted: true }, 1000);
  nudges.level(0.2, { muted: true }, 3000);
  assert.equal(nudged.length, 0);
});
