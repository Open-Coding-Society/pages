// The call page when the browsers carry the video (Spring's calls.media=mesh): no Galène client is
// loaded, Join goes through the mesh routes with the real CallsApi, the call shows on the stage
// with its controls, and Spring's refusals of a mesh join land where they would for a pass.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallPage } from '../js/call-page.js';
import { CallStage } from '../js/call-stage.js';
import { allowPlayback, createFakeGalene } from './fake-galene.mjs';
import { FakeRTCPeerConnection, createFakeSocketMaker, flush, manualMeshTimers } from './fake-mesh.mjs';
import { CONFIG, answer, readStrings, scriptedFetch } from './helpers.mjs';

const ROOM = Object.freeze({ id: 7, state: 'IDLE', title: 'Team Turing', contextType: 'DM', contextKey: '34', purpose: 'meeting', participantCount: 0, paused: false, media: 'mesh' });
const TOKEN = Object.freeze({ url: 'mesh', group: '7', token: 'pass', expiresIn: 60, canModerate: false, media: 'mesh', iceServers: [{ urls: 'stun:stun.example.test' }] });
const JOINED = Object.freeze({
  connection: 'conn-me', identity: 'me-id', inbox: 'inbox-me', heartbeatSeconds: 10,
  peers: [{ connection: 'conn-ada', identity: 'ada-id', state: { muted: false, camera: null, screen: null } }],
  people: { 'me-id': { name: 'Me Myself', roles: [], paused: false }, 'ada-id': { name: 'Ada Lovelace', roles: [], paused: false } },
});

async function open(overrides = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene();
  allowPlayback(document, kit.galene);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const sockets = createFakeSocketMaker();
  const routes = (method, path) => {
    const key = `${method} ${path}`;
    if (overrides[key]) return overrides[key]();
    if (key === 'POST /api/calls') return answer(200, ROOM);
    if (key === 'POST /api/calls/7/token') return answer(200, TOKEN);
    if (key === 'POST /api/calls/7/mesh/join') return answer(200, JOINED);
    if (key === 'POST /api/calls/7/mesh/hello') {
      queueMicrotask(() => sockets.last()?.emit({ type: 'hello' }));
      return answer(204);
    }
    if (method === 'POST' && path.startsWith('/api/calls/7/')) return answer(204);
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const strings = readStrings();
  let loads = 0;
  FakeRTCPeerConnection.made = [];
  const page = new CallPage({
    root,
    strings,
    config: CONFIG,
    richText: { renderRichMessage() {}, createRichComposer() {} },
    embed: { mountGroupChat: async () => ({ destroy() {} }), mountConversation: async () => ({ destroy() {} }) },
    search: '?dm=34',
    navigator: { mediaDevices: kit.devices },
    loadGalene: async () => { loads += 1; return kit.ServerConnection; },
    MediaStream: kit.MediaStream,
    fetch: scripted.fetch,
    timers: { set: () => 0, clear() {} },
    createSocket: sockets.make,
    RTCPeerConnection: FakeRTCPeerConnection,
    meshTimers: manualMeshTimers(),
    keyTarget: document,
  });
  await page.begin();
  await settle();
  return { page, root, document, calls: scripted.calls, sockets, loads: () => loads, t: strings.text, strings };
}

async function join(env) {
  env.root.querySelector('[data-call="join"]').click();
  await flush();
  await settle();
}

const callouts = (root) => root.querySelectorAll('.ocs__callout').map((callout) => callout.textContent);

test('a mesh room never loads Galène\'s client', async () => {
  const env = await open();
  assert.equal(env.page.state, 'lobby');
  assert.equal(env.loads(), 0);
});

test('Join goes through the mesh routes and puts the call on the stage', async () => {
  const env = await open();
  await join(env);

  assert.equal(env.page.state, 'ready');
  const joinRequest = env.calls.find((call) => call.path === '/api/calls/7/mesh/join');
  assert.deepEqual(joinRequest.body, { token: 'pass' });
  assert.equal(joinRequest.init.headers['X-Origin'], 'client');
  assert.equal(env.sockets.last().uri, CONFIG.javaWebSocketURI);
  assert.equal(env.sockets.last().topic, '/topic/call-mesh/inbox-me');
  // Ada, already there, was called with the pass's STUN servers.
  assert.deepEqual(FakeRTCPeerConnection.made[0].config, { iceServers: TOKEN.iceServers });
  const offer = env.calls.find((call) => call.path === '/api/calls/7/mesh/signal');
  assert.equal(offer.body.to, 'conn-ada');
  assert.equal(offer.body.signal.description.type, 'offer');
  // Both people show, with the controls.
  assert.equal(env.root.querySelectorAll('.ocs__grid-cell').length, 2);
  assert.ok(env.root.querySelector('[data-call="leave"]'));
});

test('Leave tells Spring and offers Rejoin', async () => {
  const env = await open();
  await join(env);
  env.root.querySelector('[data-call="leave"]').click();
  await flush();

  assert.equal(env.page.state, 'ended');
  assert.ok(env.calls.some((call) => call.path === '/api/calls/7/mesh/leave' && call.body.connection === 'conn-me'));
  assert.ok(env.root.querySelector('[data-call="rejoin"]'));
});

test('a full call stays in the lobby and says so', async () => {
  const env = await open({ 'POST /api/calls/7/token': () => answer(403, { reason: 'ROOM_FULL' }) });
  await join(env);

  assert.equal(env.page.state, 'lobby');
  assert.ok(env.root.textContent.includes(env.t.room_full));
  assert.ok(env.root.querySelector('[data-call="join"]'));
});

test('a mesh join Spring holds back waits in the lobby, like a refused pass', async () => {
  const env = await open({ 'POST /api/calls/7/mesh/join': () => answer(403, { reason: 'WAITING_FOR_SUPERVISOR' }) });
  await join(env);

  assert.equal(env.page.state, 'waiting');
  assert.ok(env.root.textContent.includes(env.t.waiting_supervisor));
  assert.equal(env.sockets.last().disconnected, true);
});

test('a removed person\'s mesh join is refused for the page', async () => {
  const env = await open({ 'POST /api/calls/7/mesh/join': () => answer(403, { reason: 'REMOVED' }) });
  await join(env);

  assert.equal(env.page.state, 'refused');
  assert.deepEqual(callouts(env.root), [env.t.removed]);
});

test('leaving the page leaves the call', async () => {
  const env = await open();
  await join(env);
  env.page.destroy();
  await flush();

  assert.ok(env.calls.some((call) => call.path === '/api/calls/7/mesh/leave'));
  assert.equal(env.sockets.last().disconnected, true);
});


const pressed = (env, hook) => env.root.querySelector(`[data-call="${hook}"]`).getAttribute('aria-pressed');
const lastBody = (env, route) => env.calls.filter((call) => call.path === `/api/calls/7/mesh/${route}`).at(-1)?.body;

test('your own shared screen never plays back on your page (no mirror of the call); Stop sharing ends it', async () => {
  const env = await open();
  await join(env);
  env.root.querySelector('[data-call="share"]').click();
  await flush();
  await settle();

  const screens = env.root.querySelector('[data-call="screens"]');
  assert.ok(screens.querySelector('[data-call="own-screen"]').textContent.includes(env.t.you_are_sharing));
  assert.equal(screens.querySelectorAll('video').length, 0);
  assert.equal(pressed(env, 'share'), 'true');

  env.root.querySelector('[data-call="stop-share"]').click();
  await flush();
  assert.equal(env.root.querySelector('[data-call="own-screen"]'), null);
  assert.equal(pressed(env, 'share'), 'false');
  assert.equal(lastBody(env, 'state').screen, null);
});

test('someone else\'s screen plays with Full screen', () => {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  const strings = readStrings();
  const stage = new CallStage({ root, strings, timers: { set: () => 0, clear() {} } });
  const stream = { id: 'screen-1' };
  stage.render({ people: [], screens: [{ identity: 'ada-id', name: 'Ada', isSelf: false, stream }] });
  const video = root.querySelector('[data-call="screen"]').querySelector('video');
  assert.equal(video.srcObject, stream);
  let full = 0;
  video.requestFullscreen = async () => { full += 1; };
  root.querySelector('[data-call="full-screen"]').click();
  assert.equal(full, 1);
});

test('Raise hand and React reach the others and show on your own cell and in People', async () => {
  const env = await open();
  await join(env);
  env.root.querySelector('[data-call="hand"]').click();
  await flush();
  assert.equal(pressed(env, 'hand'), 'true');
  assert.equal(lastBody(env, 'state').hand, true);
  const people = env.root.querySelector('[data-call="people"]');
  assert.ok(people.textContent.includes(env.t.hand_raised));

  env.root.querySelector('[data-reaction="clap"]').click();
  await flush();
  assert.equal(lastBody(env, 'react').reaction, 'clap');
  const mine = env.root.querySelector('[data-identity="me-id"]');
  assert.equal(mine.querySelector('[data-call="reaction"]').textContent, env.strings.reactions.clap);
});

test('a classmate raising their hand is said at the top, and they move first in People', async () => {
  const env = await open();
  await join(env);
  env.sockets.last().emit({ type: 'state', connection: 'conn-ada', state: { muted: false, camera: null, screen: null, hand: true } });
  await flush();
  assert.ok(env.root.querySelector('[data-call="notices"]').textContent.includes('Ada Lovelace raised their hand.'));
  const rows = env.root.querySelector('[data-call="people"]').querySelectorAll('[data-person]');
  assert.equal(rows[0].dataset.person, 'ada-id');
});

test('Alt+A, Alt+V and Alt+Y work as in Zoom, but not while typing in the chat', async () => {
  const env = await open();
  await join(env);
  const before = pressed(env, 'mic');
  env.document.dispatchEvent(fakeEvent('keydown', { altKey: true, code: 'KeyA', target: env.document.body }));
  await flush();
  assert.notEqual(pressed(env, 'mic'), before);

  const box = env.document.createElement('textarea');
  env.document.dispatchEvent(fakeEvent('keydown', { altKey: true, code: 'KeyY', target: box }));
  await flush();
  assert.equal(pressed(env, 'hand'), 'false');
  env.document.dispatchEvent(fakeEvent('keydown', { altKey: true, code: 'KeyY', target: env.document.body }));
  await flush();
  assert.equal(pressed(env, 'hand'), 'true');

  env.page.destroy();
  env.document.dispatchEvent(fakeEvent('keydown', { altKey: true, code: 'KeyY', target: env.document.body }));
});

test('the toolbar counts how long you have been in the call', async () => {
  const env = await open();
  await join(env);
  assert.ok(env.root.querySelector('[data-call="timer"]').textContent.includes('0:00'));
});
