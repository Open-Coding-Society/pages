// The help line's page side: the model, the room TV module and the lesson button's team choice, on
// the Messages fake DOM. Run: node --test _projects/systems/help-desk/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { HelpLine } from '../js/help-line.js';
import { HelpLineWall } from '../js/help-line-wall.js';

const yaml = name => readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');
// The text block of a display module's YAML: two-space keys with plain or quoted values.
const textOf = source => Object.fromEntries(source.split('\n').slice(source.split('\n').indexOf('text:') + 1)
  .filter(line => /^ {2}[a-z_]+:/.test(line))
  .map(line => {
    const [, key, value] = line.match(/^ {2}([a-z_]+):\s*(.*)$/);
    return [key, value.replace(/^'(.*)'$/, '$1')];
  }));
const WALL = textOf(yaml('display_modules/help-line.yml'));
const EVIL = '<img src=x onerror=alert(1)>';

const paired = (helpLine, extra = {}) => ({ kind: 'paired', sections: { tv: { schoolTimezone: 'America/Los_Angeles' }, ...(helpLine ? { helpLine } : {}) }, ...extra });
const line = (teams) => ({ course: 'csa', waiting: teams.length, next: teams[0]?.team ?? null, teams });

test('the model finds a person’s capstone teams and reads roles the way Spring does', () => {
  const groups = [{ id: 12, name: 'OCS Comm and Cap' }, { id: 20, name: 'CSA' }, { id: 13, name: 'Jarvis3000' }];
  const teams = [{ group: 'Jarvis3000', url: '/capstone/jarvis/#team-room' }, { group: 'OCS Comm and Cap', url: '/capstone/communication-system/#team-room' }];
  assert.deepEqual(HelpLine.teamsFor(groups, teams).map(team => [team.groupId, team.name]), [[13, 'Jarvis3000'], [12, 'OCS Comm and Cap']]);
  assert.deepEqual(HelpLine.teamsFor(null, teams), []);
  assert.equal(HelpLine.isMentor({ roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_MENTOR' }] }), true);
  assert.equal(HelpLine.isMentor({ roles: ['ROLE_MENTOR', 'ROLE_TEACHER'] }), false, 'a teacher is staff, not a mentor');
  assert.equal(HelpLine.isStudent({ roles: ['ROLE_STUDENT'] }), true);
  assert.equal(HelpLine.isStudent({ roles: ['ROLE_STUDENT', 'ROLE_MENTOR'] }), false);
  assert.equal(HelpLine.summary({ waiting: 3, next: 'Jarvis3000' }, { waiting: '{count} waiting', next: '{team} next', empty: 'None' }), '3 waiting · Jarvis3000 next');
  assert.equal(HelpLine.summary({ waiting: 0 }, { waiting: '{count} waiting', next: '{team} next', empty: 'None' }), 'None');
});

test('the TV shows the line while teams wait: the count, the team next and each ticket, never a student', () => {
  installFakeDom();
  const layer = document.createElement('div');
  const wall = HelpLineWall.mount(layer, { text: WALL, now: () => Date.UTC(2026, 11, 16, 20, 0) });
  assert.equal(wall.wants({ kind: 'paired', sections: {} }), false, 'nothing to show while no team waits');
  const feed = paired(line([{ ticket: 13, team: 'Comet', waitedMinutes: 4 }, { ticket: 14, team: 'Nova', waitedMinutes: 1 }]));
  assert.equal(wall.wants(feed), true);
  wall.update(feed);
  assert.equal(layer.querySelector('h2').textContent, 'CSA help line');
  assert.deepEqual(layer.querySelectorAll('dd').map(dd => dd.textContent), ['2', 'Comet', '4 min']);
  const rows = layer.querySelectorAll('.ocs__board-row');
  assert.equal(rows.length, 2);
  assert.ok(rows[0].className.includes('ocs__board-row--now'), 'the team next has the now edge');
  assert.deepEqual(rows.map(row => row.textContent), ['#13Cometwaited 4 min', '#14Novawaited 1 min']);
  assert.equal(layer.querySelectorAll('[data-changed]').length, 0, 'nothing animates on the first frame');
});

test('a new count flaps, a new ticket rises once, and the empty line holds for a minute', () => {
  installFakeDom();
  let now = 1_000_000;
  const flaps = [];
  const layer = document.createElement('div');
  const wall = HelpLineWall.mount(layer, {
    text: WALL, now: () => now, motion: { Flap: { set: (el, text) => { flaps.push(text); el.textContent = text; } } },
  });
  const one = paired(line([{ ticket: 13, team: 'Comet', waitedMinutes: 4 }]));
  wall.wants(one);
  wall.update(one);
  assert.deepEqual(flaps, []);
  const two = paired(line([{ ticket: 13, team: 'Comet', waitedMinutes: 5 }, { ticket: 15, team: 'Orbit', waitedMinutes: 0 }]));
  wall.wants(two);
  wall.update(two);
  assert.deepEqual(flaps, ['2']);
  assert.deepEqual(layer.querySelectorAll('[data-changed]').map(row => row.textContent), ['#15Orbitwaited 0 min']);

  const none = paired(null);
  assert.equal(wall.wants(none), true, 'the TV says the line is empty before the board comes back');
  wall.update(none);
  assert.equal(layer.querySelector('p.ocs__screen-fill').textContent, 'No one’s waiting.');
  now += HelpLineWall.EMPTY_HOLD_MS + 1;
  assert.equal(wall.wants(paired(null)), false);
});

test('the wall shares the scheduled layer: it keeps to its own screen, hides it when not wanted and leaves the rest', () => {
  installFakeDom();
  const layer = document.createElement('div');
  const pairing = document.createElement('h2');
  pairing.textContent = 'Pair this screen';
  layer.append(pairing);
  const wall = HelpLineWall.mount(layer, { text: WALL, now: () => Date.UTC(2026, 11, 16, 20, 0) });
  const own = layer.querySelector('[data-help-line]');
  assert.ok(own, 'the wall draws in a screen of its own');
  assert.equal(own.hidden, true, 'hidden until a team waits');
  const waiting = paired({ course: 'csa', waiting: 1, next: 'Comet', teams: [{ ticket: 13, team: 'Comet', waitedMinutes: 4 }] });
  assert.equal(wall.wants(waiting), true);
  wall.update(waiting);
  assert.equal(own.hidden, false);
  assert.ok(own.classList.contains('ocs__screen') && own.classList.contains('ocs__screen-layer'), 'a whole screen over the layer');
  assert.equal(own.getAttribute('aria-labelledby'), own.querySelector('h2').id);
  assert.equal(pairing.parentNode, layer, 'another module’s nodes stay where they were');
  const unpaired = { kind: 'unpaired', code: { value: 'ABC123' } };
  assert.equal(wall.wants(unpaired), false);
  wall.update(unpaired);
  assert.equal(own.hidden, true, 'an unpaired TV shows pairing, not a stale line');
  wall.destroy();
  assert.equal(layer.querySelector('[data-help-line]'), null);
  assert.equal(pairing.parentNode, layer);
});

test('the board keeps its rows at their own height: the room left under it is a filler, not the board', () => {
  installFakeDom();
  const layer = document.createElement('div');
  const wall = HelpLineWall.mount(layer, { text: WALL, now: () => Date.UTC(2026, 11, 16, 20, 0) });
  wall.update(paired(line([{ ticket: 13, team: 'Comet', waitedMinutes: 4 }])));
  const board = layer.querySelector('ol');
  assert.ok(!board.className.split(' ').includes('ocs__screen-fill'), 'a filled grid stretches its rows');
  assert.ok(board.parentElement.className.split(' ').includes('ocs__screen-fill'));
});

test('the TV sets team names as text', () => {
  installFakeDom();
  const layer = document.createElement('div');
  const wall = HelpLineWall.mount(layer, { text: WALL });
  const feed = paired(line([{ ticket: 1, team: EVIL, waitedMinutes: 2 }]));
  wall.wants(feed);
  wall.update(feed);
  assert.equal(layer.querySelector('.ocs__board-what').textContent, EVIL);
  assert.equal(layer.querySelectorAll('img').length, 0);
});

test('a lesson’s Help button offers the team line only to a student on a team, and only with calls on', async () => {
  const { HelpDeskStart } = await import('../js/help-desk-start.js');
  const api = { groupsOf: async () => [{ id: 12, name: 'OCS Comm and Cap' }, { id: 20, name: 'CSA' }] };
  const fetchImpl = async () => ({ ok: true, json: async () => [{ group: 'OCS Comm and Cap', url: '/capstone/communication-system/#team-room' }] });
  const student = { uid: 'callstudent1', id: 1, roles: [{ name: 'ROLE_STUDENT' }] };
  assert.deepEqual((await HelpDeskStart.teamsOf(api, student, '/capstone/teams.json', fetchImpl)).map(team => team.groupId), [12]);
  assert.deepEqual(await HelpDeskStart.teamsOf(api, student, null, fetchImpl), [], 'calls off: no help line');
  assert.deepEqual(await HelpDeskStart.teamsOf(api, { ...student, roles: ['ROLE_MENTOR'] }, '/capstone/teams.json', fetchImpl), []);
  assert.deepEqual(await HelpDeskStart.teamsOf({ groupsOf: async () => { throw new Error('down'); } }, student, '/capstone/teams.json', fetchImpl), []);
});
