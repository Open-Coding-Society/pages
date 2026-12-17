// The whole call page on the Messages system's fake DOM, with a fake Galène and a scripted Spring:
// what it shows for each answer, the lobby, the call, a pause and the way back in, the moderator's
// tools, and that leaving the page takes back everything it started.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallPage } from '../js/call-page.js';
import { allowPlayback, createFakeGalene, mediaError } from './fake-galene.mjs';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';

const ROOM = Object.freeze({ id: 7, state: 'IDLE', title: 'Team Turing', contextType: 'GROUP', contextKey: '12', purpose: 'meeting', participantCount: 0, paused: false });
const TOKEN = Object.freeze({ url: 'ws://localhost:8443/ws', group: 'ocs/call-7', token: 'pass', expiresIn: 60, canModerate: false });
const TEACHER = ['ROLE_TEACHER'];
const ME = Object.freeze({ 'me-id': { name: 'Me Myself', roles: [], paused: false } });

// Each answer in a list is used once, then the last one repeats.
function spring(overrides = {}) {
  const queues = Object.fromEntries(Object.entries(overrides).map(([key, value]) => [key, [].concat(value)]));
  return (method, path) => {
    const key = `${method} ${path}`;
    if (queues[key]) {
      const queue = queues[key];
      const next = queue.length > 1 ? queue.shift() : queue[0];
      return typeof next === 'function' ? next() : next;
    }
    if (key === 'POST /api/calls') return answer(200, ROOM);
    if (key === 'GET /api/calls/settings') return answer(200, { media: 'galene', mediaConfigured: true, features: {} });
    if (key === 'POST /api/calls/7/token') return answer(200, TOKEN);
    if (method === 'POST' && path.startsWith('/api/calls/7/')) return answer(204);
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

const moderator = (overrides = {}) => spring({ 'POST /api/calls/7/token': answer(200, { ...TOKEN, canModerate: true }), ...overrides });

function fakeEmbed() {
  const mounts = [];
  const mount = (kind) => async (element, options) => {
    const handle = { kind, element, options, destroyed: false, state: 'ready' };
    handle.destroy = () => { handle.destroyed = true; };
    mounts.push(handle);
    return handle;
  };
  return { mountGroupChat: mount('group'), mountConversation: mount('dm'), mounts };
}

function manualTimers() {
  const pending = new Map();
  let next = 0;
  return {
    set: (fn, ms) => { next += 1; pending.set(next, { fn, ms }); return next; },
    clear: (id) => { pending.delete(id); },
    pending,
    async runAll() {
      const due = [...pending.entries()];
      pending.clear();
      due.forEach(([, { fn }]) => fn());
      await settle();
      await settle();
    },
  };
}

async function open({
  search = '?group=12', springEnabled = true, failures, holdDevices = false, holdJoins = false, routes = spring(), canShare = true, embed = fakeEmbed(), strings = readStrings(),
  motion = null, windowTarget = null, deviceList = null, userAgent = '',
} = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ failures, holdDevices, holdJoins });
  allowPlayback(document, kit.galene);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const timers = manualTimers();
  let loads = 0;
  const mediaDevices = canShare ? { ...kit.devices } : { getUserMedia: kit.devices.getUserMedia };
  if (deviceList) mediaDevices.enumerateDevices = async () => deviceList;
  const page = new CallPage({
    root,
    strings,
    config: { ...CONFIG, springEnabled },
    richText: { renderRichMessage() {}, createRichComposer() {} },
    embed,
    search,
    navigator: { mediaDevices, userAgent },
    loadGalene: async () => { loads += 1; return kit.ServerConnection; },
    MediaStream: kit.MediaStream,
    fetch: scripted.fetch,
    timers,
    registry: readRegistry(),
    motion,
    ...(windowTarget ? { windowTarget } : {}),
  });
  // CallPage.start is `new` and then begin(); a test with held devices needs the page while
  // begin() still waits for them.
  const begun = page.begin();
  if (!holdDevices) await begun;
  await settle();
  const reasons = Object.fromEntries(readRegistry().reasons.map(({ entry }) => [entry.code, entry]));
  return { page, begun, root, galene: kit.galene, calls: scripted.calls, loads: () => loads, embed, timers, t: strings.text, strings, reasons };
}

const hook = (root, name) => root.querySelector(`[data-call="${name}"]`);
const sc = (env) => env.galene.connections.at(-1);
const cameraUp = (env) => Object.values(sc(env).up).find((c) => c.label === 'camera');

async function click(element) {
  assert.ok(element, 'the button is on the page');
  element.click();
  await settle();
  await settle();
}

// Join, and Spring names you, as CallDirectory does once Galène lets you in.
async function joinCall(options = {}) {
  const env = await open(options);
  await click(hook(env.root, 'join'));
  sc(env).list({ ...ME });
  await settle();
  return env;
}

// Each person's tile on the stage: the grammar's pane, named by whose it is.
const cells = (root) => hook(root, 'cells')?.querySelectorAll('figure.ocs__pane') ?? [];
// A person's cell on the stage (People's buttons carry data-identity too).
const cellOf = (root, identity) => hook(root, 'cells')?.querySelector(`[data-identity="${identity}"]`) ?? null;
const pills = (element) => element.querySelectorAll('.ocs__status-pill').map((pill) => pill.textContent);
const callouts = (root) => root.querySelectorAll('.ocs__callout').map((callout) => callout.textContent);
const roomWith = (participantCount, paused = false) => answer(200, { ...ROOM, state: 'LIVE', participantCount, paused });
const tokenAsks = (env) => env.calls.filter((c) => c.path === '/api/calls/7/token').length;

test('a Flask-only site sends nothing to Spring and says calls are off', async () => {
  const env = await open({ springEnabled: false });
  assert.equal(env.page.state, 'unavailable');
  assert.equal(env.calls.length, 0);
  assert.equal(env.loads(), 0);
  assert.deepEqual(callouts(env.root), [env.t.turned_off]);
});

test('a link with a malformed room says where calls start, and asks Spring nothing', async () => {
  const env = await open({ search: '?group=abc' });
  assert.equal(env.page.state, 'no-room');
  assert.equal(env.calls.length, 0);
  assert.equal(env.root.querySelector('a.ocs__btn').getAttribute('href'), '/dm');
  assert.equal(env.root.querySelector('h2').textContent, env.t.page_title);
});

test('/calls/ with no room opens Calls home', async () => {
  const env = await open({ search: '' });
  assert.equal(env.page.state, 'home');
  assert.equal(env.root.querySelector('h2').textContent, env.t.home_title);
  assert.ok(env.calls.some((c) => c.path === '/api/person/get'));
});

test('a running call opens by its id, and the page takes its room\'s place', async () => {
  const env = await open({ search: '?call=7', routes: spring({ 'GET /api/calls/7': answer(200, ROOM) }) });
  assert.equal(env.page.state, 'lobby');
  assert.ok(!env.calls.some((c) => c.method === 'POST' && c.path === '/api/calls'), 'nothing is opened');
  assert.equal(env.embed.mounts[0].options.groupId, 12);
  assert.equal(env.root.querySelector('h2').textContent, 'Team Turing');
});

test('signed out shows the sign-in link and never loads Galène', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls': answer(401, { reason: 'unauthorized' }) }) });
  assert.equal(env.page.state, 'signed-out');
  assert.equal(env.root.querySelector('a.ocs__btn').getAttribute('href'), '/login');
  assert.equal(env.loads(), 0);
});

test('Spring with calls off reads as unavailable', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls': answer(404, { reason: 'calls_disabled' }) }) });
  assert.equal(env.page.state, 'unavailable');
  assert.ok(callouts(env.root).includes(env.t.unavailable));
});

test('someone outside the group is told only members can join', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls': answer(403, { reason: 'NOT_A_MEMBER' }) }) });
  assert.equal(env.page.state, 'refused');
  assert.ok(callouts(env.root).includes(env.t.not_a_member));
});

test('the lobby opens the group\'s room, names it and previews the camera', async () => {
  const env = await open({ search: '?group=12&purpose=standup' });
  assert.equal(env.page.state, 'lobby');
  assert.equal(env.loads(), 1);
  assert.deepEqual(env.calls[0].body, { contextType: 'GROUP', contextKey: '12', purpose: 'standup' });
  assert.equal(env.root.querySelector('h2').textContent, 'Team Turing');
  assert.equal(env.root.querySelector('h1'), null, 'a site-wide Calendar rule hides h1s');
  assert.equal(env.root.getAttribute('data-call'), 'page', 'the grammar\'s press scope');
  const preview = env.root.querySelector('video');
  assert.ok(preview.classList.contains('ocs__pane-media'));
  assert.equal(preview.srcObject.getVideoTracks()[0], env.galene.previews.find((track) => track.kind === 'video'));
  assert.equal(preview.getAttribute('playsinline'), '');
  assert.equal(hook(env.root, 'join').textContent, env.t.join);
  assert.equal(env.galene.connections.length, 0, 'nothing connects before Join');
});

test('turning the camera off in the lobby stops it and says so', async () => {
  const env = await open();
  const video = env.galene.previews.find((track) => track.kind === 'video');
  await click(hook(env.root, 'lobby-camera'));
  assert.equal(video.stopped, true);
  assert.equal(env.root.querySelector('video'), null);
  assert.equal(env.root.querySelector('abbr.ocs__avatar').getAttribute('title'), env.t.camera_off);
  assert.equal(hook(env.root, 'lobby-camera').getAttribute('aria-pressed'), 'false');
  await click(hook(env.root, 'lobby-camera'));
  assert.ok(env.root.querySelector('video'), 'and comes back on');
  assert.equal(hook(env.root, 'lobby-camera').getAttribute('aria-pressed'), 'true');
});

test('deniedCameraStillJoinsListenOnly', async () => {
  const denied = mediaError('NotAllowedError');
  const env = await joinCall({ failures: { camera: denied, microphone: denied } });
  assert.equal(env.page.state, 'ready');
  assert.equal(cameraUp(env), undefined, 'nothing to send');
  assert.equal(hook(env.root, 'mic').getAttribute('aria-pressed'), 'false');
});

test('the lobby says when there is no camera or microphone, in its reason file\'s words', async () => {
  const denied = mediaError('NotFoundError');
  const env = await open({ failures: { camera: denied, microphone: denied } });
  assert.ok(env.root.textContent.includes(env.reasons.MEDIA_NOT_FOUND.text));
  assert.equal(hook(env.root, 'join').disabled, false, 'you can still join and listen');
});

test('a blocked camera says how to unblock it in this browser, and Join without camera joins', async () => {
  const denied = mediaError('NotAllowedError');
  const chrome = 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  const env = await open({ failures: { camera: denied }, userAgent: chrome });
  assert.ok(env.root.textContent.includes(env.reasons.MEDIA_BLOCKED.text));
  assert.equal(hook(env.root, 'media-help').textContent, env.reasons.MEDIA_BLOCKED.steps.chrome);
  await click(hook(env.root, 'join-without-camera'));
  assert.equal(env.page.state, 'ready');
  assert.equal(cameraUp(env).stream.getVideoTracks().length, 0, 'the microphone goes, no camera');
});

test('a camera another app holds offers Try again, which asks for it again', async () => {
  const env = await open({ failures: { camera: mediaError('NotReadableError') } });
  assert.ok(env.root.textContent.includes(env.reasons.MEDIA_IN_USE.text));
  env.galene.failures.camera = null;
  await click(hook(env.root, 'try-devices'));
  assert.ok(env.root.querySelector('video'), 'the camera opened');
  assert.ok(!env.root.textContent.includes(env.reasons.MEDIA_IN_USE.text));
});

test('the lobby lists the cameras and microphones, and a picked camera opens by its id', async () => {
  const deviceList = [
    { kind: 'videoinput', deviceId: 'cam-1', label: 'FaceTime HD Camera' },
    { kind: 'videoinput', deviceId: 'cam-2', label: 'USB Camera' },
    { kind: 'audioinput', deviceId: 'mic-1', label: '' },
  ];
  const env = await open({ deviceList });
  const cameras = hook(env.root, 'pick-videoinput');
  assert.deepEqual(cameras.querySelectorAll('option').map((option) => option.textContent), ['FaceTime HD Camera', 'USB Camera']);
  assert.deepEqual(hook(env.root, 'pick-audioinput').querySelectorAll('option').map((option) => option.textContent), [`${env.t.mic_picker} 1`]);
  assert.equal(hook(env.root, 'pick-audiooutput'), null, 'no speaker picker where sound can\'t be sent to one');
  cameras.value = 'cam-2';
  cameras.dispatchEvent(fakeEvent('change'));
  await settle();
  await settle();
  assert.deepEqual(env.galene.asked.at(-1).video.deviceId, { exact: 'cam-2' });
});

test('Join connects to Galène with Spring\'s pass and sends the lobby\'s camera and microphone', async () => {
  const env = await joinCall();
  assert.equal(env.page.state, 'ready');
  const join = sc(env).sent.find((m) => m.type === 'join');
  assert.equal(sc(env).url, TOKEN.url);
  assert.deepEqual([join.group, join.token], [TOKEN.group, TOKEN.token]);
  const [audio, video] = env.galene.previews;
  assert.deepEqual(cameraUp(env).stream.getTracks(), [audio, video]);
  assert.equal(hook(env.root, 'lobby'), null, 'the lobby is gone');
});

test('waitingRetriesUntilAllowed', async () => {
  const env = await open({
    routes: spring({
      'POST /api/calls/7/token': [answer(403, { reason: 'WAITING_FOR_SUPERVISOR' }), answer(200, TOKEN)],
      'GET /api/calls/7': [roomWith(1), roomWith(2)], // a teacher arrives
    }),
  });
  await click(hook(env.root, 'join'));
  assert.equal(env.page.state, 'waiting');
  assert.ok(env.root.textContent.includes(env.t.waiting_supervisor));
  assert.ok(env.root.querySelector('video'), 'the preview stays while waiting');
  assert.equal([...env.timers.pending.values()][0].ms, env.strings.wait_retry_seconds * 1000);
  await env.timers.runAll();
  assert.equal(env.page.state, 'ready');
  assert.equal(tokenAsks(env), 2);
});

// Every refused token is a red "403" line in the browser's console, so while nobody comes or
// goes the lobby looks at the room (a 200) instead of asking for a token again.
test('while nobody comes or goes, waiting asks Spring for the room, not for another token', async () => {
  const env = await open({
    routes: spring({ 'POST /api/calls/7/token': answer(403, { reason: 'WAITING_FOR_SUPERVISOR' }), 'GET /api/calls/7': roomWith(1) }),
  });
  await click(hook(env.root, 'join'));
  for (let look = 1; look < env.strings.wait_looks_per_try; look += 1) {
    await env.timers.runAll();
    assert.equal(tokenAsks(env), 1, `look ${look}`);
    assert.equal(env.page.state, 'waiting');
  }
  await env.timers.runAll();
  assert.equal(tokenAsks(env), 2, 'it asks again anyway after wait_looks_per_try looks');
});

test('waiting asks for a token again when Spring can\'t say who is in', async () => {
  const env = await open({
    routes: spring({
      'POST /api/calls/7/token': [answer(403, { reason: 'WAITING_FOR_SUPERVISOR' }), answer(200, TOKEN)],
      'GET /api/calls/7': answer(503, { reason: 'CALLS_UNAVAILABLE' }),
    }),
  });
  await click(hook(env.root, 'join'));
  await env.timers.runAll();
  assert.equal(env.page.state, 'ready');
});

test('someone removed from the call can\'t come back in', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls/7/token': answer(403, { reason: 'REMOVED' }) }) });
  await click(hook(env.root, 'join'));
  assert.equal(env.page.state, 'refused');
  assert.ok(callouts(env.root).includes(env.t.removed));
  assert.ok(env.galene.previews.every((track) => track.stopped));
});

test('a 503 for the token says try again, and Join works again', async () => {
  const env = await open({
    routes: spring({ 'POST /api/calls/7/token': [answer(503, { reason: 'MEDIA_UNAVAILABLE' }, { 'Retry-After': '30' }), answer(200, TOKEN)] }),
  });
  await click(hook(env.root, 'join'));
  assert.equal(env.page.state, 'lobby');
  assert.ok(env.root.textContent.includes(env.t.unavailable));
  assert.equal(hook(env.root, 'join').disabled, false);
  await click(hook(env.root, 'join'));
  assert.equal(env.page.state, 'ready');
});

test('in the call, each person has a cell; you come last', async () => {
  const env = await joinCall();
  const ada = sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada Lovelace', roles: TEACHER });
  await settle();
  const all = cells(env.root);
  assert.equal(all.length, 2);
  assert.equal(all[0].dataset.identity, 'ada-id');
  assert.equal(all[1].dataset.identity, 'me-id');
  const video = cellOf(env.root, 'ada-id').querySelector('video');
  assert.equal(video.srcObject, sc(env).streamsOf(ada, 'camera')[0].stream);
  assert.ok(pills(cellOf(env.root, 'ada-id')).includes('Teacher'));
  assert.ok(cellOf(env.root, 'me-id').textContent.includes(`Me Myself (${env.t.you})`));
  assert.equal(hook(env.root, 'status').textContent, '2 in the call');
});

test('a person without a camera shows initials, and leaving takes their cell', async () => {
  const env = await joinCall();
  const bo = sc(env).someoneJoins({ identity: 'bo-id', name: 'Bo Diddley', camera: false });
  await settle();
  const avatar = cellOf(env.root, 'bo-id').querySelector('abbr');
  assert.equal(avatar.textContent, 'BD');
  assert.equal(avatar.getAttribute('title'), 'Bo Diddley');
  sc(env).leaves(bo);
  await settle();
  assert.equal(cellOf(env.root, 'bo-id'), null);
});

test('a cell keeps its video element while people come and go', async () => {
  const env = await joinCall();
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  const first = cellOf(env.root, 'ada-id').querySelector('video');
  const cy = sc(env).someoneJoins({ identity: 'cy-id', name: 'Cy' });
  sc(env).speak(cy, 0.5);
  await settle();
  assert.equal(cellOf(env.root, 'ada-id').querySelector('video'), first);
});

test('speaking and muted show as words', async () => {
  const env = await joinCall();
  const ada = sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  sc(env).someoneJoins({ identity: 'bo-id', name: 'Bo', muted: true });
  sc(env).speak(ada, 0.5);
  await settle();
  assert.ok(pills(cellOf(env.root, 'ada-id')).includes(env.t.speaking));
  assert.ok(pills(cellOf(env.root, 'bo-id')).includes(env.t.muted));
});

test('the mic button keeps its label and reports its state', async () => {
  const env = await joinCall();
  const [audio] = env.galene.previews;
  const mic = hook(env.root, 'mic');
  assert.equal(mic.getAttribute('aria-pressed'), 'true');
  assert.equal(mic.textContent, env.t.mic);
  await click(mic);
  assert.equal(hook(env.root, 'mic').getAttribute('aria-pressed'), 'false');
  assert.equal(hook(env.root, 'mic').textContent, env.t.mic);
  assert.equal(audio.enabled, false);
  await click(hook(env.root, 'camera'));
  assert.equal(hook(env.root, 'camera').getAttribute('aria-pressed'), 'false');
  assert.equal(cameraUp(env).stream.getVideoTracks().length, 0);
});

test('Turn off incoming video is a mesh tool: Galène has no way to ask for it', async () => {
  const env = await joinCall();
  assert.equal(hook(env.root, 'incoming-video'), null);
  assert.ok(hook(env.root, 'shortcuts'), 'Tools still lists the keyboard shortcuts');
});

test('noDisplayMediaHidesShare', async () => {
  const env = await joinCall({ canShare: false });
  assert.equal(hook(env.root, 'share'), null);
  const withShare = await joinCall();
  assert.ok(hook(withShare.root, 'share'));
});

test('a shared screen shows above the cells with whose it is', async () => {
  const env = await joinCall();
  const ada = sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  const share = sc(env).offer(ada, 'screenshare', ['video']);
  await settle();
  const screen = hook(env.root, 'screens').querySelector('video');
  assert.equal(screen.srcObject, share.stream);
  assert.ok(hook(env.root, 'screens').textContent.includes('Ada’s screen'));
});

test('sharing your screen and stopping', async () => {
  const env = await joinCall();
  await click(hook(env.root, 'share'));
  assert.equal(hook(env.root, 'share').getAttribute('aria-pressed'), 'true');
  assert.equal(hook(env.root, 'share').textContent, env.t.share);
  await click(hook(env.root, 'share'));
  assert.equal(hook(env.root, 'share').getAttribute('aria-pressed'), 'false');
  assert.ok(env.galene.screens.every((track) => track.stopped));
});

test('a refused screen share says so', async () => {
  const env = await joinCall({ failures: { screen: mediaError('NotAllowedError') } });
  await click(hook(env.root, 'share'));
  assert.ok(callouts(env.root).includes(env.t.share_failed));
});

test('a teacher\'s Pause sends you back to the lobby, which goes back in once you are resumed', async () => {
  const env = await joinCall({
    routes: spring({ 'GET /api/calls/7': [roomWith(1, true), roomWith(1, true), roomWith(1, false)] }),
  });
  const first = sc(env);
  first.kick('PAUSED');
  await settle();
  await settle();
  assert.equal(env.page.state, 'waiting');
  assert.ok(hook(env.root, 'lobby'), 'the lobby is back');
  assert.equal(hook(env.root, 'mic'), null, 'the call\'s toolbar is gone');
  assert.ok(env.root.textContent.includes(env.t.paused_by_teacher));
  assert.ok(env.root.querySelector('video'), 'your preview is back, as you had it');
  assert.equal([...env.timers.pending.values()][0].ms, env.strings.pause_retry_seconds * 1000);
  await env.timers.runAll();
  assert.equal(env.page.state, 'waiting', 'still paused');
  assert.equal(tokenAsks(env), 1, 'no token is asked for while Spring says you are paused');
  await env.timers.runAll();
  assert.equal(env.page.state, 'ready', 'back in once a teacher resumed you');
  assert.equal(tokenAsks(env), 2);
  assert.notEqual(sc(env), first, 'a new connection with a new pass');
});

test('someone who turned their camera off goes back to the lobby with it still off', async () => {
  const env = await joinCall({ routes: spring({ 'GET /api/calls/7': roomWith(1, true) }) });
  await click(hook(env.root, 'camera'));
  const asked = env.galene.asked.length;
  sc(env).kick('PAUSED');
  await settle();
  await settle();
  assert.equal(env.page.state, 'waiting');
  assert.ok(env.root.querySelector('video') === null, 'no preview: the camera stays off');
  assert.equal(hook(env.root, 'lobby-camera').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(env.galene.asked.slice(asked), [{ audio: true }], 'only the microphone is opened again');
});

test('a Join while you are paused waits for a Resume', async () => {
  const env = await open({
    routes: spring({
      'POST /api/calls/7/token': [answer(403, { reason: 'PAUSED' }), answer(200, TOKEN)],
      'GET /api/calls/7': [roomWith(2, true), roomWith(3, true), roomWith(3, false)],
    }),
  });
  await click(hook(env.root, 'join'));
  assert.equal(env.page.state, 'waiting');
  assert.ok(env.root.textContent.includes(env.t.paused_by_teacher));
  await env.timers.runAll();
  assert.equal(tokenAsks(env), 1, 'someone coming in doesn\'t end a pause');
  await env.timers.runAll();
  assert.equal(env.page.state, 'ready');
});

test('when the last teacher leaves, a mentor goes back to the lobby to wait for one', async () => {
  const env = await joinCall({ routes: spring({ 'GET /api/calls/7': roomWith(1) }) });
  sc(env).kick('WAITING_FOR_SUPERVISOR');
  await settle();
  await settle();
  assert.equal(env.page.state, 'waiting');
  assert.ok(env.root.textContent.includes(env.t.waiting_supervisor));
  assert.equal([...env.timers.pending.values()][0].ms, env.strings.wait_retry_seconds * 1000);
});

test('sound the browser holds back gets a button', async () => {
  const env = await joinCall({ failures: { audio: mediaError('NotAllowedError') } });
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  assert.ok(hook(env.root, 'start-audio'));
  env.galene.failures.audio = null;
  await click(hook(env.root, 'start-audio'));
  assert.equal(hook(env.root, 'start-audio'), null);
});

test('removed during the call: a notice and no way back in', async () => {
  const env = await joinCall();
  sc(env).kick('REMOVED');
  await settle();
  assert.equal(env.page.state, 'ended');
  assert.ok(callouts(env.root).includes(env.t.removed));
  assert.equal(hook(env.root, 'rejoin'), null);
});

test('a call that drops offers Rejoin; one a teacher ends does not', async () => {
  const lost = await joinCall();
  sc(lost).drop();
  await settle();
  assert.ok(callouts(lost.root).includes(lost.t.disconnected));
  assert.ok(hook(lost.root, 'rejoin'));
  const ended = await joinCall();
  sc(ended).kick('ENDED');
  await settle();
  assert.ok(callouts(ended.root).includes(ended.t.ended));
  assert.equal(hook(ended.root, 'rejoin'), null);
});

test('Leave ends your part of the call', async () => {
  const env = await joinCall();
  await click(hook(env.root, 'leave'));
  assert.equal(env.page.state, 'ended');
  assert.ok(callouts(env.root).includes(env.t.left));
  assert.ok(hook(env.root, 'rejoin'));
  assert.equal(sc(env).socket, null);
});

test('only moderators get Pause, Remove and End', async () => {
  const student = await joinCall();
  sc(student).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  assert.equal(hook(student.root, 'end'), null);
  assert.equal(student.root.querySelector('[data-action="remove"]'), null);

  const teacher = await joinCall({ routes: moderator() });
  sc(teacher).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  assert.ok(hook(teacher.root, 'end'));
  assert.ok(teacher.root.querySelector('[data-action="pause"][data-identity="ada-id"]'));
  assert.equal(teacher.root.querySelector('[data-action="pause"][data-identity="me-id"]'), null, 'no tools on yourself');
});

test('Pause asks Spring; the paused person leaves the stage and stays in People with Resume', async () => {
  const env = await joinCall({ routes: moderator() });
  const ada = sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  await click(env.root.querySelector('[data-action="pause"][data-identity="ada-id"]'));
  assert.ok(env.calls.some((c) => c.method === 'POST' && c.path === '/api/calls/7/participants/ada-id/pause'));
  // Spring sends Ada out and lists her as paused.
  sc(env).leaves(ada);
  sc(env).list({ ...ME, 'ada-id': { name: 'Ada', roles: [], paused: true } });
  await settle();
  assert.ok(cellOf(env.root, 'ada-id') === null, 'not on the stage');
  const row = hook(env.root, 'people').querySelector('[data-person="ada-id"]');
  assert.ok(pills(row).includes(env.t.paused));
  assert.ok(row.querySelector('[data-action="resume"][data-identity="ada-id"]'));
  assert.equal(hook(env.root, 'status').textContent, '1 in the call');
  await click(row.querySelector('[data-action="resume"]'));
  assert.ok(env.calls.some((c) => c.method === 'POST' && c.path === '/api/calls/7/participants/ada-id/resume'));
});

test('a refused Resume says why', async () => {
  const env = await joinCall({ routes: moderator({ 'POST /api/calls/7/participants/ada-id/resume': answer(409, { reason: 'WAITING_FOR_SUPERVISOR' }) }) });
  sc(env).list({ ...ME, 'ada-id': { name: 'Ada', roles: [], paused: true } });
  await settle();
  await click(env.root.querySelector('[data-action="resume"][data-identity="ada-id"]'));
  assert.ok(callouts(env.root).includes(env.t.stays_paused), 'the teacher hears that Ada stays paused, not that they wait');
});

test('Remove asks first, and Cancel sends nothing', async () => {
  const env = await joinCall({ routes: moderator() });
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  await click(env.root.querySelector('[data-action="remove"][data-identity="ada-id"]'));
  const dialog = env.root.querySelector('[role="dialog"]');
  assert.ok(dialog.textContent.includes('Remove Ada?'));
  await click(hook(env.root, 'cancel'));
  assert.equal(env.root.querySelector('[role="dialog"]'), null);
  assert.ok(!env.calls.some((c) => c.path.endsWith('/remove')));

  await click(env.root.querySelector('[data-action="remove"][data-identity="ada-id"]'));
  await click(hook(env.root, 'confirm'));
  assert.ok(env.calls.some((c) => c.method === 'POST' && c.path === '/api/calls/7/participants/ada-id/remove'));
});

test('End for everyone asks first, then ends the room', async () => {
  const env = await joinCall({ routes: moderator() });
  await click(hook(env.root, 'end'));
  assert.ok(env.root.querySelector('[role="dialog"]').textContent.includes(env.t.end_title));
  await click(hook(env.root, 'confirm'));
  assert.ok(env.calls.some((c) => c.method === 'POST' && c.path === '/api/calls/7/end'));
});

test('a group call has the group\'s chat beside it', async () => {
  const env = await open();
  const [chat] = env.embed.mounts;
  assert.equal(chat.kind, 'group');
  assert.equal(chat.options.groupId, 12);
  assert.equal(chat.options.heading, '');
  assert.equal(chat.options.config.javaURI, CONFIG.javaURI);
});

test('a DM call has the conversation beside it', async () => {
  const env = await open({
    search: '?dm=34',
    routes: spring({ 'POST /api/calls': answer(200, { ...ROOM, contextType: 'DM', contextKey: '34', title: null }) }),
  });
  assert.equal(env.embed.mounts[0].kind, 'dm');
  assert.equal(env.embed.mounts[0].options.conversationId, 34);
  assert.equal(env.root.querySelector('h2').textContent, env.t.dm_title);
});

test('a course call has no chat beside it', async () => {
  const env = await open({
    search: '?course=csa',
    routes: spring({ 'POST /api/calls': answer(200, { ...ROOM, contextType: 'COURSE', contextKey: 'CSA', title: 'CSA' }) }),
  });
  assert.equal(env.embed.mounts.length, 0);
  assert.equal(hook(env.root, 'chat'), null);
});

test('destroyStopsTracksAndListeners', async () => {
  const env = await joinCall();
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  const connection = sc(env);
  env.page.destroy();
  await settle();
  assert.equal(connection.socket, null);
  ['onjoined', 'onuser', 'ondownstream', 'onusermessage', 'onclose'].forEach((name) => assert.equal(connection[name], null, name));
  assert.ok(env.galene.previews.every((track) => track.stopped));
  assert.ok(env.embed.mounts.every((mount) => mount.destroyed));
  assert.equal(env.root.childNodes.length, 0);
});

test('leaving the lobby before joining stops the preview and the retries', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls/7/token': answer(403, { reason: 'WAITING_FOR_SUPERVISOR' }) }) });
  await click(hook(env.root, 'join'));
  assert.equal(env.timers.pending.size, 1);
  env.page.destroy();
  assert.equal(env.timers.pending.size, 0);
  assert.ok(env.galene.previews.every((track) => track.stopped));
  assert.equal(env.galene.connections.length, 0, 'never connected');
});

test('leaving the page while Galène is still answering the join lets go of the connection and sends nothing', async () => {
  const env = await open({ holdJoins: true });
  await click(hook(env.root, 'join'));
  const connection = sc(env);
  assert.equal(connection.socket, 'open', 'the join is on its way');
  env.page.destroy();
  await settle();
  assert.equal(connection.socket, null, 'the connection closes with the page');
  assert.ok(env.galene.previews.every((track) => track.stopped));
  env.galene.answerJoins();
  await settle();
  assert.deepEqual(Object.values(connection.up), [], 'nothing goes up after the page is gone');
  assert.equal(env.root.childNodes.length, 0);
});

test('CallPage.start resolves with the page once the lobby is ready', async () => {
  const { document } = installFakeDom();
  const kit = createFakeGalene();
  const root = document.createElement('div');
  const scripted = scriptedFetch(CONFIG.javaURI, spring());
  const page = await CallPage.start({
    root, strings: readStrings(), config: CONFIG, embed: fakeEmbed(), search: '?group=12', navigator: { mediaDevices: kit.devices },
    loadGalene: async () => kit.ServerConnection, MediaStream: kit.MediaStream, fetch: scripted.fetch, timers: manualTimers(),
  });
  assert.equal(page.state, 'lobby');
  page.destroy();
});

test('a Join pressed while the camera and microphone are still opening waits for them, then sends them', async () => {
  const env = await open({ holdDevices: true });
  assert.ok(hook(env.root, 'join'), 'the lobby is up while the browser asks for the devices');
  await click(hook(env.root, 'join'));
  assert.equal(env.galene.connections.length, 0, 'nothing connects before the devices answer');
  env.galene.release();
  await env.begun;
  await settle();
  await settle();
  assert.equal(env.page.state, 'ready');
  assert.deepEqual(cameraUp(env).stream.getTracks().map((track) => track.kind), ['audio', 'video']);
});

test('the lobby\'s toggles wait while a device is still opening', async () => {
  const env = await open({ holdDevices: true });
  assert.equal(hook(env.root, 'lobby-camera').disabled, true);
  assert.equal(hook(env.root, 'lobby-mic').disabled, true);
  env.galene.release();
  await env.begun;
  await settle();
  assert.equal(hook(env.root, 'lobby-camera').disabled, false);
  assert.equal(hook(env.root, 'lobby-mic').disabled, false);
});

test('leaving while the camera is still opening stops it when it arrives', async () => {
  const env = await open({ holdDevices: true });
  env.page.destroy();
  env.galene.release();
  await env.begun;
  await settle();
  assert.equal(env.galene.previews.length, 2);
  assert.ok(env.galene.previews.every((track) => track.stopped), 'a track that arrives after the page is gone is stopped');
  assert.equal(env.root.childNodes.length, 0);
});

test('a call of up to four shows big cells, two a row; a bigger one uses the card grid', async () => {
  const env = await joinCall();
  const grid = hook(env.root, 'cells');
  assert.ok(grid.classList.contains('ocs__grid--col2'), 'just you');
  ['a', 'b', 'c'].forEach((name) => sc(env).someoneJoins({ identity: `${name}-id`, name }));
  await settle();
  assert.ok(grid.classList.contains('ocs__grid--col2'), `${env.strings.large_cells_up_to} people`);
  assert.ok(!grid.classList.contains('ocs__grid--card'));
  sc(env).someoneJoins({ identity: 'd-id', name: 'd' });
  await settle();
  assert.ok(grid.classList.contains('ocs__grid--card'), 'five people');
  assert.ok(!grid.classList.contains('ocs__grid--col2'));
  assert.ok(grid.classList.contains('ocs__grid'));
});

test('a teacher\'s Manage sits on the person\'s own row', async () => {
  const env = await joinCall({ routes: moderator() });
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  const row = hook(env.root, 'people').querySelector('[data-person="ada-id"]');
  assert.ok(row.textContent.startsWith('Ada'));
  assert.ok(row.querySelector('details')?.querySelector('[data-action="pause"]'), 'Manage is in Ada\'s row');
});

test('a connection that fails keeps the lobby, its camera and Join', async () => {
  const env = await open({ failures: { connect: new Error('refused') } });
  await click(hook(env.root, 'join'));
  assert.equal(env.page.state, 'lobby');
  assert.ok(hook(env.root, 'lobby'), 'the lobby is still on the page');
  assert.ok(env.root.textContent.includes(env.t.unavailable));
  assert.equal(hook(env.root, 'join').disabled, false);
  assert.equal(hook(env.root, 'rejoin'), null);
  assert.ok(env.galene.previews.every((track) => !track.stopped), 'the preview keeps running for the next try');
});

test('a pass Galène refuses keeps the lobby and lets Join try again', async () => {
  const env = await open({ failures: { join: 'token expired' } });
  await click(hook(env.root, 'join'));
  assert.equal(env.page.state, 'lobby');
  assert.ok(env.root.textContent.includes(env.t.unavailable));
  env.galene.failures.join = null;
  await click(hook(env.root, 'join'));
  assert.equal(env.page.state, 'ready');
  assert.equal(tokenAsks(env), 2, 'a fresh pass for the second try');
});

test('the lobby\'s toggles wait while a join is on its way', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls/7/token': () => new Promise(() => {}) }) });
  await click(hook(env.root, 'join'));
  assert.equal(hook(env.root, 'lobby-camera').disabled, true);
  assert.equal(hook(env.root, 'lobby-mic').disabled, true);
});

test('a refused join gives the toggles back', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls/7/token': answer(503, { reason: 'MEDIA_UNAVAILABLE' }) }) });
  await click(hook(env.root, 'join'));
  assert.equal(hook(env.root, 'lobby-camera').disabled, false);
  assert.equal(hook(env.root, 'lobby-mic').disabled, false);
});

test('a sound button that fails can be pressed again', async () => {
  const env = await joinCall({ failures: { audio: mediaError('NotAllowedError') } });
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  await click(hook(env.root, 'start-audio'));
  assert.ok(hook(env.root, 'start-audio'), 'still there after a failed try');
  env.galene.failures.audio = null;
  await click(hook(env.root, 'start-audio'));
  assert.equal(hook(env.root, 'start-audio'), null);
});

test('an open Manage stays open while people talk and come and go', async () => {
  const env = await joinCall({ routes: moderator() });
  const ada = sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  const manage = () => hook(env.root, 'people').querySelector('[data-person="ada-id"]').querySelector('details');
  manage().open = true;
  sc(env).speak(ada, 0.5);
  await settle();
  assert.equal(manage().open, true, 'still open after people talk');
  sc(env).someoneJoins({ identity: 'bo-id', name: 'Bo' });
  await settle();
  assert.equal(manage().open, true, 'still open after someone joins');
});

test('pressing Join while waiting asks again now and keeps a single watch on the room', async () => {
  const env = await open({
    routes: spring({ 'POST /api/calls/7/token': answer(403, { reason: 'WAITING_FOR_SUPERVISOR' }), 'GET /api/calls/7': roomWith(1) }),
  });
  await click(hook(env.root, 'join'));
  assert.equal(env.timers.pending.size, 1);
  assert.equal(hook(env.root, 'join').disabled, false, 'Join stays usable while waiting');
  await click(hook(env.root, 'join'));
  assert.equal(tokenAsks(env), 2);
  assert.equal(env.page.state, 'waiting');
  assert.equal(env.timers.pending.size, 1, 'one watch, not two');
  env.page.destroy();
  assert.equal(env.timers.pending.size, 0);
});

test('a Join pressed while the camera toggle is still opening the camera waits for it', async () => {
  const env = await open({ holdDevices: true });
  env.galene.release();
  await env.begun;
  await settle();
  await click(hook(env.root, 'lobby-camera')); // off
  await click(hook(env.root, 'lobby-camera')); // on again: the browser is asked, and holds
  await click(hook(env.root, 'join'));
  assert.equal(env.galene.connections.length, 0, 'nothing connects before the camera answers');
  env.galene.release();
  await settle();
  await settle();
  assert.equal(env.page.state, 'ready');
  assert.deepEqual(cameraUp(env).stream.getTracks().map((track) => track.kind).sort(), ['audio', 'video']);
});

test('the blocked line stays while a device is blocked, and goes once both work', async () => {
  const denied = mediaError('NotAllowedError');
  const env = await open({ failures: { camera: denied, microphone: denied } });
  assert.ok(env.root.textContent.includes(env.reasons.MEDIA_BLOCKED.text));
  env.galene.failures.camera = null;
  await click(hook(env.root, 'lobby-camera'));
  assert.ok(env.root.querySelector('video'), 'the camera works now');
  assert.ok(env.root.textContent.includes(env.reasons.MEDIA_BLOCKED.text), 'the microphone is still blocked');
  assert.equal(hook(env.root, 'join-without-camera'), null, 'the camera works, so no camera action');
  env.galene.failures.microphone = null;
  await click(hook(env.root, 'lobby-mic'));
  assert.ok(!env.root.textContent.includes(env.reasons.MEDIA_BLOCKED.text));
});

test('keyboard focus stays on a teacher\'s Manage when the people list changes', async () => {
  const env = await joinCall({ routes: moderator() });
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  const summary = () => hook(env.root, 'people').querySelector('[data-person="ada-id"]').querySelector('summary');
  summary().focus();
  sc(env).someoneJoins({ identity: 'bo-id', name: 'Bo' });
  await settle();
  // A boolean, not the elements: a failure here carries the whole fake page, which stalls the runner.
  assert.ok(document.activeElement === summary(), 'focus moved to Ada\'s new Manage');
});

test('the lobby\'s status sits right under its heading, above the preview', async () => {
  const env = await open({
    routes: spring({ 'POST /api/calls/7/token': answer(403, { reason: 'WAITING_FOR_SUPERVISOR' }), 'GET /api/calls/7': roomWith(1) }),
  });
  await click(hook(env.root, 'join'));
  const card = hook(env.root, 'lobby');
  const [heading, status] = card.children;
  assert.equal(heading.tagName, 'H3', 'under the page\'s h2, the room name');
  assert.equal(status.textContent, env.t.waiting_supervisor);
});
