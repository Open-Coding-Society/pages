import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallsApi, CallsApiError } from '../js/calls-api.js';
import { CONFIG, answer, scriptedFetch } from './helpers.mjs';

const ROOM = { id: 7, state: 'IDLE', title: 'Team Turing', contextType: 'GROUP', contextKey: '12', purpose: 'meeting', participantCount: 0 };

function apiWith(route) {
  const scripted = scriptedFetch(CONFIG.javaURI, route);
  return { api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }), calls: scripted.calls };
}

test('opening a room posts the place with the sign-in cookie and the X-Origin header', async () => {
  const { api, calls } = apiWith(() => answer(200, ROOM));
  const room = await api.open({ contextType: 'GROUP', contextKey: '12', purpose: 'standup' });
  assert.deepEqual(room, ROOM);
  const [call] = calls;
  assert.equal(call.url, 'http://localhost:8585/api/calls');
  assert.equal(call.method, 'POST');
  assert.deepEqual(call.body, { contextType: 'GROUP', contextKey: '12', purpose: 'standup' });
  assert.equal(call.init.credentials, 'include');
  assert.equal(call.init.headers['X-Origin'], 'client');
  assert.equal(call.init.headers['Content-Type'], 'application/json');
});

test('a link without a purpose leaves it to Spring', async () => {
  const { api, calls } = apiWith(() => answer(200, ROOM));
  await api.open({ contextType: 'DM', contextKey: '34', purpose: null });
  assert.deepEqual(calls[0].body, { contextType: 'DM', contextKey: '34' });
});

test('reading a room and asking for a token use its id', async () => {
  const { api, calls } = apiWith((method, path) => (path.endsWith('/token')
    ? answer(200, { url: 'ws://localhost:8443/ws', group: 'ocs/call-7', token: 'pass', expiresIn: 60, canModerate: true })
    : answer(200, ROOM)));
  await api.get(7);
  const token = await api.token(7);
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), ['GET /api/calls/7', 'POST /api/calls/7/token']);
  assert.equal(calls[0].init.body, undefined);
  assert.deepEqual(token, { url: 'ws://localhost:8443/ws', group: 'ocs/call-7', token: 'pass', expiresIn: 60, canModerate: true });
});

test('a refusal keeps Spring\'s reason and status', async () => {
  const { api } = apiWith(() => answer(403, { reason: 'WAITING_FOR_SUPERVISOR' }));
  await assert.rejects(api.token(7), (error) => error instanceof CallsApiError
    && error.status === 403 && error.reason === 'WAITING_FOR_SUPERVISOR' && error.retryAfter === null);
});

test('a 503 keeps how many seconds Spring says to wait', async () => {
  const { api } = apiWith(() => answer(503, { reason: 'MEDIA_UNAVAILABLE' }, { 'Retry-After': '30' }));
  await assert.rejects(api.token(7), (error) => error.status === 503 && error.reason === 'MEDIA_UNAVAILABLE' && error.retryAfter === 30);
});

test('an answer that is not JSON still fails with its status', async () => {
  const { api } = apiWith(() => answer(502, '<html>Bad gateway</html>'));
  await assert.rejects(api.get(7), (error) => error.status === 502 && error.reason === null);
});

test('no answer at all is status 0', async () => {
  const { api } = apiWith(() => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(api.get(7), (error) => error instanceof CallsApiError && error.status === 0 && error.reason === 'NETWORK');
});

test('moderation posts to the participant\'s route and resolves on 204', async () => {
  const { api, calls } = apiWith(() => answer(204));
  assert.equal(await api.pause(7, 'Ab_-9'), undefined);
  await api.resume(7, 'Ab_-9');
  await api.remove(7, 'Ab_-9');
  await api.end(7);
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), [
    'POST /api/calls/7/participants/Ab_-9/pause',
    'POST /api/calls/7/participants/Ab_-9/resume',
    'POST /api/calls/7/participants/Ab_-9/remove',
    'POST /api/calls/7/end',
  ]);
});

test('an identity outside Spring\'s pattern never reaches the network', async () => {
  const { api, calls } = apiWith(() => answer(204));
  for (const identity of ['../end', 'a/b', '', 'x'.repeat(65), 'a b']) {
    assert.throws(() => api.pause(7, identity), TypeError, identity);
  }
  assert.equal(calls.length, 0);
});

test('ids must be positive whole numbers', async () => {
  const { api, calls } = apiWith(() => answer(200, ROOM));
  for (const id of ['7', 0, -1, 1.5, NaN, null]) assert.throws(() => api.get(id), TypeError, String(id));
  assert.equal(calls.length, 0);
});

test('the request options are copied, never changed', async () => {
  const options = structuredClone(CONFIG.fetchOptions);
  const scripted = scriptedFetch(CONFIG.javaURI, () => answer(200, ROOM));
  const api = new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: options, fetch: scripted.fetch });
  await api.open({ contextType: 'GROUP', contextKey: '12' });
  assert.deepEqual(options, CONFIG.fetchOptions);
});

test('a body that can\'t be read is a CallsApiError too', async () => {
  const broken = (status) => ({ ok: status < 300, status, headers: { get: () => null }, text: async () => { throw new TypeError('network error'); } });
  const ok = apiWith(() => broken(200)).api;
  await assert.rejects(ok.get(7), (error) => error instanceof CallsApiError && error.status === 0 && error.reason === 'NETWORK' && error.cause instanceof TypeError);
  const refused = apiWith(() => broken(403)).api;
  await assert.rejects(refused.get(7), (error) => error instanceof CallsApiError && error.status === 403 && error.reason === null);
});

test('settings, public settings and the live calls are plain reads', async () => {
  const { api, calls } = apiWith(() => answer(200, { media: 'mesh', features: {} }));
  await api.settings();
  await api.publicSettings();
  await api.live();
  await api.live('csa');
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), [
    'GET /api/calls/settings', 'GET /api/calls/settings/public', 'GET /api/calls/live', 'GET /api/calls/live?course=CSA',
  ]);
  assert.throws(() => api.live('c$a'), TypeError);
});

test('a relay message posts the call, its channel, payload and who it is for', async () => {
  const { api, calls } = apiWith(() => answer(204));
  await api.relay(7, 'hand', { action: 'raise' });
  await api.relay(7, 'hand', { action: 'lower', identity: 'ada-1' }, 'ada-1');
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), ['POST /api/calls/relay', 'POST /api/calls/relay']);
  assert.deepEqual(calls[0].body, { callId: 7, channel: 'hand', payload: { action: 'raise' } });
  assert.deepEqual(calls[1].body, { callId: 7, channel: 'hand', payload: { action: 'lower', identity: 'ada-1' }, to: 'ada-1' });
  assert.throws(() => api.relay(7, 'Hand!', {}), TypeError);
});

test('the room display: show, show only and hide a person, and the presenter allows or leaves', async () => {
  const { api, calls } = apiWith((method, path) => (path.endsWith('/allow') ? answer(200, { pass: null }) : answer(204)));
  await api.show(7, 'ada-1');
  await api.showOnly(7, 'ada-1');
  await api.hide(7, 'ada-1');
  assert.deepEqual(await api.allowDisplay(7), { pass: null });
  await api.leaveDisplay(7);
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), [
    'POST /api/calls/7/participants/ada-1/show', 'POST /api/calls/7/participants/ada-1/show-only',
    'POST /api/calls/7/participants/ada-1/hide', 'POST /api/calls/7/display/allow', 'POST /api/calls/7/display/leave',
  ]);
});

test('a share-only join says so', async () => {
  const { api, calls } = apiWith(() => answer(200, { connection: 'c2' }));
  await api.meshJoin(7, 'pass', { shareOnly: true });
  assert.deepEqual(calls[0].body, { token: 'pass', shareOnly: true });
  await api.meshJoin(7, 'pass');
  assert.deepEqual(calls[1].body, { token: 'pass' });
});

test('a guest page signals through its own routes with its key in a header', async () => {
  const { api, calls } = apiWith(() => answer(204));
  const guest = api.with({ routeBase: `${CONFIG.javaURI}/api/calls/guests/mesh`, headers: { Authorization: 'Bearer guest-key' } });
  await guest.meshHello(7, 'c1');
  await guest.meshBeat(7, 'c1');
  await guest.meshLeave(7, 'c1', { keepalive: true });
  assert.deepEqual(calls.map((c) => c.path), ['/api/calls/guests/mesh/hello', '/api/calls/guests/mesh/beat', '/api/calls/guests/mesh/leave']);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer guest-key');
  assert.equal(calls[0].init.headers['X-Origin'], 'client');
  assert.equal(calls[2].init.keepalive, true);
  await api.meshHello(7, 'c1');
  assert.equal(calls.at(-1).path, '/api/calls/7/mesh/hello');
  assert.equal(calls.at(-1).init.headers.Authorization, undefined);
  assert.throws(() => api.with({ routeBase: 'https://evil.example/mesh' }), TypeError);
});

test('Calls home reads who is signed in and their groups from Spring\'s own routes', async () => {
  const { api, calls } = apiWith((method, path) => answer(200, path === '/api/person/get' ? { id: 5, name: 'Ada' } : [{ id: 12, name: 'Team Turing' }]));
  assert.deepEqual(await api.me(), { id: 5, name: 'Ada' });
  assert.deepEqual(await api.groupsOf(5), [{ id: 12, name: 'Team Turing' }]);
  assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), ['GET /api/person/get', 'GET /api/groups/person/5']);
  assert.throws(() => api.groupsOf('5/../x'), TypeError);
});
