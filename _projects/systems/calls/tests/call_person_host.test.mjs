// CallPersonHost: every system's actions and badges for a person in the call.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallPersonHost } from '../js/call-person-host.js';
import { CallRegistry } from '../js/call-registry.js';

const entry = (system, id, extra = {}) => ({ system, id, entry: { id, order: 50, module: `assets/js/projects/${system}/${id}.js`, class: 'Thing', audience: 'everyone', media: 'any', ...extra } });

test('actions and badges come from each allowed module, in order; a broken one is skipped', async () => {
  const runs = [];
  const modules = {
    '/assets/js/projects/room-tv/show.js': { Thing: class { static actionsFor(person) { return person.isSelf ? [] : [{ id: 'show', label: 'Show on the room TV', run: () => runs.push(person.identity) }]; } } },
    '/assets/js/projects/guests/guest.js': { Thing: class { static badgeFor(person) { return person.roles.includes('ROLE_CALL_GUEST') ? { text: 'Guest', tone: 'neutral' } : null; } } },
    '/assets/js/projects/broken/bad.js': { Thing: class { static actionsFor() { throw new Error('boom'); } } },
    '/assets/js/projects/odd/odd.js': { Thing: class { static actionsFor() { return [{ id: 'x' }, null, 'y']; } } },
  };
  const registry = CallRegistry.from({
    person_actions: [entry('room-tv', 'show', { audience: 'moderators' }), entry('broken', 'bad'), entry('odd', 'odd')],
    person_badges: [entry('guests', 'guest')],
  });
  const host = new CallPersonHost({ registry, context: { baseurl: '' }, importModule: async (url) => modules[url], warn: () => {} });
  await host.load({ canModerate: true, roles: ['ROLE_TEACHER'], media: 'mesh', settings: { value: () => null } });
  const ada = { identity: 'ada-1', isSelf: false, roles: ['ROLE_CALL_GUEST'] };
  const actions = host.actionsFor(ada);
  assert.deepEqual(actions.map((action) => action.label), ['Show on the room TV']);
  actions[0].run();
  assert.deepEqual(runs, ['ada-1']);
  assert.deepEqual(host.badgesFor(ada), [{ text: 'Guest', tone: 'neutral' }]);
  assert.deepEqual(host.actionsFor({ identity: 'me', isSelf: true, roles: [] }), []);

  const student = new CallPersonHost({ registry, context: { baseurl: '' }, importModule: async (url) => modules[url], warn: () => {} });
  await student.load({ canModerate: false, roles: ['ROLE_STUDENT'], media: 'mesh', settings: { value: () => null } });
  assert.deepEqual(student.actionsFor(ada), []);
});

test('an action or a badge reads its own registry entry\'s words, the way a panel does', async () => {
  const seen = [];
  const modules = {
    '/assets/js/projects/room-tv/show.js': { Thing: class { static actionsFor(person, context) { seen.push(context); return [{ id: 'show', label: context.text.label, run: () => {} }]; } } },
    '/assets/js/projects/room-tv/device.js': { Thing: class { static badgeFor(person, context) { seen.push(context); return { text: context.text.badge, tone: 'live' }; } } },
  };
  const registry = CallRegistry.from({
    person_actions: [entry('room-tv', 'show', { text: { label: 'Show on the room TV' } })],
    person_badges: [entry('room-tv', 'device', { text: { badge: 'Room device' } })],
  });
  const host = new CallPersonHost({ registry, context: { baseurl: '', room: { id: 7 } }, importModule: async (url) => modules[url], warn: () => {} });
  await host.load({ canModerate: true, roles: ['ROLE_TEACHER'], media: 'galene', settings: { value: () => null } });
  const ada = { identity: 'ada-1', isSelf: false, roles: [] };
  assert.deepEqual(host.actionsFor(ada).map((action) => action.label), ['Show on the room TV']);
  assert.deepEqual(host.badgesFor(ada), [{ text: 'Room device', tone: 'live' }]);
  assert.equal(seen[0].room.id, 7, 'the page\'s context is still there');
  assert.equal(seen[0].entry.id, 'show');
  assert.equal(seen[1].entry.id, 'device');
});
