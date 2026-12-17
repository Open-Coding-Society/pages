// The TV's idle signage (UI-DIRECTION 6.1): the room's name and clock, whether a call is on (a count,
// never names), and a departure board of the room's next events from /events/upcoming.json, matched
// by the room's group id (or course), then other public events, six rows at most. The now edge only
// for a live call or an event whose window holds now. Without the file: the clock and "Nothing
// scheduled".
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { ScreenClock } from '../js/display-page.js';
import { DisplaySignage, SignageBoard } from '../js/display-signage.js';
import { clockTimers, recordingMotion, tvFeed } from './room-tv-harness.mjs';

const TEXT = {
  coming_up: 'Coming up', call_on: 'Call on · {count} in it', no_call: 'No call right now', call_ended: 'Call ended',
  length: 'Length', people: 'People', minutes: '{minutes} min', now: 'Now', today: 'Today', tomorrow: 'Tmrw',
  on_now: 'On now', room_call: '{room} call', call_where: 'Call', nothing_week: 'Nothing on the calendar this week',
  nothing_scheduled: 'Nothing scheduled', paired_until: 'Screen paired until {time}', updated: 'Updated {time}', and_more: 'and {count} more',
  reconnecting: 'Reconnecting…', room_device: 'This room’s camera and mic are in the call',
};

// Wed Dec 16 2026, 1:00 PM in Los Angeles.
const NOW = Date.parse('2026-12-16T21:00:00Z');
const event = (slug, date, start, end, room = null, teams = []) => ({ slug, title: `Event ${slug}`, url: `/events/${slug}/`, date, start_time: start, end_time: end, timezone: 'America/Los_Angeles', room, teams });

function signage({ events = null, upcomingUrl = '/events/upcoming.json', timeZone = 'America/Los_Angeles' } = {}) {
  const { document } = installFakeDom();
  const timers = clockTimers(NOW);
  const motion = recordingMotion();
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const clock = new ScreenClock({ timers, timeZone });
  const fetched = [];
  const fetch = async (url) => { fetched.push(url); return { ok: events !== null, json: async () => events }; };
  const handle = DisplaySignage.mount(layer, { text: TEXT, motion, clock, timers, upcomingUrl, fetch });
  return { layer, handle, timers, fetched, clock, document, motion };
}

const rows = (layer) => layer.querySelectorAll('.ocs__board-row').map((row) => [
  row.querySelector('.ocs__board-time')?.textContent ?? '', row.querySelector('.ocs__board-what')?.textContent ?? '',
  row.querySelector('.ocs__board-where')?.textContent ?? '', row.classList.contains('ocs__board-row--now'),
]);

test('it shows whenever the TV has its room', () => {
  const tv = signage();
  assert.equal(tv.handle.wants(tvFeed({ kind: 'paired' })), true);
  assert.equal(tv.handle.wants({ kind: 'unpaired' }), false);
});

test('the header is the room\'s name and the clock in the school\'s time; the pill says a call is on with a count only', async () => {
  const tv = signage({ events: [] });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'galene' } }), kind: 'paired' });
  assert.equal(tv.layer.querySelector('.ocs__section-title').textContent, 'CSA');
  assert.equal(tv.layer.querySelector('.ocs__clock').textContent, '1:00 PM');
  assert.equal(tv.layer.classList.contains('ocs__screen'), true);
  const feed = tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'galene' } });
  feed.sections.tv.peopleCount = 12;
  tv.handle.update({ ...feed, kind: 'paired' });
  const pill = tv.layer.querySelector('.ocs__status-pill');
  assert.equal(pill.textContent, 'Call on · 12 in it');
  assert.equal(pill.classList.contains('ocs__status-pill--live'), true);
  assert.deepEqual(rows(tv.layer)[0], ['Now', 'CSA call', 'Call', true]);
  assert.equal(tv.layer.querySelector('.ocs__board').classList.contains('ocs__board--edge'), true);
  assert.equal(tv.layer.querySelectorAll('.ocs__board-edge').length, 1);
});

test('the room\'s own events come first, then other public events, six rows at most, with the rest counted', async () => {
  const events = [
    event('a', '2026-12-16', '15:30', '16:30', { group_id: null, course: 'CSA' }, ['Binary Beasts']),
    event('b', '2026-12-17', '09:00', '10:00', null, ['Jarvis3000']),
    event('c', '2026-12-18', null, null, { group_id: 12, course: null }),
    event('d', '2026-12-18', '10:00', '11:00', { group_id: null, course: 'CSA' }),
    event('e', '2026-12-21', '10:00', '11:00', null),
    event('f', '2026-12-22', '10:00', '11:00', null),
    event('g', '2026-12-22', '12:00', '13:00', null),
    event('h', '2026-12-22', '14:00', '15:00', null),
    event('old', '2026-12-15', '10:00', '11:00', { group_id: null, course: 'CSA' }),
  ];
  const tv = signage({ events });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  const shown = rows(tv.layer);
  assert.equal(shown.length, 6);
  assert.deepEqual(shown.map(([, what]) => what), ['Event a', 'Event b', 'Event c', 'Event d', 'Event e', 'Event f']);
  assert.deepEqual(shown.slice(0, 3).map(([time]) => time), ['3:30 PM', 'Tmrw', 'Fri']);
  assert.equal(shown[0][2], 'Binary Beasts', 'team names only');
  assert.match(tv.layer.textContent, /and 2 more/);
  assert.equal(tv.layer.querySelector('.ocs__board').getAttribute('aria-label'), 'Coming up');
});

test('the now edge marks only a call that is live or an event whose window holds now; a day-long event under Today has none', async () => {
  const events = [
    event('now', '2026-12-16', '12:30', '13:30', { group_id: null, course: 'CSA' }),
    event('allday', '2026-12-16', null, null, { group_id: null, course: 'CSA' }),
  ];
  const tv = signage({ events });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  const shown = rows(tv.layer);
  assert.deepEqual(shown[0], ['Now', 'Event now', 'CSA', true]);
  assert.deepEqual(shown[1], ['Today', 'Event allday', 'CSA', false]);
  assert.equal(tv.layer.querySelectorAll('.ocs__board-edge').length, 1);
  await tv.timers.advance(31 * 60 * 1000);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  assert.equal(tv.layer.querySelectorAll('.ocs__board-edge').length, 0, 'over at 1:30');
  assert.equal(tv.layer.querySelector('.ocs__board').classList.contains('ocs__board--edge'), false);
});

test('times read in the school\'s timezone whatever the TV stick thinks, in UTC too', async () => {
  const events = [event('a', '2026-12-16', '15:30', '16:30', { group_id: null, course: 'CSA' })];
  const school = signage({ events, timeZone: 'America/Los_Angeles' });
  await school.timers.advance(0);
  school.handle.update({ ...tvFeed(), kind: 'paired' });
  assert.equal(rows(school.layer)[0][0], '3:30 PM');
  const utc = signage({ events, timeZone: 'UTC' });
  await utc.timers.advance(0);
  utc.handle.update({ ...tvFeed(), kind: 'paired' });
  assert.equal(utc.clock.timeZone, 'America/Los_Angeles', 'the feed\'s school timezone wins');
  assert.equal(rows(utc.layer)[0][0], '3:30 PM');
});

test('without the events file the board is the clock and "Nothing scheduled", and nothing is fetched', async () => {
  const tv = signage({ upcomingUrl: null });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  assert.deepEqual(tv.fetched, []);
  assert.match(tv.layer.textContent, /Nothing scheduled/);
  assert.equal(rows(tv.layer).length, 0);
});

test('an empty week says so', async () => {
  const tv = signage({ events: [] });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  assert.match(tv.layer.textContent, /Nothing on the calendar this week/);
});

test('a lost connection keeps the board and says when it was last updated', async () => {
  const tv = signage({ events: [] });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed(), kind: 'paired', connection: 'ok', updatedAt: NOW });
  assert.doesNotMatch(tv.layer.textContent, /Updated/);
  tv.handle.update({ ...tvFeed(), kind: 'paired', connection: 'lost', updatedAt: NOW });
  assert.match(tv.layer.textContent, /Updated 1:00 PM/);
  assert.equal(tv.layer.querySelector('.ocs__section-title').textContent, 'CSA');
  assert.match(tv.layer.textContent, /Screen paired until 4:00 PM/);
});

test('a call that ends shows its length and people for a minute', async () => {
  const tv = signage({ events: [] });
  await tv.timers.advance(0);
  const live = tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'galene' } });
  live.sections.tv = { ...live.sections.tv, peopleCount: 9, startedAt: '2026-12-16T20:18:00Z' };
  tv.handle.update({ ...live, kind: 'paired' });
  const ended = tvFeed({ room: { id: 41, name: 'CSA', live: false, media: 'galene' } });
  ended.sections.tv = { ...ended.sections.tv, peopleCount: 0, startedAt: '2026-12-16T20:18:00Z', endedAt: '2026-12-16T21:00:00Z' };
  tv.handle.update({ ...ended, kind: 'paired' });
  const readout = tv.layer.querySelector('.ocs__readout');
  assert.ok(readout);
  assert.deepEqual(readout.querySelectorAll('dd').map((dd) => dd.textContent), ['42 min', '9']);
  assert.equal(tv.layer.querySelector('.ocs__status-pill').textContent, 'Call ended');
  await tv.timers.advance(61000);
  tv.handle.update({ ...ended, kind: 'paired' });
  assert.equal(tv.layer.querySelector('.ocs__readout'), null);
  assert.equal(tv.layer.querySelector('.ocs__status-pill').textContent, 'No call right now');
});

test('rows that change flap in a cell after another; an idle board changes nothing', async () => {
  const events = [event('a', '2026-12-16', '15:30', '16:30', { group_id: null, course: 'CSA' }), event('b', '2026-12-17', '09:00', '10:00', null)];
  const tv = signage({ events });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  const first = tv.layer.querySelectorAll('.ocs__board-row');
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  const again = tv.layer.querySelectorAll('.ocs__board-row');
  assert.ok(first.every((row, index) => row === again[index]), 'the same rows stay');
  assert.ok(again.every((row) => !row.hasAttribute('data-changed')), 'nothing turns over when nothing changed');
});

test('titles and team names are text, never markup', async () => {
  const events = [event('x', '2026-12-16', '15:30', '16:30', { group_id: null, course: 'CSA' }, ['<img src=x onerror=alert(1)>'])];
  events[0].title = '<script>alert(1)</script>';
  const tv = signage({ events });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed({ room: { id: 41, name: '<b>CSA</b>', live: false } }), kind: 'paired' });
  assert.equal(tv.layer.querySelectorAll('img').length + tv.layer.querySelectorAll('script').length, 0);
  assert.equal(rows(tv.layer)[0][1], '<script>alert(1)</script>');
});

test('the room\'s events match by group id for a team room', () => {
  installFakeDom();
  const tvSection = { groupId: 12, course: null };
  assert.equal(SignageBoard.ours(event('a', '2026-12-16', null, null, { group_id: 12, course: null }), tvSection), true);
  assert.equal(SignageBoard.ours(event('b', '2026-12-16', null, null, { group_id: 13, course: null }), tvSection), false);
  assert.equal(SignageBoard.ours(event('c', '2026-12-16', null, null, { group_id: null, course: 'CSA' }), { groupId: null, course: 'csa' }), true);
});

// A browser's element.children is a live HTMLCollection: it can be indexed and iterated, with no map,
// filter or forEach. The fake DOM hands back an array, so this test swaps in a collection like a
// browser's while the board draws.
function browserChildren(document) {
  let owner = Object.getPrototypeOf(document.createElement('div'));
  while (owner && !Object.getOwnPropertyDescriptor(owner, 'children')) owner = Object.getPrototypeOf(owner);
  const original = Object.getOwnPropertyDescriptor(owner, 'children');
  Object.defineProperty(owner, 'children', {
    configurable: true,
    get() {
      const list = original.get.call(this);
      const collection = { length: list.length, item: (index) => list[index] ?? null, [Symbol.iterator]: () => list[Symbol.iterator]() };
      list.forEach((element, index) => { collection[index] = element; });
      return collection;
    },
  });
  return () => Object.defineProperty(owner, 'children', original);
}

test('the board draws with a browser\'s children collection, which has no array methods', async () => {
  const tv = signage({ events: [event('a', '2026-12-16', '15:30', '16:30', { course: 'CSA' })] });
  const restore = browserChildren(tv.document);
  try {
    await tv.timers.advance(0);
    tv.handle.update({ ...tvFeed(), kind: 'paired' });
    tv.handle.update({ ...tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'galene' } }), kind: 'paired' });
  } finally {
    restore();
  }
  assert.deepEqual(rows(tv.layer).map(([time, what]) => [time, what]), [['Now', 'CSA call'], ['3:30 PM', 'Event a']]);
  assert.equal(tv.layer.querySelector('.ocs__status-pill').textContent, 'Call on · 0 in it');
  assert.ok(tv.layer.querySelectorAll('.ocs__board-more').some((line) => /^Screen paired until/.test(line.textContent)));
});

// The grammar flaps whatever carries data-changed as an inline cell, so a row that changes marks its
// words (time, what, where), one after another; the row keeps its grid and the On now pill its dot.
test('a row that changes flaps its words, never the row or its pill, and the next quiet update clears them', async () => {
  const live = { ...tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'galene' } }), kind: 'paired' };
  const tv = signage({ events: [] });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  tv.handle.update(live);
  const row = tv.layer.querySelector('.ocs__board-row');
  assert.equal(row.hasAttribute('data-changed'), false);
  const marked = row.children.filter((cell) => cell.hasAttribute('data-changed')).map((cell) => cell.className.split(' ')[0]);
  assert.deepEqual(marked, ['ocs__board-time', 'ocs__board-what', 'ocs__board-where']);
  tv.handle.update(live);
  assert.equal(row.querySelectorAll('[data-changed]').length, 0);
});

// A layer is a whole screen, so the room's notices go inside it: Reconnecting in the corner beside the
// call's pill, and the room device's banner across the top. The board stays up under them.
test('a lost feed says Reconnecting beside the call\'s pill, and the room device\'s banner tops the board', async () => {
  const tv = signage({ events: [event('a', '2026-12-16', '15:30', '16:30', { course: 'CSA' })] });
  await tv.timers.advance(0);
  const feed = tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'galene' } });
  feed.sections['room-device'] = { live: true };
  tv.handle.update({ ...feed, kind: 'paired' });
  const banner = tv.layer.children[0];
  assert.equal(banner.className, 'ocs__banner ocs__banner--live');
  assert.equal(banner.textContent, 'This room’s camera and mic are in the call');
  tv.handle.update({ ...feed, kind: 'paired', connection: 'lost', updatedAt: NOW });
  assert.equal(tv.layer.children[0], banner, 'the same banner: it drops in once');
  const pills = tv.layer.querySelectorAll('.ocs__status-pill').filter((pill) => !pill.classList.contains('ocs__board-end')).map((pill) => pill.textContent);
  assert.deepEqual(pills, ['Call on · 0 in it', 'Reconnecting…']);
  assert.deepEqual(rows(tv.layer).map(([time, what]) => [time, what]), [['Now', 'CSA call'], ['3:30 PM', 'Event a']]);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  assert.deepEqual(tv.motion.leaves, [banner], 'the banner leaves with the kit\'s leave');
  assert.equal(tv.layer.querySelector('.ocs__banner'), null);
  assert.deepEqual(tv.layer.querySelectorAll('.ocs__status-pill').map((pill) => pill.textContent), ['Call ended']);
});

// The edge is one element the board moves to the row that is on now: with a live call and an event on
// now, the call's row (first) has it and the event's row has the now tint only.
test('a live call and an event on now share one now edge, on the call\'s row', async () => {
  const tv = signage({ events: [event('a', '2026-12-16', '12:30', '14:00', { course: 'CSA' })] });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed({ room: { id: 41, name: 'CSA', live: true, media: 'galene' } }), kind: 'paired' });
  assert.deepEqual(rows(tv.layer).map(([time, what, , now]) => [time, what, now]), [['Now', 'CSA call', true], ['Now', 'Event a', true]]);
  const edges = tv.layer.querySelectorAll('.ocs__board-edge');
  assert.equal(edges.length, 1);
  assert.equal(edges[0].parentNode.dataset.key, 'call');
  const eventRow = tv.layer.querySelectorAll('.ocs__board-row')[1];
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  assert.equal(tv.layer.querySelectorAll('.ocs__board-row')[0], eventRow, 'the event\'s row stays as it was');
  assert.deepEqual(tv.layer.querySelectorAll('.ocs__board-edge'), [edges[0]], 'the same edge');
  assert.equal(edges[0].parentNode, eventRow, 'moved down to the row on now');
  assert.equal(eventRow.querySelectorAll('[data-changed]').length, 0, 'the row itself doesn\'t turn over');
});

// A board with more rows than its room (the banner or a call's readout above it, a short window) drops
// rows from its end, which count in "and N more", so nothing runs under the foot. The fake DOM has no
// layout, so this board is given one: 100px a row in a 450px board.
function laidOut(board, height = 450) {
  Object.defineProperty(board, 'isConnected', { get: () => true, configurable: true });
  Object.defineProperty(board, 'clientHeight', { get: () => height, configurable: true });
  Object.defineProperty(board, 'scrollHeight', { get: () => board.children.length * 100, configurable: true });
}

const sevenEvents = () => ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((slug, index) => event(slug, '2026-12-17', `0${index + 1}:00`, `0${index + 1}:30`, { course: 'CSA' }));
const withBanner = () => {
  const feed = tvFeed();
  feed.sections['room-device'] = { live: true };
  return { ...feed, kind: 'paired' };
};

test('rows that don\'t fit under the banner come off the end and count in "and N more"', async () => {
  const tv = signage({ events: sevenEvents() });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  const board = tv.layer.querySelector('.ocs__board');
  laidOut(board, 450);
  tv.handle.update(withBanner());
  assert.deepEqual(rows(tv.layer).map(([, what]) => what), ['Event a', 'Event b', 'Event c', 'Event d']);
  assert.ok(tv.layer.textContent.includes('and 3 more'));
  tv.handle.update(withBanner());
  assert.equal(rows(tv.layer).length, 4, 'the next feed keeps the four');
  assert.equal(board.querySelectorAll('[data-changed]').length, 0, 'and turns nothing over');
});

test('once the banner goes the board tries its six rows again', async () => {
  const tv = signage({ events: sevenEvents() });
  await tv.timers.advance(0);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  const board = tv.layer.querySelector('.ocs__board');
  laidOut(board, 450);
  tv.handle.update(withBanner());
  laidOut(board, 650);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  assert.deepEqual(rows(tv.layer).map(([, what]) => what), ['Event a', 'Event b', 'Event c', 'Event d', 'Event e', 'Event f']);
  assert.ok(tv.layer.textContent.includes('and 1 more'));
});
