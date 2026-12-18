// The room TV's team lights (data/display_modules/pulse.yml): in a course room, once a team set its
// light today, the scheduled layer shows every team of the course by name and shape. A TV is read by the
// whole room, so it never shows a reason or a person; a light that changes flips its own row once, and
// nothing else moves: no layer change, no alert, no sound.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallDisplayHost } from '../../calls/js/call-display-host.js';
import { CallRegistry } from '../../calls/js/call-registry.js';
import { DisplayPulse } from '../js/display-pulse.js';
import { fakeMotion, shown } from './team_room_fixtures.mjs';

// The module's file, read the way Jekyll reads it (two levels, plain values).
function moduleFile() {
  const entry = {};
  let nested = null;
  readFileSync(new URL('../data/display_modules/pulse.yml', import.meta.url), 'utf8').split('\n').forEach(line => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    const top = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (top) {
      nested = top[2] === '' ? top[1] : null;
      entry[top[1]] = nested ? {} : (/^-?\d+$/.test(top[2]) ? Number(top[2]) : top[2].replace(/^"(.*)"$/, '$1'));
      return;
    }
    const inner = /^\s+([a-z_]+):\s*(.*)$/.exec(line);
    if (inner && nested) entry[nested][inner[1]] = inner[2].replace(/^"(.*)"$/, '$1');
  });
  return entry;
}

const FILE = moduleFile();
const team = (name, color = null, acknowledged = false) => ({ team: name, color, acknowledged });
const TEAMS = [team('Jarvis3000', 'GREEN'), team('OCS Comm and Cap', 'YELLOW'), team('OCS Presence')];
const feed = (teams = TEAMS, overrides = {}) => ({
  kind: 'paired',
  serverTime: '2026-12-16T20:00:00Z',
  room: { id: 30, name: 'CSA', contextType: 'COURSE', live: false },
  sections: { tv: { course: 'CSA', groupId: null }, ...(teams ? { andon: { teams } } : {}) },
  ...overrides,
});

function fakeClock() {
  const clock = { minutes: [], stopped: false };
  clock.now = () => Date.parse('2026-12-16T20:04:00Z');
  clock.time = () => '12:04 PM';
  clock.onMinute = fn => {
    clock.minutes.push(fn);
    return () => { clock.stopped = true; };
  };
  return clock;
}

function mountPulse({ motion = fakeMotion(), clock = fakeClock() } = {}) {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  layer.className = 'ocs__screen-layer';
  layer.dataset.layer = 'scheduled';
  const sounds = [];
  motion.SoundCues = { play: name => sounds.push(name), enabled: true };
  const handle = DisplayPulse.mount(layer, { text: FILE.text, motion, clock, entry: FILE });
  return { layer, handle, motion, clock, sounds };
}

const board = layer => layer.querySelector('[data-pulse-board]');
const tiles = layer => board(layer).querySelectorAll('[data-team]');
const tile = (layer, name) => tiles(layer).find(node => node.dataset.team === name);
const signal = node => node.querySelector('.ocs__signal');

test('the module is a scheduled-layer TV module of its own system, never the alert layer', () => {
  assert.equal(FILE.id, 'pulse');
  assert.equal(FILE.layer, 'scheduled');
  assert.equal(FILE.module, 'assets/js/projects/capstone/display-pulse.js');
  assert.equal(FILE.class, 'DisplayPulse');
  assert.equal(FILE.media, 'any', 'team lights need no Galène');
  assert.ok(FILE.order > 10, 'after pairing, which owns the layer while the TV has no room');
});

test('it wants the screen only for a paired room whose feed has team lights', () => {
  const { handle } = mountPulse();
  assert.equal(handle.wants(feed()), true);
  assert.equal(handle.wants(feed(null)), false, 'no light set today: the signage board stays');
  assert.equal(handle.wants(feed([])), false);
  assert.equal(handle.wants({ ...feed(), kind: 'unpaired' }), false);
  assert.equal(handle.wants(null), false);
});

test('the board is the course and the clock over one tile per team: its name, its shape and its word', () => {
  const { layer, handle } = mountPulse();
  handle.update(feed());
  const root = board(layer);
  assert.equal(root.hidden, false);
  assert.ok(root.classList.contains('ocs__screen-layer') && root.classList.contains('ocs__screen'), 'a whole screen over what the layer already holds');
  const title = root.querySelector('h2.ocs__section-title');
  assert.equal(shown(title), 'Team lights · CSA');
  assert.equal(root.getAttribute('aria-labelledby'), title.id);
  assert.equal(shown(root.querySelector('time.ocs__clock')), '12:04 PM');
  // Three across at the screen's row size: a name over its signal reads from the back row. The
  // requested ocs__grid--signals packs a larger course in at meta size once the grammar has it.
  const grid = root.querySelector('.ocs__grid');
  assert.equal(grid.className, 'ocs__grid ocs__grid--card cols-3 ocs__grid--signals');
  assert.equal(grid.getAttribute('role'), 'list');
  assert.equal(grid.getAttribute('aria-label'), 'Team lights');
  assert.deepEqual(tiles(layer).map(node => [node.getAttribute('role'), shown(node.querySelector('b')), signal(node).className, shown(signal(node))]), [
    ['listitem', 'Jarvis3000', 'ocs__signal ocs__signal--go', 'On track'],
    ['listitem', 'OCS Comm and Cap', 'ocs__signal ocs__signal--soon', 'Stuck, can wait'],
    ['listitem', 'OCS Presence', 'ocs__signal ocs__signal--off', 'No light set'],
  ]);
  // The signal is a word with its mark (the grammar's own words); the name sits above it.
  assert.equal(signal(tile(layer, 'Jarvis3000')).textContent.includes('Jarvis3000'), false);
});

test('a TV never shows a reason or a person, whatever the feed carries', () => {
  const { layer, handle } = mountPulse();
  handle.update(feed([{ team: 'OCS Comm and Cap', color: 'RED', acknowledged: false, reason: '<img src=x onerror=alert(1)>login broken', setBy: 'Ana Student', acknowledgedBy: 'Mr. Mortensen' }]));
  const text = shown(layer);
  assert.equal(text.includes('login broken'), false);
  assert.equal(text.includes('Ana Student'), false);
  assert.equal(text.includes('Mortensen'), false);
  assert.equal(layer.querySelector('img'), null);
});

test('a team that turns red flips its own row once: its shape and word; nothing else changes and nothing sounds', () => {
  const { layer, handle, motion, sounds } = mountPulse();
  handle.update(feed());
  assert.deepEqual(motion.calls.flap, [], 'the first draw is still');
  const before = tiles(layer);
  const others = before.filter(node => node.dataset.team !== 'OCS Comm and Cap').map(node => [node, node.className, node.innerHTML]);
  const red = [team('Jarvis3000', 'GREEN'), team('OCS Comm and Cap', 'RED'), team('OCS Presence')];
  assert.equal(handle.wants(feed(red)), true, 'the layer it is in stays the one that shows');
  handle.update(feed(red));
  assert.deepEqual(motion.calls.flap, ['Blocked']);
  assert.equal(signal(tile(layer, 'OCS Comm and Cap')).className, 'ocs__signal ocs__signal--stop');
  assert.deepEqual(tiles(layer), before, 'the same rows in the same places');
  others.forEach(([node, className, html]) => {
    assert.equal(node.className, className);
    assert.equal(node.innerHTML, html);
  });
  handle.update(feed(red));
  assert.deepEqual(motion.calls.flap, ['Blocked'], 'an unchanged feed flips nothing');
  assert.deepEqual(sounds, []);
});

test("a teacher's On my way doesn't move the board", () => {
  const { layer, handle, motion } = mountPulse();
  handle.update(feed([team('OCS Comm and Cap', 'RED')]));
  const html = board(layer).innerHTML;
  handle.update(feed([team('OCS Comm and Cap', 'RED', true)]));
  assert.equal(board(layer).innerHTML, html);
  assert.deepEqual(motion.calls.flap, []);
});

test('the board hides when the lights go (a new school day) and the clock keeps the minute', () => {
  const { layer, handle, clock } = mountPulse();
  handle.update(feed());
  handle.update(feed(null));
  assert.equal(board(layer).hidden, true);
  assert.equal(clock.minutes.length, 1);
});

test('destroy stops the clock and takes the board out of the shared layer, leaving the rest', () => {
  const { layer, handle, clock } = mountPulse();
  const pairing = document.createElement('div');
  layer.insertBefore(pairing, layer.firstChild);
  handle.update(feed());
  handle.destroy();
  assert.equal(clock.stopped, true);
  assert.equal(board(layer), null);
  assert.deepEqual(layer.children, [pairing]);
});

test('on the room TV the lights take the scheduled layer over the signage, and a red light never changes the layer', async () => {
  const { document } = installFakeDom();
  const root = document.createElement('main');
  const listeners = new Set();
  const source = { subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }, refusal: () => null, pollAt() {} };
  const push = value => listeners.forEach(fn => fn(value));
  const motion = {
    ...fakeMotion(),
    Motion: { ...fakeMotion().Motion, transition: update => { update(); return Promise.resolve(); } },
    SyncedBeat: { offset: () => 0, at: (startsAt, offset, fn) => { fn('on-time'); return () => {}; } },
  };
  const signage = { Layer: class { static mount() { return { wants: value => value?.kind === 'paired', update() {}, destroy() {} }; } } };
  const registry = CallRegistry.from({
    display_modules: [
      { system: 'calls', id: 'signage', entry: { id: 'signage', layer: 'signage', order: 10, module: 'assets/js/projects/calls/display-signage.js', class: 'Layer', media: 'any' } },
      { system: 'capstone', id: 'pulse', entry: FILE },
    ],
  });
  await CallDisplayHost.mount({
    registry, root, source, motion,
    context: { baseurl: '', media: 'mesh', settings: { value: () => null }, clock: fakeClock() },
    importModule: async url => (url.endsWith('display-signage.js') ? signage : { DisplayPulse }),
    warn: (message, error) => { throw error ?? new Error(message); },
  });
  const showing = () => root.querySelectorAll('[data-layer]').filter(layer => !layer.hidden).map(layer => layer.dataset.layer);
  push(feed(null));
  assert.deepEqual(showing(), ['signage']);
  push(feed());
  assert.deepEqual(showing(), ['scheduled']);
  push(feed([team('Jarvis3000', 'GREEN'), team('OCS Comm and Cap', 'RED'), team('OCS Presence')]));
  assert.deepEqual(showing(), ['scheduled'], 'no layer change');
  assert.equal(root.querySelector('[data-layer="alert"]'), null);
});

// Ship moments on a classroom TV (docs/github-showcase.md, MOTION 5.10): Spring's feed names the course's
// teams whose merge showed within calls.github.ship-row-seconds ({rowSeconds, teams: [{team, number,
// title, at}]}). That team's row flaps to "SHIPPED · #42" and the board's now edge comes to it; when Spring
// drops the team, the row flaps back to its light. Only that row, no layer change, no title, no sound.
const SHIP_WORDS = { ...FILE.text, shipped: 'SHIPPED · #{number}' };
const XSS = '<img src=x onerror="alert(1)">Split the login form';
const shipped = (...rows) => ({ rowSeconds: 60, teams: rows.map(([name, number]) => ({ team: name, number, title: XSS, at: '2026-12-16T19:59:30Z' })) });
const withShip = (ship, teams = TEAMS) => {
  const value = feed(teams);
  if (ship) value.sections.ship = ship;
  return value;
};

function mountShipBoard({ reduced = false, words = SHIP_WORDS } = {}) {
  const motion = fakeMotion({ reduced });
  const transitions = [];
  motion.Motion.transition = (update, { types = [] } = {}) => {
    transitions.push(types);
    update();
    return Promise.resolve();
  };
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  layer.dataset.layer = 'scheduled';
  const sounds = [];
  motion.SoundCues = { play: name => sounds.push(name), enabled: true };
  const handle = DisplayPulse.mount(layer, { text: words, motion, clock: fakeClock(), entry: FILE });
  return { layer, handle, motion, sounds, transitions };
}

const edges = layer => board(layer).querySelectorAll('.ocs__board-edge');

test('a merge flips its team\'s row to SHIPPED with the number, and the now edge comes to it', () => {
  const { layer, handle, motion, sounds } = mountShipBoard();
  handle.update(withShip(null));
  const others = tiles(layer).filter(node => node.dataset.team !== 'OCS Comm and Cap').map(node => [node, node.className, node.innerHTML]);
  handle.update(withShip(shipped(['OCS Comm and Cap', 7])));
  const row = tile(layer, 'OCS Comm and Cap');
  assert.deepEqual(motion.calls.flap, ['SHIPPED · #7']);
  assert.equal(shown(signal(row)), 'SHIPPED · #7');
  assert.equal(signal(row).className, 'ocs__signal ocs__signal--live');
  assert.ok(row.classList.contains('ocs__grid-cell--accent'));
  assert.ok(row.classList.contains('ocs__grid-cell--edge'));
  assert.equal(edges(layer).length, 1);
  assert.equal(row.querySelector('.ocs__board-edge').getAttribute('aria-hidden'), 'true');
  others.forEach(([node, className, html]) => {
    assert.equal(node.className, className, 'only that row');
    assert.equal(node.innerHTML, html);
  });
  assert.doesNotMatch(shown(board(layer)), /login form|img/, 'a TV shows the number, never the title');
  assert.equal(board(layer).querySelector('img'), null);
  assert.equal(handle.wants(withShip(shipped(['OCS Comm and Cap', 7]))), true, 'no layer change');
  assert.deepEqual(sounds, []);
  handle.update(withShip(shipped(['OCS Comm and Cap', 7])));
  assert.deepEqual(motion.calls.flap, ['SHIPPED · #7'], 'the same feed again flips nothing');
});

test('when Spring drops the team after rowSeconds, its row flaps back to its light and the edge goes', () => {
  const { layer, handle, motion } = mountShipBoard();
  handle.update(withShip(null));
  handle.update(withShip(shipped(['OCS Comm and Cap', 7])));
  handle.update(withShip(null));
  const row = tile(layer, 'OCS Comm and Cap');
  assert.deepEqual(motion.calls.flap, ['SHIPPED · #7', 'Stuck, can wait']);
  assert.equal(signal(row).className, 'ocs__signal ocs__signal--soon');
  assert.equal(row.classList.contains('ocs__grid-cell--accent'), false);
  assert.equal(row.classList.contains('ocs__grid-cell--edge'), false);
  assert.equal(edges(layer).length, 0);
});

test('a light set while the row says SHIPPED shows once the moment is over', () => {
  const { layer, handle, motion } = mountShipBoard();
  handle.update(withShip(null));
  handle.update(withShip(shipped(['OCS Comm and Cap', 7])));
  const red = [team('Jarvis3000', 'GREEN'), team('OCS Comm and Cap', 'RED'), team('OCS Presence')];
  handle.update(withShip(shipped(['OCS Comm and Cap', 7]), red));
  assert.deepEqual(motion.calls.flap, ['SHIPPED · #7'], 'the moment keeps its row');
  handle.update(withShip(null, red));
  assert.deepEqual(motion.calls.flap, ['SHIPPED · #7', 'Blocked']);
  assert.equal(signal(tile(layer, 'OCS Comm and Cap')).className, 'ocs__signal ocs__signal--stop');
});

test('a second team shipping takes the one now edge, which travels to its row', () => {
  const { layer, handle, transitions, motion } = mountShipBoard();
  handle.update(withShip(null));
  handle.update(withShip(shipped(['OCS Comm and Cap', 7])));
  assert.deepEqual(transitions, [], 'the edge grows where it first lands: nothing to travel from');
  handle.update(withShip(shipped(['Jarvis3000', 12], ['OCS Comm and Cap', 7])));
  assert.deepEqual(transitions, [['ocs-edge']]);
  assert.equal(edges(layer).length, 1);
  assert.ok(tile(layer, 'Jarvis3000').querySelector('.ocs__board-edge'), 'on the newest');
  assert.equal(motion.calls.moved.length, 1, 'moved, so its entrance does not run again');
  assert.equal(shown(signal(tile(layer, 'OCS Comm and Cap'))), 'SHIPPED · #7', 'both rows still say so');
  assert.ok(tile(layer, 'OCS Comm and Cap').classList.contains('ocs__grid-cell--accent'));
  assert.equal(tile(layer, 'OCS Comm and Cap').classList.contains('ocs__grid-cell--edge'), false);
});

test('reduced motion: the row changes without a flap', () => {
  const { layer, handle, motion } = mountShipBoard({ reduced: true });
  handle.update(withShip(null));
  handle.update(withShip(shipped(['OCS Comm and Cap', 7])));
  assert.deepEqual(motion.calls.flap, []);
  assert.equal(shown(signal(tile(layer, 'OCS Comm and Cap'))), 'SHIPPED · #7');
});

test('a board without the SHIPPED word, a team not on it, or no team lights leave everything as it was', () => {
  const plain = mountShipBoard({ words: FILE.text.shipped ? { ...FILE.text, shipped: '' } : FILE.text });
  plain.handle.update(withShip(null));
  plain.handle.update(withShip(shipped(['OCS Comm and Cap', 7])));
  assert.equal(shown(signal(tile(plain.layer, 'OCS Comm and Cap'))), 'Stuck, can wait');
  const { layer, handle, motion } = mountShipBoard();
  handle.update(withShip(shipped(['Qikr', 3])));
  assert.deepEqual(motion.calls.flap, []);
  assert.equal(edges(layer).length, 0);
  assert.equal(handle.wants(withShip(shipped(['OCS Comm and Cap', 7]), null)), false, 'no lights today: the board stays off');
});
