// GuestModel: the secret in a guest page's fragment, how a guest is named, and times in the
// visitor's clock, with no page or network.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GuestModel } from '../js/guest-model.js';

const WORDS = { label: 'Guest · {name}', label_org: 'Guest · {name} ({organization})', when: '{day}, {start} to {end}' };
const PACIFIC = { locale: 'en-US', timeZone: 'America/Los_Angeles' };

test('an invite token comes only from the fragment, and only in the shape Spring makes', () => {
  const token = 'Zx9_aB-3kLmNoPqRsTuVwXyZ0123456789abcdefghi';
  assert.equal(GuestModel.inviteToken(`#invite=${token}`), token);
  assert.equal(GuestModel.inviteToken(`invite=${token}`), token);
  assert.equal(GuestModel.inviteToken(''), null);
  assert.equal(GuestModel.inviteToken('#code=K7Q4PX9M'), null);
  assert.equal(GuestModel.inviteToken('#invite=short'), null);
  assert.equal(GuestModel.inviteToken('#invite=<img src=x>'), null);
  assert.equal(GuestModel.inviteToken(`#invite=${token}%22%3E`), null);
});

test('a door code reads the way people type it, and only from the codes\' alphabet', () => {
  assert.equal(GuestModel.doorCode('k7q4-px9m'), 'K7Q4PX9M');
  assert.equal(GuestModel.doorCode(' K7Q 4PX 9M '), 'K7Q4PX9M');
  assert.equal(GuestModel.doorCode(GuestModel.fromHash('#code=K7Q4PX9M', 'code')), 'K7Q4PX9M');
  ['K7Q4PX9', 'K7Q4PX9MM', 'K7Q4PXIL', 'K7Q4PX0O', 'K7Q4PX91', '', null].forEach((typed) => assert.equal(GuestModel.doorCode(typed), null, String(typed)));
});

test('a guest is named with their organization when there is one', () => {
  assert.equal(GuestModel.label({ guestName: 'Dr. Priya Rao', organization: 'UCSD' }, WORDS), 'Guest · Dr. Priya Rao (UCSD)');
  assert.equal(GuestModel.label({ guestName: ' Sam Lee ', organization: '  ' }, WORDS), 'Guest · Sam Lee');
  assert.equal(GuestModel.label({ guestName: 'Sam Lee', organization: null }, WORDS), 'Guest · Sam Lee');
});

test('times read in the visitor\'s clock with a plain space before AM and PM', () => {
  assert.equal(GuestModel.time('2026-12-17T22:45:00Z', PACIFIC), '2:45 PM');
  assert.equal(GuestModel.time('2026-12-17T16:05:00Z', PACIFIC), '8:05 AM');
  assert.equal(GuestModel.time('not a time', PACIFIC), '');
  assert.equal(GuestModel.when({ startsAt: '2026-12-17T22:00:00Z', endsAt: '2026-12-17T22:45:00Z' }, WORDS, PACIFIC), 'Thursday, December 17, 2:00 PM to 2:45 PM');
  assert.equal(GuestModel.when({ startsAt: null, endsAt: '2026-12-17T22:45:00Z' }, WORDS, PACIFIC), '');
});

test('a short day and time fit a row in the call\'s narrow tools column', () => {
  const words = { when_short: '{day}, {start}–{end}' };
  assert.equal(GuestModel.whenShort({ startsAt: '2026-12-17T22:00:00Z', endsAt: '2026-12-17T22:45:00Z' }, words, PACIFIC), 'Thu, Dec 17, 2:00 PM–2:45 PM');
  assert.equal(GuestModel.whenShort({ startsAt: '2026-12-17T22:00:00Z', endsAt: 'later' }, words, PACIFIC), '');
});

test('a busy start waits what Spring asked for, and never less than the usual wait', () => {
  assert.equal(GuestModel.busyWaitMs(30, 10), 30_000);
  assert.equal(GuestModel.busyWaitMs(3, 10), 10_000);
  assert.equal(GuestModel.busyWaitMs(null, 10), 10_000);
  assert.equal(GuestModel.busyWaitMs('soon', 10), 10_000);
});
