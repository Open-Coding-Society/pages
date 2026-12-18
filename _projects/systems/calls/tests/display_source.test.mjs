// The room TV's two sources. PairedSource: a TV with no one signed in gets a code, waits to be
// claimed (POST /displays/pass every 2 s) and then polls its feed, all through the motion kit's
// Poller; its device key lives in localStorage and only ever travels in an Authorization header.
// SessionSource: a teacher's own laptop showing their room with ?group= or ?course=.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallsApi } from '../js/calls-api.js';
import { PairedSource, SessionSource } from '../js/display-source.js';
import { CONFIG, answer, scriptedFetch } from './helpers.mjs';
import { clockTimers, memoryStorage, recordingMotion, tvFeed, tvSpring } from './room-tv-harness.mjs';

function pairedTv({ spring = tvSpring(), storage = memoryStorage(), random = () => 1 } = {}) {
  const { document } = installFakeDom();
  const timers = clockTimers();
  const scripted = scriptedFetch(CONFIG.javaURI, (method, path, call) => spring.route(method, path, call));
  const api = new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch });
  const feeds = [];
  const reports = [{ status: 'idle', soundBlocked: false }];
  const source = new PairedSource({
    api, storage, timers, document, random, Poller: recordingMotion().Poller, now: timers.now,
    report: () => reports.at(-1), version: 'room-tv.1',
  });
  source.subscribe((feed) => feeds.push(feed));
  const requests = (pattern) => scripted.calls.filter((call) => pattern.test(`${call.method} ${call.path}`));
  return { source, spring, storage, timers, feeds, calls: scripted.calls, requests, reports };
}

const authorization = (call) => call.init.headers?.Authorization ?? null;

test('with pairing off the TV says it is not paired and never asks for a code', async () => {
  const tv = pairedTv({ spring: tvSpring({ pairing: false }) });
  tv.source.start();
  await tv.timers.advance(0);
  assert.equal(tv.feeds.at(-1).kind, 'pairing-off');
  assert.equal(tv.requests(/displays\/codes/).length, 0);
  await tv.timers.advance(61000);
  assert.ok(tv.requests(/settings\/public/).length >= 2, 'it looks again in a minute');
  assert.equal(tv.requests(/displays\/codes/).length, 0);
});

test('an unpaired TV shows a code, keeps its key in localStorage and sends the key only as a Bearer header', async () => {
  const tv = pairedTv();
  tv.source.start();
  await tv.timers.advance(0);
  const unpaired = tv.feeds.at(-1);
  assert.equal(unpaired.kind, 'unpaired');
  assert.deepEqual(unpaired.code, { value: 'K7Q4M2', expiresAt: '2026-12-16T21:10:00Z' });
  assert.equal(tv.storage.getItem('ocs-display-key'), 'device-key-1');
  await tv.timers.advance(6000);
  const passes = tv.requests(/displays\/pass/);
  assert.ok(passes.length >= 3 && passes.length <= 4, `the pass is asked every 2 s (${passes.length})`);
  passes.forEach((call) => assert.equal(authorization(call), 'Bearer device-key-1'));
  tv.calls.forEach((call) => assert.doesNotMatch(call.url, /device-key/, 'no key in a URL'));
  assert.equal(authorization(tv.requests(/displays\/codes/)[0]), null, 'a code is asked for without a key');
});

test('the claim turns the TV to its room at once, then it polls the feed with its status every five seconds', async () => {
  let claimed = false;
  const spring = tvSpring({
    pass: () => (claimed
      ? answer(200, { waiting: false, media: 'galene', screen: { id: 7, name: 'Room 210 TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', contextType: 'COURSE', live: false, media: 'galene' } })
      : answer(200, { waiting: true })),
  });
  const tv = pairedTv({ spring, random: () => 1 });
  tv.source.start();
  await tv.timers.advance(0);
  claimed = true;
  await tv.timers.advance(2000);
  const paired = tv.feeds.find((feed) => feed.kind === 'paired');
  assert.equal(paired.room.name, 'CSA');
  assert.equal(paired.screen.name, 'Room 210 TV');
  const passesAtClaim = tv.requests(/displays\/pass/).length;
  await tv.timers.advance(11100);
  assert.equal(tv.requests(/displays\/pass/).length, passesAtClaim, 'no more pass polls once paired');
  const feeds = tv.requests(/displays\/feed/);
  assert.equal(feeds.length, 3, 'one at once, then every 5 s plus at most 0.5 s');
  assert.deepEqual(feeds[0].body, { status: 'idle', soundBlocked: false, version: 'room-tv.1' });
  feeds.forEach((call) => assert.equal(authorization(call), 'Bearer device-key-1'));
  assert.equal(tv.feeds.at(-1).sections.tv.schoolTimezone, 'America/Los_Angeles');
});

test('a TV that starts with a key goes straight to its room without a new code', async () => {
  const spring = tvSpring({ pass: () => answer(200, { waiting: false, media: 'mesh', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', contextType: 'COURSE', live: true, media: 'mesh' } }) });
  const tv = pairedTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'device-key-9' }) });
  tv.source.start();
  await tv.timers.advance(0);
  assert.equal(tv.requests(/displays\/codes/).length, 0);
  assert.equal(tv.feeds.at(-1).kind, 'paired');
  assert.equal(authorization(tv.requests(/displays\/pass/)[0]), 'Bearer device-key-9');
});

test('a key Spring no longer knows is dropped for a fresh code', async () => {
  const spring = tvSpring({ pass: (path, call) => (authorization(call) === 'Bearer old-key' ? answer(401, { reason: 'UNPAIRED' }) : answer(200, { waiting: true })) });
  const tv = pairedTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'old-key' }) });
  tv.source.start();
  await tv.timers.advance(0);
  assert.equal(tv.requests(/displays\/codes/).length, 1);
  assert.equal(tv.storage.getItem('ocs-display-key'), 'device-key-1');
});

test('a new subscriber hears the last feed at once (the TV swaps hosts without a blank frame)', async () => {
  const tv = pairedTv();
  tv.source.start();
  await tv.timers.advance(0);
  const heard = [];
  const stop = tv.source.subscribe((feed) => heard.push(feed.kind));
  assert.deepEqual(heard, ['unpaired']);
  tv.source.replay();
  assert.deepEqual(heard, ['unpaired', 'unpaired']);
  stop();
  tv.source.replay();
  assert.equal(heard.length, 2);
});

test('the code is replaced when it expires, and an expired code is never left on screen', async () => {
  const spring = tvSpring({
    codes: [
      { code: 'K7Q4M2', deviceKey: 'k1', codeExpiresAt: '2026-12-16T21:10:00Z', passPollSeconds: 2 },
      { code: 'K7Q9X3', deviceKey: 'k2', codeExpiresAt: '2026-12-16T21:20:00Z', passPollSeconds: 2 },
    ],
  });
  const tv = pairedTv({ spring });
  tv.source.start();
  await tv.timers.advance(10 * 60 * 1000);
  const codes = tv.feeds.filter((feed) => feed.kind === 'unpaired').map((feed) => feed.code?.value ?? null);
  assert.deepEqual([...new Set(codes)], ['K7Q4M2', 'K7Q9X3']);
  assert.equal(tv.storage.getItem('ocs-display-key'), 'k2');
  assert.ok(tv.requests(/displays\/pass/).slice(-1).every((call) => authorization(call) === 'Bearer k2'));
});

test('too many screens pairing and no network each say so and try again later', async () => {
  let codes = () => answer(429, { reason: 'TOO_MANY_CODES' }, { 'Retry-After': '60' });
  const spring = tvSpring({ codesAnswer: () => codes() });
  const tv = pairedTv({ spring });
  tv.source.start();
  await tv.timers.advance(0);
  assert.equal(tv.feeds.at(-1).problem, 'busy');
  assert.equal(tv.feeds.at(-1).code, null);
  codes = () => { throw new Error('offline'); };
  await tv.timers.advance(60000);
  assert.equal(tv.feeds.at(-1).problem, 'unreachable');
  assert.equal(tv.feeds.at(-1).retryInSeconds, 15);
  codes = () => answer(200, { code: 'K7Q4M2', deviceKey: 'k1', codeExpiresAt: '2026-12-16T21:30:00Z', passPollSeconds: 2 });
  await tv.timers.advance(15000);
  assert.equal(tv.feeds.at(-1).kind, 'unpaired');
  assert.equal(tv.feeds.at(-1).code.value, 'K7Q4M2');
});

// Claimed once: after the first pass answer, a fresh code waits for a teacher like any other.
async function claimedTv(feed) {
  let claims = 1;
  const spring = tvSpring({
    pass: () => {
      if (claims === 0) return answer(200, { waiting: true });
      claims -= 1;
      return answer(200, { waiting: false, media: 'galene', screen: { id: 7, name: 'Room 210 TV', expiresAt: '2026-12-16T21:30:00Z' }, room: { id: 41, name: 'CSA', contextType: 'COURSE', live: true, media: 'galene' } });
    },
    feed,
  });
  const tv = pairedTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'device-key-1' }) });
  tv.source.start();
  await tv.timers.advance(0);
  return tv;
}

test('a lost connection keeps the last board and says so; the next answer clears it', async () => {
  let down = false;
  const tv = await claimedTv(() => { if (down) throw new Error('offline'); return answer(200, tvFeed()); });
  down = true;
  await tv.timers.advance(5600);
  const lost = tv.feeds.at(-1);
  assert.equal(lost.kind, 'paired');
  assert.equal(lost.connection, 'lost');
  assert.equal(lost.room.name, 'CSA', 'the last board stays');
  assert.equal(lost.updatedAt, Date.parse('2026-12-16T21:00:00Z'));
  down = false;
  await tv.timers.advance(20000);
  assert.equal(tv.feeds.at(-1).connection, 'ok');
});

test('unpaired by the teacher goes straight back to a fresh code', async () => {
  let unpaired = false;
  const tv = await claimedTv(() => (unpaired ? answer(401, { reason: 'UNPAIRED' }) : answer(200, tvFeed())));
  unpaired = true;
  await tv.timers.advance(5600);
  assert.equal(tv.feeds.at(-1).kind, 'unpaired');
  assert.equal(tv.requests(/displays\/codes/).length, 1);
});

test('when the pairing runs out the TV says when it ended for a minute, then shows a fresh code', async () => {
  let ended = false;
  const ending = { screen: { id: 7, name: 'Room 210 TV', expiresAt: '2026-12-16T21:30:00Z' } };
  const tv = await claimedTv(() => (ended ? answer(401, { reason: 'UNPAIRED' }) : answer(200, tvFeed(ending))));
  await tv.timers.advance(30 * 60 * 1000 + 1000);
  ended = true;
  await tv.timers.advance(6000);
  const last = tv.feeds.at(-1);
  assert.equal(last.kind, 'pairing-ended');
  assert.equal(last.endedAt, '2026-12-16T21:30:00Z');
  assert.equal(tv.requests(/displays\/codes/).length, 0, 'no code during the minute');
  await tv.timers.advance(60000);
  assert.equal(tv.feeds.at(-1).kind, 'unpaired');
});

test('a feed\'s pollAgainAt asks for one more poll at that server time', async () => {
  const tv = await claimedTv(() => answer(200, tvFeed({ pollAgainAt: '2026-12-16T21:00:02Z' })));
  const before = tv.requests(/displays\/feed/).length;
  tv.source.pollAt('2026-12-16T21:00:02Z');
  await tv.timers.advance(2100);
  assert.equal(tv.requests(/displays\/feed/).length, before + 1);
});

test('a watch pass is asked for with join=1 and the key in the header', async () => {
  const spring = tvSpring({
    pass: (path) => answer(200, path.includes('join=1')
      ? { waiting: false, media: 'galene', screen: { id: 7 }, room: { id: 41, live: true }, pass: { url: 'wss://galene.test/ws', group: 'ocs/room/screen', token: 'pass-token' } }
      : { waiting: false, media: 'galene', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', live: true, media: 'galene' } }),
  });
  const tv = pairedTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'device-key-1' }) });
  tv.source.start();
  await tv.timers.advance(0);
  const passing = tv.source.watchPass();
  await tv.timers.advance(2500);
  const pass = await passing;
  assert.equal(pass.group, 'ocs/room/screen');
  const asked = tv.requests(/join=1/);
  assert.equal(asked.length, 1);
  assert.equal(authorization(asked[0]), 'Bearer device-key-1');
});

test('stop() ends every poll', async () => {
  const tv = await claimedTv(() => answer(200, tvFeed()));
  tv.source.stop();
  const count = tv.calls.length;
  await tv.timers.advance(60000);
  assert.equal(tv.calls.length, count);
});

function teacherLaptop(route) {
  installFakeDom();
  const timers = clockTimers();
  const scripted = scriptedFetch(CONFIG.javaURI, route);
  const api = new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch });
  const source = new SessionSource({ api, context: { contextType: 'COURSE', contextKey: 'CSA', purpose: null }, timers, Poller: recordingMotion().Poller, now: timers.now });
  const feeds = [];
  source.subscribe((feed) => feeds.push(feed));
  return { source, timers, feeds, calls: scripted.calls };
}

test('a teacher\'s laptop shows its room from the call itself, with no device key', async () => {
  const laptop = teacherLaptop((method, path) => {
    if (method === 'POST' && path === '/api/calls') return answer(200, { id: 41, state: 'LIVE', title: 'CSA', contextType: 'COURSE', contextKey: 'CSA', media: 'galene', people: { u1: { name: 'Ada', onDisplay: true } }, serverTime: '2026-12-16T21:00:00Z' });
    if (method === 'GET' && path === '/api/calls/settings') return answer(200, { media: 'galene', features: { 'display.max-shown': 4 } });
    if (method === 'GET' && path === '/api/calls/41') return answer(200, { id: 41, state: 'LIVE', title: 'CSA', contextType: 'COURSE', contextKey: 'CSA', media: 'galene', participantCount: 3, people: { u1: { name: 'Ada', onDisplay: true } }, serverTime: '2026-12-16T21:00:00Z' });
    if (method === 'POST' && path === '/api/calls/41/display') return answer(200, { url: 'wss://g/ws', group: 'ocs/r/screen', token: 't' });
    return answer(404, { reason: 'NO_ROUTE' });
  });
  laptop.source.start();
  await laptop.timers.advance(0);
  const feed = laptop.feeds.at(-1);
  assert.equal(feed.kind, 'paired');
  assert.equal(feed.room.live, true);
  assert.deepEqual(feed.display.shown, [{ identity: 'u1', name: 'Ada', allowed: true }]);
  assert.equal(feed.sections.tv.course, 'CSA');
  assert.equal(feed.sections.tv.peopleCount, 3);
  assert.equal((await laptop.source.watchPass()).group, 'ocs/r/screen');
  laptop.calls.forEach((call) => assert.equal(call.init.headers.Authorization, undefined));
});

test('a signed-out or student laptop is told who may show the room TV', async () => {
  for (const [status, reason, expected] of [[401, null, 'signed-out'], [403, 'NOT_A_MODERATOR', 'teacher-only'], [404, 'NOT_FOUND', 'refused']]) {
    const laptop = teacherLaptop(() => answer(status, reason ? { reason } : null));
    laptop.source.start();
    // eslint-disable-next-line no-await-in-loop -- one laptop at a time
    await laptop.timers.advance(0);
    assert.equal(laptop.feeds.at(-1).kind, 'refused');
    assert.equal(laptop.source.refusal(), expected);
  }
});

// ---- a TV reloaded within a feed interval of its last poll ----

test('a 429 on a feed poll keeps the board with no error shown and waits out Retry-After', async () => {
  let slow = 0;
  const tv = await claimedTv(() => {
    if (slow > 0) { slow -= 1; return answer(429, { reason: 'SLOW_DOWN' }, { 'Retry-After': 7 }); }
    return answer(200, tvFeed());
  });
  await tv.timers.advance(0);
  assert.equal(tv.feeds.at(-1).connection, 'ok');
  slow = 1;
  const before = tv.requests(/displays\/feed/).length;
  await tv.timers.advance(5600);
  assert.equal(tv.requests(/displays\/feed/).length, before + 1, 'the refused poll went out');
  assert.equal(tv.feeds.at(-1).connection, 'ok', 'a refusal to slow down is not a lost connection');
  assert.equal(tv.feeds.at(-1).room.name, 'CSA', 'the last board stays');
  await tv.timers.advance(5000);
  assert.equal(tv.requests(/displays\/feed/).length, before + 1, 'it waits out Retry-After before asking again');
  await tv.timers.advance(6000);
  assert.ok(tv.requests(/displays\/feed/).length > before + 1);
});

test('a TV reloaded two seconds after its last feed poll waits out the rest of the interval before its first', async () => {
  const sent = [];
  const spring = tvSpring({
    pass: () => answer(200, { waiting: false, media: 'galene', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', live: false, media: 'galene' } }),
    feed: () => { sent.push(1); return answer(200, tvFeed()); },
  });
  const storage = memoryStorage({ 'ocs-display-key': 'device-key-1' });
  const tv = pairedTv({ spring, storage });
  storage.setItem('ocs-display-last-poll:feed', String(tv.timers.now() - 2000));
  tv.source.start();
  await tv.timers.advance(2000);
  assert.equal(sent.length, 0, 'not yet: Spring would refuse a poll this soon');
  await tv.timers.advance(1500);
  assert.equal(sent.length, 1, 'the first poll goes out once the interval since the last page\'s poll is up');
  assert.equal(tv.feeds.at(-1).connection, 'ok');
});

test('a TV whose last poll was longer ago than the interval, or never, polls at once', async () => {
  const tv = await claimedTv(() => answer(200, tvFeed()));
  assert.equal(tv.requests(/displays\/feed/).length, 1);
  const old = pairedTv({ storage: memoryStorage({ 'ocs-display-key': 'device-key-1' }) });
  assert.equal(old.source.untilMayPoll('feed', 5000), 0);
  old.storage.setItem('ocs-display-last-poll:feed', String(old.timers.now() - 9000));
  assert.equal(old.source.untilMayPoll('feed', 5000), 0);
});

test('the watch pass and the room pass asked for together share one request to Spring', async () => {
  const spring = tvSpring({
    pass: (path) => answer(200, path.includes('join=1')
      ? { waiting: false, media: 'galene', screen: { id: 7 }, room: { id: 41, live: true }, pass: { url: 'wss://galene.test/ws', group: 'ocs/room/screen', token: 'watch' }, roomPass: { url: 'wss://galene.test/ws', group: 'ocs/room', token: 'room', media: 'galene' } }
      : { waiting: false, media: 'galene', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', live: true, media: 'galene' } }),
  });
  const tv = pairedTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'device-key-1' }) });
  tv.source.start();
  await tv.timers.advance(0);
  const asked = Promise.all([tv.source.watchPass(), tv.source.roomPass()]);
  await tv.timers.advance(2500);
  const [watch, room] = await asked;
  assert.equal(watch.token, 'watch');
  assert.equal(room.token, 'room');
  assert.equal(tv.requests(/join=1/).length, 1);
  await tv.timers.advance(4000);
  await tv.source.roomPass();
  assert.equal(tv.requests(/join=1/).length, 2, 'a later ask is a fresh one');
});

test('a TV with no room pass from Spring gets null', async () => {
  const spring = tvSpring({
    pass: (path) => answer(200, path.includes('join=1')
      ? { waiting: false, media: 'galene', screen: { id: 7 }, room: { id: 41, live: true }, pass: { url: 'u', group: 'g', token: 't' } }
      : { waiting: false, media: 'galene', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', live: true, media: 'galene' } }),
  });
  const tv = pairedTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'device-key-1' }) });
  tv.source.start();
  await tv.timers.advance(0);
  const asked = tv.source.roomPass();
  await tv.timers.advance(2500);
  assert.equal(await asked, null);
});

test('a pass for joining asked right after the pairing check waits out Spring\'s pass interval, so it is not refused', async () => {
  const spring = tvSpring({
    pass: (path) => answer(200, path.includes('join=1')
      ? { waiting: false, media: 'galene', screen: { id: 7 }, room: { id: 41, live: true }, pass: { url: 'u', group: 'g', token: 't' } }
      : { waiting: false, media: 'galene', screen: { id: 7, name: 'TV', expiresAt: '2026-12-17T00:00:00Z' }, room: { id: 41, name: 'CSA', live: true, media: 'galene' } }),
  });
  const tv = pairedTv({ spring, storage: memoryStorage({ 'ocs-display-key': 'device-key-1' }) });
  tv.source.start();
  await tv.timers.advance(0);
  const checkedAt = tv.timers.now();
  const asked = tv.source.watchPass();
  await tv.timers.advance(1000);
  assert.equal(tv.requests(/join=1/).length, 0, 'one second after the pairing check Spring would answer 429');
  await tv.timers.advance(1500);
  assert.equal((await asked).token, 't');
  assert.equal(tv.requests(/join=1/).length, 1);
  assert.ok(tv.timers.now() - checkedAt >= 2000);
});
