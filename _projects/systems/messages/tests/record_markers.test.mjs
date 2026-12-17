// The records a chat holds: a call's start and end as Spring writes them (Spring's CallRecord),
// a team's agenda items, questions for its mentor and minutes, and kinds other systems add.
// RecordMarkers reads them back; anything malformed reads as no record at all.
import assert from 'node:assert/strict';
import test from 'node:test';

import { RecordMarkers } from '../js/record-markers.js';

const STARTED = '[[call:started|5|GROUP|12]]';
// Spring's CallRecordTest: Ada with two roles, then Bo with none, nobody left out.
const ENDED = '[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:23:00Z|Ada%20Lovelace:ROLE_ADMIN%2CROLE_TEACHER,Bo:|0]]';

test('a call\'s start names its room and where its call page is', () => {
  const record = RecordMarkers.parse(STARTED);
  assert.equal(record.kind, 'call:started');
  assert.equal(record.body, '');
  assert.deepEqual(record.call, { roomId: 5, contextType: 'GROUP', contextKey: '12' });
  assert.deepEqual(RecordMarkers.parse('[[call:started|9|DM|34]]').call, { roomId: 9, contextType: 'DM', contextKey: '34' });
  assert.deepEqual(RecordMarkers.parse('[[call:started|3|COURSE|CSA]]').call, { roomId: 3, contextType: 'COURSE', contextKey: 'CSA' });
});

test('a call\'s end says when it ran and who was there with their roles', () => {
  const { kind, call } = RecordMarkers.parse(ENDED);
  assert.equal(kind, 'call:ended');
  assert.equal(call.roomId, 5);
  assert.equal(call.startedAt.toISOString(), '2026-12-09T18:00:00.000Z');
  assert.equal(call.endedAt.toISOString(), '2026-12-09T18:23:00.000Z');
  assert.deepEqual(call.people, [
    { name: 'Ada Lovelace', roles: ['ROLE_ADMIN', 'ROLE_TEACHER'] },
    { name: 'Bo', roles: [] },
  ]);
  assert.equal(call.more, 0);
});

test('names come back exactly as they were, whatever they hold', () => {
  // Spring's CallRecordTest encodes this name, which holds every character the marker uses.
  const { call } = RecordMarkers.parse('[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:01:00Z|a%5D%5D%7Cb%5B%5Bc%3Ad%2Ce%7Ef%2Bg:ROLE_STUDENT|3]]');
  assert.deepEqual(call.people, [{ name: 'a]]|b[[c:d,e~f+g', roles: ['ROLE_STUDENT'] }]);
  assert.equal(call.more, 3);
});

test('Spring\'s times with fractions of a second read too', () => {
  const { call } = RecordMarkers.parse('[[call:ended|5|DM|34|2026-12-09T18:00:00.123456Z|2026-12-09T18:23:00.5Z||0]]');
  assert.equal(call.startedAt.toISOString(), '2026-12-09T18:00:00.123Z');
  assert.deepEqual(call.people, []);
});

test('a call record with anything around it, or anything malformed, is no record', () => {
  [
    null,
    '',
    'we had a call today',
    `${STARTED} and more`,
    `<p>${STARTED}</p>`,
    '[[call:started|5|GROUP]]',
    '[[call:started|5|GROUP|12|Extra]]',
    '[[call:started|5|GROUP|12|]]',
    '[[call:started|5|GROUP|12|board|x]]',
    '[[call:paused|5|GROUP|12]]',
    '[[call|5|GROUP|12]]',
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
  ].forEach(body => assert.equal(RecordMarkers.parse(body), null, String(body)));
  assert.equal(RecordMarkers.parse(`  ${STARTED}\n`).call.contextKey, '12', 'space around the marker is fine');
});

test('a call made for a purpose says which, when Spring writes it after the record\'s fields', () => {
  assert.equal(RecordMarkers.parse('[[call:started|5|GROUP|12|board]]').call.purpose, 'board');
  assert.equal(RecordMarkers.parse(`${ENDED.slice(0, -2)}|board]]`).call.purpose, 'board');
  assert.equal(RecordMarkers.parse(STARTED).call.purpose, undefined);
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[call:started|5|GROUP|12|board]]')), 'Mentor hour started');
  assert.match(RecordMarkers.describe(RecordMarkers.parse(`${ENDED.slice(0, -2)}|board]]`)), /^Mentor hour ended · 23 min/);
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[call:started|5|GROUP|12|standup]]')), 'Call started');
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[call:started|5|GROUP|12|constructor]]')), 'Call started');
});

test('a note splits into its marker and its words, for an edit that changes only the words', () => {
  assert.deepEqual(RecordMarkers.splitNote('[[agenda]] Demo the <b>login</b> page'), { marker: '[[agenda]]', html: 'Demo the <b>login</b> page' });
  assert.deepEqual(RecordMarkers.splitNote('  [[reflection|3]]  We learned sockets'), { marker: '[[reflection|3]]', html: 'We learned sockets' });
  assert.deepEqual(RecordMarkers.splitNote('[[ask:answered|q1]]'), { marker: '[[ask:answered|q1]]', html: '' });
  assert.equal(RecordMarkers.splitNote('plain words'), null);
  assert.equal(RecordMarkers.splitNote(STARTED), null, 'a call\'s record is never edited');
  assert.equal(RecordMarkers.splitNote('[[minutes]]\nWins: x'), null, 'minutes are lines, which the editor can\'t hold');
  assert.equal(RecordMarkers.splitNote('[[pin:4]]'), null);
});

test('a search excerpt holding a record reads as its line, even when the search cut through it', () => {
  assert.equal(RecordMarkers.excerpt(STARTED), 'Call started');
  assert.match(RecordMarkers.excerpt(ENDED), /^Call ended · 23 min · 2 people: Ada Lovelace and Bo$/);
  assert.equal(RecordMarkers.excerpt('[[call:ended|9|DM|34|2026-12-09T18:00:00Z|2026-12-...'), 'Call ended');
  assert.equal(RecordMarkers.excerpt('...call:started|9|DM|34]]'), 'Call started');
  assert.equal(RecordMarkers.excerpt('...00Z|Ada%20Lovelace:ROLE_TEACHER,Bo:|0]]'), 'Call ended');
  assert.equal(RecordMarkers.excerpt('...|DM|34]]'), 'Call started');
  assert.equal(RecordMarkers.excerpt('[[agenda]] Demo'), 'Agenda · Demo');
  assert.equal(RecordMarkers.excerpt('...see you Friday...'), null, 'no record, so the page strips other markers');
  assert.equal(RecordMarkers.excerpt(''), null);
});

test('a team\'s notes are their marker and their words', () => {
  assert.deepEqual(RecordMarkers.parse('[[agenda]] Demo the login page'), { kind: 'agenda', args: [], body: 'Demo the login page' });
  assert.deepEqual(RecordMarkers.parse('[[ask]] <p>How do we test the socket?</p>'), { kind: 'ask', args: [], body: '<p>How do we test the socket?</p>' });
  assert.deepEqual(RecordMarkers.parse('[[ask:answered|m-12_a]]'), { kind: 'ask:answered', args: ['m-12_a'], body: '' });
  assert.deepEqual(RecordMarkers.parse('[[minutes]]\nWins: Login works\nBlockers: Socket drops'), {
    kind: 'minutes', args: [], body: 'Wins: Login works\nBlockers: Socket drops',
  });
});

test('a note behind a thread marker or a reply quote still reads', () => {
  assert.equal(RecordMarkers.parse('[[thread:12]] [[agenda]] Plan').kind, 'agenda');
  assert.equal(RecordMarkers.parse('[[reply:3|Bo|Hi]] [[ask]] Why?').body, 'Why?');
  assert.equal(RecordMarkers.parse('[[thread:12|channel]][[reply:3|Bo|x]][[minutes]] m').kind, 'minutes');
});

test('kinds other systems add read as records too, with their fields', () => {
  assert.deepEqual(RecordMarkers.parse('[[handoff]] Next team takes the API'), { kind: 'handoff', args: [], body: 'Next team takes the API' });
  assert.deepEqual(RecordMarkers.parse('[[notes|17]] Room notes'), { kind: 'notes', args: ['17'], body: 'Room notes' });
  assert.deepEqual(RecordMarkers.parse('[[ledger:hour|3|45]]'), { kind: 'ledger:hour', args: ['3', '45'], body: '' });
});

test('only a marker at the start of a message, that is no other chat marker, is a record', () => {
  [
    'We said [[ask]] yesterday',
    'Plain words',
    '[[pin:5]]',
    '[[unpin:5]]',
    '[[files:f~report.pdf~2048]] here',
    '[[code:js|x]] look',
    '[[reply:3|Bo|Hi]] just a reply',
    '[[thread:12]] just a thread reply',
    '[[event:2026-12-10|Demo]] x',
    '[[lesson:/csa/week-3]] x',
    '[[Agenda]] Capital letters',
    '[[ ask]] A space',
    '[[ask:answered]]',
    '[[ask:answered|]]',
    '[[ask:answered|12 13]]',
    '[[agenda|x]y]] broken',
    undefined,
  ].forEach(body => assert.equal(RecordMarkers.parse(body), null, String(body)));
});

test('isRecord says whether a body is a record', () => {
  assert.equal(RecordMarkers.isRecord(STARTED), true);
  assert.equal(RecordMarkers.isRecord('[[ask]] Why?'), true);
  assert.equal(RecordMarkers.isRecord(`hi ${STARTED}`), false);
  assert.equal(RecordMarkers.isRecord(undefined), false);
});

test('a duration reads like the call page says it', () => {
  const at = minutes => new Date(Date.UTC(2026, 11, 9, 18, 0, 0) + minutes * 60000);
  const start = at(0);
  assert.equal(RecordMarkers.duration(start, at(0.5)), 'less than a minute');
  assert.equal(RecordMarkers.duration(start, at(1)), '1 min');
  assert.equal(RecordMarkers.duration(start, at(42)), '42 min');
  assert.equal(RecordMarkers.duration(start, at(60)), '1 h');
  assert.equal(RecordMarkers.duration(start, at(65)), '1 h 5 min');
  assert.equal(RecordMarkers.duration(start, at(-3)), 'less than a minute', 'clocks that disagree never read negative');
  assert.equal(RecordMarkers.duration(start, at(42), { durationMinutes: '{minutes} Min.' }), '42 Min.');
});

test('the people in a call read as a count and a few names', () => {
  const people = names => names.map(name => ({ name, roles: [] }));
  assert.equal(RecordMarkers.peopleCount(1), '1 person');
  assert.equal(RecordMarkers.peopleCount(5), '5 people');
  assert.equal(RecordMarkers.names(people(['Ada']), 0), 'Ada');
  assert.equal(RecordMarkers.names(people(['Ada', 'Bo']), 0), 'Ada and Bo');
  assert.equal(RecordMarkers.names(people(['Ada', 'Bo', 'Cy']), 0), 'Ada, Bo and Cy');
  assert.equal(RecordMarkers.names(people(['Ada', 'Bo', 'Cy', 'Di']), 0), 'Ada, Bo and 2 more');
  assert.equal(RecordMarkers.names(people(['Ada', 'Bo']), 3), 'Ada, Bo and 3 more');
  assert.equal(RecordMarkers.names(people(['Ada']), 2), 'Ada and 2 more');
  assert.equal(RecordMarkers.names([], 4), '');
});

test('describe gives each record as one line of plain text', () => {
  assert.equal(RecordMarkers.describe(RecordMarkers.parse(STARTED)), 'Call started');
  assert.equal(RecordMarkers.describe(RecordMarkers.parse(ENDED)), 'Call ended · 23 min · 2 people: Ada Lovelace and Bo');
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[agenda]] Demo <b>login</b>')), 'Agenda · Demo login');
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[ask]] Why &amp; how?')), 'Question for our mentor · Why & how?');
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[minutes]]\nWins: Login\nBlockers: None')), 'Minutes · Wins: Login · Blockers: None');
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[ask:answered|12]]')), '');
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[handoff]] Next team')), 'handoff · Next team');
  assert.equal(RecordMarkers.describe(null), '');
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[agenda]] Demo'), { agendaNote: 'Tagesordnung' }), 'Tagesordnung · Demo');
});

test('a note\'s words are text: markup in them never becomes markup', () => {
  // Typed into the composer, the words arrive escaped and read back as they were typed.
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[ask]] &lt;img src=x onerror=alert(1)&gt;')), 'Question for our mentor · <img src=x onerror=alert(1)>');
  // Posted straight to Spring, a tag is dropped rather than drawn.
  assert.equal(RecordMarkers.describe(RecordMarkers.parse('[[agenda]] <img src=x onerror=alert(1)>Plan')), 'Agenda · Plan');
  assert.equal(RecordMarkers.textOf('<p>Demo &amp; <b>login</b></p><p>next</p>'), 'Demo & login next');
});

test('minutes are text lines, each "Label: text" or plain words', () => {
  assert.deepEqual(RecordMarkers.minutesLines('Wins: Login works\r\nBlockers: Socket drops\n\nJust a note\nLink: https://ocs.example/x'), [
    { label: 'Wins', text: 'Login works' },
    { label: 'Blockers', text: 'Socket drops' },
    { label: '', text: 'Just a note' },
    { label: 'Link', text: 'https://ocs.example/x' },
  ]);
  assert.deepEqual(RecordMarkers.minutesLines('https://ocs.example/x'), [{ label: '', text: 'https://ocs.example/x' }]);
  // Never read as HTML: markup stays as the words it is, and entities read as what they stand for.
  assert.deepEqual(RecordMarkers.minutesLines('<p><strong>Wins</strong> x</p>\nAsks: &lt;img onerror&gt;'), [
    { label: '', text: '<p><strong>Wins</strong> x</p>' },
    { label: 'Asks', text: '<img onerror>' },
  ]);
  assert.deepEqual(RecordMarkers.minutesLines(''), []);
});

test('another system can name its own kind; the built-in and chat markers stay as they are', t => {
  t.after(() => RecordMarkers.unregister('notes'));
  RecordMarkers.register('notes', { label: 'Room notes' });
  const record = RecordMarkers.parse('[[notes|17]] What the room said');
  assert.equal(RecordMarkers.labelOf(record), 'Room notes');
  assert.equal(RecordMarkers.describe(record), 'Room notes · What the room said');
  assert.equal(RecordMarkers.labelOf(RecordMarkers.parse('[[handoff]] x')), 'handoff', 'an unnamed kind shows as itself');
  assert.equal(RecordMarkers.labelOf(RecordMarkers.parse('[[agenda]] x')), 'Agenda');
  [['agenda', {}], ['call:ended', {}], ['pin', {}], ['Notes', {}], ['', {}], ['notes', { label: 3 }], ['notes', { render: 'x' }]]
    .forEach(([kind, entry]) => assert.throws(() => RecordMarkers.register(kind, entry), TypeError, kind));
  assert.equal(RecordMarkers.registered('notes').label, 'Room notes');
  assert.equal(RecordMarkers.registered('handoff'), null);
});
