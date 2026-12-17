// "Open the room" in a calendar event's details (CalendarRoomLink): an event of a group the viewer is
// in, or of a class, links the room's call; Spring still decides who may join when the call opens.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CallLink } from '../../calls/js/call-link.js';
import { CalendarRoomLink } from '../js/CalendarRoomLink.js';

const MINE = [
  { id: 12, name: 'OCS Comm and Cap', course: 'csse' },
  { id: 30, name: 'Demo Team', course: 'csp' },
  { id: 31, name: 'Demo Team', course: 'csa' },
];
const INDEX = readFileSync(new URL('../index.md', import.meta.url), 'utf8');

test('a group the viewer is in gives its group room, by the group id', () => {
  assert.deepEqual(CalendarRoomLink.room({ groupName: 'OCS Comm and Cap' }, MINE), { contextType: 'GROUP', contextKey: '12' });
  assert.deepEqual(CalendarRoomLink.room({ groupName: '  OCS Comm and Cap ' }, MINE), { contextType: 'GROUP', contextKey: '12' });
});

test('two groups with one name: the one whose course is the event\'s period, else the first', () => {
  assert.equal(CalendarRoomLink.room({ groupName: 'Demo Team', period: 'CSA' }, MINE).contextKey, '31');
  assert.equal(CalendarRoomLink.room({ groupName: 'Demo Team', period: 'Personal' }, MINE).contextKey, '30');
});

test('a class group gives the course\'s room whoever is looking', () => {
  assert.deepEqual(CalendarRoomLink.room({ groupName: 'csa' }, []), { contextType: 'COURSE', contextKey: 'CSA' });
  assert.deepEqual(CalendarRoomLink.room({ groupName: 'CSSE' }, MINE), { contextType: 'COURSE', contextKey: 'CSSE' });
});

test('no group, a group the viewer is not in, or a group with no id gives no room', () => {
  assert.equal(CalendarRoomLink.room({ groupName: '' }, MINE), null);
  assert.equal(CalendarRoomLink.room({ groupName: null }, MINE), null);
  assert.equal(CalendarRoomLink.room({ groupName: 'Jarvis3000' }, MINE), null);
  assert.equal(CalendarRoomLink.room({ groupName: 'Odd' }, [{ id: null, name: 'Odd' }, { id: 'x', name: 'Odd' }]), null);
  assert.equal(CalendarRoomLink.room({ groupName: 'OCS Comm and Cap' }, null), null);
});

test('the link comes from the calls kit\'s CallLink, never built here', () => {
  assert.equal(CalendarRoomLink.href({ contextType: 'GROUP', contextKey: '12' }, CallLink, '/base'), '/base/calls/?group=12');
  assert.equal(CalendarRoomLink.href({ contextType: 'COURSE', contextKey: 'CSA' }, CallLink, ''), '/calls/?course=CSA');
  assert.throws(() => CalendarRoomLink.href({ contextType: 'DM', contextKey: '3' }, CallLink, ''), TypeError);
});

test('the page shows Open the room only when calls are on, and never through a style attribute', () => {
  const gate = INDEX.indexOf("{%- if site.spring != false and site.calls.enabled == true %}");
  const link = INDEX.indexOf('id="eventRoomLinks"');
  assert.ok(gate >= 0 && link > gate, 'the room link sits inside the calls gate');
  assert.ok(INDEX.indexOf('{%- endif %}', gate) > link, 'the gate closes after the room link');
  // The part that takes [hidden] is a plain wrapper: an ocs__links row and an ocs__btn set their own
  // display, which beats [hidden], so hiding either would leave "Open the room" on screen.
  const wrapper = INDEX.match(/<(\w+) id="eventRoomLinks"([^>]*)>/);
  assert.ok(wrapper, 'the room link has its wrapper');
  assert.equal(wrapper[1], 'div');
  assert.match(wrapper[2], /\bhidden\b/);
  assert.doesNotMatch(wrapper[2], /class=/, 'the wrapper has no grammar class');
  // A div row: the modal boxes every <p> in it like a field (.modal-content p).
  assert.match(INDEX, /id="eventRoomLinks" hidden><div class="ocs__links"><a id="eventRoomLink" class="ocs__btn accent fill">/);
  assert.match(INDEX, /CalendarRoomLink\.room\(/);
  assert.match(INDEX, /function showRoomLink\(/);
});
