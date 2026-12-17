// GuestPage: a guest speaker's page (/calls/guest/#invite=<token>). It reads the school's public
// settings and the invite, checks the guest's camera and microphone in the lobby, and joins with the
// invite: on Galène with a present pass, under mesh through the guest-only mesh routes with a key in
// the Authorization header. With no teacher in the call it waits ("Waiting for a teacher to join")
// and asks again; when the last teacher leaves it goes back to the lobby; when the invite's time is up
// the call ends for the guest. The token and the key never go in an address a server logs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as kit from '../../../../assets/js/motion/index.js';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { GuestPage } from '../js/guest-page.js';
import { allowPlayback, createFakeGalene } from './fake-galene.mjs';
import { FakeRTCPeerConnection, createFakeSocketMaker, flush } from './fake-mesh.mjs';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';
import { ManualTimers } from './stage-helpers.mjs';

const WORDS = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/guests.yml', import.meta.url))], { encoding: 'utf8' }));
const strings = readStrings();
const TOKEN = 'tok_3f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9';
const KEY = 'key_0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b';
const NOW = '2026-12-17T21:50:00Z';
const INFO = Object.freeze({
  guestName: 'Dr. Priya Rao', organization: 'UCSD', title: 'AP CSA', media: 'galene',
  startsAt: '2026-12-17T22:00:00Z', endsAt: '2026-12-17T22:45:00Z', opensAt: '2026-12-17T21:45:00Z',
});
const GALENE_PASS = Object.freeze({ media: 'galene', url: 'wss://galene.test/ws', group: 'ocs/call-41', token: 'present-pass', expiresIn: 60, canModerate: false, callId: 41, key: null, identity: 'guest-id', iceServers: [], endsAt: INFO.endsAt });
const MESH_PASS = Object.freeze({ media: 'mesh', url: 'mesh', group: '41', token: 'mesh-pass', expiresIn: 60, canModerate: false, callId: 41, key: KEY, identity: 'guest-id', iceServers: [], endsAt: INFO.endsAt });
const JOINED = Object.freeze({
  connection: 'conn-guest', identity: 'guest-id', inbox: 'inbox-guest', heartbeatSeconds: 10,
  peers: [{ connection: 'conn-jm', identity: 'jm-id', state: { muted: false, camera: null, screen: null } }],
  people: { 'guest-id': { name: 'Dr. Priya Rao (UCSD)', roles: ['ROLE_CALL_GUEST'], paused: false }, 'jm-id': { name: 'Mr. Mortensen', roles: ['ROLE_TEACHER'], paused: false, supervisor: true } },
});

const waitingForTeacher = () => answer(409, { reason: 'WAITING_FOR_SUPERVISOR' });

// Spring's guest routes. Each answer list is used in order, then its last answer repeats.
function spring({ settings = { media: 'galene', features: { 'guests.speakers-enabled': true } }, info = answer(200, INFO), join = answer(200, GALENE_PASS), sockets = null } = {}) {
  const queues = { info: [].concat(info), join: [].concat(join) };
  const take = (name) => {
    const queue = queues[name];
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return typeof next === 'function' ? next() : next;
  };
  return (method, path) => {
    if (method === 'GET' && path === '/api/calls/settings/public') return answer(200, settings);
    if (method === 'POST' && path === '/api/calls/guests/invite-info') return take('info');
    if (method === 'POST' && path === '/api/calls/guests/join') return take('join');
    if (method === 'POST' && path === '/api/calls/guests/mesh/join') return answer(200, JOINED);
    if (method === 'POST' && path === '/api/calls/guests/mesh/hello') {
      queueMicrotask(() => sockets?.last()?.emit({ type: 'hello' }));
      return answer(204);
    }
    if (method === 'POST' && path.startsWith('/api/calls/guests/mesh/')) return answer(204);
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

// The real motion kit, with its view transitions recorded (each call's types).
function recordedMotion() {
  const transitions = [];
  class RecordedMotion extends kit.Motion {
    static transition(update, { types = [] } = {}) {
      transitions.push([...types]);
      return Promise.resolve(update()).then(() => undefined);
    }
  }
  return { ...kit, Motion: RecordedMotion, transitions };
}

async function open({ hash = `#invite=${TOKEN}`, springEnabled = true, routes = null, sockets = createFakeSocketMaker(), motion = recordedMotion(), canShare = true } = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ identity: 'guest-id' });
  allowPlayback(document, kit.galene);
  const root = document.createElement('main');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, routes ?? spring({ sockets }));
  const timers = new ManualTimers(NOW);
  FakeRTCPeerConnection.made = [];
  let loads = 0;
  const page = new GuestPage({
    root,
    strings,
    words: WORDS,
    config: { ...CONFIG, springEnabled },
    motion,
    registry: { reasons: readRegistry().reasons },
    hash,
    navigator: { mediaDevices: canShare ? kit.devices : { getUserMedia: kit.devices.getUserMedia }, userAgent: '' },
    loadGalene: async () => { loads += 1; return kit.ServerConnection; },
    MediaStream: kit.MediaStream,
    fetch: scripted.fetch,
    createSocket: sockets.make,
    RTCPeerConnection: FakeRTCPeerConnection,
    timers,
    now: () => timers.now(),
    timeZone: 'America/Los_Angeles',
    locale: 'en-US',
    AudioContext: null,
  });
  await page.begin();
  await flush();
  return { page, root, document, galene: kit.galene, calls: scripted.calls, timers, sockets, loads: () => loads, motion };
}

const hook = (root, name) => root.querySelector(`[data-call="${name}"]`);
// The page shows these words; a key missing from a words file fails here instead of matching anything.
function assertShows(root, words) {
  assert.equal(typeof words, 'string', 'the words exist');
  assert.ok(words.length > 0, 'the words exist');
  assert.ok(root.textContent.includes(words), words);
}
const pills = (root) => root.querySelectorAll('.ocs__status-pill').map((pill) => pill.textContent.trim());
const lobbyStatus = (root) => root.querySelector('[id="callLobbyStatus"]')?.textContent ?? '';
const asks = (env, path) => env.calls.filter((call) => call.path === path);
async function press(element) {
  assert.ok(element, 'the button is on the page');
  element.click();
  await flush();
}

test('a Flask-only site sends nothing and says calls are off', async () => {
  const env = await open({ springEnabled: false });
  assert.equal(env.page.state, 'unavailable');
  assert.equal(env.calls.length, 0);
  assertShows(env.root, strings.text.turned_off);
});

test('a page opened without the invite in its link asks for the link and sends nothing', async () => {
  const env = await open({ hash: '' });
  assert.equal(env.page.state, 'no-invite');
  assert.equal(env.calls.length, 0);
  assert.match(env.root.textContent, /Open this page from the link in your invite/);
});

test('guest speakers turned off: the public settings say so, and the invite is never sent', async () => {
  const env = await open({ routes: spring({ settings: { media: 'galene', features: { 'guests.speakers-enabled': false } } }) });
  assert.equal(env.page.state, 'off');
  assert.equal(asks(env, '/api/calls/settings/public').length, 1);
  assert.equal(asks(env, '/api/calls/settings').length, 0, 'never the members-only settings');
  assert.equal(asks(env, '/api/calls/guests/invite-info').length, 0);
  assertShows(env.root, WORDS.guest.turned_off);
});

test('an ended or wrong invite reads the same, with no lobby', async () => {
  for (const refusal of [answer(401, { reason: 'INVITE_EXPIRED' }), answer(404, { reason: 'INVITE_EXPIRED' })]) {
    const env = await open({ routes: spring({ info: refusal }) });
    assert.equal(env.page.state, 'invalid');
    assert.equal(hook(env.root, 'lobby'), null);
    assert.match(env.root.textContent, /This invite has ended/);
  }
});

test('the lobby names the talk, the guest and the time, and the invite goes only in a request body', async () => {
  const env = await open();
  assert.equal(env.page.state, 'lobby');
  assert.equal(env.root.querySelector('h2').textContent, 'AP CSA');
  assert.equal(hook(env.root, 'guest-label').textContent, 'Guest · Dr. Priya Rao (UCSD)');
  assert.match(hook(env.root, 'guest-when').textContent, /2:00 PM to 2:45 PM/);
  assert.ok(hook(env.root, 'lobby'), 'the device check');
  assert.ok(hook(env.root, 'join'), 'Join');
  assert.deepEqual(asks(env, '/api/calls/guests/invite-info').map((call) => call.body), [{ token: TOKEN }]);
  assert.ok(env.calls.every((call) => !call.url.includes(TOKEN)), 'the token is never in an address');
  assert.ok(env.calls.every((call) => call.init.credentials === 'omit'), 'a guest page never sends a sign-in cookie');
});

test('with no teacher in the call the guest waits, asks again, and goes in when a teacher comes', async () => {
  const env = await open({ routes: spring({ join: [waitingForTeacher(), waitingForTeacher(), answer(200, GALENE_PASS)] }) });
  await press(hook(env.root, 'join'));
  assert.equal(env.page.state, 'waiting');
  assert.equal(lobbyStatus(env.root), strings.text.waiting_supervisor);
  assert.ok(pills(env.root).includes(strings.text.waiting_pill));
  assert.equal(env.loads(), 1, 'Galène\'s client loads before the join');
  assert.equal(env.galene.connections.length, 0, 'nothing connects while waiting');
  await env.timers.advance(strings.wait_retry_seconds * 1000);
  assert.equal(asks(env, '/api/calls/guests/join').length, 2, 'asked again after a wait');
  assert.equal(env.page.state, 'waiting');
  await env.timers.advance(strings.wait_retry_seconds * 1000 + 1000);
  await flush();
  assert.equal(asks(env, '/api/calls/guests/join').length, 3);
  assert.equal(env.galene.connections.length, 1, 'in with the present pass');
  const sc = env.galene.connections[0];
  assert.equal(sc.sent.find((message) => message.type === 'join')?.token, 'present-pass');
  sc.list({ 'guest-id': { name: 'Dr. Priya Rao (UCSD)', roles: ['ROLE_CALL_GUEST'], paused: false }, 'jm-id': { name: 'Mr. Mortensen', roles: ['ROLE_TEACHER'], paused: false, supervisor: true } });
  await flush();
  assert.equal(env.page.state, 'ready');
  assert.ok(env.motion.transitions.some((types) => types.includes('ocs-admit')), 'let in after waiting');
  assert.ok(env.calls.every((call) => !call.url.includes(TOKEN)));
  await env.timers.advance(60_000);
  assert.equal(asks(env, '/api/calls/guests/join').length, 3, 'no more asking once in');
});

test('with nothing to join, the page keeps its heading, so its main is still named', async () => {
  const pages = [
    await open({ hash: '' }),
    await open({ routes: spring({ settings: { media: 'galene', features: { 'guests.speakers-enabled': false } } }) }),
    await open({ routes: spring({ info: answer(410, { reason: 'INVITE_EXPIRED' }) }) }),
    await open({ routes: () => answer(500, null) }),
  ];
  assert.deepEqual(pages.map((env) => env.page.state), ['no-invite', 'off', 'invalid', 'trouble']);
  pages.forEach((env) => {
    const heading = env.root.querySelector('h2');
    assert.ok(heading, `${env.page.state}: a heading`);
    assert.equal(heading.id, 'guest-title', `${env.page.state}: the id the page's main is labelled by`);
    assert.equal(heading.textContent, WORDS.guest.page_title);
  });
});

// The public settings answer 429 (with Retry-After) the first time, then as usual.
function busyAtFirst(seconds) {
  const base = spring();
  let reads = 0;
  const routes = (method, path, call) => {
    if (method === 'GET' && path === '/api/calls/settings/public') {
      reads += 1;
      if (reads === 1) return answer(429, { reason: 'SLOW_DOWN' }, { 'Retry-After': String(seconds) });
    }
    return base(method, path, call);
  };
  return { routes, reads: () => reads };
}

test('a busy school at the start tries again by itself after the wait Spring asks for, as its words say', async () => {
  const busy = busyAtFirst(30);
  const env = await open({ routes: busy.routes });
  assert.equal(env.page.state, 'trouble');
  assertShows(env.root, WORDS.guest.busy);
  await env.timers.advance(29_000);
  assert.equal(busy.reads(), 1, 'it waits as long as Spring asked');
  await env.timers.advance(2_000);
  await flush();
  assert.equal(busy.reads(), 2);
  assert.equal(env.page.state, 'lobby');
});

test('Try again on a busy start asks once, and not again when the wait runs out', async () => {
  const busy = busyAtFirst(30);
  const env = await open({ routes: busy.routes });
  await press(hook(env.root, 'try-again'));
  assert.equal(busy.reads(), 2);
  assert.equal(env.page.state, 'lobby');
  await env.timers.advance(60_000);
  assert.equal(busy.reads(), 2, 'the waiting try was put away');
});

test('a page closed while a busy start waits asks nothing more', async () => {
  const busy = busyAtFirst(30);
  const env = await open({ routes: busy.routes });
  env.page.destroy();
  await env.timers.advance(60_000);
  assert.equal(busy.reads(), 1);
});

test('a busy school backs off: a 429 while waiting waits longer before asking again', async () => {
  const env = await open({ routes: spring({ join: [waitingForTeacher(), answer(429, { reason: 'SLOW_DOWN' }, { 'Retry-After': '30' }), waitingForTeacher()] }) });
  await press(hook(env.root, 'join'));
  await env.timers.advance(strings.wait_retry_seconds * 1000 + 1000);
  assert.equal(asks(env, '/api/calls/guests/join').length, 2);
  await env.timers.advance(20_000);
  assert.equal(asks(env, '/api/calls/guests/join').length, 2, 'Retry-After holds the next ask back');
  await env.timers.advance(12_000);
  assert.equal(asks(env, '/api/calls/guests/join').length, 3);
});

test('too early: the lobby says when the call opens and lets the guest in then', async () => {
  const early = { ...INFO, startsAt: '2026-12-17T23:00:00Z', endsAt: '2026-12-17T23:30:00Z', opensAt: '2026-12-17T22:45:00Z' };
  const env = await open({ routes: spring({ info: answer(200, early), join: [answer(409, { reason: 'INVITE_EARLY' }), answer(200, GALENE_PASS)] }) });
  await press(hook(env.root, 'join'));
  assert.equal(env.page.state, 'waiting');
  assert.match(lobbyStatus(env.root), /The call opens at 2:45 PM/);
  assert.ok(pills(env.root).includes('Opens at 2:45 PM'));
  await env.timers.advance(strings.wait_retry_seconds * 1000 + 1000);
  assert.equal(env.galene.connections.length, 1);
});

test('in the call: the stage and the guest\'s own controls, with no hand or reactions, and the teacher shown', async () => {
  const env = await open();
  await press(hook(env.root, 'join'));
  const sc = env.galene.connections[0];
  sc.list({ 'guest-id': { name: 'Dr. Priya Rao (UCSD)', roles: ['ROLE_CALL_GUEST'], paused: false }, 'jm-id': { name: 'Mr. Mortensen', roles: ['ROLE_TEACHER'], paused: false, supervisor: true } });
  sc.someoneJoins({ identity: 'jm-id', name: 'Mr. Mortensen', roles: ['ROLE_TEACHER'] });
  await flush();
  assert.equal(env.page.state, 'ready');
  assert.equal(hook(env.root, 'lobby'), null, 'the lobby has gone');
  assert.ok(hook(env.root, 'cells'), 'the stage');
  assert.ok(hook(env.root, 'mic') && hook(env.root, 'camera') && hook(env.root, 'share') && hook(env.root, 'leave'));
  assert.equal(hook(env.root, 'hand'), null);
  assert.equal(hook(env.root, 'react'), null);
  assert.equal(hook(env.root, 'guest-label').textContent, 'Guest · Dr. Priya Rao (UCSD)');
});

test('when the last teacher leaves, the guest goes back to the lobby and waits again', async () => {
  const env = await open({ routes: spring({ join: [answer(200, GALENE_PASS), waitingForTeacher()] }) });
  await press(hook(env.root, 'join'));
  env.galene.connections[0].list({ 'guest-id': { name: 'Dr. Priya Rao (UCSD)', roles: ['ROLE_CALL_GUEST'], paused: false } });
  await flush();
  env.galene.connections[0].kick('WAITING_FOR_SUPERVISOR');
  await flush();
  assert.equal(env.page.state, 'waiting');
  assert.ok(hook(env.root, 'lobby'));
  assertShows(env.root, WORDS.guest.sent_back);
  await env.timers.advance(strings.wait_retry_seconds * 1000 + 1000);
  assert.equal(asks(env, '/api/calls/guests/join').length, 2, 'asks again');
});

test('when the invite\'s time is up, the call ends for the guest with a thank-you', async () => {
  const env = await open();
  await press(hook(env.root, 'join'));
  env.galene.connections[0].list({ 'guest-id': { name: 'Dr. Priya Rao (UCSD)', roles: ['ROLE_CALL_GUEST'], paused: false } });
  await flush();
  env.galene.connections[0].kick('INVITE_EXPIRED');
  await flush();
  assert.equal(env.page.state, 'ended');
  assertShows(env.root, WORDS.guest.over);
  assert.equal(hook(env.root, 'rejoin'), null, 'no way back in once the time is up');
});

test('a dropped connection ends with Rejoin, which goes back through the lobby', async () => {
  const env = await open();
  await press(hook(env.root, 'join'));
  env.galene.connections[0].list({ 'guest-id': { name: 'Dr. Priya Rao (UCSD)', roles: ['ROLE_CALL_GUEST'], paused: false } });
  await flush();
  env.galene.connections[0].drop();
  await flush();
  assert.equal(env.page.state, 'ended');
  await press(hook(env.root, 'rejoin'));
  assert.equal(env.page.state, 'lobby');
  assert.ok(hook(env.root, 'lobby'));
});

test('mesh: the guest joins through the guest mesh routes with the key in the Authorization header, never in an address', async () => {
  const sockets = createFakeSocketMaker();
  const env = await open({ sockets, routes: spring({ settings: { media: 'mesh', features: { 'guests.speakers-enabled': true } }, info: answer(200, { ...INFO, media: 'mesh' }), join: answer(200, MESH_PASS), sockets }) });
  await press(hook(env.root, 'join'));
  await flush(12);
  assert.equal(env.loads(), 0, 'no Galène client under mesh');
  const mesh = env.calls.filter((call) => call.path.startsWith('/api/calls/guests/mesh/'));
  assert.ok(mesh.length >= 2, 'join and hello');
  assert.deepEqual(mesh[0].body, { token: 'mesh-pass' });
  mesh.forEach((call) => assert.equal(call.init.headers.Authorization, `Bearer ${KEY}`, call.path));
  assert.ok(env.calls.every((call) => !call.url.includes(KEY) && !call.url.includes(TOKEN)), 'no secret in an address');
  assert.equal(env.calls.filter((call) => /\/api\/calls\/41\//.test(call.path)).length, 0, 'never the members\' mesh routes');
  assert.equal(env.page.state, 'ready');
  assert.equal(sockets.last().topic.endsWith('inbox-guest'), true);
});

test('names, organizations and titles from Spring show as text, never as markup', async () => {
  const sneaky = { ...INFO, guestName: '<img src=x onerror=alert(1)>', organization: '<b>Org</b>', title: '<script>alert(2)</script>' };
  const env = await open({ routes: spring({ info: answer(200, sneaky) }) });
  assert.equal(env.root.querySelectorAll('img').length, 0);
  assert.equal(env.root.querySelectorAll('script').length, 0);
  assert.equal(env.root.querySelectorAll('b').filter((b) => b.textContent === 'Org').length, 0);
  assert.equal(hook(env.root, 'guest-label').textContent, 'Guest · <img src=x onerror=alert(1)> (<b>Org</b>)');
  assert.equal(env.root.querySelector('h2').textContent, '<script>alert(2)</script>');
});

test('destroy lets go of the call, the waiting loop and every timer', async () => {
  const env = await open({ routes: spring({ join: waitingForTeacher() }) });
  await press(hook(env.root, 'join'));
  env.page.destroy();
  const before = asks(env, '/api/calls/guests/join').length;
  await env.timers.advance(120_000);
  assert.equal(asks(env, '/api/calls/guests/join').length, before);
  assert.equal(env.timers.waiting, 0);
});
