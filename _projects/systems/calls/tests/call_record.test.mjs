// A call's start and end as Spring writes them into its chat (Spring's CallRecord): the same
// markers its tests check, read back here, and anything else read as no record at all.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallRecord } from '../js/call-record.js';

const STARTED = '[[call:started|5|GROUP|12]]';
// Spring's CallRecordTest: Ada with two roles, then Bo with none, nobody left out.
const ENDED = '[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:23:00Z|Ada%20Lovelace:ROLE_ADMIN%2CROLE_TEACHER,Bo:|0]]';

test('a start names its room and where its call page is', () => {
  assert.deepEqual(CallRecord.parse(STARTED), { kind: 'started', roomId: 5, contextType: 'GROUP', contextKey: '12' });
  assert.deepEqual(CallRecord.parse('[[call:started|9|DM|34]]'), { kind: 'started', roomId: 9, contextType: 'DM', contextKey: '34' });
  assert.deepEqual(CallRecord.parse('[[call:started|3|COURSE|CSA]]'), { kind: 'started', roomId: 3, contextType: 'COURSE', contextKey: 'CSA' });
});

test('an end says when the call ran and who was there with their roles', () => {
  const record = CallRecord.parse(ENDED);
  assert.equal(record.kind, 'ended');
  assert.equal(record.roomId, 5);
  assert.equal(record.startedAt.toISOString(), '2026-12-09T18:00:00.000Z');
  assert.equal(record.endedAt.toISOString(), '2026-12-09T18:23:00.000Z');
  assert.deepEqual(record.people, [
    { name: 'Ada Lovelace', roles: ['ROLE_ADMIN', 'ROLE_TEACHER'] },
    { name: 'Bo', roles: [] },
  ]);
  assert.equal(record.more, 0);
});

test('names come back exactly as they were, whatever they hold', () => {
  // Spring's CallRecordTest encodes this name, which holds every character the marker uses.
  const record = CallRecord.parse('[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:01:00Z|a%5D%5D%7Cb%5B%5Bc%3Ad%2Ce%7Ef%2Bg:ROLE_STUDENT|3]]');
  assert.deepEqual(record.people, [{ name: 'a]]|b[[c:d,e~f+g', roles: ['ROLE_STUDENT'] }]);
  assert.equal(record.more, 3);
});

test('Spring\'s times with fractions of a second read too', () => {
  const record = CallRecord.parse('[[call:ended|5|DM|34|2026-12-09T18:00:00.123456Z|2026-12-09T18:23:00.5Z||0]]');
  assert.equal(record.startedAt.toISOString(), '2026-12-09T18:00:00.123Z');
  assert.deepEqual(record.people, []);
});

test('a record with something else around it, or anything malformed, is no record', () => {
  [
    null,
    '',
    'we had a call today',
    `${STARTED} and more`,
    `<p>${STARTED}</p>`,
    '[[pin:5]]',
    '[[call:started|5|GROUP]]',
    '[[call:started|5|GROUP|12|extra]]',
    '[[call:paused|5|GROUP|12]]',
    '[[call:started|0|GROUP|12]]',
    '[[call:started|05|GROUP|12]]',
    '[[call:started|5|TEAM|12]]',
    '[[call:started|5|GROUP|abc]]',
    '[[call:started|5|DM|-3]]',
    '[[call:started|5|COURSE|C%20SA]]',
    '[[call:started|99999999999999999999|GROUP|12]]',
    '[[call:ended|5|GROUP|12|yesterday|2026-12-09T18:23:00Z|Bo:|0]]',
    '[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:23:00Z|Bo|0]]',
    '[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:23:00Z|%E0%A4%A:|0]]',
    '[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:23:00Z|Bo:|-1]]',
    '[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:23:00Z|Bo:]]',
  ].forEach((body) => assert.equal(CallRecord.parse(body), null, String(body)));
  assert.deepEqual(CallRecord.parse(`  ${STARTED}\n`).contextKey, '12', 'space around the marker is fine');
});

test('isRecord says whether a body is one whole record', () => {
  assert.equal(CallRecord.isRecord(STARTED), true);
  assert.equal(CallRecord.isRecord(ENDED), true);
  assert.equal(CallRecord.isRecord(`hi ${STARTED}`), false);
  assert.equal(CallRecord.isRecord(undefined), false);
});
