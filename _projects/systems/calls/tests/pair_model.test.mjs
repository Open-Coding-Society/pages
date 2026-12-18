// Pair mode on the page: who may drive (team members in the call; a mentor only with "Mentor can drive"; never a
// teacher, a guest or a device), who is up next (the order wraps and skips anyone who left; someone who comes back
// keeps their place), how long is left (paused or counting, by the server's clock), and the Driver and Navigator
// badges.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PairModel } from '../js/pair-model.js';
import { PairRoleBadge } from '../js/person-badge-pair-role.js';

const PEOPLE = [
  { identity: 'id-teacher', roles: ['ROLE_TEACHER'] },
  { identity: 'id-mentor', roles: ['ROLE_MENTOR'] },
  { identity: 'id-ada', roles: ['ROLE_STUDENT'] },
  { identity: 'id-niko', roles: ['ROLE_STUDENT'] },
  { identity: 'id-guest', roles: ['ROLE_CALL_GUEST'] },
  { identity: 'id-tv', roles: ['ROLE_CALL_DISPLAY'] },
  { identity: 'id-lin', roles: [] },
];
const PAIR = { order: ['id-ada', 'id-niko', 'id-lin'], minutes: 7, turnStartedAt: '2026-12-17T18:00:00Z', turnEndsAt: '2026-12-17T18:07:00Z', driver: 'id-niko', paused: false, remainingMs: null, mentorCanDrive: false, seq: 2 };

test('team members drive; a mentor only when the mentor can drive; never a teacher, a guest or a device', () => {
  assert.deepEqual(PairModel.drivers(PEOPLE), ['id-ada', 'id-niko', 'id-lin']);
  assert.deepEqual(PairModel.drivers(PEOPLE, { mentorCanDrive: true }), ['id-mentor', 'id-ada', 'id-niko', 'id-lin']);
});

test('up next wraps round the order and skips anyone who left; a rejoiner keeps their place', () => {
  assert.equal(PairModel.upNext(PAIR, ['id-ada', 'id-niko', 'id-lin']), 'id-lin');
  assert.equal(PairModel.upNext(PAIR, ['id-ada', 'id-niko']), 'id-ada', 'Lin left, so Ada is next');
  assert.equal(PairModel.upNext({ ...PAIR, driver: 'id-lin' }, ['id-ada', 'id-niko', 'id-lin']), 'id-ada');
  assert.equal(PairModel.upNext(PAIR, ['id-niko']), null, 'nobody else to drive');
  assert.equal(PairModel.upNext(null, ['id-ada']), null);
});

test('what is left: counting by the server’s clock, or what a pause kept', () => {
  const now = Date.parse('2026-12-17T18:02:48Z');
  assert.equal(PairModel.left(PAIR, now), 252000);
  assert.equal(PairModel.left(PAIR, now, 2000), 250000, 'a server two seconds ahead');
  assert.equal(PairModel.left({ ...PAIR, paused: true, remainingMs: 61000 }, now), 61000);
  assert.equal(PairModel.left(PAIR, Date.parse('2026-12-17T18:09:00Z')), 0);
  assert.equal(PairModel.clock(252000), '4:12');
  assert.equal(PairModel.clock(9001), '0:10');
});

test('a new turn is noticed once, by who drives now', () => {
  assert.equal(PairModel.newTurn(null, PAIR), true);
  assert.equal(PairModel.newTurn(PAIR, { ...PAIR }), false);
  assert.equal(PairModel.newTurn(PAIR, { ...PAIR, paused: true, seq: 3 }), false, 'a pause isn’t a new turn');
  assert.equal(PairModel.newTurn(PAIR, { ...PAIR, driver: 'id-lin', turnStartedAt: '2026-12-17T18:07:00Z', seq: 3 }), true);
});

test('the badge says Driver or Navigator while pair mode runs, and nothing for a guest or a device', () => {
  const words = { driver: 'Driver', navigator: 'Navigator' };
  const context = (pair) => ({ text: words, state: { section: (name) => (name === 'pair' ? pair : null) } });
  assert.deepEqual(PairRoleBadge.badgeFor(PEOPLE[3], context(PAIR)), { text: 'Driver', tone: 'good' });
  assert.deepEqual(PairRoleBadge.badgeFor(PEOPLE[2], context(PAIR)), { text: 'Navigator', tone: 'neutral' });
  assert.deepEqual(PairRoleBadge.badgeFor(PEOPLE[0], context(PAIR)), { text: 'Navigator', tone: 'neutral' });
  assert.equal(PairRoleBadge.badgeFor(PEOPLE[4], context(PAIR)), null);
  assert.equal(PairRoleBadge.badgeFor(PEOPLE[5], context(PAIR)), null);
  assert.equal(PairRoleBadge.badgeFor(PEOPLE[3], context(null)), null);
});
