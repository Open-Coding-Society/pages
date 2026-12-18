// StandupModel (js/standup-model.js): a student's standup drafted from their own commits, the three
// [[standup]] record lines it posts, and the mentor's board of the standups posted since the last call.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { RecordMarkers } from '../../messages/js/record-markers.js';
import { StandupModel } from '../js/standup-model.js';

const brief = JSON.parse(readFileSync(new URL('./fixtures/github_brief.json', import.meta.url), 'utf8'));
const WORDS = { did_label: 'Did', next_label: 'Next', blocked_label: 'Blocked' };
const authors = brief.commits.authors;

test('the login is the uid when it is login-shaped and among the brief\'s authors, as GitHub spells it', () => {
  assert.equal(StandupModel.loginFromUid('callstudent1', authors), 'callstudent1');
  assert.equal(StandupModel.loginFromUid('ada-codes', authors), 'Ada-Codes');
  assert.equal(StandupModel.loginFromUid('callstudent9', authors), null);
  assert.equal(StandupModel.loginFromUid('ada.codes@school.org', authors), null);
  assert.equal(StandupModel.loginFromUid('-ada', [{ login: '-ada', count: 1 }]), null);
  assert.equal(StandupModel.loginFromUid(null, authors), null);
});

test('the pick: a login kept in this browser wins, then the uid, else the authors are offered', () => {
  assert.deepEqual(StandupModel.pick({ uid: 'callstudent1', authors, stored: null }), { login: 'callstudent1', source: 'uid', choices: ['callstudent1', 'Ada-Codes'] });
  assert.deepEqual(StandupModel.pick({ uid: 'callstudent1', authors, stored: 'Ada-Codes' }), { login: 'Ada-Codes', source: 'stored', choices: ['callstudent1', 'Ada-Codes'] });
  assert.deepEqual(StandupModel.pick({ uid: 's123', authors, stored: null }), { login: null, source: null, choices: ['callstudent1', 'Ada-Codes'] });
  assert.equal(StandupModel.pick({ uid: 's123', authors, stored: 'not a login!' }).login, null);
});

test('the prefill: Did is their own commits, Next the team\'s open action items', () => {
  assert.deepEqual(StandupModel.prefill(brief, 'callstudent1'), {
    did: 'Split the login form into steps; Add the RSVP model; Fix the socket reconnect',
    next: 'Write the socket test',
    commits: 4,
  });
  assert.deepEqual(StandupModel.prefill(brief, 'CALLSTUDENT1').commits, 4);
  assert.deepEqual(StandupModel.prefill(brief, 'nobody'), { did: '', next: 'Write the socket test', commits: 0 });
  assert.deepEqual(StandupModel.prefill(null, 'callstudent1'), { did: '', next: '', commits: 0 });
});

test('Post writes three record lines, escaped, and the chat author is the only name', () => {
  const lines = StandupModel.lines({ did: 'Split the <login> form', next: 'Write the socket test', blocked: 'Waiting on "Rory" & the RSVP route' }, WORDS);
  assert.deepEqual(lines, [
    '[[standup]] Did: Split the &lt;login&gt; form',
    '[[standup]] Next: Write the socket test',
    '[[standup]] Blocked: Waiting on &quot;Rory&quot; &amp; the RSVP route',
  ]);
  lines.forEach(line => assert.equal(RecordMarkers.parse(line).kind, 'standup'));
  assert.equal(StandupModel.lines({ did: 'a', next: 'b', blocked: '  ' }, WORDS).length, 2);
  assert.deepEqual(StandupModel.lines({ did: 'one\ntwo', next: 'b', blocked: '' }, WORDS)[0], '[[standup]] Did: one two');
});

test('Did and Next are needed; Blocked is optional', () => {
  assert.equal(StandupModel.problem({ did: ' ', next: 'b' }), 'did');
  assert.equal(StandupModel.problem({ did: 'a', next: '' }), 'next');
  assert.equal(StandupModel.problem({ did: 'a', next: 'b', blocked: '' }), null);
  assert.equal(StandupModel.problem({ did: 'a'.repeat(StandupModel.MAX + 1), next: 'b' }), 'did');
});

test('a standup line reads back as its field and its words', () => {
  assert.deepEqual(StandupModel.parse('Did: Split the &lt;login&gt; form', WORDS), { field: 'did', text: 'Split the <login> form' });
  assert.deepEqual(StandupModel.parse('Blocked: the route', WORDS), { field: 'blocked', text: 'the route' });
  assert.equal(StandupModel.parse('Lunch: soup', WORDS), null);
});

const message = (id, author, date, text) => ({ id, author, date, message: text });
const CHAT = [
  message(1, 'Grace Student', '2026-12-16T18:00:00Z', '[[standup]] Did: an old standup'),
  message(2, 'Mentor', '2026-12-16T19:00:00Z', '[[call:ended|5|GROUP|12|2026-12-16T18:30:00Z|2026-12-16T19:00:00Z||0|board]]'),
  message(3, 'Ada Student', '2026-12-17T17:00:00Z', '[[standup]] Did: Split the login form'),
  message(4, 'Ada Student', '2026-12-17T17:00:01Z', '[[standup]] Next: Write the socket test'),
  message(5, 'Grace Student', '2026-12-17T17:05:00Z', '[[standup]] Did: README setup'),
  message(6, 'Grace Student', '2026-12-17T17:05:01Z', '[[standup]] Next: Pair on the socket'),
  message(7, 'Grace Student', '2026-12-17T17:05:02Z', '[[standup]] Blocked: no test account'),
  message(8, 'Ada Student', '2026-12-17T17:06:00Z', 'just chatting'),
];

test('the board starts at the team\'s last call\'s end, or a day ago when there is none', () => {
  const now = () => new Date('2026-12-17T18:00:00Z');
  assert.equal(StandupModel.boardSince(CHAT, { RecordMarkers, groupId: 12, now }).toISOString(), '2026-12-16T19:00:00.000Z');
  assert.equal(StandupModel.boardSince(CHAT, { RecordMarkers, groupId: 99, now }).toISOString(), '2026-12-16T18:00:00.000Z');
});

test('the board has one row per person since then, blocked rows first, newest standup wins', () => {
  const rows = StandupModel.board(CHAT, { RecordMarkers, since: new Date('2026-12-16T19:00:00Z'), words: WORDS });
  assert.deepEqual(rows.map(row => [row.author, row.did, row.next, row.blocked]), [
    ['Grace Student', 'README setup', 'Pair on the socket', 'no test account'],
    ['Ada Student', 'Split the login form', 'Write the socket test', ''],
  ]);
  assert.deepEqual(StandupModel.board([], { RecordMarkers, since: new Date(0), words: WORDS }), []);
});

test('a blocked standup comes first even when it is older, and one from before the board starts is left off', () => {
  const chat = [
    message(1, 'Earlier Student', '2026-12-16T18:00:00Z', '[[standup]] Blocked: from before the call'),
    message(2, 'Blocked Student', '2026-12-17T16:00:00Z', '[[standup]] Blocked: no test account'),
    message(3, 'Fine Student', '2026-12-17T17:00:00Z', '[[standup]] Did: shipped it'),
  ];
  const rows = StandupModel.board(chat, { RecordMarkers, since: new Date('2026-12-16T19:00:00Z'), words: WORDS });
  assert.deepEqual(rows.map(row => row.author), ['Blocked Student', 'Fine Student']);
});
