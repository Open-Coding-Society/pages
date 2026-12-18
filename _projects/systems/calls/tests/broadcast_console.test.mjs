// The broadcast console, /calls/broadcasts/ (UI-DIRECTION 6.17, MOTION-DIRECTION 5.2): a teacher picks
// a source, writes the card (a live 16:9 preview shows exactly what the TVs will), picks screens, ticks
// the release box for anything with a picture, and goes live: "On air in 6" counts to Spring's
// startsAt with Cancel until two seconds before, then On air with each screen's state, then End.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { BroadcastConsole } from '../js/broadcast-console.js';
import { createFakeGalene, mediaError } from './fake-galene.mjs';
import { answer, CONFIG, readRegistry, scriptedFetch } from './helpers.mjs';

const words = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/broadcasts.yml', import.meta.url))], { encoding: 'utf8' }));
const say = words.text;
const T0 = Date.parse('2026-12-16T18:00:00Z');
const iso = (ms) => new Date(T0 + ms).toISOString();
const ID = 'AAAAAAAAAAAAAAAA';
const OK = { available: true, reason: null };
const OFF = { available: false, reason: 'MEDIA_UNAVAILABLE' };
const LIMITS = { titleLength: 40, cardLength: 90, maxLive: 4, maxMinutes: 60, cancelBeforeSeconds: 2 };
const SCREENS = [
  { id: 5, name: 'Front TV', room: 'Room 101', contextType: 'COURSE', online: true, offlineSince: null },
  { id: 6, name: 'Hall TV', room: 'Room 104', contextType: 'COURSE', online: true, offlineSince: null },
  { id: 7, name: 'Library TV', room: 'Library', contextType: 'GROUP', online: false, offlineSince: '2026-12-16T17:02:00Z' },
];

function overview({ media = 'galene', screens = SCREENS, live = [], ended = [], sources = null } = {}) {
  return {
    serverTime: iso(0), media, limits: LIMITS, screens, live, ended,
    sources: sources ?? (media === 'galene'
      ? { CARD: OK, SCREEN: OK, CAMERA: OK, ENCODER: { available: false, reason: 'INGEST_OFF' } }
      : { CARD: OK, SCREEN: OFF, CAMERA: OFF, ENCODER: OFF }),
  };
}

function broadcast(overrides = {}) {
  return {
    id: ID, kind: 'CARD', band: 'TEACHER', title: 'Assembly moved to 10:30', card: { title: 'Assembly moved to 10:30', body: 'Go straight to the gym.' },
    audio: false, state: 'COUNTING', startsAt: iso(6500), cancelUntil: iso(4500), endsAt: iso(6500 + 3600000), mine: true, requestId: null,
    screens: [
      { id: 5, name: 'Front TV', room: 'Room 101', state: 'STARTING', offlineSince: null, soundBlocked: false },
      { id: 6, name: 'Hall TV', room: 'Room 104', state: 'STARTING', offlineSince: null, soundBlocked: false },
    ],
    showing: 0, endedAt: null, endedBecause: null, ...overrides,
  };
}

function fakeMotion({ reduced = false, soundOn = false } = {}) {
  const log = { flaps: [], toasts: [], cues: [], nudges: 0, transitions: [], pollers: [], beats: [] };
  class Poller {
    constructor(fn, options) {
      this.fn = fn;
      this.options = options;
      this.ats = [];
      log.pollers.push(this);
    }

    start() { this.running = true; this.fn(); }

    stop() { this.running = false; }

    at(when) { this.ats.push(when); }
  }
  return {
    log,
    Poller,
    Motion: { reduced, tier: 'full', transition: (update, { types = [] } = {}) => { log.transitions.push(types); update(); return Promise.resolve(); }, firstFrame: () => Promise.resolve() },
    Flap: { set: (element, text) => { log.flaps.push(text); element.textContent = text; } },
    SyncedBeat: {
      offset: (serverTime, receivedAt) => Date.parse(serverTime) - receivedAt,
      at(startsAt, offset, fn) {
        const beat = { startsAt, fn, cancelled: false };
        log.beats.push(beat);
        return () => { beat.cancelled = true; };
      },
    },
    Feedback: {
      pending(button, label) {
        const before = button.textContent;
        button.textContent = label;
        button.disabled = true;
        return () => { button.textContent = before; button.disabled = false; };
      },
      done() {},
      failed() { return () => {}; },
      nudge() { log.nudges += 1; },
    },
    Toasts: { show: (text, options = {}) => log.toasts.push({ text, ...options }) },
    SoundCues: { get enabled() { return soundOn; }, play: (cue) => log.cues.push(cue) },
  };
}

function fakeTimers() {
  const pending = new Map();
  let next = 0;
  return {
    pending,
    setTimeout(fn, ms) { next += 1; pending.set(next, { fn, ms }); return next; },
    clearTimeout(id) { pending.delete(id); },
    async run() {
      const due = [...pending.values()];
      pending.clear();
      due.forEach(({ fn }) => fn());
      await settle();
      await settle();
    },
  };
}

async function openConsole({ media = 'galene', routes = {}, over = null, requests = null, reduced = false, soundOn = false, failures = {} } = {}) {
  const { document } = installFakeDom();
  document.title = 'Broadcasts';
  const root = document.createElement('div');
  document.body.appendChild(root);
  const kit = createFakeGalene({ failures });
  const state = { overview: over ?? overview({ media }) };
  const scripted = scriptedFetch(CONFIG.javaURI, (method, path, call) => {
    const key = `${method} ${path}`;
    if (routes[key]) return routes[key](call, state);
    if (key === 'GET /api/calls/broadcasts') return answer(200, typeof state.overview === 'function' ? state.overview() : state.overview);
    if (key === 'GET /api/calls/broadcasts/requests') return requests ? answer(200, { serverTime: iso(0), requests }) : answer(404, { reason: 'BROADCASTS_OFF' });
    return answer(404, { reason: 'BROADCAST_NOT_FOUND' });
  });
  const motion = fakeMotion({ reduced, soundOn });
  const timers = fakeTimers();
  const console = BroadcastConsole.start({
    root, words, config: { ...CONFIG }, motion, registry: { reasons: readRegistry().reasons }, fetch: scripted.fetch,
    navigator: { mediaDevices: kit.devices }, loadGalene: async () => kit.ServerConnection, MediaStream: kit.MediaStream, timers,
  });
  await settle();
  await settle();
  return { document, root, console, kit, motion, timers, calls: scripted.calls, state, log: motion.log };
}

const hook = (root, name) => root.querySelector(`[data-broadcast="${name}"]`);
const source = (root, kind) => root.querySelector(`[data-kind="${kind}"]`);
const screenCard = (root, id) => hook(root, 'screens').querySelector(`[data-screen="${id}"]`);
// The source dropdown and a TV's box change the way a browser does: the value first, then "change".
async function pick(root, kind) {
  const select = hook(root, 'sources');
  select.value = kind;
  select.dispatchEvent(new Event('change'));
  await settle();
  await settle();
}
async function tick(box) {
  box.checked = !box.checked;
  box.dispatchEvent(new Event('change'));
  await settle();
  await settle();
}
const posts = (calls, path) => calls.filter((call) => call.method === 'POST' && call.path === path);
function type(field, value) {
  field.value = value;
  field.dispatchEvent(Object.assign(new Event('input'), {}));
}
async function click(element) {
  element.click();
  await settle();
  await settle();
}

// Spring takes the broadcast, and the console's next polls list it.
const started = (over = {}) => ({
  'POST /api/calls/broadcasts': (call, state) => {
    state.overview = overview({ media: state.overview.media, live: [broadcast(over)] });
    return answer(200, { serverTime: iso(0), broadcast: broadcast(over) });
  },
});

test('a signed-out visitor is asked to sign in, a student is told who broadcasts, and an off school says so', async () => {
  const out = await openConsole({ routes: { 'GET /api/calls/broadcasts': () => answer(401, { reason: 'NOT_SIGNED_IN' }) } });
  assert.ok(out.root.textContent.includes(say.signed_out));
  assert.equal(out.root.querySelector('a').getAttribute('href'), '/login');
  const student = await openConsole({ routes: { 'GET /api/calls/broadcasts': () => answer(403, { reason: 'NOT_ALLOWED' }) } });
  assert.ok(student.root.textContent.includes(say.not_staff));
  const off = await openConsole({ routes: { 'GET /api/calls/broadcasts': () => answer(404, { reason: 'BROADCASTS_OFF' }) } });
  assert.ok(off.root.textContent.includes(say.broadcasts_off));
  assert.equal(off.log.pollers[0].running, false, 'nothing keeps asking');
  assert.ok(hook(off.root, 'go-live') === null);
});

test('the source dropdown lists all four and says whether each works here; on mesh only the card does', async () => {
  const galene = await openConsole();
  assert.equal(hook(galene.root, 'sources').value, 'CARD', 'the card is chosen to start with');
  assert.equal(source(galene.root, 'SCREEN').disabled, false);
  assert.equal(source(galene.root, 'ENCODER').disabled, true);
  assert.ok(source(galene.root, 'ENCODER').textContent.includes(say.encoder_off));
  assert.equal(hook(galene.root, 'source-about').textContent, say.card_line, 'the line under it says what the chosen source does');
  const mesh = await openConsole({ media: 'mesh' });
  ['SCREEN', 'CAMERA', 'ENCODER'].forEach((kind) => {
    assert.equal(source(mesh.root, kind).disabled, true, kind);
    assert.ok(source(mesh.root, kind).textContent.includes(say.needs_media_server), kind);
  });
  await pick(mesh.root, 'SCREEN');
  assert.equal(hook(mesh.root, 'sources').value, 'CARD', 'a greyed-out source can\'t be chosen');
  assert.equal(hook(mesh.root, 'source-about').textContent, say.card_line);
});

test('the card counts as you type, and the preview shows the words the TVs will', async () => {
  const { root } = await openConsole();
  type(hook(root, 'card-title'), 'Assembly moved to 10:30');
  type(hook(root, 'card-body'), 'Go straight to the gym after second period.');
  assert.equal(hook(root, 'title-count').textContent, '23/40');
  assert.equal(hook(root, 'body-count').textContent, '43/90');
  const preview = hook(root, 'preview');
  assert.equal(preview.querySelector('.ocs__takeover-card').querySelector('h2').textContent, 'Assembly moved to 10:30');
  assert.equal(preview.querySelector('.ocs__takeover-card').querySelector('p').textContent, 'Go straight to the gym after second period.');
  assert.equal(preview.querySelector('.ocs__takeover-bar').textContent, `${say.on_air} · ${say.band_teacher}`);
  assert.equal(preview.querySelector('.ocs__screen').classList.contains('ocs__screen--preview'), true);
  // Ready: the line under Go live says where it goes and that it can still be cancelled.
  assert.equal(hook(root, 'go-live').disabled, false);
  assert.equal(hook(root, 'why-not').textContent, say.ready_line.replace('{count}', '2'));
  await tick(screenCard(root, 6));
  assert.equal(hook(root, 'why-not').textContent, say.ready_line_one);
  assert.equal(hook(root, 'share-count').textContent, say.sharing_to_one);
  // Three rows: a whole 90-character line shows on a phone without scrolling the field.
  assert.equal(hook(root, 'card-body').getAttribute('rows'), '3');
  type(hook(root, 'card-body'), 'x'.repeat(91));
  assert.equal(hook(root, 'body-count').textContent, '91/90');
  assert.equal(hook(root, 'body-count').getAttribute('data-state'), 'over');
  assert.equal(hook(root, 'go-live').disabled, true);
  assert.equal(hook(root, 'why-not').textContent, say.why_not_long);
  assert.ok(hook(root, 'go-live').getAttribute('aria-describedby').split(' ').includes(hook(root, 'why-not').id));
});

test('a card\'s words stay text in the preview and in the live list', async () => {
  const sneaky = '<img src=x onerror=alert(1)>';
  const { root } = await openConsole({ over: overview({ live: [broadcast({ mine: false, title: sneaky, card: { title: sneaky, body: sneaky }, state: 'LIVE' })] }) });
  type(hook(root, 'card-title'), sneaky);
  assert.equal(root.querySelectorAll('img').length, 0);
  assert.ok(hook(root, 'live').textContent.includes(sneaky));
});

test('the TVs are a checklist, room by room with their state, every online one chosen to start with', async () => {
  const { root } = await openConsole();
  type(hook(root, 'card-title'), 'Assembly');
  // "Sharing to 2 TVs" opens the checklist; the room leads each row, then the TV and its state.
  assert.equal(hook(root, 'share-count').textContent, say.sharing_to.replace('{count}', '2'));
  assert.equal(hook(root, 'screens').getAttribute('open'), null, 'closed while TVs are chosen');
  assert.equal(hook(root, 'screens').querySelector('ul').classList.contains('ocs__checklist'), true);
  const boxes = [...hook(root, 'screens').querySelectorAll('[data-screen]')];
  assert.deepEqual(boxes.map((box) => box.dataset.screen), ['7', '5', '6']);
  assert.deepEqual(boxes.map((box) => box.closest('li').querySelector('strong').textContent), ['Library', 'Room 101', 'Room 104']);
  assert.equal(screenCard(root, 5).checked, true);
  assert.equal(screenCard(root, 7).checked, false, 'an offline TV waits to be picked');
  const row = (id) => screenCard(root, id).closest('li');
  assert.ok(row(5).textContent.includes(`Front TV ${say.online}`) || row(5).textContent.includes(`Front TV`));
  assert.ok(row(5).querySelector('.ocs__status-pill--good').textContent.includes(say.online));
  assert.ok(row(5).querySelector('i').classList.contains('fa-tv'), 'an online TV shows a TV');
  assert.match(row(7).querySelector('.ocs__status-pill--bad').textContent, /Offline since \d{1,2}:02/);
  assert.ok(row(7).querySelector('i').classList.contains('fa-exclamation-triangle'), 'an offline TV shows a warning sign');
  await tick(screenCard(root, 5));
  await tick(screenCard(root, 6));
  assert.equal(hook(root, 'why-not').textContent, say.why_not_screens);
  assert.equal(hook(root, 'share-count').textContent, say.sharing_to.replace('{count}', '0'));
  assert.equal(hook(root, 'screens').getAttribute('open'), '', 'with none chosen the checklist opens');
  const manage = hook(root, 'manage-screens');
  assert.equal(manage.getAttribute('href'), '/calls/screens/');
});

test('Select all online picks every online TV and Deselect all picks none', async () => {
  const { root } = await openConsole();
  type(hook(root, 'card-title'), 'Assembly');
  await click(hook(root, 'clear-screens'));
  assert.deepEqual(['5', '6', '7'].map((id) => screenCard(root, id).checked), [false, false, false]);
  assert.equal(hook(root, 'why-not').textContent, say.why_not_screens);
  assert.equal(hook(root, 'go-live').disabled, true);
  await click(hook(root, 'all-online'));
  assert.deepEqual(['5', '6', '7'].map((id) => screenCard(root, id).checked), [true, true, false]);
  assert.equal(hook(root, 'share-count').textContent, say.sharing_to.replace('{count}', '2'));
  assert.equal(hook(root, 'go-live').disabled, false);
});

test('with no paired screens the console says so and how to pair one', async () => {
  const { root } = await openConsole({ over: overview({ screens: [] }) });
  assert.ok(hook(root, 'screens').textContent.includes(say.no_screens));
  assert.equal(hook(root, 'pair-screen').getAttribute('href'), '/calls/display/claim/');
  assert.equal(hook(root, 'go-live').disabled, true);
  assert.equal(hook(root, 'why-not').textContent, say.why_not_unpaired, 'not "pick a screen" when there is none to pick');
  assert.ok(hook(root, 'all-online') === null && hook(root, 'clear-screens') === null, 'nothing to pick, so no All online or Clear');
});

test('go live sends the card, says Starting…, then counts down to Spring\'s startsAt with Cancel', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { root, calls, log, timers } = await openConsole({ routes: started() });
  type(hook(root, 'card-title'), 'Assembly moved to 10:30');
  type(hook(root, 'card-body'), 'Go straight to the gym.');
  assert.ok(hook(root, 'releases') === null, 'a card needs no release box');
  hook(root, 'go-live').click();
  assert.equal(hook(root, 'go-live').textContent, say.starting);
  await settle();
  await settle();
  assert.deepEqual(posts(calls, '/api/calls/broadcasts')[0].body, {
    kind: 'CARD', title: 'Assembly moved to 10:30', card: { title: 'Assembly moved to 10:30', body: 'Go straight to the gym.' }, screens: [5, 6], releasesOnFile: false, audio: false,
  });
  assert.ok(log.transitions.some((types) => types.includes('ocs-golive')));
  assert.ok(hook(root, 'go-live') === null, 'the button became the countdown');
  // The countdown is the grammar's ring: the words over the seconds, the ring emptying to the beat.
  const countdown = hook(root, 'countdown');
  assert.equal(countdown.textContent, 'On air in 7');
  assert.ok(countdown.classList.contains('ocs__countdown--ring'));
  assert.equal(countdown.style.getPropertyValue('--ocs-countdown-left'), '1');
  assert.ok(hook(root, 'cancel'));
  assert.equal(hook(root, 'preview').querySelector('.ocs__screen').getAttribute('data-state'), 'counting');
  t.mock.timers.tick(1000);
  await timers.run();
  assert.equal(hook(root, 'countdown').textContent, 'On air in 6');
  assert.equal(Number(hook(root, 'countdown').style.getPropertyValue('--ocs-countdown-left')).toFixed(3), (6 / 7).toFixed(3));
  assert.ok(log.flaps.includes('6'), 'the seconds flap');
});

test('Cancel before the TVs check takes it back: a toast, and Go live again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { root, calls, log } = await openConsole({
    routes: { ...started(), [`POST /api/calls/broadcasts/${ID}/end`]: () => answer(200, { serverTime: iso(2000), broadcast: broadcast({ state: 'CANCELLED', endedBecause: 'CANCELLED', endedAt: iso(2000) }) }) },
  });
  type(hook(root, 'card-title'), 'Assembly');
  await click(hook(root, 'go-live'));
  t.mock.timers.tick(2000);
  await click(hook(root, 'cancel'));
  assert.equal(posts(calls, `/api/calls/broadcasts/${ID}/end`).length, 1);
  assert.deepEqual(log.toasts.map((toast) => toast.text), [say.cancelled]);
  assert.ok(hook(root, 'go-live'));
  assert.ok(hook(root, 'countdown') === null);
  assert.ok(hook(root, 'preview').querySelector('.ocs__screen').getAttribute('data-state') === null);
  assert.equal(log.beats[0].cancelled, true, 'the beat no longer fires');
});

test('two seconds before startsAt, Cancel gives way to End broadcast', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { root, timers } = await openConsole({ routes: started() });
  type(hook(root, 'card-title'), 'Assembly');
  await click(hook(root, 'go-live'));
  t.mock.timers.tick(4600);
  await timers.run();
  assert.ok(hook(root, 'cancel') === null);
  assert.ok(hook(root, 'end'));
  assert.equal(hook(root, 'countdown').textContent, 'On air in 2');
});

test('on the beat it is On air: the pill by the title, End by the count, the title in the tab, each screen\'s state', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const env = await openConsole({ routes: started(), soundOn: true });
  const { root, log, document } = env;
  type(hook(root, 'card-title'), 'Assembly moved to 10:30');
  await click(hook(root, 'go-live'));
  t.mock.timers.tick(6500);
  log.beats[0].fn('on-time');
  await settle();
  assert.equal(hook(root, 'on-air').textContent, say.on_air);
  assert.ok(hook(root, 'on-air').classList.contains('ocs__status-pill--live'));
  assert.equal(document.title, '● On air: Assembly moved to 10:30');
  assert.deepEqual(log.cues, ['on-air']);
  // UI-DIRECTION 6.17: "On air" and the time on air beside the page title, End broadcast by the count.
  const heading = hook(root, 'on-air-heading');
  assert.ok(heading.classList.contains('ocs__status-pill--live'));
  assert.equal(heading.textContent, `${say.on_air} 0:00`);
  assert.ok(heading.getAttribute('role') === null, 'the clock ticks every second, so it is no live region');
  assert.ok(hook(root, 'end'));
  assert.ok(hook(root, 'actions').contains(hook(root, 'end')));
  assert.ok(hook(root, 'banner') === null, 'no banner: the pill by the title says it');
  assert.equal(hook(root, 'preview').querySelector('.ocs__screen').getAttribute('data-state'), 'live');
  // The next poll says how each screen is doing.
  env.state.overview = overview({ live: [broadcast({ state: 'LIVE', showing: 1, screens: [
    { id: 5, name: 'Front TV', room: 'Room 101', state: 'SHOWING', offlineSince: null, soundBlocked: true },
    { id: 6, name: 'Hall TV', room: 'Room 104', state: 'OFFLINE', offlineSince: '2026-12-16T17:02:00Z', soundBlocked: false },
  ] })] });
  await log.pollers.at(-1).fn();
  await settle();
  const rows = [...hook(root, 'status-rows').querySelectorAll('li')];
  assert.equal(rows.length, 2);
  assert.ok(rows[0].textContent.includes(say.showing));
  assert.ok(rows[0].textContent.includes(say.sound_off), 'the teacher sees a blocked sound, not only the TV');
  assert.match(rows[1].textContent, /Offline since \d{1,2}:02/);
  assert.equal(hook(root, 'status-rows').getAttribute('aria-live'), 'polite');
  assert.equal(hook(root, 'readout').textContent.includes('1 of 2 showing'), true);
});

test('End broadcast says Ending…, flips to Off air, says how many screens showed it, and the tab and sound go back', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { root, log, document, timers } = await openConsole({
    soundOn: true,
    routes: { ...started(), [`POST /api/calls/broadcasts/${ID}/end`]: () => answer(200, { serverTime: iso(60000), broadcast: broadcast({ state: 'ENDED', endedBecause: 'ENDED', endedAt: iso(60000), showing: 14 }) }) },
  });
  type(hook(root, 'card-title'), 'Assembly');
  await click(hook(root, 'go-live'));
  t.mock.timers.tick(6500);
  log.beats[0].fn('on-time');
  await settle();
  hook(root, 'end').click();
  assert.equal(hook(root, 'end').textContent, say.ending);
  await settle();
  await settle();
  assert.equal(log.toasts.at(-1).text, 'Stopped sharing to 14 TVs');
  assert.deepEqual(log.cues, ['on-air', 'off-air']);
  assert.equal(document.title, 'Broadcasts');
  assert.ok(hook(root, 'on-air-heading') === null);
  // MOTION 5.2: the pill flips to Off air and the preview's edge shrinks, then the console is ready again.
  assert.equal(hook(root, 'on-air').textContent, say.off_air);
  assert.ok(hook(root, 'on-air').classList.contains('ocs__status-pill--neutral'));
  assert.equal(hook(root, 'preview').querySelector('.ocs__screen').getAttribute('data-state'), 'ended');
  assert.equal(hook(root, 'why-not').textContent, '', 'no "Ready for…" line while Off air holds, before Go live is back');
  await timers.run();
  assert.ok(hook(root, 'on-air') === null);
  assert.ok(hook(root, 'go-live'));
  assert.ok(hook(root, 'preview').querySelector('.ocs__screen').getAttribute('data-state') === null);
});

test('a refusal sits under Go live in words, with no nudge, and the button comes back', async () => {
  const { root, log } = await openConsole({ routes: { 'POST /api/calls/broadcasts': () => answer(409, { reason: 'TOO_MANY_BROADCASTS' }) } });
  type(hook(root, 'card-title'), 'Assembly');
  await click(hook(root, 'go-live'));
  const reason = readRegistry().reasons.find((item) => item.id === 'TOO_MANY_BROADCASTS').entry.text;
  assert.equal(hook(root, 'why-not').textContent, reason);
  assert.equal(hook(root, 'go-live').disabled, false);
  assert.equal(hook(root, 'go-live').textContent, say.go_live);
  assert.equal(log.nudges, 0);
});

test('a screen needs choosing and the release box before Go live, and then goes to its room with the owner\'s pass', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const pass = { url: 'wss://galene.test/ws', group: `ocs/tv-${ID}`, token: 'present-token', expiresIn: 60, canModerate: false, media: 'galene' };
  const { root, calls, kit, log } = await openConsole({
    routes: { ...started({ kind: 'SCREEN', card: null, title: 'Slides' }), [`POST /api/calls/broadcasts/${ID}/pass`]: () => answer(200, pass) },
  });
  await pick(root, 'SCREEN');
  type(hook(root, 'card-title'), 'Slides');
  assert.equal(hook(root, 'why-not').textContent, say.why_not_source);
  await click(hook(root, 'capture'));
  assert.ok(hook(root, 'preview').querySelector('video'), 'the preview plays what you share');
  assert.equal(hook(root, 'why-not').textContent, say.why_not_releases);
  const releases = hook(root, 'releases');
  releases.checked = true;
  releases.dispatchEvent(new Event('change'));
  assert.equal(hook(root, 'go-live').disabled, false);
  await click(hook(root, 'go-live'));
  assert.equal(posts(calls, '/api/calls/broadcasts')[0].body.releasesOnFile, true);
  assert.equal(posts(calls, '/api/calls/broadcasts')[0].body.kind, 'SCREEN');
  assert.equal(posts(calls, `/api/calls/broadcasts/${ID}/pass`).length, 1);
  await settle();
  const sc = kit.galene.connections[0];
  assert.equal(sc.sent.find((message) => message.type === 'join').token, 'present-token');
  assert.equal(Object.values(sc.up)[0].label, 'screenshare');
  assert.equal(log.pollers.at(-1).options.document, null, 'a picture keeps the console asking in a hidden tab, so the broadcast stays on');
  assert.ok(root.textContent.includes(say.keep_open));
});

test('a screen that stops sharing before Go live says so and Go live waits for a new one', async () => {
  const { root, kit } = await openConsole();
  await pick(root, 'SCREEN');
  type(hook(root, 'card-title'), 'Slides');
  await click(hook(root, 'capture'));
  kit.galene.screens[0].end();
  await settle();
  assert.equal(hook(root, 'source-line').textContent, say.source_stopped);
  assert.equal(hook(root, 'why-not').textContent, say.why_not_source);
  assert.ok(hook(root, 'preview').querySelector('video') === null);
});

test('a screen the browser refuses says so and keeps Go live off', async () => {
  const { root } = await openConsole({ failures: { screen: mediaError('NotAllowedError') } });
  await pick(root, 'SCREEN');
  await click(hook(root, 'capture'));
  assert.ok(hook(root, 'source-line').textContent.includes(say.source_blocked));
  assert.equal(hook(root, 'go-live').disabled, true);
});

test('sharing that stops mid-broadcast ends it, so no TV keeps a frozen picture', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const pass = { url: 'wss://galene.test/ws', group: `ocs/tv-${ID}`, token: 'present-token', expiresIn: 60, canModerate: false, media: 'galene' };
  const { root, calls, kit, log } = await openConsole({
    routes: {
      ...started({ kind: 'SCREEN', card: null, title: 'Slides' }),
      [`POST /api/calls/broadcasts/${ID}/pass`]: () => answer(200, pass),
      [`POST /api/calls/broadcasts/${ID}/end`]: () => answer(200, { serverTime: iso(9000), broadcast: broadcast({ state: 'ENDED', endedBecause: 'ENDED', endedAt: iso(9000), showing: 2 }) }),
    },
  });
  await pick(root, 'SCREEN');
  type(hook(root, 'card-title'), 'Slides');
  await click(hook(root, 'capture'));
  hook(root, 'releases').checked = true;
  hook(root, 'releases').dispatchEvent(new Event('change'));
  await click(hook(root, 'go-live'));
  await settle();
  kit.galene.screens[0].end();
  await settle();
  await settle();
  assert.equal(posts(calls, `/api/calls/broadcasts/${ID}/end`).length, 1);
  assert.equal(log.toasts.at(-1).text, say.ended_source);
});

test('an encoder gets its WHIP address and a masked key once it goes live', async () => {
  const key = { whipUrl: `https://galene.test/group/ocs/ocs-ingest/tv-${ID}.whip`, token: 'station-secret-key', expiresIn: 60 };
  const encoderOn = overview({ sources: { CARD: OK, SCREEN: OK, CAMERA: OK, ENCODER: OK } });
  const { root, calls } = await openConsole({
    over: encoderOn,
    routes: { ...started({ kind: 'ENCODER', card: null, title: 'Assembly' }), [`POST /api/calls/broadcasts/${ID}/pass`]: () => answer(200, key) },
  });
  await pick(root, 'ENCODER');
  type(hook(root, 'card-title'), 'Assembly');
  assert.equal(hook(root, 'why-not').textContent, say.why_not_releases, 'the encoder needs no capture here, only the box');
  hook(root, 'releases').checked = true;
  hook(root, 'releases').dispatchEvent(new Event('change'));
  await click(hook(root, 'go-live'));
  await settle();
  assert.ok(hook(root, 'encoder').textContent.includes(key.whipUrl));
  assert.equal(root.innerHTML.includes('station-secret-key'), false, 'the key stays masked');
  assert.ok(calls.every((call) => !call.url.includes('station-secret-key')));
});

test('Spring restarting ends every broadcast: the console says so and is ready again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const env = await openConsole({ routes: started() });
  type(hook(env.root, 'card-title'), 'Assembly');
  await click(hook(env.root, 'go-live'));
  env.state.overview = overview();
  await env.log.pollers.at(-1).fn();
  await settle();
  assert.ok(env.root.textContent.includes(say.restarted));
  assert.ok(hook(env.root, 'go-live'));
});

test('a broadcast that ended on its own says why', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const env = await openConsole({ routes: started() });
  type(hook(env.root, 'card-title'), 'Assembly');
  await click(hook(env.root, 'go-live'));
  env.state.overview = overview({ ended: [broadcast({ state: 'ENDED', endedBecause: 'TIME_UP', endedAt: iso(3600000) })] });
  await env.log.pollers.at(-1).fn();
  await settle();
  assert.equal(env.log.toasts.at(-1).text, 'The broadcast reached its 60-minute limit and ended.');
});

test('any teacher can end another teacher\'s broadcast from Live now', async () => {
  const other = broadcast({ id: 'BBBBBBBBBBBBBBBB', mine: false, state: 'LIVE', title: 'Fire drill at 2' });
  const { root, calls } = await openConsole({
    over: overview({ live: [other] }),
    routes: { 'POST /api/calls/broadcasts/BBBBBBBBBBBBBBBB/end': () => answer(200, { serverTime: iso(0), broadcast: { ...other, state: 'ENDED', endedBecause: 'ENDED', endedAt: iso(0) } }) },
  });
  const row = hook(root, 'live').querySelector('[data-id="BBBBBBBBBBBBBBBB"]');
  assert.ok(row.textContent.includes('Fire drill at 2'));
  // Whose it is and where, never "Yours" for someone else's.
  assert.ok(row.textContent.includes(say.band_teacher));
  assert.ok(!row.textContent.includes(say.live_by_you));
  await click(row.querySelector('[data-broadcast="end-other"]'));
  assert.equal(posts(calls, '/api/calls/broadcasts/BBBBBBBBBBBBBBBB/end').length, 1);
});

test('the station\'s waiting segments can be approved, with the release box for a screen, or declined', async () => {
  const waiting = [
    { id: 'RRRRRRRRRRRRRRRR', kind: 'SCREEN', title: 'Robot arm demo', card: null, minutes: 5, screens: 'SCHOOL', state: 'WAITING', groupId: 12, group: 'Team Vega', requester: 'Ada', courses: ['CSA'], createdAt: iso(-60000), broadcastId: null, startsAt: null },
    { id: 'SSSSSSSSSSSSSSSS', kind: 'CARD', title: 'Bake sale', card: { title: 'Bake sale', body: 'Friday at lunch' }, minutes: 2, screens: 'COURSE', state: 'WAITING', groupId: 13, group: 'Team Lyra', requester: 'Ben', courses: ['CSP'], createdAt: iso(-30000), broadcastId: null, startsAt: null },
  ];
  const { root, calls, log } = await openConsole({
    requests: waiting,
    routes: {
      'POST /api/calls/broadcasts/requests/RRRRRRRRRRRRRRRR/approve': () => answer(200, { serverTime: iso(0), request: { ...waiting[0], state: 'APPROVED' }, broadcast: broadcast({ id: 'CCCCCCCCCCCCCCCC', band: 'STUDENT', kind: 'SCREEN' }) }),
      'POST /api/calls/broadcasts/requests/SSSSSSSSSSSSSSSS/cancel': () => answer(200, { serverTime: iso(0), request: { ...waiting[1], state: 'DECLINED' }, broadcast: null }),
    },
  });
  const requests = hook(root, 'requests');
  const screen = requests.querySelector('[data-request="RRRRRRRRRRRRRRRR"]');
  assert.ok(screen.textContent.includes('Robot arm demo'));
  assert.ok(screen.textContent.includes('Team Vega'));
  assert.equal(screen.querySelector('a').getAttribute('href'), '/calls/?group=12', 'back to the group\'s call');
  const approve = screen.querySelector('[data-broadcast="approve"]');
  assert.equal(approve.disabled, true, 'a screen segment needs the release box first');
  const box = screen.querySelector('[data-broadcast="request-releases"]');
  box.checked = true;
  box.dispatchEvent(new Event('change'));
  await click(approve);
  assert.deepEqual(posts(calls, '/api/calls/broadcasts/requests/RRRRRRRRRRRRRRRR/approve')[0].body, { releasesOnFile: true });
  assert.equal(log.toasts.at(-1).text, 'Approved. Robot arm demo goes on air in a moment.');
  const card = requests.querySelector('[data-request="SSSSSSSSSSSSSSSS"]');
  assert.equal(card.querySelector('[data-broadcast="approve"]').disabled, false, 'a card needs no box');
  const decline = card.querySelector('[data-broadcast="decline"]');
  decline.click();
  assert.equal(decline.textContent, say.declining);
  await settle();
  await settle();
  assert.equal(posts(calls, '/api/calls/broadcasts/requests/SSSSSSSSSSSSSSSS/cancel').length, 1);
  assert.equal(log.toasts.at(-1).text, 'Declined Bake sale.');
});

test('with reduced motion the seconds swap instead of flapping', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const { root, log, timers } = await openConsole({ routes: started(), reduced: true });
  type(hook(root, 'card-title'), 'Assembly');
  await click(hook(root, 'go-live'));
  t.mock.timers.tick(1000);
  await timers.run();
  assert.equal(hook(root, 'countdown').textContent, 'On air in 6');
  assert.deepEqual(log.flaps, []);
});

test('destroy stops asking, lets go of the beat and the source, and puts the tab title back', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const env = await openConsole({ routes: started() });
  type(hook(env.root, 'card-title'), 'Assembly');
  await click(hook(env.root, 'go-live'));
  env.console.destroy();
  assert.equal(env.log.pollers.every((poller) => !poller.running), true);
  assert.equal(env.log.beats.every((beat) => beat.cancelled), true);
  assert.equal(env.timers.pending.size, 0);
  assert.equal(env.document.title, 'Broadcasts');
});

test('Ended lists what ended lately with how it ended and whose it was, and goes when there is none', async () => {
  const ended = [
    broadcast({ id: 'EEEEEEEEEEEEEEE1', title: 'Morning announcements', state: 'ENDED', endedBecause: 'ENDED', endedAt: iso(-60000), showing: 14 }),
    broadcast({ id: 'EEEEEEEEEEEEEEE2', title: 'Pajama day', band: 'STUDENT', state: 'CANCELLED', endedBecause: 'CANCELLED', endedAt: iso(-120000), showing: 0 }),
  ];
  const { root } = await openConsole({ over: overview({ ended }) });
  const rows = [...hook(root, 'ended').querySelectorAll('[data-id]')];
  assert.deepEqual(rows.map((row) => row.querySelector('.ocs__board-what').textContent), ['Morning announcements', 'Pajama day']);
  assert.equal(rows[0].querySelector('.ocs__board-where').textContent, 'Stopped sharing to 14 TVs');
  assert.equal(rows[0].querySelector('.ocs__status-pill').textContent, say.band_teacher);
  assert.equal(rows[1].querySelector('.ocs__board-where').textContent, say.cancelled);
  assert.equal(rows[1].querySelector('.ocs__status-pill').textContent, say.band_student);
  const quiet = await openConsole();
  assert.ok(hook(quiet.root, 'ended') === null);
});
