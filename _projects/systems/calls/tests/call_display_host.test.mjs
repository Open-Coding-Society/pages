// CallDisplayHost: the room TV's modules in layers. Exactly one layer shows at a time (alert over
// takeover over stage over scheduled over signage), overlay always; every feed reaches every module;
// pollAgainAt asks the source for one more poll.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallDisplayHost } from '../js/call-display-host.js';
import { CallRegistry } from '../js/call-registry.js';

const module = (system, id, layer, extra = {}) => ({ system, id, entry: { id, layer, order: 50, module: `assets/js/projects/${system}/${id}.js`, class: 'Layer', media: 'any', ...extra } });

function fakeSource() {
  const listeners = new Set();
  return {
    polls: [],
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    refusal: () => null,
    pollAt(iso) { this.polls.push(iso); },
    push(feed) { listeners.forEach((fn) => fn(feed)); },
    listeners,
  };
}

const motion = {
  Motion: { transition: (update) => { update(); return Promise.resolve(); }, reduced: false },
  SyncedBeat: { offset: (serverTime, receivedAt) => Date.parse(serverTime) - receivedAt, at: (startsAt, offset, fn) => { fn('on-time'); return () => {}; } },
};

const wanting = (log, name, wants) => class {
  static mount(layer, context) {
    log.push(['mount', name, layer.dataset.layer]);
    return {
      wants: (feed) => wants(feed),
      update: (feed) => { log.push(['update', name, feed.n]); context.beat?.('2026-12-16T18:00:06Z', () => log.push(['beat', name])); },
      destroy: () => log.push(['destroy', name]),
    };
  }
};

async function mounted(entries, modules) {
  const { document } = installFakeDom();
  const root = document.createElement('main');
  const source = fakeSource();
  const registry = CallRegistry.from({ display_modules: entries });
  const host = await CallDisplayHost.mount({
    registry, root, source, motion, context: { baseurl: '', media: 'galene', settings: { value: () => null } }, importModule: async (url) => modules[url], warn: () => {},
  });
  return { root, source, host };
}

const shown = (root) => root.querySelectorAll('.ocs__screen-layer').filter((layer) => !layer.hidden && layer.dataset.state !== 'closed').map((layer) => layer.dataset.layer);

test('the highest layer that wants to show is the one shown, and overlay always is', async () => {
  const log = [];
  const modules = {
    '/assets/js/projects/broadcast/on-air.js': { Layer: wanting(log, 'on-air', (feed) => feed.live === true) },
    '/assets/js/projects/stage/lineup.js': { Layer: wanting(log, 'lineup', (feed) => feed.stage === true) },
    '/assets/js/projects/room-tv/signage.js': { Layer: wanting(log, 'signage', () => true) },
    '/assets/js/projects/room-tv/clock.js': { Layer: wanting(log, 'clock', () => false) },
  };
  const { root, source } = await mounted([
    module('broadcast', 'on-air', 'takeover'), module('stage', 'lineup', 'stage'), module('room-tv', 'signage', 'signage'), module('room-tv', 'clock', 'overlay'),
  ], modules);
  source.push({ n: 1, serverTime: '2026-12-16T18:00:00Z' });
  assert.deepEqual(shown(root), ['signage', 'overlay']);
  source.push({ n: 2, stage: true, serverTime: '2026-12-16T18:00:00Z' });
  assert.deepEqual(shown(root), ['stage', 'overlay']);
  source.push({ n: 3, stage: true, live: true, serverTime: '2026-12-16T18:00:00Z' });
  assert.equal(root.querySelector('[data-layer="takeover"]').dataset.state, 'opening');
  assert.deepEqual(shown(root), ['stage', 'takeover', 'overlay'], 'the takeover wipes down over the stage');
  await settle();
  assert.equal(root.querySelector('[data-layer="takeover"]').dataset.state, 'open');
  assert.deepEqual(shown(root), ['takeover', 'overlay'], 'once it covers the screen, the stage goes');
  source.push({ n: 4, stage: true, serverTime: '2026-12-16T18:00:00Z' });
  assert.equal(root.querySelector('[data-layer="takeover"]').dataset.state, 'closing');
  assert.deepEqual(shown(root), ['stage', 'takeover', 'overlay'], 'the stage is back underneath, so the wipe up shows it');
  await settle();
  assert.deepEqual(shown(root), ['stage', 'overlay']);
  // In registry order: by order, then system, then id.
  assert.deepEqual(log.filter((entry) => entry[0] === 'update' && entry[2] === 1).map((entry) => entry[1]), ['on-air', 'clock', 'signage', 'lineup']);
  assert.ok(log.some((entry) => entry[0] === 'beat'), 'modules get a synced beat');
});

test('layers are built lowest first, so each one paints over the ones below it, as the grammar stacks them', async () => {
  const layer = (name) => ({ Layer: wanting([], name, () => false) });
  const { root } = await mounted([
    module('alerts', 'siren', 'alert'), module('broadcast', 'on-air', 'takeover'), module('stage', 'lineup', 'stage'),
    module('room-tv', 'agenda', 'scheduled'), module('room-tv', 'signage', 'signage'), module('room-tv', 'clock', 'overlay'),
  ], {
    '/assets/js/projects/alerts/siren.js': layer('siren'),
    '/assets/js/projects/broadcast/on-air.js': layer('on-air'),
    '/assets/js/projects/stage/lineup.js': layer('lineup'),
    '/assets/js/projects/room-tv/agenda.js': layer('agenda'),
    '/assets/js/projects/room-tv/signage.js': layer('signage'),
    '/assets/js/projects/room-tv/clock.js': layer('clock'),
  });
  assert.deepEqual(root.querySelectorAll('.ocs__screen-layer').map((section) => section.dataset.layer), ['signage', 'scheduled', 'stage', 'takeover', 'alert', 'overlay']);
});

test('pollAgainAt asks the source for one more poll, and destroy lets go of everything', async () => {
  const log = [];
  const { root, source, host } = await mounted([module('room-tv', 'signage', 'signage')], { '/assets/js/projects/room-tv/signage.js': { Layer: wanting(log, 'signage', () => true) } });
  source.push({ n: 1, pollAgainAt: '2026-12-16T18:00:05Z' });
  source.push({ n: 2, pollAgainAt: null });
  assert.deepEqual(source.polls, ['2026-12-16T18:00:05Z']);
  host.destroy();
  assert.equal(source.listeners.size, 0);
  assert.equal(root.querySelectorAll('.ocs__screen-layer').length, 0);
  assert.deepEqual(log.at(-1), ['destroy', 'signage']);
});

test('a module that throws is left out and the others keep running', async () => {
  const log = [];
  const { root, source } = await mounted([module('broken', 'bad', 'stage'), module('room-tv', 'signage', 'signage')], {
    '/assets/js/projects/broken/bad.js': { Layer: class { static mount() { return { wants: () => { throw new Error('boom'); }, update: () => { throw new Error('boom'); } }; } } },
    '/assets/js/projects/room-tv/signage.js': { Layer: wanting(log, 'signage', () => true) },
  });
  source.push({ n: 1 });
  assert.deepEqual(shown(root), ['signage']);
});

test('no system registers a module on the alert layer, which is kept for emergencies', () => {
  const systems = new URL('../../', import.meta.url);
  readdirSync(systems).forEach((system) => {
    const folder = new URL(`${system}/data/display_modules/`, systems);
    if (!existsSync(folder)) return;
    readdirSync(folder).filter((name) => name.endsWith('.yml')).forEach((name) => {
      assert.doesNotMatch(readFileSync(new URL(name, folder), 'utf8'), /^layer:\s*alert\s*$/m, `${system}/${name}`);
    });
  });
});

test('a beat asks the layers again, so a takeover opens on its beat without waiting for the next feed', async () => {
  const beats = [];
  const onBeat = { ...motion, SyncedBeat: { offset: motion.SyncedBeat.offset, at: (startsAt, offset, fn) => { beats.push(fn); return () => {}; } } };
  let started = false;
  const Takeover = class {
    static mount(layer, context) {
      return {
        wants: () => started,
        update: (feed) => { if (feed.startsAt) context.beat(feed.startsAt, () => { started = true; }); },
      };
    }
  };
  const Board = class { static mount() { return { wants: () => true }; } };
  const modules = { '/assets/js/projects/broadcast/on-air.js': { Layer: Takeover }, '/assets/js/projects/room-tv/signage.js': { Layer: Board } };
  const { document } = installFakeDom();
  const root = document.createElement('main');
  const source = fakeSource();
  const registry = CallRegistry.from({ display_modules: [module('broadcast', 'on-air', 'takeover'), module('room-tv', 'signage', 'signage')] });
  await CallDisplayHost.mount({
    registry, root, source, motion: onBeat, context: { baseurl: '', media: 'galene', settings: { value: () => null } }, importModule: async (url) => modules[url], warn: () => {},
  });
  source.push({ n: 1, startsAt: '2026-12-16T18:00:06Z', serverTime: '2026-12-16T18:00:00Z' });
  assert.deepEqual(shown(root), ['signage'], 'before the beat the board shows');
  assert.equal(beats.length, 1);
  beats.forEach((fn) => fn('on-time'));
  assert.equal(root.querySelector('[data-layer="takeover"]').dataset.state, 'opening', 'the takeover wipes in on the beat, with no new feed');
  assert.deepEqual(source.polls, [], 'the beat asks for no extra poll');
});
