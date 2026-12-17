// A team's notes for its next mentor call, kept in its group chat: an agenda item (/agenda), a
// question for the mentor (/ask), the minutes Mentor Hour posts and its "answered" mark. Each is
// an ordinary message whose body starts with its marker; AgendaNotes writes them and
// RecordMarkers reads them back.
import assert from 'node:assert/strict';
import test from 'node:test';

import { AgendaNotes } from '../js/agenda-notes.js';
import { RecordMarkers } from '../js/record-markers.js';

test('a note is its marker, a space and its words', () => {
  assert.equal(AgendaNotes.body('agenda', 'Demo the login page'), '[[agenda]] Demo the login page');
  assert.equal(AgendaNotes.body('ask', '  How do we test the socket?  '), '[[ask]] How do we test the socket?');
  assert.deepEqual(RecordMarkers.parse(AgendaNotes.body('ask', 'Why?')), { kind: 'ask', args: [], body: 'Why?' });
});

test('a note needs a kind it writes and some words', () => {
  assert.throws(() => AgendaNotes.body('todo', 'x'), /kind/);
  assert.throws(() => AgendaNotes.body('minutes', 'x'), /kind/, 'minutes are written with minutes()');
  assert.throws(() => AgendaNotes.body('ask', '   '), /words/);
  assert.throws(() => AgendaNotes.body('ask', null), /words/);
});

test('minutes are one line per section, written as HTML like any message, and read back as the same text', () => {
  const lines = [
    { label: 'Wins', text: 'Login works' },
    { label: 'Blockers', text: 'The socket drops\nafter a minute' },
    { label: 'Next: steps', text: 'Ship <b>it</b> & tell Bo' },
    { label: '', text: 'Thanks, everyone' },
  ];
  const body = AgendaNotes.minutes(lines);
  assert.equal(body, '[[minutes]]\nWins: Login works\nBlockers: The socket drops after a minute\nNext steps: Ship &lt;b&gt;it&lt;/b&gt; &amp; tell Bo\nThanks, everyone');
  const record = RecordMarkers.parse(body);
  assert.equal(record.kind, 'minutes');
  assert.deepEqual(RecordMarkers.minutesLines(record.body), [
    { label: 'Wins', text: 'Login works' },
    { label: 'Blockers', text: 'The socket drops after a minute' },
    { label: 'Next steps', text: 'Ship <b>it</b> & tell Bo' },
    { label: '', text: 'Thanks, everyone' },
  ]);
  assert.throws(() => AgendaNotes.minutes([]), /line/);
  assert.throws(() => AgendaNotes.minutes([{ label: 'Wins', text: '  ' }]), /line/);
});

test('a question is marked answered by its message id', () => {
  assert.equal(AgendaNotes.answered('4b8f-12'), '[[ask:answered|4b8f-12]]');
  assert.deepEqual(RecordMarkers.parse(AgendaNotes.answered(345)), { kind: 'ask:answered', args: ['345'], body: '' });
  ['', 'a b', 'x]]', null].forEach(id => assert.throws(() => AgendaNotes.answered(id), TypeError, String(id)));
});
