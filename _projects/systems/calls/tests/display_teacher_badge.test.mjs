// DisplayTeacherBadge: the room TV's corner badge during a mentor hour, from the feed's mentorHour
// section. It names the role ("Teacher here"), never the teacher, because the whole room reads it.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { Flap } from '../../../../assets/js/motion/flap.js';
import { Motion } from '../../../../assets/js/motion/motion.js';
import { readRegistry } from './helpers.mjs';

installFakeDom();
const { DisplayTeacherBadge } = await import('../js/display-teacher-badge.js');
const { CallDisplayHost } = await import('../js/call-display-host.js');
const { CallRegistry } = await import('../js/call-registry.js');

const ENTRY = readRegistry().display_modules.find((item) => item.id === 'teacher-badge').entry;
afterEach(() => { delete globalThis.matchMedia; });

// A TV's feed (POST /api/calls/displays/feed): only a live board room has the mentorHour section.
const feed = (mentorHour, extra = {}) => ({
  serverTime: '2026-12-16T18:00:00Z',
  room: { id: 7, title: 'OCS Comm and Cap', contextType: 'GROUP', live: true, media: 'mesh' },
  display: { shown: [] },
  sections: mentorHour === undefined ? {} : { mentorHour },
  ...extra,
});

function mount() {
  const layer = document.createElement('section');
  const handle = DisplayTeacherBadge.mount(layer, { entry: ENTRY, text: ENTRY.text, motion: { Motion, Flap } });
  return { layer, handle, pill: () => layer.querySelector('[data-call="tv-teacher-badge"]') };
}

test('the registry puts it in the TV\'s overlay, on both transports', () => {
  assert.equal(ENTRY.layer, 'overlay');
  assert.equal(ENTRY.module, 'assets/js/projects/calls/display-teacher-badge.js');
  assert.ok(CallDisplayHost.allowed(ENTRY, { media: 'mesh', settings: null }));
  assert.ok(CallDisplayHost.allowed(ENTRY, { media: 'galene', settings: null }));
  assert.equal(CallRegistry.entry('display_modules', { system: 'calls', entry: ENTRY }, () => {}).class, 'DisplayTeacherBadge');
});

test('a mentor hour with no teacher: a waiting badge in the corner; a teacher arrives: it flips to the role', () => {
  const { layer, handle, pill } = mount();
  assert.equal(handle.wants(feed({ teacherHere: false })), true);
  handle.update(feed({ teacherHere: false }));
  const corner = layer.querySelector('.ocs__screen-corner');
  assert.ok(corner, 'the badge sits in the screen\'s corner');
  assert.equal(pill().className, 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting');
  assert.equal(pill().textContent, ENTRY.text.waiting);
  handle.update(feed({ teacherHere: true }));
  assert.equal(pill().className, 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live');
  assert.equal(pill().getAttribute('aria-label'), ENTRY.text.here);
  assert.ok(pill().querySelectorAll('.ocs__flap-cell').length > 0, 'the words flap over on the TV');
  // The same feed again changes nothing on the screen (a TV stays still).
  const before = pill().querySelectorAll('.ocs__flap-cell[data-changed]').length;
  handle.update(feed({ teacherHere: true }));
  assert.equal(pill().querySelectorAll('.ocs__flap-cell[data-changed]').length, before);
});

test('it never names the teacher, whatever the feed carries', () => {
  const { layer, handle } = mount();
  handle.update(feed({ teacherHere: true, name: 'Ms. Lee', teachers: ['Ms. Lee'] }, { people: { 'lee-9': { name: 'Ms. Lee' } } }));
  assert.equal(layer.textContent.includes('Lee'), false);
  assert.equal(layer.querySelector('[data-call="tv-teacher-badge"]').getAttribute('aria-label'), ENTRY.text.here);
});

test('no mentor hour (no section, or the room isn\'t live): nothing in the corner', () => {
  const { layer, handle } = mount();
  assert.equal(handle.wants(feed(undefined)), false);
  handle.update(feed(undefined));
  assert.equal(layer.textContent, '');
  handle.update(feed({ teacherHere: false }));
  handle.update(feed({ teacherHere: false }, { room: { id: 7, live: false } }));
  assert.equal(layer.textContent, '', 'a call that ended takes the badge away');
  handle.update(null);
  handle.update({ sections: { mentorHour: 'garbage' } });
  assert.equal(layer.textContent, '');
});

test('under reduced motion the words just change', () => {
  globalThis.matchMedia = (query) => ({ matches: query.includes('reduce') });
  const { handle, pill } = mount();
  handle.update(feed({ teacherHere: false }));
  handle.update(feed({ teacherHere: true }));
  assert.equal(pill().textContent, ENTRY.text.here);
  assert.equal(pill().querySelectorAll('.ocs__flap-cell').length, 0);
});

test('destroy() clears the corner', () => {
  const { layer, handle } = mount();
  handle.update(feed({ teacherHere: true }));
  handle.destroy();
  assert.equal(layer.textContent, '');
  handle.update(feed({ teacherHere: false }));
  assert.equal(layer.textContent, '');
});

test('the overlay shows only while something is in it, so an empty one never covers the TV', () => {
  const { layer, handle } = mount();
  assert.equal(layer.hidden, true, 'hidden from the start, before any feed');
  handle.update(feed({ teacherHere: false }));
  assert.equal(layer.hidden, false, 'the badge shows');
  handle.update(feed(undefined));
  assert.equal(layer.hidden, true, 'the mentor hour ended and nothing else is in the overlay');
  // Another TV module's notice in the same overlay (room-tv's "Reconnecting…").
  const notice = document.createElement('b');
  layer.appendChild(notice);
  handle.update(feed(undefined));
  assert.equal(layer.hidden, false, 'it never hides another module\'s notice');
  notice.remove();
  handle.update(feed({ teacherHere: true }));
  // A module that hides the layer from its own state alone, on the same feed.
  layer.hidden = true;
  handle.update(feed({ teacherHere: true }));
  assert.equal(layer.hidden, false, 'the badge shows again on the next feed');
  handle.destroy();
  assert.equal(layer.hidden, true);
});

test('it updates after room-tv\'s overlay health module, which hides the overlay while the TV is well', () => {
  assert.ok(ENTRY.order > 10, 'room-tv\'s health is order 10 in the same overlay');
});

test('the TV\'s words stand upright before the first flip too: the flap is a span, not an <i>', () => {
  const { handle, pill } = mount();
  handle.update(feed({ teacherHere: false }));
  assert.equal(pill().querySelector('.ocs__flap').tagName, 'SPAN');
});
