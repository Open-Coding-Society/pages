// The "Guest" badge: only for a guest speaker, whom Spring lists with ROLE_CALL_GUEST or in the room's
// guests section; a student, a mentor, a teacher or the room's own device gets none.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GuestBadge } from '../js/person-badge-guest.js';
import { entryOf } from './stage-helpers.mjs';

const ENTRY = entryOf('person_badges', 'guest');
const context = ({ people = {}, guests = null } = {}) => ({
  text: ENTRY.text,
  state: { section: (name) => ({ people, guests })[name] ?? null },
});

test('a guest speaker gets the Guest badge from their roles', () => {
  assert.deepEqual(GuestBadge.badgeFor({ identity: 'g1', roles: ['ROLE_CALL_GUEST'] }, context()), { text: 'Guest', tone: 'neutral' });
  assert.deepEqual(GuestBadge.badgeFor({ identity: 'g1' }, context({ people: { g1: { name: '', roles: ['ROLE_CALL_GUEST'] } } })), { text: 'Guest', tone: 'neutral' });
});

test('a guest the room lists in its guests section gets the badge too', () => {
  const guests = { g1: { name: 'Dr. Rao', organization: 'UCSD', label: 'Dr. Rao (UCSD)' } };
  assert.deepEqual(GuestBadge.badgeFor({ identity: 'g1', roles: [] }, context({ guests })), { text: 'Guest', tone: 'neutral' });
});

test('students, mentors, teachers and the room device get no Guest badge', () => {
  const people = { ada: { roles: ['ROLE_STUDENT'] }, mo: { roles: ['ROLE_MENTOR'] }, jm: { roles: ['ROLE_TEACHER'] }, tv: { roles: [], service: 'room-device' } };
  ['ada', 'mo', 'jm', 'tv'].forEach((identity) => assert.equal(GuestBadge.badgeFor({ identity }, context({ people })), null, identity));
  assert.equal(GuestBadge.badgeFor({ identity: 'ada', roles: ['ROLE_STUDENT'] }, context({ guests: { g1: {} } })), null);
});

test('no words or no identity means no badge', () => {
  assert.equal(GuestBadge.badgeFor({ identity: 'g1', roles: ['ROLE_CALL_GUEST'] }, { text: {} }), null);
  assert.equal(GuestBadge.badgeFor({ roles: ['ROLE_CALL_GUEST'] }, context()), null);
});

test('the registry entry shows the badge to everyone, on both transports, when guest speakers are on', () => {
  assert.equal(ENTRY.audience, 'everyone');
  assert.equal(ENTRY.media, 'any');
  assert.equal(ENTRY.setting, 'guests.speakers-enabled');
  assert.equal(ENTRY.class, 'GuestBadge');
});
