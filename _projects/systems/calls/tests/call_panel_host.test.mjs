// CallPanelHost: every system's call panels, mounted in their slots for the people they are for; a
// panel that fails says so in one line and never breaks the call; leaving removes everything.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallPanelHost } from '../js/call-panel-host.js';
import { CallRegistry } from '../js/call-registry.js';
import { CallState } from '../js/call-state.js';
import { readStrings } from './helpers.mjs';

const panel = (system, id, extra = {}) => ({ system, id, entry: { id, slot: 'aside', order: 50, module: `assets/js/projects/${system}/${id}.js`, class: 'Panel', audience: 'everyone', media: 'any', ...extra } });

function setUp({ entries, canModerate = false, roles = ['ROLE_STUDENT'], media = 'mesh', features = {}, modules = {} } = {}) {
  const { document } = installFakeDom();
  const slots = Object.fromEntries(['header', 'lobby', 'stage', 'aside', 'toolbar', 'overlay'].map((name) => [name, document.createElement('div')]));
  const state = new CallState({ warn: () => {} });
  const relayListeners = new Set();
  const relay = { on: (channel, fn) => { relayListeners.add(fn); return () => relayListeners.delete(fn); }, send: async () => {}, fast: async () => {} };
  const paneListeners = new Set();
  const stage = { paneFor: () => null, onPane: (fn) => { paneListeners.add(fn); return () => paneListeners.delete(fn); } };
  const imported = [];
  const importModule = async (url) => {
    imported.push(url);
    if (!Object.hasOwn(modules, url)) throw new Error(`no module at ${url}`);
    return modules[url];
  };
  const context = {
    baseurl: '/pages',
    room: { id: 7, canModerate, media, purpose: 'meeting', contextType: 'GROUP' },
    self: { identity: 'me-id', roles },
    settings: { value: (key) => features[key] ?? null, has: (key) => Object.hasOwn(features, key), media },
    state, relay, stage, strings: readStrings(),
  };
  const registry = CallRegistry.from({ call_panels: entries });
  return { document, slots, state, relayListeners, paneListeners, imported, importModule, context, registry };
}

const recorder = (log, name) => class {
  static mount(slot, context) {
    log.push(['mount', name, slot.dataset.callPanel, context.text?.title ?? null]);
    const element = slot.ownerDocument.createElement('p');
    element.textContent = name;
    slot.append(element);
    context.state.subscribe('hands', () => {});
    context.relay.on('react', () => {});
    context.stage.onPane(() => {});
    return { update: (state) => log.push(['update', name, state?.seq ?? null]), destroy: () => log.push(['destroy', name]) };
  }
};

test('a panel is imported from its system\'s folder under the baseurl and mounted in its slot', async () => {
  const log = [];
  const env = setUp({
    entries: [panel('notes', 'notes', { slot: 'aside', text: { title: 'Notes' } }), panel('stage', 'lineup', { slot: 'stage', order: 10 })],
    modules: {
      '/pages/assets/js/projects/notes/notes.js': { Panel: recorder(log, 'notes') },
      '/pages/assets/js/projects/stage/lineup.js': { Panel: recorder(log, 'lineup') },
    },
  });
  const host = await CallPanelHost.mount({ registry: env.registry, slots: env.slots, context: env.context, importModule: env.importModule });
  assert.deepEqual(log, [['mount', 'lineup', 'stage/lineup', null], ['mount', 'notes', 'notes/notes', 'Notes']]);
  assert.equal(env.slots.aside.querySelector('[data-call-panel="notes/notes"]').querySelector('p').textContent, 'notes');
  env.state.apply({ v: 1, seq: 3, people: {} });
  host.update(env.state.get());
  assert.deepEqual(log.slice(2), [['update', 'lineup', 3], ['update', 'notes', 3]]);
  host.destroy();
  assert.deepEqual(log.slice(4), [['destroy', 'lineup'], ['destroy', 'notes']]);
});

test('leaving removes every listener a panel added through its context, and its element', async () => {
  const log = [];
  const env = setUp({ entries: [panel('notes', 'notes')], modules: { '/pages/assets/js/projects/notes/notes.js': { Panel: recorder(log, 'notes') } } });
  const host = await CallPanelHost.mount({ registry: env.registry, slots: env.slots, context: env.context, importModule: env.importModule });
  assert.equal(env.relayListeners.size, 1);
  assert.equal(env.paneListeners.size, 1);
  assert.equal(env.state.listeners.get('hands').size, 1);
  host.destroy();
  assert.equal(env.relayListeners.size, 0);
  assert.equal(env.paneListeners.size, 0);
  assert.equal(env.state.listeners.get('hands').size, 0);
  assert.equal(env.slots.aside.querySelector('[data-call-panel]'), null);
});

test('a panel that fails to load or mount shows one line, and the others still mount', async () => {
  const log = [];
  const env = setUp({
    entries: [panel('broken', 'missing', { order: 1 }), panel('broken', 'throws', { order: 2 }), panel('broken', 'noclass', { order: 3 }), panel('notes', 'notes', { order: 4 })],
    modules: {
      '/pages/assets/js/projects/broken/throws.js': { Panel: class { static mount() { throw new Error('boom'); } } },
      '/pages/assets/js/projects/broken/noclass.js': {},
      '/pages/assets/js/projects/notes/notes.js': { Panel: recorder(log, 'notes') },
    },
  });
  const host = await CallPanelHost.mount({ registry: env.registry, slots: env.slots, context: env.context, importModule: env.importModule, warn: () => {} });
  const failed = env.slots.aside.querySelectorAll('.ocs__callout');
  assert.equal(failed.length, 3);
  failed.forEach((line) => assert.equal(line.textContent, env.context.strings.text.panel_failed));
  assert.deepEqual(log.map((entry) => entry[1]), ['notes']);
  host.update({ seq: 1 });
  host.destroy();
});

test('who sees a panel: moderators, minors, settings, and Galène-only panels under mesh', async () => {
  const modules = Object.fromEntries(['all', 'staff', 'kids', 'flagged', 'tv'].map((id) => [`/pages/assets/js/projects/calls/${id}.js`, { Panel: class { static mount() { return {}; } } }]));
  const entries = [
    panel('calls', 'all'),
    panel('calls', 'staff', { audience: 'moderators' }),
    panel('calls', 'kids', { audience: 'students' }),
    panel('calls', 'flagged', { setting: 'notes.enabled' }),
    panel('calls', 'tv', { media: 'galene', mesh_note: 'Room TV' }),
  ];
  const student = setUp({ entries, modules });
  await CallPanelHost.mount({ registry: student.registry, slots: student.slots, context: student.context, importModule: student.importModule });
  assert.deepEqual(student.imported.map((url) => url.split('/').at(-1)), ['all.js', 'kids.js']);
  const note = student.slots.aside.querySelector('[data-call="not-in-call"]');
  assert.equal(note.textContent, student.context.strings.text.not_in_call.replace('{tools}', 'Room TV'));

  const teacher = setUp({ entries, modules, canModerate: true, roles: ['ROLE_TEACHER'], media: 'galene', features: { 'notes.enabled': true } });
  await CallPanelHost.mount({ registry: teacher.registry, slots: teacher.slots, context: teacher.context, importModule: teacher.importModule });
  assert.deepEqual(teacher.imported.map((url) => url.split('/').at(-1)), ['all.js', 'flagged.js', 'staff.js', 'tv.js']);
  assert.equal(teacher.slots.aside.querySelector('[data-call="not-in-call"]'), null);
});

test('a panel for a slot the page doesn\'t have is left out', async () => {
  const env = setUp({ entries: [panel('calls', 'odd', { slot: 'ceiling' })] });
  const host = await CallPanelHost.mount({ registry: env.registry, slots: env.slots, context: env.context, importModule: env.importModule, warn: () => {} });
  assert.deepEqual(env.imported, []);
  host.destroy();
});

test('a host given some slots mounts only their panels, and warns only of a slot the page never has', async () => {
  const log = [];
  const warnings = [];
  const env = setUp({
    entries: [panel('room-tv', 'brief', { slot: 'lobby' }), panel('notes', 'notes', { slot: 'aside' }), panel('calls', 'odd', { slot: 'ceiling' })],
    modules: { '/pages/assets/js/projects/room-tv/brief.js': { Panel: recorder(log, 'brief') } },
  });
  const host = await CallPanelHost.mount({
    registry: env.registry, slots: { lobby: env.slots.lobby }, context: env.context, importModule: env.importModule, warn: (message) => warnings.push(message),
  });
  assert.deepEqual(env.imported, ['/pages/assets/js/projects/room-tv/brief.js']);
  assert.deepEqual(log.map(([step, name]) => [step, name]), [['mount', 'brief']]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /ceiling/);
  assert.equal(env.slots.aside.querySelector('[data-call="not-in-call"]'), null, 'the lobby host says nothing of the call\'s tools');
  host.destroy();
});
