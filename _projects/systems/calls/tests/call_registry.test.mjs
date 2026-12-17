// CallRegistry: the entries every system registers for the call page, Calls home and the room TV,
// as _includes/registry.html hands them over ({system, id, entry} per file), and who each is for.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallRegistry } from '../js/call-registry.js';

const panel = (system, id, extra = {}) => ({
  system,
  id,
  entry: { id, slot: 'aside', order: 50, module: `assets/js/projects/${system}/${id}.js`, class: 'Panel', audience: 'everyone', media: 'any', ...extra },
});

const settings = (on = {}) => ({ value: (key) => on[key] ?? null, has: (key) => Object.hasOwn(on, key), media: 'mesh' });
const who = (overrides = {}) => ({ canModerate: false, roles: ['ROLE_STUDENT'], media: 'mesh', settings: settings(), purpose: 'meeting', contextType: 'GROUP', ...overrides });

test('entries come flat, with their system, in order', () => {
  const registry = CallRegistry.from({
    call_panels: [panel('stage', 'b', { order: 20 }), panel('calls', 'a', { order: 20 }), panel('notes', 'c', { order: 10 })],
  });
  assert.deepEqual(registry.entries('call_panels').map((entry) => `${entry.system}/${entry.id}`), ['notes/c', 'calls/a', 'stage/b']);
  assert.equal(registry.entries('call_panels')[0].class, 'Panel');
  assert.deepEqual(registry.entries('person_badges'), []);
  assert.throws(() => registry.entries('everything'), /no registry called everything/);
});

test('an entry whose module is outside its own system, or not a .js file, is left out', () => {
  const warnings = [];
  const registry = CallRegistry.from({
    call_panels: [
      panel('calls', 'ok'),
      { system: 'calls', id: 'sneaky', entry: { ...panel('calls', 'sneaky').entry, module: 'assets/js/projects/messages/x.js' } },
      { system: 'calls', id: 'remote', entry: { ...panel('calls', 'remote').entry, module: 'https://evil.example/x.js' } },
      { system: 'calls', id: 'up', entry: { ...panel('calls', 'up').entry, module: 'assets/js/projects/calls/../../x.js' } },
      { system: 'calls', id: 'css', entry: { ...panel('calls', 'css').entry, module: 'assets/js/projects/calls/x.css' } },
      null,
      { system: 'calls', id: 'bad' },
    ],
  }, { warn: (message) => warnings.push(message) });
  assert.deepEqual(registry.entries('call_panels').map((entry) => entry.id), ['ok']);
  assert.equal(warnings.length, 6);
});

test('audience: moderators, members, mentors and students (minors, never mentors)', () => {
  const allows = (audience, overrides) => CallRegistry.allows({ audience, media: 'any' }, who(overrides));
  assert.equal(allows('everyone', {}), true);
  assert.equal(allows('moderators', {}), false);
  assert.equal(allows('moderators', { canModerate: true, roles: ['ROLE_TEACHER'] }), true);
  assert.equal(allows('members', {}), true);
  assert.equal(allows('members', { roles: ['ROLE_CALL_GUEST'] }), false);
  assert.equal(allows('mentors', { roles: ['ROLE_STUDENT', 'ROLE_MENTOR'] }), true);
  assert.equal(allows('mentors', {}), false);
  assert.equal(allows('students', {}), true);
  assert.equal(allows('students', { roles: ['ROLE_STUDENT', 'ROLE_MENTOR'] }), false);
  assert.equal(allows('students', { roles: ['ROLE_STUDENT', 'ROLE_TEACHER'] }), false);
  assert.equal(allows('students', { roles: ['ROLE_STUDENT', 'ROLE_CALL_GUEST'] }), false);
  assert.equal(allows('nobody-knows', {}), false);
});

test('media, setting, purposes and contexts each narrow who gets an entry', () => {
  assert.equal(CallRegistry.allows({ audience: 'everyone', media: 'galene' }, who()), false);
  assert.equal(CallRegistry.allows({ audience: 'everyone', media: 'galene' }, who({ media: 'galene' })), true);
  assert.equal(CallRegistry.allows({ audience: 'everyone', media: 'any', setting: 'display.pairing-enabled' }, who()), false);
  assert.equal(CallRegistry.allows({ audience: 'everyone', media: 'any', setting: 'display.pairing-enabled' }, who({ settings: settings({ 'display.pairing-enabled': true }) })), true);
  assert.equal(CallRegistry.allows({ audience: 'everyone', media: 'any', setting: 'display.max-shown' }, who({ settings: settings({ 'display.max-shown': 0 }) })), false);
  assert.equal(CallRegistry.allows({ audience: 'everyone', media: 'any', purposes: ['standup'] }, who()), false);
  assert.equal(CallRegistry.allows({ audience: 'everyone', media: 'any', purposes: ['standup'] }, who({ purpose: 'standup' })), true);
  assert.equal(CallRegistry.allows({ audience: 'everyone', media: 'any', contexts: ['COURSE'] }, who()), false);
  assert.equal(CallRegistry.allows({ audience: 'everyone', media: 'any', contexts: ['COURSE', 'GROUP'] }, who()), true);
});

test('for(kind, who) keeps only what this person may see', () => {
  const registry = CallRegistry.from({
    call_panels: [panel('calls', 'all'), panel('calls', 'staff', { audience: 'moderators' }), panel('room-tv', 'tv', { media: 'galene' })],
  });
  assert.deepEqual(registry.for('call_panels', who()).map((entry) => entry.id), ['all']);
  assert.deepEqual(registry.for('call_panels', who({ canModerate: true, media: 'galene' })).map((entry) => entry.id), ['all', 'staff', 'tv']);
  assert.deepEqual(registry.galeneOnly('call_panels', who()).map((entry) => entry.id), ['tv']);
});

test('a reason is found by its code, and has one line, one action and a tone', () => {
  const registry = CallRegistry.from({
    reasons: [
      { system: 'calls', id: 'ROOM_FULL', entry: { code: 'ROOM_FULL', text: 'This call is full.', tone: 'warn', retry_in_lobby: true } },
      { system: 'calls', id: 'REMOVED', entry: { code: 'REMOVED', text: 'A teacher removed you from this call', tone: 'bad', action: { id: 'back-to-chat', label: 'Back to the chat' } } },
      { system: 'calls', id: 'toString', entry: { code: 'toString', text: 'x' } },
    ],
  });
  assert.equal(registry.reason('ROOM_FULL').retry_in_lobby, true);
  assert.equal(registry.reason('REMOVED').action.label, 'Back to the chat');
  assert.equal(registry.reason('NOPE'), null);
  assert.equal(registry.reason('constructor'), null);
  assert.equal(registry.retryInLobby('ROOM_FULL'), true);
  assert.equal(registry.retryInLobby('REMOVED'), false);
});

test('the registry from the page is read once, and an empty page has none of anything', () => {
  const registry = CallRegistry.from(undefined);
  for (const kind of CallRegistry.KINDS) assert.deepEqual(registry.entries(kind), []);
});
