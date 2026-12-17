// The kit's part in the in-call tools (handoffs/in-call-tools.kit.diff): the call page's panels hear
// caption lines through context.captions, with Galène's history replays marked so they are left out;
// the room TV's modules hear the relay's copies through context.relay, which the TV's watch-only
// connection to the screen group forwards (privileged ocs-relay usermessages only); and the TV joins
// the screen group when a module wants the relay (captions, code or a video on the TV) even with no
// screen shown, so those copies reach it.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallDisplayHost } from '../js/call-display-host.js';
import { CallRegistry } from '../js/call-registry.js';
import { DisplayShown } from '../js/display-shown.js';
import { allowPlayback, createFakeGalene } from './fake-galene.mjs';
import { answer } from './helpers.mjs';
import { joinCall, sc, spring } from './page-harness.mjs';
import { recordingMotion, tvFeed } from './room-tv-harness.mjs';

test('captions reach the call page through the panel context, and a line Galène replays from its history is left out', async () => {
  const env = await joinCall({ routes: spring({ 'GET /api/calls/settings': answer(200, { media: 'galene', mediaConfigured: true, features: { 'captions.enabled': true } }) }) });
  await settle();
  sc(env).setGroupData({ v: 1, seq: 5, serverTime: new Date().toISOString(), people: sc(env).people, captions: { on: true, language: 'en', tv: false, tvSender: null } });
  await settle();
  sc(env).caption('ocs-captions', 'A line from before you came in.', { history: true });
  sc(env).caption('ocs-captions', 'A loop runs while its condition is true.');
  await settle();
  const box = env.root.querySelector('.ocs__captions');
  assert.ok(box, 'the lines show under the call');
  assert.deepEqual(box.querySelectorAll('p').map((line) => line.textContent), ['A loop runs while its condition is true.']);
});

const PASS = { url: 'wss://galene.test/ws', group: 'ocs/room-41/screen', token: 'watch-pass' };
const motion = {
  ...recordingMotion(),
  Motion: { transition: (update) => { update(); return Promise.resolve(); }, reduced: false },
  SyncedBeat: { offset: (serverTime, receivedAt) => Date.parse(serverTime) - receivedAt, at: (startsAt, offset, fn) => { fn('on-time'); return () => {}; } },
};

// A paired TV with the stage's shown screens and one module that listens on relay channel captions.
async function tv({ wantsRelay = false } = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ identity: 'screen-7' });
  allowPlayback(document, kit.galene);
  const connections = [];
  const ServerConnection = class extends kit.ServerConnection {
    constructor() { super(); connections.push(this); }
  };
  const listeners = new Set();
  const source = {
    passes: 0,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    refusal: () => null,
    pollAt() {},
    async watchPass() { this.passes += 1; return PASS; },
    push(feed) { listeners.forEach((fn) => fn(feed)); },
  };
  const heard = [];
  const Listener = {
    mount: (layer, context) => {
      context.relay.on('captions', (message) => heard.push(message));
      return { wants: () => false, update: () => {}, wantsRelay: () => wantsRelay };
    },
  };
  const entry = (id, layer, order, file, name) => ({ system: 'calls', id, entry: { id, layer, order, module: `assets/js/projects/calls/${file}`, class: name, media: 'galene' } });
  const registry = CallRegistry.from({ display_modules: [entry('shown', 'stage', 10, 'display-shown.js', 'DisplayShown'), entry('listener', 'overlay', 20, 'listener.js', 'Listener')] });
  const root = document.createElement('main');
  document.body.appendChild(root);
  await CallDisplayHost.mount({
    registry, root, source, motion, warn: () => {},
    context: { baseurl: '', media: 'galene', settings: { value: () => null }, source, loadGalene: async () => ServerConnection, reportStatus: () => {}, refresh: () => {} },
    importModule: async (url) => (url.endsWith('/display-shown.js') ? { DisplayShown } : { Listener }),
  });
  return { connections, source, heard };
}

const liveFeed = () => ({ ...tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'galene' }, display: { shown: [], max: 4, asking: [], destinations: ['room-tv'] } }), kind: 'paired' });

async function pushed(env, feed) {
  env.source.push(feed);
  for (let round = 0; round < 4; round += 1) await settle(); // eslint-disable-line no-await-in-loop
}

test('a module that wants the relay brings the TV into the screen group with nothing shown, and hears Spring’s copies there', async () => {
  const env = await tv({ wantsRelay: true });
  await pushed(env, liveFeed());
  assert.equal(env.source.passes, 1, 'the TV asked for its watch pass');
  const sc = env.connections.at(-1);
  assert.equal(sc.sent.find((message) => message.type === 'join').group, 'ocs/room-41/screen');
  sc.relayFromSpring({ channel: 'captions', from: 'ada-id', data: { text: 'A loop runs while its condition is true.' }, sentAt: '2026-12-16T21:00:01Z' });
  sc.relayFromSpring({ channel: 'captions', from: 'eve-id', data: { text: 'not from Spring' }, sentAt: '2026-12-16T21:00:02Z' }, { privileged: false });
  assert.deepEqual(env.heard.map((message) => message.data.text), ['A loop runs while its condition is true.'], 'only Spring’s privileged copies count');
  assert.equal(env.heard[0].channel, 'captions');
});

test('with no module wanting the relay and nothing shown, the TV stays out of the screen group', async () => {
  const env = await tv({ wantsRelay: false });
  await pushed(env, liveFeed());
  assert.equal(env.source.passes, 0);
  assert.equal(env.connections.length, 0);
});
