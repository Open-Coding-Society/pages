// The room TV page: picks its source (a teacher's laptop with ?course= or ?group=, else a TV that
// pairs), mounts the registered TV modules once it knows the media, keeps its own line under them
// (connecting, pairing off, who may show this TV), reads times in the school's timezone, reloads at
// 03:45 school time, keeps the screen awake, finds its motion tier and reports what it shows.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { DisplayPage } from '../js/display-page.js';
import { CONFIG, answer, readRegistry, scriptedFetch } from './helpers.mjs';
import { clockTimers, memoryStorage, recordingMotion, tvFeed, tvSpring, vendoredQr } from './room-tv-harness.mjs';

const STRINGS = {
  tv: {
    connecting: 'Connecting…', pairing_off: 'This screen isn’t paired yet', signed_out: 'Sign in as a teacher to show this room’s TV.',
    sign_in: 'Sign in', teacher_only: 'Only a teacher can show this room’s TV.', refused: 'This room has no TV.',
  },
};

async function openTv({ search = '', spring = tvSpring(), storage = memoryStorage(), route = null } = {}) {
  const { document, window } = installFakeDom();
  window.qrcode = vendoredQr();
  const root = document.createElement('main');
  root.className = 'ocs__screen ocs__screen--cover';
  const header = document.createElement('div');
  header.className = 'ocs__card-header';
  const title = document.createElement('h2');
  title.className = 'ocs__section-title';
  const clock = document.createElement('time');
  clock.className = 'ocs__clock';
  header.append(title, clock);
  const status = document.createElement('h3');
  status.setAttribute('data-display-status', '');
  root.append(header, status);
  document.body.appendChild(root);
  const timers = clockTimers();
  const scripted = scriptedFetch(CONFIG.javaURI, route ?? ((method, path, call) => spring.route(method, path, call)));
  const motion = recordingMotion();
  const reloads = [];
  const wakeLocks = [];
  const location = { origin: 'https://pages.example.org', search, reload: () => reloads.push(timers.now()) };
  const navigator = { wakeLock: { request: async (type) => { wakeLocks.push(type); return { release: async () => {} }; } } };
  // Every registered TV module loads from its source in js/, the way the site loads its published copy.
  const importModule = (url) => import(new URL(`../js/${url.split('/').at(-1)}`, import.meta.url).href);
  const page = await DisplayPage.start({
    root, baseurl: '', javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, motion, strings: STRINGS,
    registry: readRegistry(), upcomingUrl: null, siteTitle: 'Open Coding Society', location, storage, timers, navigator,
    fetch: scripted.fetch, importModule,
  });
  await timers.advance(0);
  return { page, root, status, timers, calls: scripted.calls, motion, reloads, wakeLocks, document };
}

// A takeover layer is never hidden: closed, the grammar clips it shut so its video can start before
// the wipe. With a takeover module on every TV (the class quiz), closed counts as not showing.
const layers = (root) => root.querySelectorAll('.ocs__screen-layer').map((layer) => [layer.getAttribute('data-layer'), layer.hidden || layer.dataset.state === 'closed']);
// The shared screens (display-shown.js, Galène only) title the stage layer; the stage's own band and
// feedback QR share that layer on either media.
const screens = (root) => root.querySelector('[data-layer="stage"][aria-labelledby="display-stage-title"]') !== null;

test('a TV with nobody signed in pairs: it shows its code in the pairing layer', async () => {
  const tv = await openTv();
  const shown = layers(tv.root).filter(([, hidden]) => !hidden).map(([name]) => name);
  assert.ok(shown.includes('scheduled'), `the pairing layer shows (${shown})`);
  assert.ok(tv.root.querySelector('.ocs__code'));
  assert.equal(tv.motion.Motion.probed, 1, 'it finds its motion tier');
  assert.deepEqual(tv.wakeLocks, ['screen']);
});

test('with pairing off the page itself says the screen isn\'t paired, and no code is asked for', async () => {
  const tv = await openTv({ spring: tvSpring({ pairing: false }) });
  assert.equal(tv.status.textContent, 'This screen isn’t paired yet');
  assert.equal(tv.calls.filter((call) => /displays\/codes/.test(call.path)).length, 0);
  assert.ok(layers(tv.root).every(([, hidden]) => hidden), 'no layer covers it');
});

test('a paired TV shows its idle board under the room\'s name, and loads the stage only under Galène', async () => {
  const spring = tvSpring({ pass: () => answer(200, { waiting: false, media: 'galene', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', contextType: 'COURSE', live: false, media: 'galene' } }) });
  const tv = await openTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'k' }) });
  const visible = layers(tv.root).filter(([, hidden]) => !hidden).map(([name]) => name);
  assert.ok(visible.includes('signage'));
  assert.ok(screens(tv.root), 'Galène: the shared screens are there');
  assert.equal(tv.root.querySelector('[data-layer="signage"]').querySelector('.ocs__section-title').textContent, 'CSA');
});

test('under mesh the TV has no shared screens: the board is all it shows', async () => {
  const spring = tvSpring({
    pass: () => answer(200, { waiting: false, media: 'mesh', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', live: true, media: 'mesh' } }),
    feed: () => answer(200, tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'mesh' }, display: { shown: [{ identity: 'ada', name: null, allowed: true }], asking: [], destinations: ['room-tv'] } })),
  });
  const tv = await openTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'k' }) });
  assert.equal(screens(tv.root), false);
  assert.equal(tv.root.querySelector('.ocs__panes'), null, 'no pane for the screen Spring lists');
  assert.deepEqual(layers(tv.root).filter(([name, hidden]) => !hidden && name !== 'overlay').map(([name]) => name), ['signage']);
  assert.doesNotMatch(tv.root.textContent, /media server/i, 'no explanation on the TV');
});

test('the TV reloads itself at 03:45 school time from its feed', async () => {
  const spring = tvSpring({ pass: () => answer(200, { waiting: false, media: 'galene', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', live: false, media: 'galene' } }) });
  const tv = await openTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'k' }) });
  assert.deepEqual(tv.reloads, []);
  await tv.timers.advance(Date.parse('2026-12-17T11:45:00Z') - tv.timers.now() + 1000);
  assert.equal(tv.reloads.length, 1);
  assert.ok(Math.abs(tv.reloads[0] - Date.parse('2026-12-17T11:45:00Z')) < 1000, '03:45 in Los Angeles is 11:45 UTC');
});

test('the TV tells Spring what it shows in every feed poll', async () => {
  const spring = tvSpring({ pass: () => answer(200, { waiting: false, media: 'galene', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', live: false, media: 'galene' } }) });
  const tv = await openTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'k' }) });
  const feeds = tv.calls.filter((call) => call.path === '/api/calls/displays/feed');
  assert.ok(feeds.length >= 1);
  assert.deepEqual(feeds.at(-1).body, { status: 'idle', soundBlocked: false, version: DisplayPage.VERSION });
});

test('a laptop opened for a room is told who may show it', async () => {
  const tv = await openTv({ search: '?course=CSA', route: () => answer(403, { reason: 'NOT_A_MODERATOR' }) });
  assert.equal(tv.status.textContent, 'Only a teacher can show this room’s TV.');
  const signedOut = await openTv({ search: '?course=CSA', route: () => answer(401, null) });
  assert.match(signedOut.status.textContent, /Sign in as a teacher/);
  const link = signedOut.root.querySelector('a');
  assert.equal(link.getAttribute('href'), '/login');
  assert.equal(signedOut.calls.some((call) => /displays/.test(call.path)), false, 'a laptop never pairs');
});

test('Enter asks for full screen (a TV remote\'s OK button)', async () => {
  const tv = await openTv();
  let asked = 0;
  tv.document.documentElement.requestFullscreen = async () => { asked += 1; };
  const event = { type: 'keydown', key: 'Enter', preventDefault() {} };
  tv.page.onKey(event);
  await settle();
  assert.equal(asked, 1);
});

// Connection lost keeps the last board, with Reconnecting in its status row, never a blank TV: a layer
// is a whole screen, so nothing is laid over the board to say it.
test('a lost feed keeps the board up and says Reconnecting in its status row, with nothing over it', async () => {
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    let down = false;
    const spring = tvSpring({
      pass: () => answer(200, { waiting: false, media: 'galene', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', live: false, media: 'galene' } }),
      feed: () => (down ? answer(503, null) : answer(200, tvFeed())),
    });
    const tv = await openTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'k' }) });
    down = true;
    await tv.timers.advance(6000);
    const visible = layers(tv.root).filter(([, hidden]) => !hidden).map(([name]) => name);
    assert.deepEqual(visible, ['signage']);
    const signage = tv.root.querySelector('[data-layer="signage"]');
    assert.deepEqual(signage.querySelectorAll('.ocs__status-pill').map((pill) => pill.textContent), ['No call right now', 'Reconnecting…']);
    assert.equal(signage.querySelector('.ocs__section-title').textContent, 'CSA', 'the board stays');
    assert.deepEqual(warnings.filter((line) => /didn't load/.test(line)), [], 'every TV module loads');
  } finally {
    console.warn = warn;
  }
});

// Until Spring says which media it runs, the TV mounts as CallSettings.none() reads it (mesh, every
// feature off), so a TV that can't reach OCS when it starts says when it will try again.
test('a TV that can\'t reach OCS when it starts says when it will try again, then pairs once OCS answers', async () => {
  const spring = tvSpring();
  let down = true;
  const tv = await openTv({ route: (method, path, call) => (down ? answer(503, null) : spring.route(method, path, call)) });
  const pairing = tv.root.querySelector('[data-layer="scheduled"]');
  assert.ok(pairing && !pairing.hidden, 'the pairing layer shows');
  assert.match(pairing.textContent, /Can’t reach OCS\. Trying again in 15 seconds\./);
  assert.equal(screens(tv.root), false, 'no shared screens until Spring says Galène');
  down = false;
  await tv.timers.advance(15000);
  await tv.timers.advance(0);
  assert.ok(tv.root.querySelector('.ocs__code'), 'the code shows');
  assert.ok(screens(tv.root), 'Galène: the shared screens are there now');
});
