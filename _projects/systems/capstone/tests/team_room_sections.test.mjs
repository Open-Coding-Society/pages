// The Team Room's section registry: each system adds a section with one file in its own
// data/team_room_sections/ folder, and the room lays them out (bands on a laptop; bands and tabs on a
// phone; the timeline's header slot).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { TeamRoomSections } from '../js/team-room-sections.js';

const roles = (...names) => names.map(name => ({ name }));
const student = { id: 1, uid: 'ana', name: 'Ana Student', roles: roles('ROLE_USER', 'ROLE_STUDENT') };
const mentor = { id: 3, uid: 'pat', name: 'Pat Mentor', roles: roles('ROLE_USER', 'ROLE_MENTOR') };
const teacher = { id: 8, uid: 'mort', name: 'Mr. Mortensen', roles: roles('ROLE_USER', 'ROLE_TEACHER') };
const group = { id: 7, name: 'Team', members: [{ id: 1 }, { id: 3, mentor: true }] };

const file = (id, entry, system = 'capstone') => ({
  system,
  id,
  entry: { id, module: `assets/js/projects/${system}/${id}.js`, class: 'Section', placement: 'band', ...entry },
});

const quiet = () => {
  const warnings = [];
  return { warnings, warn: message => warnings.push(message) };
};

test('entries come in order, then by system and id, with a default order of 100', () => {
  const sections = TeamRoomSections.from([
    file('timeline', { order: 40, placement: 'tab' }),
    file('now', { order: 10 }),
    file('pulse', { placement: 'tab' }, 'capstone'),
    file('advice', { placement: 'tab', order: 40 }, 'help-desk'),
  ], quiet());
  assert.deepEqual(sections.entries.map(entry => `${entry.system}/${entry.id}`),
    ['capstone/now', 'capstone/timeline', 'help-desk/advice', 'capstone/pulse']);
  assert.equal(sections.entries.at(-1).order, 100);
});

test('a malformed file is left out with a warning, never thrown', () => {
  const { warnings, warn } = quiet();
  const sections = TeamRoomSections.from([
    file('ok', {}),
    file('elsewhere', { module: 'assets/js/projects/calls/x.js' }),
    file('outside', { module: '../evil.js' }),
    file('remote', { module: 'https://example.com/x.js' }),
    file('noclass', { class: '' }),
    file('where', { placement: 'sidebar' }),
    file('who', { audience: 'parents' }),
    file('look', { look: 'neon' }),
    { system: 'capstone', id: 'bad', entry: null },
    'not a file',
  ], { warn });
  assert.deepEqual(sections.entries.map(entry => entry.id), ['ok']);
  assert.equal(warnings.length, 9);
});

test('the id comes from the file when the entry names none', () => {
  const sections = TeamRoomSections.from([{ system: 'capstone', id: 'now', entry: { module: 'assets/js/projects/capstone/team-now.js', class: 'TeamNow', placement: 'band' } }], quiet());
  assert.equal(sections.entries[0].id, 'now');
  assert.equal(sections.entries[0].audience, 'everyone');
  assert.equal(sections.entries[0].look, 'card');
  assert.deepEqual(sections.entries[0].text, {});
});

test('audience: everyone, the team, mentors, staff and students', () => {
  const sections = TeamRoomSections.from([
    file('all', { audience: 'everyone' }),
    file('team', { audience: 'team' }),
    file('mentors', { audience: 'mentors' }),
    file('staff', { audience: 'staff' }),
    file('students', { audience: 'students' }),
  ], quiet());
  const ids = person => sections.for(person, group).entries.map(entry => entry.id);
  // Same order everywhere (100), so by id.
  assert.deepEqual(ids(student), ['all', 'students', 'team']);
  assert.deepEqual(ids(mentor), ['all', 'mentors', 'team']);
  assert.deepEqual(ids(teacher), ['all', 'staff']);
});

test('a laptop shows every band and tab section as a band, in order; the header slot is apart', () => {
  const sections = TeamRoomSections.from([
    file('now', { order: 10 }),
    file('up-next', { order: 20 }),
    file('timeline', { order: 40, placement: 'tab' }),
    file('chat', { order: 50, placement: 'tab', tab_order: 0 }),
    file('capsule', { order: 10, placement: 'timeline-header' }),
  ], quiet());
  const laptop = sections.layout({ phone: false });
  assert.deepEqual(laptop.bands.map(entry => entry.id), ['now', 'up-next', 'timeline', 'chat']);
  assert.deepEqual(laptop.tabs, []);
  assert.deepEqual(laptop.header.map(entry => entry.id), ['capsule']);
});

test('a phone keeps the bands and puts the tab sections in tabs, Chat first, then by order', () => {
  const sections = TeamRoomSections.from([
    file('now', { order: 10 }),
    file('up-next', { order: 20 }),
    file('last-call', { order: 30 }),
    file('timeline', { order: 40, placement: 'tab' }),
    file('chat', { order: 50, placement: 'tab', tab_order: 0 }),
    file('mentors', { order: 60, placement: 'tab' }),
    file('pulse', { order: 70, placement: 'tab' }),
  ], quiet());
  const phone = sections.layout({ phone: true });
  assert.deepEqual(phone.bands.map(entry => entry.id), ['now', 'up-next', 'last-call']);
  assert.deepEqual(phone.tabs.map(entry => entry.id), ['chat', 'timeline', 'mentors', 'pulse']);
});

// The room's own files, as Jekyll publishes them to site.data.projects.capstone.team_room_sections.
const FOLDER = new URL('../data/team_room_sections/', import.meta.url);

function ownFiles() {
  return readdirSync(FOLDER).filter(name => name.endsWith('.yml')).sort().map(name => {
    const entry = {};
    let nested = null;
    readFileSync(new URL(name, FOLDER), 'utf8').split('\n').forEach(line => {
      if (!line.trim() || line.trim().startsWith('#')) return;
      const top = /^([a-z_]+):\s*(.*)$/.exec(line);
      if (top) {
        nested = top[2] === '' ? top[1] : null;
        entry[top[1]] = nested ? {} : (/^-?\d+$/.test(top[2]) ? Number(top[2]) : /^(true|false)$/.test(top[2]) ? top[2] === 'true' : top[2].replace(/^"(.*)"$/, '$1'));
        return;
      }
      const inner = /^\s+([a-z_]+):\s*(.*)$/.exec(line);
      if (inner && nested) entry[nested][inner[1]] = inner[2].replace(/^"(.*)"$/, '$1');
    });
    return { system: 'capstone', id: name.replace(/\.yml$/, ''), entry };
  });
}

test("the room's own sections are valid and lay out as the spec says", () => {
  const { warnings, warn } = quiet();
  const sections = TeamRoomSections.from(ownFiles(), { warn });
  assert.deepEqual(warnings, []);
  // The chat closes the room on a laptop; on a phone it is the first tab.
  // The stack chips sit right under the room's title; the Repo tab comes before Advice, which links to it.
  assert.deepEqual(sections.entries.map(entry => entry.id), ['stack', 'now', 'pulse', 'up-next', 'last-call', 'timeline', 'capsule', 'mentors', 'repo', 'advice', 'handoff', 'ready', 'trimester', 'chat']);
  assert.deepEqual(sections.layout({ phone: true }).bands.map(entry => entry.id), ['stack', 'now', 'up-next', 'last-call']);
  assert.deepEqual(sections.layout({ phone: true }).tabs.map(entry => entry.id), ['chat', 'pulse', 'timeline', 'mentors', 'repo', 'advice', 'handoff', 'ready', 'trimester']);
  assert.deepEqual(sections.layout({ phone: true }).header.map(entry => entry.id), ['capsule']);
  assert.deepEqual(sections.entries.filter(entry => entry.lazy).map(entry => entry.id), ['repo', 'advice', 'handoff', 'ready', 'trimester']);
  sections.entries.forEach(entry => {
    const source = readFileSync(new URL(`../js/${entry.module.split('/').pop()}`, import.meta.url), 'utf8');
    assert.match(source, new RegExp(`export class ${entry.class}\\b`), `${entry.module} exports ${entry.class}`);
  });
});

test('lazy is true or false, and a header section is never lazy', () => {
  const { warnings, warn } = quiet();
  const file = extra => ({ system: 'capstone', id: 'x', entry: { id: 'x', placement: 'band', module: 'assets/js/projects/capstone/x.js', class: 'X', ...extra } });
  const sections = TeamRoomSections.from([file({ lazy: true }), file({ id: 'y', lazy: 'yes' }), file({ id: 'z', placement: 'timeline-header', lazy: true })], { warn });
  assert.deepEqual(sections.entries.map(entry => [entry.id, entry.lazy]), [['x', true]]);
  assert.equal(warnings.length, 2);
});
