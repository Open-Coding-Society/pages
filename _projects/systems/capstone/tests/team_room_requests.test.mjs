// How many requests the Team Room's own load makes: every real section mounted for a student, with a
// counting fetch standing in for Spring and an IntersectionObserver the test moves by hand. Spring limits a person to 100 requests a minute on a small
// deployment, so the first screen asks for a few and the rest wait until they scroll into view.
import assert from 'node:assert/strict';
import test from 'node:test';

import { Poller } from '../../../../assets/js/motion/poller.js';
import { CallLink } from '../../calls/js/call-link.js';
import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { CapstoneTeamChat } from '../js/team-chat.js';
import { TeamGroupApi } from '../js/team-group-api.js';
import * as roomModule from '../js/team-room.js';
import { TeamRoom } from '../js/team-room.js';
import {
  CHAT, GROUP_ID, NOW, ZONE, fakeMotion, fakeStorage, fakeTimers, readSection, sectionNames, student, team,
} from './team_room_fixtures.mjs';

const el = (tag, attributes = {}, ...children) => {
  const node = document.createElement(tag);
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
  node.append(...children);
  return node;
};

// Spring answers each route with something harmless; every request is kept as "METHOD path".
function countingFetch() {
  const asked = [];
  const fetch = async (url, init = {}) => {
    const path = String(url).replace('http://spring.test', '');
    asked.push(`${init.method ?? 'GET'} ${path}`);
    const body = path.startsWith(`/api/groups/chat/${GROUP_ID}/messages`) ? CHAT : [];
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } };
  };
  return { asked, fetch };
}

// Sections watch their slots; reveal() tells every watcher that its slot has come near the screen.
function fakeObserver() {
  const watchers = [];
  class FakeObserver {
    constructor(callback) { this.callback = callback; this.nodes = []; watchers.push(this); }
    observe(node) { this.nodes.push(node); }
    disconnect() { this.nodes = []; }
  }
  const reveal = () => watchers.filter(watcher => watcher.nodes.length)
    .forEach(watcher => watcher.callback(watcher.nodes.map(target => ({ target, isIntersecting: true }))));
  return { FakeObserver, reveal };
}

async function loadRoom({ watching = true } = {}) {
  installFakeDom();
  const { FakeObserver, reveal } = fakeObserver();
  const body = el('div', { 'data-team-room-body': '' });
  const element = el('section', { 'data-team-room': '', hidden: '' }, body);
  const mentors = el('div');
  const chatRoot = el('div', { 'data-team-chat': '' }, mentors);
  document.body.append(element, el('section', { class: 'ocs__card' }, chatRoot));
  const { asked, fetch } = countingFetch();
  const timers = fakeTimers();
  const api = new TeamGroupApi({ javaURI: 'http://spring.test', fetchOptions: {}, fetch });
  const sections = sectionNames().map(name => ({ system: 'capstone', id: name, entry: readSection(name) }));
  const room = new TeamRoom(element, {
    config: { springEnabled: true, baseurl: '' }, texts: {}, sections, chatRoot, api, RecordMarkers,
    motion: { ...fakeMotion(), Poller }, callLink: CallLink, calendarUrl: '/calendar', upcomingUrl: null,
    load: async module => (module.endsWith('/team-room.js') ? roomModule : import(`../js/${module.split('/').pop()}`)),
    storage: fakeStorage(), matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    MutationObserver: class { observe() {} disconnect() {} }, IntersectionObserver: watching ? FakeObserver : null, timers,
    pollDocument: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} },
    now: () => NOW, ...ZONE, location: { hash: '' }, warn: () => {},
    siteFetch: async () => ({ ok: false, status: 404, json: async () => ({}) }),
  });
  const started = room.start();
  new CapstoneTeamChat(chatRoot, { groupName: team.name, config: {}, texts: {}, api: {}, load: {} })
    .announce({ view: 'chat', group: team, viewer: student, mentors });
  await started;
  await settle();
  return { room, asked, reveal, timers };
}

test('the first screen asks Spring for five routes, each once', async () => {
  const { asked } = await loadRoom();
  assert.deepEqual([...asked].sort(), [
    'GET /api/andon?group=7',
    'GET /api/calendar/events/range?start=2026-12-16&end=2026-12-30',
    'GET /api/calls/live',
    `GET /api/groups/chat/${GROUP_ID}/messages`,
    'GET /api/github/repo/7',
  ].sort());
});

test('the sections below the first screen ask nothing until they scroll near', async () => {
  const { asked, reveal } = await loadRoom();
  const first = asked.length;
  assert.ok(!asked.some(line => /advice|handoff|brief|settings/.test(line)));
  reveal();
  await settle();
  assert.ok(asked.length > first, 'the lazy sections read once shown');
  assert.ok(asked.some(line => line.includes('/api/advice')));
  assert.ok(asked.some(line => line.includes('/api/capstone/handoff/7')));
  assert.equal(new Set(asked).size, asked.length, `no route is asked twice: ${asked.join(', ')}`);
});

test('without an IntersectionObserver every section reads at once, and no route is asked twice', async () => {
  const { asked } = await loadRoom({ watching: false });
  assert.ok(asked.some(line => line.includes('/api/advice')));
  assert.equal(new Set(asked).size, asked.length, `no route is asked twice: ${asked.join(', ')}`);
});

test('the sections below the first screen also load by themselves a few seconds later, one by one', async () => {
  const { asked, timers } = await loadRoom();
  assert.ok(!asked.some(line => line.includes('/api/advice')), 'nothing lazy before the first screen settles');
  timers.tick(3999);
  await settle();
  assert.ok(!asked.some(line => line.includes('/api/advice')), 'still nothing before 4 seconds');
  timers.tick(10000);
  await settle();
  assert.ok(asked.some(line => line.includes('/api/advice')));
  assert.ok(asked.some(line => line.includes('/api/capstone/handoff/7')));
  assert.equal(new Set(asked).size, asked.length, `no route is asked twice: ${asked.join(', ')}`);
});
