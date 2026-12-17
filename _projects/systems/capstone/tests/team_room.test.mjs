// The Team Room: what the team chat decided, the sections in their places (bands on a laptop; bands
// and tabs on a phone), the team chat's records read once and shared, and the call's live state from
// Spring, flipped as soon as a call line arrives on the chat's socket.
import assert from 'node:assert/strict';
import test from 'node:test';

import { Poller } from '../../../../assets/js/motion/poller.js';
import { CallLink } from '../../calls/js/call-link.js';
import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CapstoneTeamChat } from '../js/team-chat.js';
import * as roomModule from '../js/team-room.js';
import { TeamRoom } from '../js/team-room.js';
import {
  CHAT, GROUP_ID, NOW, ZONE, fakeMotion, fakeStorage, fakeTimers, mentor, msg, readSection, sectionNames, shown, student,
  teacher, team,
} from './team_room_fixtures.mjs';
import { RecordMarkers } from '../../messages/js/record-markers.js';

const WORDS = { lead: "Your team's calls, plans and records in one place.", tabs: 'Team room' };
const CHAT_PATH = `/api/groups/chat/${GROUP_ID}/messages`;

// --- The page: the room's element, Mort's chat card (with the mentors panel) and his calendar card ---

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
  node.append(...children);
  return node;
}

function page() {
  installFakeDom();
  const body = el('div', { 'data-team-room-body': '' });
  const element = el('section', { 'data-team-room': '', hidden: '' }, el('h2', {}, team.name), body);
  const mentors = el('div', {}, el('h3', {}, 'Mentors'));
  const chatRoot = el('div', { 'data-team-chat': '' }, el('div', { 'data-chat-log': '' }), mentors);
  const chatCard = el('section', { class: 'ocs__card' }, el('h2', { id: 'team-chat-title' }, 'Team chat'), chatRoot);
  const calendarCard = el('section', { class: 'ocs__card' }, el('div', { 'data-team-calendar': '' }));
  document.body.append(element, chatCard, calendarCard);
  return { element, body, chatRoot, chatCard, mentors, calendarCard };
}

function announce(chatRoot, outcome) {
  new CapstoneTeamChat(chatRoot, { groupName: team.name, config: {}, texts: {}, api: {}, load: {} }).announce(outcome);
}

// --- Spring: answers by "METHOD path", every request kept ---

function fakeSpring(routes = {}) {
  const asked = [];
  return {
    asked,
    routes,
    request: async (method, path) => {
      asked.push(`${method} ${path}`);
      const answer = routes[`${method} ${path}`];
      const value = typeof answer === 'function' ? answer() : answer;
      if (!value) return { ok: false, status: 404, data: null, reason: '' };
      const status = value.status ?? 200;
      return { ok: status < 400, status, data: value.data ?? null, reason: '' };
    },
  };
}

// --- Sections: stand-ins that record what they are given, and the room's own ---

function stubSections() {
  const mounts = [];
  const updates = [];
  const destroyed = [];
  class StubSection {
    static mount(slot, context) {
      mounts.push({ id: context.entry.id, slot, context });
      slot.textContent = `${context.entry.id} here`;
      return {
        update: state => updates.push({ id: context.entry.id, state }),
        destroy: () => destroyed.push(context.entry.id),
      };
    }
  }
  return { module: { StubSection }, mounts, updates, destroyed };
}

const stub = (id, order, placement, extra = {}) => ({
  system: 'capstone',
  id,
  entry: { id, order, placement, module: 'assets/js/projects/capstone/stub.js', class: 'StubSection', text: { title: `${id} title`, tab: `${id} tab` }, ...extra },
});
const own = (id, order, cls, extra = {}) => ({
  system: 'capstone',
  id,
  entry: { id, order, placement: 'tab', module: 'assets/js/projects/capstone/team-room.js', class: cls, look: 'plain', text: { tab: `${id} tab` }, ...extra },
});
const LAYOUT = [
  stub('now', 10, 'band', { look: 'tint', text: {} }),
  stub('up-next', 20, 'band'),
  stub('last-call', 30, 'band'),
  stub('timeline', 40, 'tab'),
  own('mentors', 60, 'TeamRoomMentors', { look: 'card' }),
  own('chat', 90, 'TeamRoomChat', { tab_order: 0 }),
];

function fakeMedia(matches = false) {
  const listeners = new Set();
  const query = { matches, addEventListener: (type, fn) => listeners.add(fn), removeEventListener: (type, fn) => listeners.delete(fn) };
  return {
    matchMedia: () => query,
    change(next) {
      query.matches = next;
      listeners.forEach(fn => fn({ matches: next }));
    },
    listeners,
  };
}

function fakeMutations() {
  const observers = [];
  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }

    observe(target, options) {
      this.target = target;
      this.options = options;
    }

    disconnect() { this.disconnected = true; }
  }
  // What a browser reports when the chat draws a line: the node added, under the card.
  const added = node => observers.filter(observer => !observer.disconnected)
    .forEach(observer => observer.callback([{ type: 'childList', target: node.parentNode, addedNodes: [node] }], observer));
  return { MutationObserver: FakeMutationObserver, observers, added };
}

async function startRoom({
  outcome = 'chat', viewer = student, sections = LAYOUT, routes = {}, phone = false, callLink = CallLink, storage = fakeStorage(),
  extraModules = {}, location = { hash: '' },
} = {}) {
  const dom = page();
  const scrolled = [];
  dom.element.scrollIntoView = options => scrolled.push(options);
  const spring = fakeSpring({ [`GET ${CHAT_PATH}`]: { data: CHAT }, 'GET /api/calls/live': { data: [] }, ...routes });
  const stubs = stubSections();
  const media = fakeMedia(phone);
  const mutations = fakeMutations();
  const timers = fakeTimers();
  const warnings = [];
  const loaded = [];
  const motion = { ...fakeMotion(), Poller };
  const visibility = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  const room = new TeamRoom(dom.element, {
    config: { springEnabled: true, baseurl: '' },
    texts: WORDS,
    sections,
    chatRoot: dom.chatRoot,
    api: spring,
    RecordMarkers,
    motion,
    callLink,
    calendarUrl: '/calendar',
    upcomingUrl: null,
    load: async module => {
      loaded.push(module);
      if (module.endsWith('/stub.js')) return stubs.module;
      if (module.endsWith('/team-room.js')) return roomModule;
      if (extraModules[module]) return extraModules[module];
      throw new TypeError(`Failed to fetch dynamically imported module: ${module}`);
    },
    storage,
    matchMedia: media.matchMedia,
    MutationObserver: mutations.MutationObserver,
    IntersectionObserver: null,
    timers,
    pollDocument: visibility,
    now: () => NOW,
    ...ZONE,
    location,
    warn: message => warnings.push(String(message)),
  });
  const started = room.start();
  if (outcome === 'chat') announce(dom.chatRoot, { view: 'chat', group: team, viewer, mentors: dom.mentors });
  else announce(dom.chatRoot, { view: outcome });
  const view = await started;
  await settle();
  return { ...dom, room, view, spring, stubs, media, mutations, timers, warnings, loaded, scrolled };
}

const bandIds = body => body.querySelectorAll('[data-team-room-section]').filter(node => !node.closest('[role="tabpanel"]'))
  .map(node => node.dataset.teamRoomSection);
const shownBandIds = body => body.querySelectorAll('[data-team-room-section]')
  .filter(node => !node.closest('[role="tabpanel"]') && !node.hidden).map(node => node.dataset.teamRoomSection);
const tabs = body => body.querySelectorAll('[role="tab"]');
const panels = body => body.querySelectorAll('[role="tabpanel"]');
const lastState = (stubs, id) => stubs.updates.filter(update => update.id === id).at(-1)?.state;

// --- What the chat decided ---

test('no room unless the person gets the chat: no requests, nothing moved', async () => {
  for (const outcome of ['not-member', 'mentor-waiting', 'signed-out', 'unavailable', 'not-found']) {
    const { element, view, spring, calendarCard, chatCard, stubs } = await startRoom({ outcome });
    assert.equal(view, outcome);
    assert.equal(element.hidden, true, outcome);
    assert.deepEqual(spring.asked, [], outcome);
    assert.equal(calendarCard.hidden, false);
    assert.equal(chatCard.parentNode, document.body);
    assert.equal(stubs.mounts.length, 0);
  }
});

test('the chat view shows the room, takes in the chat card, and hides the old calendar card', async () => {
  const { element, view, body, chatCard, chatRoot, mentors, calendarCard } = await startRoom();
  assert.equal(view, 'chat');
  assert.equal(element.hidden, false);
  assert.equal(calendarCard.hidden, true, 'Up next stands in for it');
  assert.equal(chatCard.closest('[data-team-room-section]').dataset.teamRoomSection, 'chat');
  assert.ok(body.contains(chatCard));
  assert.ok(mentors.parentNode === chatRoot, 'on a laptop the mentors stay under the chat, where the team chat put them');
  assert.ok(chatRoot.lastChild === mentors);
});

test('a link to the room (#team-room, from Messages or a call that ended) lands on it once it shows', async () => {
  const linked = await startRoom({ location: { hash: '#team-room' } });
  assert.deepEqual(linked.scrolled, [{ block: 'start' }]);
  assert.deepEqual((await startRoom()).scrolled, [], 'no link, no scroll');
  assert.deepEqual((await startRoom({ outcome: 'not-member', location: { hash: '#team-room' } })).scrolled, []);
});

// --- Places ---

test('on a laptop every section is a band, in order, with its title and look, and the chat closes the room', async () => {
  const { body } = await startRoom();
  assert.deepEqual(bandIds(body), ['now', 'up-next', 'last-call', 'timeline', 'mentors', 'chat']);
  assert.deepEqual(shownBandIds(body), ['now', 'up-next', 'last-call', 'timeline', 'chat'], 'the mentors are in the chat card');
  assert.equal(tabs(body).length, 0);
  const band = id => body.querySelectorAll('[data-team-room-section]').find(node => node.dataset.teamRoomSection === id);
  assert.ok(band('now').querySelector('.ocs__band').classList.contains('ocs__band--tint'));
  assert.ok(band('up-next').querySelector('.ocs__band').classList.contains('ocs__band--card'));
  assert.equal(band('chat').querySelector('.ocs__band'), null, 'the chat card is its own surface');
  assert.equal(shown(band('up-next').querySelector('h3.ocs__section-title')), 'up-next title');
  assert.equal(band('now').querySelector('h3'), null, 'no title, no heading');
  assert.equal(band('up-next').getAttribute('aria-labelledby'), band('up-next').querySelector('h3').getAttribute('id'));
});

test("each section's parts sit in a stack, so they are spaced without margins", async () => {
  const { stubs } = await startRoom();
  assert.equal(stubs.mounts.length, 4);
  stubs.mounts.forEach(mount => assert.ok(mount.slot.classList.contains('ocs__stack'), mount.id));
});

test('on a phone Now, Up next and Last call stay bands and the rest are tabs, Chat first', async () => {
  const { body, mentors } = await startRoom({ phone: true });
  assert.deepEqual(bandIds(body), ['now', 'up-next', 'last-call']);
  assert.deepEqual(tabs(body).map(tab => shown(tab)), ['chat tab', 'timeline tab', 'mentors tab']);
  assert.equal(body.querySelector('[role="tablist"]').getAttribute('aria-label'), 'Team room');
  assert.deepEqual(tabs(body).map(tab => tab.getAttribute('aria-selected')), ['true', 'false', 'false']);
  assert.deepEqual(panels(body).map(panel => panel.hidden), [false, true, true]);
  tabs(body).forEach((tab, index) => {
    assert.equal(tab.getAttribute('aria-controls'), panels(body)[index].getAttribute('id'));
    assert.equal(panels(body)[index].getAttribute('aria-labelledby'), tab.getAttribute('id'));
  });
  assert.ok(panels(body)[0].querySelector('[data-team-chat]'), 'the chat is in the first panel');
  assert.ok(mentors.closest('[role="tabpanel"]') === panels(body)[2], 'the mentors get a tab of their own');
  assert.equal(panels(body)[0].contains(mentors), false);
});

test('a tab opens its panel by click or arrow keys, and the sections hear about it', async () => {
  const { body, stubs } = await startRoom({ phone: true });
  tabs(body)[1].click();
  assert.deepEqual(panels(body).map(panel => panel.hidden), [true, false, true]);
  assert.equal(tabs(body)[1].getAttribute('tabindex'), '0');
  assert.equal(tabs(body)[0].getAttribute('tabindex'), '-1');
  assert.equal(lastState(stubs, 'timeline').tab, 'timeline');
  let kept = 0; // arrow keys move between tabs instead of scrolling the page
  const key = (tab, name) => tab.dispatchEvent({ type: 'keydown', key: name, preventDefault() { kept += 1; } });
  key(tabs(body)[1], 'ArrowRight');
  assert.equal(tabs(body)[2].getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement, tabs(body)[2]);
  key(tabs(body)[2], 'ArrowRight');
  assert.equal(tabs(body)[0].getAttribute('aria-selected'), 'true', 'it wraps');
  key(tabs(body)[0], 'End');
  assert.equal(tabs(body)[2].getAttribute('aria-selected'), 'true');
  key(tabs(body)[2], 'Home');
  assert.equal(tabs(body)[0].getAttribute('aria-selected'), 'true');
  assert.equal(kept, 4);
  key(tabs(body)[0], 'Enter');
  assert.equal(kept, 4, 'other keys are left alone');
});

test('crossing 768px moves the sections, never mounts them again', async () => {
  const { body, media, stubs, chatCard, chatRoot, mentors } = await startRoom();
  const slots = Object.fromEntries(stubs.mounts.map(mount => [mount.id, mount.slot]));
  media.change(true);
  assert.deepEqual(bandIds(body), ['now', 'up-next', 'last-call']);
  assert.equal(tabs(body).length, 3);
  assert.equal(stubs.mounts.length, 4, 'mounted once each');
  stubs.mounts.forEach(mount => assert.ok(body.contains(slots[mount.id])));
  assert.equal(lastState(stubs, 'now').phone, true);
  assert.ok(panels(body)[0].contains(chatCard));
  assert.ok(panels(body)[2].contains(mentors));
  media.change(false);
  assert.deepEqual(shownBandIds(body), ['now', 'up-next', 'last-call', 'timeline', 'chat']);
  assert.ok(chatRoot.lastChild === mentors, 'back under the chat');
  assert.equal(lastState(stubs, 'now').phone, false);
  media.change(true);
  assert.deepEqual(tabs(body).map(tab => shown(tab)), ['chat tab', 'timeline tab', 'mentors tab']);
});

test('a section that hides itself leaves its band, and a hidden tab leaves the tab list', async () => {
  const { body, stubs, media, chatCard } = await startRoom();
  const context = id => stubs.mounts.find(mount => mount.id === id).context;
  context('last-call').hide(true);
  const band = id => body.querySelectorAll('[data-team-room-section]').find(node => node.dataset.teamRoomSection === id);
  assert.equal(band('last-call').hidden, true);
  context('last-call').hide(false);
  assert.equal(band('last-call').hidden, false);
  media.change(true);
  const chatPanel = chatCard.closest('[role="tabpanel"]');
  context('timeline').hide(true);
  assert.deepEqual(tabs(body).map(tab => shown(tab)), ['chat tab', 'mentors tab']);
  assert.equal(chatCard.closest('[role="tabpanel"]'), chatPanel, 'the chat stays where it is (its scroll too)');
  context('timeline').hide(false);
  assert.deepEqual(tabs(body).map(tab => shown(tab)), ['chat tab', 'timeline tab', 'mentors tab']);
});

test('sections are only those for this person', async () => {
  const sections = [...LAYOUT, stub('advice', 70, 'tab', { audience: 'mentors' }), stub('grading', 80, 'tab', { audience: 'staff' })];
  const forStudent = await startRoom({ sections });
  assert.ok(!bandIds(forStudent.body).includes('advice'));
  assert.ok(!bandIds(forStudent.body).includes('grading'));
  const forMentor = await startRoom({ sections, viewer: mentor });
  assert.ok(bandIds(forMentor.body).includes('advice'));
  const forTeacher = await startRoom({ sections, viewer: teacher });
  assert.ok(bandIds(forTeacher.body).includes('grading'));
});

test("a section that won't load or mount is left out with a warning; the rest work", async () => {
  const broken = { Broken: { mount() { throw new Error('boom'); } } };
  const sections = [...LAYOUT,
    { system: 'capstone', id: 'missing', entry: { id: 'missing', order: 70, placement: 'tab', module: 'assets/js/projects/capstone/missing.js', class: 'Missing' } },
    { system: 'capstone', id: 'broken', entry: { id: 'broken', order: 80, placement: 'tab', module: 'assets/js/projects/capstone/broken.js', class: 'Broken' } },
  ];
  const { body, warnings } = await startRoom({ sections, extraModules: { 'assets/js/projects/capstone/broken.js': broken } });
  assert.deepEqual(shownBandIds(body), ['now', 'up-next', 'last-call', 'timeline', 'chat']);
  assert.ok(warnings.some(line => /missing/.test(line)));
  assert.ok(warnings.some(line => /broken/.test(line)));
});

test('header sections get a slot in the timeline header', async () => {
  const sections = [...LAYOUT, stub('capsule', 45, 'timeline-header')];
  const { stubs, body } = await startRoom({ sections });
  const capsule = stubs.mounts.find(mount => mount.id === 'capsule');
  const timeline = stubs.mounts.find(mount => mount.id === 'timeline');
  assert.deepEqual(timeline.context.headerSlots, [capsule.slot]);
  assert.equal(capsule.slot.tagName, 'SPAN');
  assert.ok(!bandIds(body).includes('capsule'));
  // Header sections hear each state first, so the timeline knows whether they show.
  const order = stubs.updates.map(update => update.id);
  assert.ok(order.indexOf('capsule') < order.indexOf('timeline'));
});

// --- Records ---

test("the team chat's records are read once and given to every section", async () => {
  const { spring, stubs } = await startRoom();
  assert.equal(spring.asked.filter(line => line === `GET ${CHAT_PATH}`).length, 1);
  const states = stubs.updates.filter(update => update.id === 'up-next').map(update => update.state);
  assert.equal(states[0].records, null, 'loading first');
  assert.deepEqual([...states.at(-1).records.keys], ['2', '3', '4', '5', '6']);
});

test('a records read that fails tells the sections, and refresh() tries again', async () => {
  let fail = true;
  const routes = { [`GET ${CHAT_PATH}`]: () => (fail ? { status: 503 } : { data: CHAT }) };
  const { room, stubs } = await startRoom({ routes });
  assert.equal(lastState(stubs, 'timeline').records, false);
  fail = false;
  await room.refresh();
  assert.equal(lastState(stubs, 'timeline').records.entries.length, 5);
});

test('the last visit is read once from the one key and Got it moves it for everyone', async () => {
  const storage = fakeStorage({ [`ocs-seen:group:${GROUP_ID}`]: '2026-12-14T18:30:00.000Z' });
  const { stubs } = await startRoom({ storage });
  assert.equal(lastState(stubs, 'now').seen.toISOString(), '2026-12-14T18:30:00.000Z');
  stubs.mounts.find(mount => mount.id === 'timeline').context.markSeen(new Date('2026-12-15T17:00:00Z'));
  assert.equal(lastState(stubs, 'now').seen.toISOString(), '2026-12-15T17:00:00.000Z');
});

// --- Live ---

const LIVE = { id: 41, title: 'OCS Comm and Cap', contextType: 'GROUP', count: 2, oneOnOne: false };
const ROOM = {
  id: 41, state: 'LIVE', title: 'OCS Comm and Cap', contextType: 'GROUP', contextKey: String(GROUP_ID), purpose: null,
  participantCount: 2, people: [{ name: 'Sam Student', roles: ['ROLE_STUDENT'] }, { name: 'Jordan Lee', roles: ['ROLE_STUDENT'] }],
};

test("with calls on it asks which calls are live, and the team's room (known from its records) is live", async () => {
  const { stubs, spring } = await startRoom({ routes: { 'GET /api/calls/live': { data: [LIVE] }, 'GET /api/calls/41': { data: ROOM } } });
  assert.deepEqual(spring.asked, [`GET ${CHAT_PATH}`, 'GET /api/calls/live', 'GET /api/calls/41']);
  const live = lastState(stubs, 'now').live;
  assert.equal(live.roomId, 41);
  assert.equal(live.count, 2);
  assert.deepEqual(live.people.map(person => person.name), ['Sam Student', 'Jordan Lee']);
  assert.equal(live.startedAt, null, "the records say the last call ended, so how long this one has run isn't known yet");
});

test('no call live: live is null, and nothing more is asked', async () => {
  const { stubs, spring } = await startRoom();
  assert.equal(lastState(stubs, 'now').live, null);
  assert.deepEqual(spring.asked, [`GET ${CHAT_PATH}`, 'GET /api/calls/live']);
});

test("a team with no records finds its room among the group calls Spring lists, once", async () => {
  const other = { ...LIVE, id: 77, title: 'Jarvis3000' };
  const routes = {
    [`GET ${CHAT_PATH}`]: { data: [msg(1, '2026-12-16T19:00:00Z', 'hello')] },
    'GET /api/calls/live': { data: [other, LIVE] },
    'GET /api/calls/77': { data: { ...ROOM, id: 77, contextKey: '12' } },
    'GET /api/calls/41': { data: ROOM },
  };
  const { stubs, spring, timers } = await startRoom({ routes });
  assert.equal(lastState(stubs, 'now').live.roomId, 41);
  timers.tick(40000);
  await settle();
  assert.equal(spring.asked.filter(line => line === 'GET /api/calls/77').length, 1, "another team's room is asked about once");
});

test('with calls off nothing asks about calls, and live is null', async () => {
  const { stubs, spring } = await startRoom({ callLink: null });
  assert.deepEqual(spring.asked, [`GET ${CHAT_PATH}`]);
  assert.equal(lastState(stubs, 'now').live, null);
  assert.equal(stubs.mounts.find(mount => mount.id === 'now').context.callLink, null);
});

test("a live check that fails before any answer tells the sections it couldn't check; a later answer replaces it", async () => {
  let status = 503;
  const routes = { 'GET /api/calls/live': () => ({ status, data: [] }) };
  const { stubs, timers } = await startRoom({ routes });
  assert.equal(lastState(stubs, 'now').live, false);
  status = 200;
  timers.tick(80000);
  await settle();
  assert.equal(lastState(stubs, 'now').live, null);
  status = 503;
  timers.tick(40000);
  await settle();
  assert.equal(lastState(stubs, 'now').live, null, 'what was known stays');
});

test('it polls every 30 seconds or so, and backs off when Spring is busy', async () => {
  let status = 200;
  const routes = { 'GET /api/calls/live': () => ({ status, data: [] }) };
  const { spring, timers } = await startRoom({ routes });
  const polls = () => spring.asked.filter(line => line === 'GET /api/calls/live').length;
  assert.equal(polls(), 1);
  timers.tick(36000);
  await settle();
  assert.equal(polls(), 2);
  status = 503;
  timers.tick(36000);
  await settle();
  assert.equal(polls(), 3);
  timers.tick(36000);
  await settle();
  assert.equal(polls(), 3, 'the wait doubled');
});

test('a call line arriving on the chat socket re-checks at once; an end clears live before the answer', async () => {
  let calls = [];
  const routes = { 'GET /api/calls/live': () => ({ data: calls }), 'GET /api/calls/41': { data: ROOM } };
  const { stubs, spring, mutations, chatRoot, timers } = await startRoom({ routes });
  const line = (key, kind) => {
    const row = el('li', { class: 'ocs__tree-item', 'data-key': key, 'data-record': kind, 'data-fresh': 'landing' });
    chatRoot.firstChild.appendChild(row);
    mutations.added(row);
  };
  calls = [LIVE];
  line('9', 'call:started');
  timers.tick(1);
  await settle();
  assert.equal(lastState(stubs, 'now').live.roomId, 41, 'well under 30 seconds');
  calls = [];
  line('10', 'call:ended');
  assert.equal(lastState(stubs, 'now').live, null, 'at once');
  timers.tick(1);
  await settle();
  assert.equal(spring.asked.filter(line => line === 'GET /api/calls/live').length, 3, 'the first poll and one for each line');
  assert.equal(lastState(stubs, 'now').live, null);
});

test('a record line the room has not read makes it read the records again, once for a burst', async () => {
  const { spring, mutations, chatRoot, timers, stubs } = await startRoom();
  const routes = spring.routes;
  routes[`GET ${CHAT_PATH}`] = { data: [...CHAT, msg(9, '2026-12-16T19:30:00Z', '[[agenda]] Demo prep')] };
  ['9', '9'].forEach(key => {
    const row = el('div', { 'data-key': key, 'data-record': 'agenda' });
    chatRoot.firstChild.appendChild(row);
    mutations.added(row);
  });
  const known = el('div', { 'data-key': '3', 'data-record': 'agenda' });
  chatRoot.firstChild.appendChild(known);
  mutations.added(known);
  timers.tick(300);
  await settle();
  assert.equal(spring.asked.filter(line => line === `GET ${CHAT_PATH}`).length, 2);
  assert.ok(lastState(stubs, 'timeline').records.keys.has('9'));
});

test('destroy() stops polling and watching, and takes the sections down', async () => {
  const { room, spring, timers, mutations, stubs, media } = await startRoom();
  room.destroy();
  const asked = spring.asked.length;
  timers.tick(120000);
  await settle();
  assert.equal(spring.asked.length, asked);
  assert.ok(mutations.observers.every(observer => observer.disconnected));
  assert.deepEqual(stubs.destroyed.sort(), ['last-call', 'now', 'timeline', 'up-next']);
  assert.equal(media.listeners.size, 0);
});

// --- With the real sections ---

test('the real sections draw a room from the seeded records', async () => {
  const sections = sectionNames().map(name => ({ system: 'capstone', id: name, entry: readSection(name) }));
  const modules = {};
  for (const name of ['team-now', 'team-up-next', 'team-last-call', 'team-timeline']) {
    modules[`assets/js/projects/capstone/${name}.js`] = await import(`../js/${name}.js`);
  }
  const routes = {
    'GET /api/calls/live': { data: [LIVE] },
    'GET /api/calls/41': { data: ROOM },
    'GET /api/calendar/events/filter?groupName=OCS%20Comm%20and%20Cap&start=2026-12-16&end=2026-12-30': { data: [] },
  };
  const { body } = await startRoom({ sections, extraModules: modules, routes });
  await settle();
  assert.match(shown(body), /In a call now/);
  assert.match(shown(body), /Join the call/);
  assert.match(shown(body), /Last call/);
  assert.match(shown(body), /42 min/);
  assert.match(shown(body), /5 new/);
  assert.match(shown(body), /Nothing planned\./);
});
