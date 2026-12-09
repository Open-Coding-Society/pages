// The lines a chat shows for a call's start and end (CallNotes, which Messages' log hands each
// message to): the words from data/calls.yml, role labels, Join only on a call still on, and
// names that stay text.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallNotes } from '../js/call-notes.js';
import { CallModel } from '../js/call-model.js';
import { readStrings } from './helpers.mjs';

installFakeDom();

const strings = readStrings();
const t = strings.text;
const STARTED_AT = '2026-12-09T18:00:00Z';
const ENDED = '[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:23:00Z|Ada%20Lovelace:ROLE_ADMIN%2CROLE_TEACHER,Grace%20Hopper:ROLE_MENTOR,Bo:|0]]';
const time = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const message = (body, extra = {}) => ({ id: 'm1', key: 'm1', body, sentAt: STARTED_AT, senderName: 'Ada Lovelace', ...extra });

// A log as Messages draws one: each note line is a p.chat-system in the log's element.
function drawInto(log, notes, body, name = 'Ada Lovelace', extra = {}) {
  const parts = notes.draw(message(body, extra), { name, log });
  if (!parts) return null;
  const line = document.createElement('p');
  line.className = 'chat-system';
  line.append(...parts);
  log.appendChild(line);
  return line;
}

test('a call\'s start says who started it and when, with Join to the call', () => {
  const log = document.createElement('div');
  const notes = new CallNotes({ strings, baseurl: '/pages' });
  const line = drawInto(log, notes, '[[call:started|5|GROUP|12]]');
  assert.match(line.textContent, new RegExp(CallModel.format(t.record_started, { name: 'Ada Lovelace', time: time(STARTED_AT) }).replace(/[.?]/g, '\\$&')));
  const join = line.querySelector('a');
  assert.equal(join.textContent, t.join);
  assert.equal(join.getAttribute('href'), '/pages/calls/?group=12');
  assert.equal(join.className, 'chat-system-link');
  assert.equal(line.querySelector('i').getAttribute('aria-hidden'), 'true');
});

test('each kind of call links to its own call page', () => {
  const notes = new CallNotes({ strings });
  const href = (body) => drawInto(document.createElement('div'), notes, body).querySelector('a').getAttribute('href');
  assert.equal(href('[[call:started|9|DM|34]]'), '/calls/?dm=34');
  assert.equal(href('[[call:started|3|COURSE|CSA]]'), '/calls/?course=CSA');
});

test('the log\'s own name for you is used, and a start with no time still reads', () => {
  const notes = new CallNotes({ strings });
  const line = drawInto(document.createElement('div'), notes, '[[call:started|5|GROUP|12]]', 'You', { sentAt: null });
  assert.match(line.textContent, new RegExp(CallModel.format(t.record_started_untimed, { name: 'You' }).replace(/[.?]/g, '\\$&')));
});

test('a call\'s end says when it ended, how long it ran and who was in it with their role labels', () => {
  const notes = new CallNotes({ strings });
  const line = drawInto(document.createElement('div'), notes, ENDED);
  const ended = CallModel.format(t.record_ended, { time: time('2026-12-09T18:23:00Z'), duration: CallModel.format(t.duration_minutes, { minutes: 23 }) });
  const people = CallModel.format(t.record_people, {
    people: [
      CallModel.format(t.record_role, { name: 'Ada Lovelace', roles: `${strings.roles.ROLE_TEACHER}, ${strings.roles.ROLE_ADMIN}` }),
      CallModel.format(t.record_role, { name: 'Grace Hopper', roles: strings.roles.ROLE_MENTOR }),
      'Bo',
    ].join(', '),
  });
  assert.equal(line.textContent.trim(), `${ended} ${people}`);
  assert.equal(line.querySelector('a'), null, 'an ended call has nothing to join');
});

test('durations read in minutes, hours, or under a minute', () => {
  const notes = new CallNotes({ strings });
  const ending = (start, end) => drawInto(document.createElement('div'), notes, `[[call:ended|5|GROUP|12|${start}|${end}|Bo:|0]]`).textContent;
  assert.match(ending('2026-12-09T18:00:00Z', '2026-12-09T18:00:40Z'), new RegExp(t.duration_short));
  assert.match(ending('2026-12-09T18:00:00Z', '2026-12-09T19:05:00Z'), new RegExp(CallModel.format(t.duration_hours, { hours: 1, minutes: 5 })));
  assert.match(ending('2026-12-09T18:00:00Z', '2026-12-09T18:59:40Z'), new RegExp(CallModel.format(t.duration_hours, { hours: 1, minutes: 0 })));
  // A clock that ran backwards still reads as a short call.
  assert.match(ending('2026-12-09T18:00:00Z', '2026-12-09T17:59:00Z'), new RegExp(t.duration_short));
});

test('people Spring left out of a big call are counted', () => {
  const notes = new CallNotes({ strings });
  const line = drawInto(document.createElement('div'), notes, '[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:23:00Z|Bo:,Cy:|41]]');
  assert.match(line.textContent, new RegExp(CallModel.format(t.record_people, { people: CallModel.format(t.record_more, { people: 'Bo, Cy', count: 41 }) }).replace(/[.?]/g, '\\$&')));
});

test('only the newest start of a call still on offers Join', () => {
  const log = document.createElement('div');
  const notes = new CallNotes({ strings });
  const first = drawInto(log, notes, '[[call:started|5|GROUP|12]]');
  const other = drawInto(log, notes, '[[call:started|6|GROUP|13]]');
  drawInto(log, notes, ENDED);
  assert.equal(first.querySelector('a'), null, 'the call ended, so its start offers nothing');
  assert.ok(other.querySelector('a'), 'another room\'s call is still on');
  const again = drawInto(log, notes, '[[call:started|5|GROUP|12]]');
  const later = drawInto(log, notes, '[[call:started|5|GROUP|12]]');
  assert.equal(again.querySelector('a'), null, 'a start with no end before a newer start offers nothing');
  assert.ok(later.querySelector('a'));
});

test('one chat\'s call doesn\'t touch another chat\'s Join', () => {
  const notes = new CallNotes({ strings });
  const here = document.createElement('div');
  const there = document.createElement('div');
  const start = drawInto(here, notes, '[[call:started|5|GROUP|12]]');
  drawInto(there, notes, ENDED);
  assert.ok(start.querySelector('a'));
});

test('the chat beside a call offers no Join to the call you are on', () => {
  const notes = new CallNotes({ strings, join: false });
  const line = drawInto(document.createElement('div'), notes, '[[call:started|5|GROUP|12]]');
  assert.equal(line.querySelector('a'), null);
  assert.match(line.textContent, /Ada Lovelace/);
});

test('a name stays text, and a message that isn\'t a whole record is left to the log', () => {
  const notes = new CallNotes({ strings });
  const line = drawInto(document.createElement('div'), notes, '[[call:ended|5|GROUP|12|2026-12-09T18:00:00Z|2026-12-09T18:23:00Z|%3Cimg%20src%3Dx%3E:|0]]');
  assert.equal(line.querySelector('img'), null);
  assert.match(line.textContent, /<img src=x>/);
  ['hello', '[[pin:4]]', 'look [[call:started|5|GROUP|12]]', '[[call:started|5|GROUP|x]]'].forEach((body) => {
    assert.equal(notes.draw(message(body), { name: 'Ada', log: document.createElement('div') }), null, body);
  });
});
