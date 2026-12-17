// The call page when the browsers carry the video (Spring's calls.media=mesh): no Galène client is
// loaded, Join goes through the mesh routes with the real CallsApi, the call shows on the stage
// with its controls, and Spring's refusals of a mesh join land where they would for a pass.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallPage } from '../js/call-page.js';
import { allowPlayback, createFakeGalene } from './fake-galene.mjs';
import { FakeRTCPeerConnection, createFakeSocketMaker, flush, manualMeshTimers } from './fake-mesh.mjs';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';
import { sourceModule } from './page-harness.mjs';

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
    if (key === 'GET /api/calls/settings') return answer(200, { media: 'mesh', mediaConfigured: false, features: {} });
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
    registry: readRegistry(),
    importModule: sourceModule,
  });
  await page.begin();
  await settle();
  const reasons = Object.fromEntries(readRegistry().reasons.map(({ entry }) => [entry.code, entry]));
  return { page, root, calls: scripted.calls, sockets, loads: () => loads, t: strings.text, reasons };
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
  // Both people show, with the controls; under mesh, Tools can turn off everyone's video to you.
  assert.equal(env.root.querySelector('[data-call="cells"]').querySelectorAll('figure.ocs__pane').length, 2);
  assert.ok(env.root.querySelector('[data-call="leave"]'));
  assert.ok(env.root.querySelector('[data-call="incoming-video"]'));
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
  assert.ok(env.root.textContent.includes(env.reasons.ROOM_FULL.text), 'the ROOM_FULL reason file\'s words');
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

