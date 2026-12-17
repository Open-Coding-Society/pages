// The "Room device" badge: only for the room's own camera and mic (a room-device service identity).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { RoomDeviceBadge } from '../js/person-badge-room-device.js';

const context = (people = {}) => ({ text: { badge: 'Room device' }, state: { section: (name) => (name === 'people' ? people : null) } });

test('the room device gets its badge, from the person or the room\'s list', () => {
  assert.deepEqual(RoomDeviceBadge.badgeFor({ identity: 'room-1', service: 'room-device' }, context()), { text: 'Room device', tone: 'neutral' });
  assert.deepEqual(RoomDeviceBadge.badgeFor({ identity: 'room-1' }, context({ 'room-1': { service: 'room-device' } })), { text: 'Room device', tone: 'neutral' });
});

test('people and other services get no badge', () => {
  assert.equal(RoomDeviceBadge.badgeFor({ identity: 'ada' }, context({ ada: { name: 'Ada' } })), null);
  assert.equal(RoomDeviceBadge.badgeFor({ identity: 'bot', service: 'captions' }, context()), null);
  assert.equal(RoomDeviceBadge.badgeFor({ identity: 'room-1', service: 'room-device' }, { text: {} }), null);
});
