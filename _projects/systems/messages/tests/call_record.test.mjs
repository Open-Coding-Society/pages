// The call records Spring writes into a chat (its CallRecord.java), read by call-record.js.
import assert from 'node:assert/strict';
import test from 'node:test';

import { CallRecord } from '../js/call-record.js';

test('a started record names its room and the call page it is for', () => {
  assert.deepEqual(CallRecord.parse('[[call:started|5|DM|12]]'), { kind: 'started', roomId: 5, contextType: 'DM', contextKey: '12' });
  assert.deepEqual(CallRecord.parse(' [[call:started|9|COURSE|CSA]]\n'), { kind: 'started', roomId: 9, contextType: 'COURSE', contextKey: 'CSA' });
});

test('an ended record reads its times, its people with their roles, and how many more', () => {
  const record = CallRecord.parse('[[call:ended|5|GROUP|7|2026-12-16T10:00:00.123456Z|2026-12-16T10:12:30Z|'
    + 'Ada%20Lovelace:ROLE_TEACHER%2CROLE_ADMIN,Grace%20%7C%20Hopper:,O%27Brien%3A%20Al:ROLE_STUDENT|2]]');
  assert.equal(record.kind, 'ended');
  assert.equal(record.roomId, 5);
  assert.equal(record.contextType, 'GROUP');
  assert.equal(record.contextKey, '7');
  assert.equal(record.startedAt.toISOString(), '2026-12-16T10:00:00.123Z', 'microseconds are cut to what a Date keeps');
  assert.equal(record.endedAt.toISOString(), '2026-12-16T10:12:30.000Z');
  assert.deepEqual(record.people, [
    { name: 'Ada Lovelace', roles: ['ROLE_TEACHER', 'ROLE_ADMIN'] },
    { name: 'Grace | Hopper', roles: [] },
    { name: "O'Brien: Al", roles: ['ROLE_STUDENT'] },
  ]);
  assert.equal(record.more, 2);
  assert.equal(CallRecord.minutes(record), 12, '12 min 29.9 s');
});

test('only a body that is nothing but a whole record is one', () => {
  for (const body of [
    'see [[call:started|5|DM|12]]',
    '[[call:started|5|DM|12]] hi',
    '[[call:started|5|DM]]',
    '[[call:started|0|DM|12]]',
    '[[call:started|5|PARTY|12]]',
    '[[call:started|5|DM|12|Extra]]',
    '[[call:started|5|DM|12|board|x]]',
    '[[call:ended|5|DM|12|2026-12-16T10:00:00Z]]',
    '[[call:joined|5|DM|12]]',
    '[[pin:5]]',
    '',
    null,
  ]) {
    assert.equal(CallRecord.parse(body), null, String(body));
  }
});

test('a call shorter than a minute is 0 minutes, and unreadable times give none', () => {
  const short = CallRecord.parse('[[call:ended|5|DM|12|2026-12-16T10:00:00Z|2026-12-16T10:00:20Z|Ada:|0]]');
  assert.equal(CallRecord.minutes(short), 0);
  const broken = CallRecord.parse('[[call:ended|5|DM|12|yesterday|2026-12-16T10:00:20Z|Ada:|0]]');
  assert.equal(broken.startedAt, null);
  assert.equal(CallRecord.minutes(broken), null);
});

test('a call made for a purpose says which, in a last lowercase field; strict reads only what Spring writes', () => {
  assert.deepEqual(CallRecord.parse('[[call:started|5|GROUP|12|board]]'),
    { kind: 'started', roomId: 5, contextType: 'GROUP', contextKey: '12', purpose: 'board' });
  const ended = CallRecord.parse('[[call:ended|5|GROUP|12|2026-12-16T10:00:00Z|2026-12-16T10:30:00Z|Ada:|0|board]]');
  assert.equal(ended.purpose, 'board');
  assert.equal(CallRecord.minutes(ended), 30);
  assert.equal('purpose' in CallRecord.parse('[[call:started|5|GROUP|12]]'), false, 'no purpose, no field');
  // The lenient read keeps what it can; a strict one refuses anything Spring wouldn't write.
  for (const body of [
    '[[call:ended|5|DM|12|yesterday|2026-12-16T10:00:20Z|Ada:|0]]',
    '[[call:ended|5|DM|12|2026-12-16T10:00:00Z|2026-12-16T10:00:20Z|Ada|0]]',
    '[[call:ended|5|DM|12|2026-12-16T10:00:00Z|2026-12-16T10:00:20Z|Ada:|-1]]',
    '[[call:started|05|DM|12]]',
    '[[call:started|5|DM|abc]]',
    '[[call:started|5|COURSE|C%20SA]]',
  ]) {
    assert.notEqual(CallRecord.parse(body), null, body);
    assert.equal(CallRecord.parse(body, { strict: true }), null, body);
  }
});
