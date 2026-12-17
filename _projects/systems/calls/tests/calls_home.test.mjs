// Calls home (/calls/ with no room): live calls you may join (counts, never names), the rooms you
// can start, the rooms coming up on the events calendar, and every system's tools for your role.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallRegistry } from '../js/call-registry.js';
import { CallsHome } from '../js/calls-home.js';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';
import { CallsApi } from '../js/calls-api.js';

const ME = Object.freeze({ id: 5, name: 'Ada Lovelace', roles: [{ name: 'ROLE_STUDENT' }] });
const GROUPS = Object.freeze([
  { id: 3, name: 'CSA' },
  { id: 12, name: 'Team Turing' },
  { id: 20, name: 'lessons' },
  { id: 21, name: 'csa-announcements' },
  { id: 22, name: 'CSA-week-3' },
]);
const LIVE = Object.freeze([
  { id: 41, title: 'Team Turing', contextType: 'GROUP', count: 3, oneOnOne: false },
  { id: 42, title: null, contextType: 'DM', count: 2, oneOnOne: true },
]);
const UPCOMING = Object.freeze([
  { slug: 'demo-day', title: 'Demo day', url: '/events/demo-day/', date: '2026-12-18', start_time: '09:30', end_time: '10:30', timezone: 'America/Los_Angeles', room: { group_id: 12 }, teams: ['Team Turing'] },
  { slug: 'open-house', title: 'Open house', url: '/events/open-house/', date: '2026-12-19', room: { group_id: 12 }, teams: [] },
  { slug: 'other', title: 'Another team’s review', url: '/events/other/', date: '2026-12-18', start_time: '11:00', room: { group_id: 99 }, teams: [] },
]);

function spring(overrides = {}) {
  return (method, path) => {
    const key = `${method} ${path}`;
    if (Object.hasOwn(overrides, key)) {
      const value = overrides[key];
      return typeof value === 'function' ? value() : value;
    }
    if (key === 'GET /api/person/get') return answer(200, ME);
    if (key === 'GET /api/groups/person/5') return answer(200, GROUPS);
    if (key === 'GET /api/calls/live') return answer(200, LIVE);
    if (key === 'GET /api/calls/settings') return answer(200, { media: 'mesh', mediaConfigured: false, features: { lineup: true } });
    if (key === 'GET /events/upcoming.json') return answer(200, UPCOMING);
    return answer(404, { reason: 'NOT_FOUND' });
  };
}

const card = (id, extra = {}) => ({ system: 'tools', id, entry: { id, order: 50, audience: 'everyone', url: `/calls/${id}/`, media: 'any', text: { title: `Tool ${id}`, body: `What ${id} does.` }, ...extra } });

// The kit's parts Calls home uses with no polling (a test that polls passes its own Poller).
const kit = (extra = {}) => ({
  SoundCues: { enabled: false, enable() {}, disable() {}, play() { return false; } },
  Haptics: { tap() {} },
  ...extra,
});

async function open({ routes = spring(), upcomingUrl = '/events/upcoming.json', registry = readRegistry(), motion = kit() } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const strings = readStrings();
  const home = new CallsHome({
    root,
    strings,
    api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }),
    baseurl: '',
    registry: CallRegistry.from(registry),
    upcomingUrl,
    fetch: scripted.fetch,
    motion,
    now: () => new Date('2026-12-16T10:00:00-08:00'),
  });
  await home.start();
  await settle();
  return { home, root, calls: scripted.calls, t: strings.text };
}

const band = (root, name) => root.querySelector(`[data-call="${name}"]`);
const links = (element) => element.querySelectorAll('a').map((link) => [link.querySelector('.ocs__hub-card-title')?.textContent ?? link.textContent, link.getAttribute('href')]);

test('signed out: one line and the sign-in link, and nothing else is asked for', async () => {
  const env = await open({ routes: spring({ 'GET /api/person/get': answer(401, { reason: 'unauthorized' }) }) });
  assert.ok(env.root.textContent.includes(env.t.home_signed_out));
  assert.equal(env.root.querySelector('a.ocs__btn').getAttribute('href'), '/login');
  assert.deepEqual(env.calls.map((c) => c.path), ['/api/person/get']);
});

test('the page title is an h2, and the bands come in order: live, start, upcoming, tools', async () => {
  const registry = readRegistry();
  registry.calls_home.push(card('lineup'));
  const env = await open({ registry });
  assert.equal(env.root.querySelector('h2').textContent, env.t.home_title);
  const order = env.root.querySelectorAll('[data-call]').map((element) => element.dataset.call).filter((name) => ['live', 'start', 'upcoming', 'tools', 'sounds'].includes(name));
  assert.deepEqual(order, ['live', 'start', 'upcoming', 'tools', 'sounds']);
});

test('Live now lists each call with how many are in it and a Join link, never who', async () => {
  const env = await open();
  const rows = band(env.root, 'live').querySelectorAll('li.ocs__board-row');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelector('.ocs__board-what').textContent, 'Team Turing');
  assert.equal(rows[0].querySelector('.ocs__board-what').getAttribute('href'), '/calls/?call=41');
  assert.equal(rows[0].querySelector('.ocs__board-time').textContent, '3 in the call');
  assert.equal(rows[1].querySelector('.ocs__board-what').textContent, env.t.dm_title);
  assert.ok(rows[0].querySelector('.ocs__status-pill--live'));
});

test('no live calls says so, and a failed read says it is trying again', async () => {
  const empty = await open({ routes: spring({ 'GET /api/calls/live': answer(200, []) }) });
  assert.ok(band(empty.root, 'live').textContent.includes(empty.t.no_live));
  const failed = await open({ routes: spring({ 'GET /api/calls/live': answer(500, { reason: 'boom' }) }) });
  const banner = band(failed.root, 'live').querySelector('.ocs__banner');
  assert.equal(banner.textContent, failed.t.live_failed);
});

test('Live now asks again on its own while the page is open, through the kit\'s Poller', async () => {
  const polls = [];
  class FakePoller {
    constructor(fetchOnce, options) {
      polls.push({ fetchOnce, options, started: false, stopped: false });
      this.entry = polls.at(-1);
    }

    start() { this.entry.started = true; this.entry.fetchOnce(); }

    stop() { this.entry.stopped = true; }
  }
  const env = await open({ motion: kit({ Poller: FakePoller }) });
  assert.equal(polls.length, 1);
  assert.equal(polls[0].options.intervalMs, CallsHome.LIVE_EVERY_MS);
  assert.ok(polls[0].started);
  env.home.destroy();
  assert.ok(polls[0].stopped);
});

test('Start a call: a class opens its course room, a team its group room; chat-only groups are left out', async () => {
  const env = await open();
  assert.deepEqual(links(band(env.root, 'start')), [['CSA', '/calls/?course=CSA'], ['Team Turing', '/calls/?group=12']]);
  assert.ok(band(env.root, 'start').querySelector('a.ocs__hub-card'));
});

test('with no tools but Calls home itself, the Tools band is left out', async () => {
  const registry = readRegistry();
  registry.calls_home = registry.calls_home.filter((item) => item.id !== 'privacy');
  const env = await open({ registry });
  assert.equal(band(env.root, 'tools'), null);
});

test('no groups: the band says what to do next', async () => {
  const env = await open({ routes: spring({ 'GET /api/groups/person/5': answer(200, []) }) });
  assert.ok(band(env.root, 'start').textContent.includes(env.t.no_groups));
  assert.deepEqual(links(band(env.root, 'start')), [[env.t.to_profile, '/profile']]);
});

test('Upcoming rooms: your groups\' events with a time, a date-only one without, and the room link', async () => {
  const env = await open();
  const rows = band(env.root, 'upcoming').querySelectorAll('li.ocs__board-row');
  assert.equal(rows.length, 2, 'another group\'s event is left out');
  assert.equal(rows[0].querySelector('.ocs__board-what').getAttribute('href'), '/events/demo-day/');
  assert.equal(rows[0].querySelector('time').getAttribute('datetime'), '2026-12-18T09:30');
  assert.equal(rows[1].querySelector('time').getAttribute('datetime'), '2026-12-19');
  assert.equal(rows[0].querySelector('[data-call="open-room"]').getAttribute('href'), '/calls/?group=12&event=%2Fevents%2Fdemo-day%2F');
  assert.ok(env.root.querySelectorAll('.ocs__board-row--now').length === 0, 'nothing upcoming is happening now');
});

test('an event that already happened leaves Upcoming, though the site was built before it', async () => {
  const past = { slug: 'old', title: 'Last week’s review', url: '/events/old/', date: '2026-12-10', start_time: '09:00', room: { group_id: 12 }, teams: [] };
  const env = await open({ routes: spring({ 'GET /events/upcoming.json': answer(200, [past, ...UPCOMING]) }) });
  const titles = band(env.root, 'upcoming').querySelectorAll('.ocs__board-what').map((link) => link.textContent);
  assert.deepEqual(titles, ['Demo day', 'Open house']);
});

test('without the events system the band is left out and nothing is fetched', async () => {
  const env = await open({ upcomingUrl: null });
  assert.equal(band(env.root, 'upcoming'), null);
  assert.ok(!env.calls.some((c) => c.path.includes('upcoming')));
});

test('no events with a room says so', async () => {
  const env = await open({ routes: spring({ 'GET /events/upcoming.json': answer(200, []) }) });
  assert.ok(band(env.root, 'upcoming').textContent.includes(env.t.no_upcoming));
});

test('Tools: cards for your role and settings, Galène-only ones shown off under mesh, never Calls home itself', async () => {
  const registry = readRegistry();
  registry.calls_home.push(
    card('lineup', { setting: 'lineup' }),
    card('room-tv', { audience: 'moderators' }),
    card('broadcast', { media: 'galene', text: { title: 'Broadcast', body: 'Go live to every TV.' } }),
    card('quiz', { setting: 'quiz' }),
  );
  const student = await open({ registry });
  const tools = band(student.root, 'tools');
  assert.deepEqual(tools.querySelectorAll('.ocs__hub-card-title').map((title) => title.textContent), ['Broadcast', 'Tool lineup', 'Privacy'], 'in registry order, the data sheet for everyone');
  const broadcast = tools.querySelectorAll('.ocs__hub-card')[0];
  assert.equal(broadcast.getAttribute('aria-disabled'), 'true');
  assert.equal(broadcast.getAttribute('href'), null);
  assert.ok(broadcast.textContent.includes(student.t.needs_galene));
  assert.ok(!tools.textContent.includes('Calls home'));

  const teacher = await open({ registry, routes: spring({ 'GET /api/person/get': answer(200, { ...ME, roles: ['ROLE_TEACHER'] }) }) });
  assert.ok(band(teacher.root, 'tools').querySelectorAll('.ocs__hub-card-title').map((title) => title.textContent).includes('Tool room-tv'));
});

test('a title that looks like markup stays text', async () => {
  const env = await open({ routes: spring({ 'GET /api/calls/live': answer(200, [{ id: 7, title: '<img src=x onerror=alert(1)>', contextType: 'GROUP', count: 1, oneOnOne: false }]) }) });
  assert.equal(band(env.root, 'live').querySelector('img'), null);
  assert.equal(band(env.root, 'live').querySelector('.ocs__board-what').textContent, '<img src=x onerror=alert(1)>');
});
