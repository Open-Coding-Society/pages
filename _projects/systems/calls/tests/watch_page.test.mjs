// WatchPage: Demo Night's booth guests (/calls/watch/?event=<slug>#code=<code>). A door code from the
// page's fragment, or typed, opens the event's booths (POST /api/calls/guests/booths, the code as a
// Bearer key and never in an address). Each booth card says if it is live, if a teacher is there, if
// a screen is showing and how many guests watch (counted, never named). Watch asks for a watch-only
// pass (POST /api/calls/guests/watch) and shows the booth's shared screens with no sound and no
// student's name; when the teacher leaves, watching stops and the page says why. Under mesh the page
// lists the booths with one line and no Watch.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as kit from '../../../../assets/js/motion/index.js';
import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { WatchPage } from '../js/watch-page.js';
import { createFakeGalene } from './fake-galene.mjs';
import { flush } from './fake-mesh.mjs';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';
import { ManualTimers } from './stage-helpers.mjs';

const WORDS = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/guests.yml', import.meta.url))], { encoding: 'utf8' }));
const W = WORDS.watch;
const strings = readStrings();
const CODE = 'K7Q4PX9M';
const NOW = '2026-12-18T02:10:00Z';
const BOOTHS = Object.freeze({
  eventSlug: 'booth-night-test', expiresAt: '2026-12-18T05:00:00Z', media: 'galene', maxPerRoom: 50,
  booths: [
    { roomId: 41, title: 'Team Turing', live: true, teacher: true, showing: true, watching: 3 },
    { roomId: 42, title: 'Team Hopper', live: true, teacher: false, showing: false, watching: 1 },
    { roomId: 43, title: 'Team Lovelace', live: false, teacher: false, showing: false, watching: 0 },
  ],
});
const PASS = Object.freeze({ url: 'wss://galene.test/ws', group: 'ocs/call-41/screen', token: 'watch-pass', expiresIn: 60, canModerate: false, media: 'galene', iceServers: null });

function spring({ settings = { media: 'galene', features: { 'guests.watch-enabled': true } }, booths = answer(200, BOOTHS), watch = answer(200, PASS) } = {}) {
  const queues = { booths: [].concat(booths), watch: [].concat(watch) };
  const take = (name) => {
    const queue = queues[name];
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return typeof next === 'function' ? next() : next;
  };
  return (method, path) => {
    if (method === 'GET' && path === '/api/calls/settings/public') return answer(200, settings);
    if (method === 'POST' && path === '/api/calls/guests/booths') return take('booths');
    if (method === 'POST' && path === '/api/calls/guests/watch') return take('watch');
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

async function open({ hash = `#code=${CODE}`, search = '?event=booth-night-test', springEnabled = true, routes = spring() } = {}) {
  const { document } = installFakeDom();
  const kitGalene = createFakeGalene({ identity: 'watch-id' });
  const root = document.createElement('main');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const timers = new ManualTimers(NOW);
  let loads = 0;
  const page = new WatchPage({
    root,
    strings,
    words: WORDS,
    config: { ...CONFIG, springEnabled },
    motion: kit,
    registry: { reasons: readRegistry().reasons },
    hash,
    search,
    loadGalene: async () => { loads += 1; return kitGalene.ServerConnection; },
    fetch: scripted.fetch,
    timers,
    random: () => 0,
    timeZone: 'America/Los_Angeles',
  });
  await page.begin();
  await flush();
  return { page, root, document, galene: kitGalene.galene, calls: scripted.calls, timers, loads: () => loads };
}

const hook = (root, name) => root.querySelector(`[data-call="${name}"]`);
const boothCell = (root, id) => root.querySelector(`[data-booth="${id}"]`);
const pills = (element) => element.querySelectorAll('.ocs__status-pill').map((pill) => pill.textContent.trim());
const asks = (env, path) => env.calls.filter((call) => call.path === path);
function assertShows(root, words) {
  assert.equal(typeof words, 'string', 'the words exist');
  assert.ok(words.length > 0, 'the words exist');
  assert.ok(root.textContent.includes(words), words);
}
async function press(element) {
  assert.ok(element, 'the button is on the page');
  element.click();
  await flush(10);
}
// Galène lists a student in the booth's screen group and their shared screen arrives.
function screenFrom(env, identity) {
  const sc = env.galene.connections.at(-1);
  const id = sc.someoneJoins({ identity, name: identity, camera: false, microphone: false, listed: false });
  sc.offer(id, 'screenshare', ['video']);
  return id;
}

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
  assertShows(env.root, W.busy);
  assert.equal(env.root.querySelector('h2')?.textContent, W.page_title, 'the page keeps its heading');
  await env.timers.advance(29_000);
  assert.equal(busy.reads(), 1, 'it waits as long as Spring asked');
  await env.timers.advance(2_000);
  await flush();
  assert.equal(busy.reads(), 2);
  assert.equal(env.page.state, 'booths');
});

test('Try again on a busy start asks once, and not again when the wait runs out', async () => {
  const busy = busyAtFirst(30);
  const env = await open({ routes: busy.routes });
  await press(hook(env.root, 'try-again'));
  assert.equal(busy.reads(), 2);
  assert.equal(env.page.state, 'booths');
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

test('a Flask-only site sends nothing and says calls are off', async () => {
  const env = await open({ springEnabled: false });
  assert.equal(env.page.state, 'unavailable');
  assert.equal(env.calls.length, 0);
  assertShows(env.root, strings.text.turned_off);
});

test('booth watching turned off: the public settings say so, and the code is never sent', async () => {
  const env = await open({ routes: spring({ settings: { media: 'galene', features: { 'guests.watch-enabled': false } } }) });
  assert.equal(env.page.state, 'off');
  assertShows(env.root, W.turned_off);
  assert.equal(asks(env, '/api/calls/guests/booths').length, 0);
});

test('the door code in the fragment opens the booths, sent as a Bearer key and never in an address', async () => {
  const env = await open({ hash: '#code=k7q4-px9m' });
  assert.equal(env.page.state, 'booths');
  const [ask] = asks(env, '/api/calls/guests/booths');
  assert.equal(ask.init.headers.Authorization, `Bearer ${CODE}`);
  assert.ok(env.calls.every((call) => !call.url.includes(CODE)));
  assert.ok(env.calls.every((call) => call.init.credentials === 'omit'), 'a guest page never sends a sign-in cookie');
  assert.equal(env.root.querySelector('h2').textContent, W.page_title);
  assertShows(env.root, 'Your code works until 9:00 PM.');
});

test('each booth card says if it is live, if a teacher is there, if a screen shows and how many watch', async () => {
  const env = await open();
  const turing = boothCell(env.root, 41);
  assert.equal(turing.querySelector('h3').textContent, 'Team Turing');
  assert.deepEqual(pills(turing), [W.live, W.teacher, W.showing]);
  assertShows(turing, '3 guests watching');
  assert.equal(turing.querySelector('[data-call="watch"]').disabled, false);
  const hopper = boothCell(env.root, 42);
  assert.deepEqual(pills(hopper), [W.live, W.no_teacher]);
  assertShows(hopper, W.watching_one);
  assert.equal(hopper.querySelector('[data-call="watch"]').disabled, true, 'no teacher, no watching');
  const lovelace = boothCell(env.root, 43);
  assert.deepEqual(pills(lovelace), [W.not_live]);
  assert.equal(lovelace.querySelector('[data-call="watch"]').disabled, true);
});

test('a full booth says so and can\'t be watched', async () => {
  const full = { ...BOOTHS, maxPerRoom: 3 };
  const env = await open({ routes: spring({ booths: answer(200, full) }) });
  const turing = boothCell(env.root, 41);
  assert.equal(turing.querySelector('[data-call="watch"]').disabled, true);
  assertShows(turing, W.full);
});

test('without a code the page asks for one; a wrong code says so on the field', async () => {
  const env = await open({ hash: '', routes: spring({ booths: [answer(401, { reason: 'CODE_EXPIRED' }), answer(200, BOOTHS)] }) });
  assert.equal(env.page.state, 'code');
  assert.equal(asks(env, '/api/calls/guests/booths').length, 0, 'nothing asked before a code');
  const input = hook(env.root, 'watch-code');
  input.value = 'zzzz-zzzz';
  await press(hook(env.root, 'watch-open'));
  assert.equal(asks(env, '/api/calls/guests/booths').length, 1);
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assertShows(env.root, W.code_gone);
  input.value = 'k7q4 px9m';
  hook(env.root, 'watch-code-form').dispatchEvent(fakeEvent('submit'));
  await flush(10);
  assert.equal(env.page.state, 'booths');
  assert.equal(asks(env, '/api/calls/guests/booths')[1].init.headers.Authorization, `Bearer ${CODE}`);
});

test('a code that is not a door code\'s shape is never sent', async () => {
  const env = await open({ hash: '' });
  hook(env.root, 'watch-code').value = 'hello';
  await press(hook(env.root, 'watch-open'));
  assert.equal(asks(env, '/api/calls/guests/booths').length, 0);
  assert.equal(hook(env.root, 'watch-code').getAttribute('aria-invalid'), 'true');
});

test('the booths refresh while the list is open', async () => {
  const env = await open();
  assert.equal(asks(env, '/api/calls/guests/booths').length, 1);
  await env.timers.advance(10_000);
  assert.equal(asks(env, '/api/calls/guests/booths').length, 2);
});

test('mesh: the booths are listed with one line and no Watch', async () => {
  const env = await open({ routes: spring({ settings: { media: 'mesh', features: { 'guests.watch-enabled': true } }, booths: answer(200, { ...BOOTHS, media: 'mesh' }) }) });
  assert.equal(env.page.state, 'booths');
  assert.equal(env.root.querySelectorAll('[data-call="watch"]').length, 0);
  assert.equal(hook(env.root, 'watch-mesh').textContent, W.mesh);
  assert.ok(boothCell(env.root, 41));
  assert.equal(env.loads(), 0);
});

test('Watch shows the booth\'s shared screens with no sound and no student\'s name', async () => {
  const env = await open();
  await press(boothCell(env.root, 41).querySelector('[data-call="watch"]'));
  const [ask] = asks(env, '/api/calls/guests/watch');
  assert.deepEqual(ask.body, { roomId: 41 });
  assert.equal(ask.init.headers.Authorization, `Bearer ${CODE}`);
  assert.equal(env.page.state, 'watching');
  const sc = env.galene.connections[0];
  assert.equal(sc.sent.find((message) => message.type === 'join').token, 'watch-pass');
  assert.deepEqual(sc.sent.find((message) => message.type === 'request').request, { screenshare: ['video'] });
  assertShows(env.root, W.nothing_shown);
  screenFrom(env, 'ada-lovelace-id');
  await flush();
  const panes = hook(env.root, 'screens').querySelectorAll('figure.ocs__pane');
  assert.equal(panes.length, 1);
  const video = panes[0].querySelector('video');
  assert.equal(video.muted, true);
  assert.equal(panes[0].querySelector('figcaption').textContent, 'Screen 1');
  assert.ok(!env.root.textContent.includes('ada-lovelace-id'), 'no student is named');
  assertShows(env.root, W.sound_off);
  assert.equal(env.root.querySelector('h3').textContent, 'Team Turing');
  screenFrom(env, 'grace-id');
  await flush();
  assert.equal(hook(env.root, 'screens').querySelectorAll('figure.ocs__pane').length, 2);
  // Like a call's own shared screens (call-stage.js): one under another, each at its picture's shape.
  // ocs__panes fills a height the page gives it, and this page gives none, so its screens had no height.
  assert.ok(hook(env.root, 'screens').classList.contains('ocs__stack'));
  assert.ok(!hook(env.root, 'screens').classList.contains('ocs__panes'));
});

test('the booths stop refreshing while a guest watches, and come back after', async () => {
  const env = await open();
  await press(boothCell(env.root, 41).querySelector('[data-call="watch"]'));
  const before = asks(env, '/api/calls/guests/booths').length;
  await env.timers.advance(30_000);
  assert.equal(asks(env, '/api/calls/guests/booths').length, before);
  await press(hook(env.root, 'watch-back'));
  assert.equal(env.page.state, 'booths');
  assert.equal(env.galene.connections[0].socket, null, 'the watch connection closed');
  assert.equal(asks(env, '/api/calls/guests/booths').length, before + 1);
});

test('when the teacher leaves, watching stops and the page says why', async () => {
  const left = { ...BOOTHS, booths: BOOTHS.booths.map((booth) => (booth.roomId === 41 ? { ...booth, teacher: false } : booth)) };
  const env = await open({ routes: spring({ booths: [answer(200, BOOTHS), answer(200, left)] }) });
  await press(boothCell(env.root, 41).querySelector('[data-call="watch"]'));
  env.galene.connections[0].kick('WAITING_FOR_SUPERVISOR');
  await flush(10);
  assert.equal(env.page.state, 'booths');
  assertShows(env.root, W.teacher_left);
  assert.equal(boothCell(env.root, 41).querySelector('[data-call="watch"]').disabled, true);
});

test('Spring\'s refusals of a watch say why and keep the list', async () => {
  for (const [refusal, words] of [[answer(409, { reason: 'WAITING_FOR_SUPERVISOR' }), W.no_teacher_now], [answer(409, { reason: 'WATCH_FULL' }), 'This booth is full right now']]) {
    const env = await open({ routes: spring({ watch: refusal }) });
    await press(boothCell(env.root, 41).querySelector('[data-call="watch"]'));
    assert.equal(env.page.state, 'booths');
    assert.equal(env.galene.connections.length, 0);
    assertShows(env.root, words);
  }
});

test('a code that ends while the list is open goes back to the code field', async () => {
  const env = await open({ routes: spring({ booths: [answer(200, BOOTHS), answer(401, { reason: 'CODE_EXPIRED' })] }) });
  await env.timers.advance(10_000);
  assert.equal(env.page.state, 'code');
  assertShows(env.root, W.code_gone);
  await env.timers.advance(60_000);
  assert.equal(asks(env, '/api/calls/guests/booths').length, 2, 'no more asking with an ended code');
});

test('booth titles from Spring show as text, never as markup', async () => {
  const sneaky = { ...BOOTHS, booths: [{ ...BOOTHS.booths[0], title: '<img src=x onerror=alert(1)>' }] };
  const env = await open({ routes: spring({ booths: answer(200, sneaky) }) });
  assert.equal(env.root.querySelectorAll('img').length, 0);
  assert.equal(boothCell(env.root, 41).querySelector('h3').textContent, '<img src=x onerror=alert(1)>');
});

test('destroy lets go of the watch, the refreshes and every timer', async () => {
  const env = await open();
  await press(boothCell(env.root, 41).querySelector('[data-call="watch"]'));
  env.page.destroy();
  assert.equal(env.galene.connections[0].socket, null);
  const before = env.calls.length;
  await env.timers.advance(120_000);
  assert.equal(env.calls.length, before);
  assert.equal(env.timers.waiting, 0);
});
