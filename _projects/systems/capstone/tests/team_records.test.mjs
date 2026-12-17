// TeamRecords: the team chat's records (calls, minutes, agenda items, questions and other systems'
// kinds), read once from Spring and shared by Now, Last call and the timeline.
import assert from 'node:assert/strict';
import test from 'node:test';

import { RecordMarkers } from '../../messages/js/record-markers.js';
import { TeamRecords } from '../js/team-records.js';

const GROUP = 7;
const msg = (id, date, message, author = 'Sam Student') => ({ id, author, author_uid: 'sam', message, date, edited: false, image: null });
const started = (room, key = GROUP, purpose = '') => `[[call:started|${room}|GROUP|${key}${purpose ? `|${purpose}` : ''}]]`;
const ended = (room, from, to, people = 'Sam%20Student:ROLE_STUDENT', more = 0, purpose = '') =>
  `[[call:ended|${room}|GROUP|${GROUP}|${from}|${to}|${people}|${more}${purpose ? `|${purpose}` : ''}]]`;

const CHAT = [
  msg(1, '2026-12-14T17:00:00Z', 'hello team'),
  msg(2, '2026-12-14T18:00:00Z', started(41), 'Spring'),
  msg(3, '2026-12-14T18:20:00Z', '[[agenda]] Fix the login page'),
  msg(4, '2026-12-14T18:42:00Z', ended(41, '2026-12-14T18:00:00Z', '2026-12-14T18:42:00Z', 'Sam%20Student:ROLE_STUDENT,Morgan%20Mentor:ROLE_MENTOR', 2), 'Spring'),
  msg(5, '2026-12-14T18:45:00Z', '[[minutes]]\nWins: the demo ran\nBlockers: none', 'Morgan Mentor'),
  msg(6, '2026-12-15T09:00:00Z', '[[ask]] How do we deploy?'),
  msg(7, 'not a date', '[[agenda]] lost'),
  msg(8, '2026-12-15T10:00:00Z', started(99, 12), 'Spring'),
];

const records = () => TeamRecords.fromMessages(CHAT, { groupId: GROUP, RecordMarkers });

test('only records are kept, oldest first, with their time, author and key', () => {
  const list = records().entries;
  assert.deepEqual(list.map(entry => entry.key), ['2', '3', '4', '5', '6']);
  assert.equal(list[1].author, 'Sam Student');
  assert.equal(list[1].record.kind, 'agenda');
  assert.ok(list[0].at instanceof Date);
  assert.deepEqual(records().newestFirst().map(entry => entry.key), ['6', '5', '4', '3', '2']);
  assert.ok(records().keys.has('4'));
});

test("another place's call record and an undated message are left out", () => {
  const keys = records().entries.map(entry => entry.key);
  assert.ok(!keys.includes('8'), 'a call record for group 12 is not this team\'s');
  assert.ok(!keys.includes('7'), 'a record with no readable time has no place on the timeline');
});

test("the team's room is the newest call record's room", () => {
  assert.equal(records().roomId(), 41);
  assert.equal(TeamRecords.fromMessages([], { groupId: GROUP, RecordMarkers }).roomId(), null);
});

test('a start with no later end is the open call; an end closes it', () => {
  assert.equal(records().openCall(), null);
  const open = TeamRecords.fromMessages([...CHAT, msg(9, '2026-12-16T20:05:00Z', started(41, GROUP, 'board'), 'Spring')], { groupId: GROUP, RecordMarkers }).openCall();
  assert.equal(open.roomId, 41);
  assert.equal(open.purpose, 'board');
  assert.equal(open.startedAt.toISOString(), '2026-12-16T20:05:00.000Z');
});

test('the last call is the newest end, with the minutes written after its start and before the next one', () => {
  const list = records();
  const last = list.lastEnded();
  assert.equal(last.key, '4');
  assert.equal(list.minutesFor(last).key, '5');

  // Minutes posted during the call (a mentor hour's End and post minutes) still belong to it.
  const during = TeamRecords.fromMessages([
    msg(1, '2026-12-14T18:00:00Z', started(41)),
    msg(2, '2026-12-14T18:40:00Z', '[[minutes]]\nWins: yes'),
    msg(3, '2026-12-14T18:42:00Z', ended(41, '2026-12-14T18:00:00Z', '2026-12-14T18:42:00Z')),
  ], { groupId: GROUP, RecordMarkers });
  assert.equal(during.minutesFor(during.lastEnded()).key, '2');

  // Minutes after the next call started belong to that call, not this one.
  const later = TeamRecords.fromMessages([
    msg(1, '2026-12-14T18:00:00Z', started(41)),
    msg(2, '2026-12-14T18:42:00Z', ended(41, '2026-12-14T18:00:00Z', '2026-12-14T18:42:00Z')),
    msg(3, '2026-12-15T18:00:00Z', started(41)),
    msg(4, '2026-12-15T18:10:00Z', '[[minutes]]\nWins: later'),
  ], { groupId: GROUP, RecordMarkers });
  assert.equal(later.minutesFor(later.lastEnded()), null);
  assert.equal(TeamRecords.fromMessages([], { groupId: GROUP, RecordMarkers }).lastEnded(), null);
});

test('since(time) lists what is newer, and a missing time means everything', () => {
  assert.deepEqual(records().since(new Date('2026-12-14T18:30:00Z')).map(entry => entry.key), ['4', '5', '6']);
  assert.equal(records().since(null).length, 5);
});

test('read() asks Spring once for the chat and fails with the status when it can\'t', async () => {
  const asked = [];
  const api = { request: async (method, path) => { asked.push(`${method} ${path}`); return { ok: true, status: 200, data: CHAT }; } };
  const list = await TeamRecords.read(api, { groupId: GROUP, RecordMarkers });
  assert.deepEqual(asked, ['GET /api/groups/chat/7/messages']);
  assert.equal(list.entries.length, 5);

  const down = { request: async () => ({ ok: false, status: 503, data: null }) };
  await assert.rejects(TeamRecords.read(down, { groupId: GROUP, RecordMarkers }), error => error.status === 503);
  const odd = { request: async () => ({ ok: true, status: 200, data: { not: 'a list' } }) };
  await assert.rejects(TeamRecords.read(odd, { groupId: GROUP, RecordMarkers }), /not a list/);
});

// --- TeamDates: the room's day and time words, in the reader's time zone ---

import { TeamDates } from '../js/team-records.js';

const zone = { locale: 'en-US', timeZone: 'America/Los_Angeles' };
const NOW = new Date('2026-12-16T20:00:00Z'); // Wednesday, 12:00 PM in Los Angeles
const words = { today: 'Today', yesterday: 'Yesterday', tomorrow: 'Tomorrow' };

test('a day reads Today, Yesterday, its weekday within the week, then its date', () => {
  const label = iso => TeamDates.dayLabel(new Date(iso), { ...zone, now: NOW, words });
  assert.equal(label('2026-12-16T17:00:00Z'), 'Today');
  assert.equal(label('2026-12-16T07:59:00Z'), 'Yesterday', '11:59 PM in Los Angeles is still yesterday there');
  assert.equal(label('2026-12-15T18:00:00Z'), 'Yesterday');
  assert.equal(label('2026-12-14T18:00:00Z'), 'Monday');
  assert.equal(label('2026-12-02T18:00:00Z'), 'Wed, Dec 2');
  assert.equal(label('2025-12-02T18:00:00Z'), 'Tue, Dec 2, 2025');
  assert.equal(TeamDates.dayKey(new Date('2026-12-16T07:59:00Z'), zone), '2026-12-15');
});

test('a time of day, and "since" for the last visit', () => {
  assert.equal(TeamDates.time(new Date('2026-12-16T17:05:00Z'), zone), '9:05 AM');
  const since = iso => TeamDates.since(new Date(iso), { ...zone, now: NOW });
  assert.equal(since('2026-12-16T17:05:00Z'), '9:05 AM');
  assert.equal(since('2026-12-15T18:00:00Z'), 'Tuesday');
  assert.equal(since('2026-12-02T18:00:00Z'), 'Dec 2');
});

test('a calendar date (no time) reads Today, Tomorrow or its date, never shifted by the time zone', () => {
  const label = date => TeamDates.dateLabel(date, { ...zone, now: NOW, words });
  assert.equal(label('2026-12-16'), 'Today');
  assert.equal(label('2026-12-17'), 'Tomorrow');
  assert.equal(label('2026-12-18'), 'Fri, Dec 18');
  assert.equal(TeamDates.today({ ...zone, now: NOW }), '2026-12-16');
  assert.equal(TeamDates.addDays('2026-12-16', 14), '2026-12-30');
  assert.equal(TeamDates.addDays('2026-12-30', 3), '2027-01-02');
});
