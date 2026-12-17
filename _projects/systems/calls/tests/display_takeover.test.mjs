// DisplayTakeover: a broadcast on a room TV, in CallDisplayHost's takeover layer. It wants the screen
// only for a broadcast whose screens list this TV and whose startsAt has come on the server's clock;
// before that it builds the card (or connects the picture) inside the closed layer. The poll at
// pollAgainAt decides: a broadcast cancelled before it no longer lists, so no TV wipes in. The band
// names a role, a card's words stay text, a late TV fades in instead of wiping, and a TV that can't
// play a broadcast's sound says so on screen and in its next poll.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mock, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallDisplayHost } from '../js/call-display-host.js';
import { CallRegistry } from '../js/call-registry.js';
import { CallsApi } from '../js/calls-api.js';
import { DisplayTakeover } from '../js/display-takeover.js';
import { createFakeGalene, mediaError } from './fake-galene.mjs';
import { answer, readRegistry, scriptedFetch } from './helpers.mjs';

const T0 = Date.parse('2026-12-16T18:00:00Z');
const iso = (ms) => new Date(T0 + ms).toISOString();
const SCREEN = 5;
const words = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/broadcasts.yml', import.meta.url))], { encoding: 'utf8' }));

const card = (overrides = {}) => ({
  id: 'AAAAAAAAAAAAAAAA', kind: 'CARD', band: 'TEACHER', title: 'Assembly moved to 10:30', card: { title: 'Assembly moved to 10:30', body: 'Go straight to the gym after second period.' },
  audio: false, startsAt: iso(6500), endsAt: iso(6500 + 3600000), screens: [SCREEN], watch: false, ...overrides,
});
const feed = (serverMs, live, extra = {}) => ({
  kind: 'paired', serverTime: iso(serverMs), screen: { id: SCREEN }, room: { title: 'Room 101' },
  sections: live === null ? {} : { broadcast: { live } }, pollAgainAt: null, ...extra,
});

function fakeSource() {
  const listeners = new Set();
  return {
    polls: [],
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    refusal: () => null,
    pollAt(at) { this.polls.push(at); },
    push(value) { listeners.forEach((fn) => fn(value)); },
  };
}

function fakeMotion({ reduced = false } = {}) {
  const beats = [];
  return {
    beats,
    Motion: { reduced, tier: 'full', transition: (update) => { update(); return Promise.resolve(); }, firstFrame: () => Promise.resolve() },
    Flap: { set: (element, text) => { element.textContent = text; element.setAttribute('aria-label', text); element.dataset.flapped = 'yes'; } },
    SyncedBeat: {
      offset: (serverTime, receivedAt) => Date.parse(serverTime) - receivedAt,
      at(startsAt, offset, fn) {
        const beat = { startsAt, fn, cancelled: false };
        beats.push(beat);
        return () => { beat.cancelled = true; };
      },
    },
  };
}

// The takeover in the kit's real host, as the room TV page mounts it. With roomTvPage, the context is
// the one room-tv's DisplayPage builds: no displayApi or report, but its PairedSource (keyed() sends
// the TV's key, report() reads the status the TV last told) and reportStatus(status, {soundBlocked}).
async function onTv({ media = 'galene', routes = {}, reduced = false, failures = {}, roomTvPage = false, tvStatus = { status: 'idle', soundBlocked: false } } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('main');
  const source = fakeSource();
  const motion = fakeMotion({ reduced });
  const kit = createFakeGalene({ failures });
  const reports = [];
  const { fetch, calls } = scriptedFetch('http://spring.test', (method, path, call) => {
    const key = `${method} ${path}`;
    if (routes[key]) return routes[key](call);
    return answer(404, { reason: 'BROADCAST_NOT_FOUND' });
  });
  const displayApi = new CallsApi({ javaURI: 'http://spring.test', fetchOptions: { credentials: 'omit', headers: { 'X-Origin': 'client' } }, fetch })
    .with({ headers: { Authorization: 'Bearer device-key' } });
  const registry = CallRegistry.from({ display_modules: readRegistry().display_modules.filter((item) => item.id === 'takeover') });
  let status = { ...tvStatus };
  const pageParts = roomTvPage
    ? { source: Object.assign(source, { keyed: () => displayApi, report: () => status }), reportStatus: (said, extra) => { status = { status: said, ...extra }; reports.push([said, extra]); } }
    : { displayApi, report: (part) => reports.push(part) };
  const host = await CallDisplayHost.mount({
    registry, root, source, motion,
    context: { baseurl: '', media, settings: { value: (key) => key === 'broadcasts.enabled' }, ...pageParts, ServerConnection: kit.ServerConnection },
    importModule: async () => ({ DisplayTakeover }),
    warn: (message, error) => { throw error ?? new Error(message); },
  });
  const layer = root.querySelector('[data-layer="takeover"]');
  return { document, root, source, motion, host, layer, kit, calls, reports };
}

const bar = (layer) => layer.querySelector('.ocs__takeover-bar');
// The band's words sit in one <b> in the bar: the bar is a flex row with a gap, so word cells that
// turned over straight inside it would each take the gap (wide holes between the words on a TV).
const bandWords = (layer) => bar(layer).querySelector('b');
const cardLine = (layer, tag) => layer.querySelector('.ocs__takeover-card')?.querySelector(tag) ?? null;

test('the registry entry puts the takeover in the takeover layer, on any media, when broadcasts are on', () => {
  const [entry] = readRegistry().display_modules.filter((item) => item.id === 'takeover').map((item) => item.entry);
  assert.equal(entry.layer, 'takeover');
  assert.equal(entry.media, 'any', 'a card rides the feed on mesh too');
  assert.equal(entry.setting, 'broadcasts.enabled');
  assert.equal(entry.module, 'assets/js/projects/calls/display-takeover.js');
  assert.equal(entry.class, 'DisplayTakeover');
  // The TV's words are the console's: its preview shows exactly what a TV shows.
  ['on_air', 'band_teacher', 'band_student', 'starting', 'sound_off'].forEach((key) => assert.equal(entry.text[key], words.text[key], key));
});

test('it wants the screen only for a broadcast that lists this TV, once its startsAt has come', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { source, layer } = await onTv();
  source.push(feed(0, [card({ screens: [6] })]));
  assert.equal(layer.dataset.state, 'closed', 'another room\'s screen');
  assert.ok(layer.querySelector('.ocs__takeover') === null);
  source.push(feed(5500, [card()]));
  assert.equal(layer.dataset.state, 'closed', 'not before the beat');
  assert.equal(cardLine(layer, 'h2').textContent, 'Assembly moved to 10:30', 'built inside the closed layer, ready for the wipe');
  assert.equal(layer.lastChild.className, 'ocs__sweep', 'the sweep rides the wipe as the layer\'s last child');
  source.push(feed(6500, [card()]));
  assert.equal(layer.dataset.state, 'opening', 'the poll at the beat still lists it: the takeover wipes in');
  assert.equal(layer.hasAttribute('data-late'), false);
});

test('a broadcast cancelled before the TVs\' last poll never shows', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { source, layer, motion } = await onTv();
  source.push(feed(0, [card()], { pollAgainAt: iso(5500) }));
  assert.equal(motion.beats.length, 1, 'the takeover waits for the beat');
  // The teacher cancels at "On air in 4"; the pollAgainAt poll (startsAt − 1 s) no longer lists it.
  source.push(feed(5500, []));
  assert.equal(motion.beats[0].cancelled, true);
  t.mock.timers.tick(1000);
  motion.beats[0].fn('on-time');
  source.push(feed(6600, []));
  assert.equal(layer.dataset.state, 'closed', 'no TV wipes in');
  assert.ok(layer.querySelector('.ocs__takeover') === null, 'and the prepared card is gone');
});

test('the band names a role, never a person, and the name turns over as the wipe reveals it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { source, layer, motion } = await onTv();
  source.push(feed(0, [card()]));
  assert.equal(bandWords(layer).dataset.flapped, undefined, 'nothing turns over inside the closed layer');
  t.mock.timers.tick(6500);
  motion.beats[0].fn('on-time');
  assert.equal(bar(layer).textContent, `${words.text.on_air} · ${words.text.band_teacher}`);
  assert.equal(bandWords(layer).dataset.flapped, 'yes');
  assert.equal(bar(layer).children.length, 1, 'the words turn over inside their <b>, not as the bar\'s own items');
  source.push(feed(7000, [card({ id: 'BBBBBBBBBBBBBBBB', band: 'STUDENT', startsAt: iso(7000) })]));
  assert.equal(bar(layer).textContent, `${words.text.on_air} · ${words.text.band_student}`);
  assert.equal(layer.closest('main').textContent.includes('ada'), false);
});

test('a card\'s words go on the TV as text', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { source, layer } = await onTv();
  const sneaky = '<img src=x onerror=alert(1)>';
  source.push(feed(7000, [card({ title: sneaky, card: { title: sneaky, body: sneaky }, startsAt: iso(6500) })]));
  assert.equal(layer.querySelectorAll('img').length, 0);
  assert.equal(cardLine(layer, 'h2').textContent, sneaky);
  assert.equal(cardLine(layer, 'p').textContent, sneaky);
});

test('a TV that learns of a broadcast more than a second late fades in and never replays the intro', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { source, layer } = await onTv();
  source.push(feed(9000, [card()]));
  assert.equal(layer.dataset.state, 'opening');
  assert.equal(layer.hasAttribute('data-late'), true, 'the grammar fades a late takeover in over 200ms');
  assert.equal(bandWords(layer).dataset.flapped, undefined, 'the band is just there');
  assert.equal(bar(layer).textContent, `${words.text.on_air} · ${words.text.band_teacher}`);
});

test('the broadcast ending hands the screen back, and the card goes once the wipe has closed', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { source, layer } = await onTv();
  source.push(feed(6500, [card()]));
  await settle();
  assert.equal(layer.dataset.state, 'open');
  source.push(feed(20000, []));
  assert.equal(layer.dataset.state, 'closing');
  await settle();
  await settle();
  assert.equal(layer.dataset.state, 'closed');
  assert.ok(layer.querySelector('.ocs__takeover') === null);
  // endsAt passing does the same, even while Spring still lists it.
  source.push(feed(30000, [card({ startsAt: iso(30000), endsAt: iso(31000) })]));
  assert.equal(layer.dataset.state, 'opening');
  source.push(feed(31500, [card({ startsAt: iso(30000), endsAt: iso(31000) })]));
  assert.equal(layer.dataset.state, 'closing');
});

test('a picture broadcast connects inside the closed layer with the TV\'s own watch pass', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-CCCCCCCCCCCCCCCC', token: 'watch-token', expiresIn: 60, canModerate: false, media: 'galene' };
  const { source, layer, kit, calls } = await onTv({ routes: { 'POST /api/calls/broadcasts/watch': () => answer(200, pass) } });
  const camera = card({ id: 'CCCCCCCCCCCCCCCC', kind: 'CAMERA', title: 'Assembly', card: null, watch: true });
  source.push(feed(1000, [camera]));
  await settle();
  const asked = calls.find((call) => call.path === '/api/calls/broadcasts/watch');
  assert.deepEqual(asked.body, { id: 'CCCCCCCCCCCCCCCC' });
  assert.equal(asked.init.headers.Authorization, 'Bearer device-key', 'the TV\'s key goes in a header, never the URL');
  assert.equal(asked.url.includes('device-key'), false);
  const sc = kit.galene.connections.at(-1);
  assert.equal(sc.url, pass.url);
  assert.deepEqual(sc.sent.find((message) => message.type === 'join'), { type: 'join', kind: 'join', group: pass.group, username: undefined, data: undefined, token: 'watch-token' });
  assert.ok(sc.sent.some((message) => message.type === 'request'), 'it asks for the picture');
  assert.equal(layer.dataset.state, 'closed');
  assert.equal(layer.querySelector('figure.ocs__pane').classList.contains('ocs__pane--waiting'), true, '"Starting…" until the first frame');
  assert.equal(layer.querySelector('.ocs__pane-label').textContent, words.text.starting);
  assert.equal(layer.getAttribute('aria-label'), `${words.text.on_air} · ${words.text.band_teacher} · Assembly`, 'the layer names the broadcast; the band turns over on the beat');
  const teacher = 'teacher-conn';
  sc.addUser(teacher, 'broadcaster');
  sc.offer(teacher, 'camera', ['video']);
  await settle();
  const video = layer.querySelector('video.ocs__pane-media');
  assert.ok(video?.srcObject, 'the picture plays in the pane');
  assert.equal(video.muted, true, 'no sound unless the teacher sent it');
  assert.equal(layer.querySelector('figure.ocs__pane').classList.contains('ocs__pane--waiting'), false);
  assert.ok(layer.querySelector('.ocs__pane-label') === null);
  // It ends: the connection closes once the layer has closed.
  source.push(feed(9000, []));
  await settle();
  await settle();
  assert.equal(sc.closes, 1);
});

test('a TV that can\'t play a broadcast\'s sound says so on screen and in its next poll', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-DDDDDDDDDDDDDDDD', token: 'watch-token', expiresIn: 60, canModerate: false, media: 'galene' };
  const { document, source, layer, kit, reports } = await onTv({ routes: { 'POST /api/calls/broadcasts/watch': () => answer(200, pass) } });
  const prototype = Object.getPrototypeOf(document.createElement('video'));
  prototype.play = function play() { return this.muted ? Promise.resolve() : Promise.reject(mediaError('NotAllowedError')); };
  source.push(feed(1000, [card({ id: 'DDDDDDDDDDDDDDDD', kind: 'SCREEN', title: 'Slides', card: null, audio: true, watch: true })]));
  await settle();
  const sc = kit.galene.connections.at(-1);
  sc.addUser('teacher-conn', 'broadcaster');
  sc.offer('teacher-conn', 'screenshare', ['video', 'audio']);
  await settle();
  await settle();
  const video = layer.querySelector('video.ocs__pane-media');
  assert.equal(video.muted, true, 'it plays muted rather than not at all');
  assert.equal(layer.querySelector('.ocs__signal').textContent, words.text.sound_off);
  assert.deepEqual(reports.at(-1), { soundBlocked: true });
  source.push(feed(9000, []));
  await settle();
  await settle();
  assert.deepEqual(reports.at(-1), { soundBlocked: false }, 'once it ends, nothing is blocked');
  delete prototype.play;
});

test('under mesh a card still takes over, and nothing asks for a pass', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { source, layer, calls, kit } = await onTv({ media: 'mesh' });
  source.push(feed(6500, [card()]));
  assert.equal(layer.dataset.state, 'opening');
  assert.equal(calls.length, 0);
  assert.equal(kit.galene.connections.length, 0);
});

test('a feed without a broadcast section, or from an unpaired TV, never takes over', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { source, layer } = await onTv();
  source.push(feed(6500, null));
  source.push({ kind: 'unpaired', code: { value: 'K7Q4PX' }, serverTime: iso(6500) });
  source.push(feed(6500, [card()], { screen: null }));
  assert.equal(layer.dataset.state, 'closed');
});

test('destroy lets go of the beat, the picture and the layer\'s content', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-EEEEEEEEEEEEEEEE', token: 'watch-token', expiresIn: 60, canModerate: false, media: 'galene' };
  const { source, layer, motion, kit, host } = await onTv({ routes: { 'POST /api/calls/broadcasts/watch': () => answer(200, pass) } });
  source.push(feed(0, [card({ id: 'EEEEEEEEEEEEEEEE', kind: 'CAMERA', card: null, title: 'Assembly', watch: true })]));
  await settle();
  host.destroy();
  assert.equal(motion.beats[0].cancelled, true);
  assert.equal(kit.galene.connections.at(-1).closes, 1);
  assert.ok(layer.querySelector('.ocs__takeover') === null);
});

test('mount on its own needs no host: wants and update answer a feed directly', () => {
  mock.timers.enable({ apis: ['Date'], now: T0 });
  try {
    const { document } = installFakeDom();
    const layer = document.createElement('section');
    layer.dataset.state = 'closed';
    const handle = DisplayTakeover.mount(layer, { text: words.text, motion: fakeMotion(), beat: () => () => {} });
    assert.equal(handle.wants(feed(7000, [card()])), true);
    handle.update(feed(7000, [card()]));
    assert.equal(cardLine(layer, 'h2').textContent, 'Assembly moved to 10:30');
    handle.destroy();
    assert.ok(layer.querySelector('.ocs__takeover') === null);
  } finally {
    mock.timers.reset();
  }
});

test('a watch pass that fails is asked for again with the next feed', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  let refusals = 1;
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-FFFFFFFFFFFFFFFF', token: 'watch-token', expiresIn: 60, canModerate: false, media: 'galene' };
  const warn = t.mock.method(console, 'warn', () => {});
  const { source, kit, calls } = await onTv({
    routes: { 'POST /api/calls/broadcasts/watch': () => (refusals-- > 0 ? answer(503, { reason: 'MEDIA_UNAVAILABLE' }) : answer(200, pass)) },
  });
  const screen = card({ id: 'FFFFFFFFFFFFFFFF', kind: 'SCREEN', card: null, title: 'Slides', watch: true });
  source.push(feed(1000, [screen]));
  await settle();
  assert.equal(kit.galene.connections.length, 0);
  assert.equal(warn.mock.callCount(), 1);
  source.push(feed(5500, [screen]));
  await settle();
  assert.equal(calls.filter((call) => call.path === '/api/calls/broadcasts/watch').length, 2);
  assert.equal(kit.galene.connections.length, 1);
  source.push(feed(6000, [screen]));
  await settle();
  assert.equal(calls.filter((call) => call.path === '/api/calls/broadcasts/watch').length, 2, 'connected: no third pass');
});

test('on room-tv\'s TV page the watch pass goes through its source, with the TV\'s key', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-EEEEEEEEEEEEEEEE', token: 'watch-token', expiresIn: 60, canModerate: false, media: 'galene' };
  const { source, kit, calls } = await onTv({ roomTvPage: true, routes: { 'POST /api/calls/broadcasts/watch': () => answer(200, pass) } });
  source.push(feed(1000, [card({ id: 'EEEEEEEEEEEEEEEE', kind: 'CAMERA', title: 'Assembly', card: null, watch: true })]));
  await settle();
  const asked = calls.find((call) => call.path === '/api/calls/broadcasts/watch');
  assert.deepEqual(asked?.body, { id: 'EEEEEEEEEEEEEEEE' });
  assert.equal(asked.init.headers.Authorization, 'Bearer device-key');
  assert.equal(kit.galene.connections.length, 1, 'the picture connects');
});

test('on room-tv\'s TV page blocked sound changes only soundBlocked in the status the TV tells Spring', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-FFFFFFFFFFFFFFFF', token: 'watch-token', expiresIn: 60, canModerate: false, media: 'galene' };
  const { document, source, kit, reports } = await onTv({
    roomTvPage: true, tvStatus: { status: 'showing', soundBlocked: false }, routes: { 'POST /api/calls/broadcasts/watch': () => answer(200, pass) },
  });
  const prototype = Object.getPrototypeOf(document.createElement('video'));
  prototype.play = function play() { return this.muted ? Promise.resolve() : Promise.reject(mediaError('NotAllowedError')); };
  source.push(feed(1000, [card({ id: 'FFFFFFFFFFFFFFFF', kind: 'SCREEN', title: 'Slides', card: null, audio: true, watch: true })]));
  await settle();
  const sc = kit.galene.connections.at(-1);
  sc.addUser('teacher-conn', 'broadcaster');
  sc.offer('teacher-conn', 'screenshare', ['video', 'audio']);
  await settle();
  await settle();
  assert.deepEqual(reports.at(-1), ['showing', { soundBlocked: true }], 'a student\'s screen shown under the takeover stays "showing"');
  source.push(feed(9000, []));
  await settle();
  await settle();
  assert.deepEqual(reports.at(-1), ['showing', { soundBlocked: false }]);
  delete prototype.play;
});
