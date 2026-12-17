// The supervision wall (/calls/wall/, the lane spec's item 6): a teacher picks up to max-rooms live
// calls; each becomes a muted tile on a watch pass of the call's own group; Listen plays one room at a
// time; Join opens the call; leaving tells Spring to forget the wall. Tile states: No camera, Paused,
// Weak connection, Listening (the now edge) and Ended. On the mesh it is a list of live calls with
// their counts and Join, and asks for no pass. Every title is text.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { WallPage } from '../js/wall-page.js';

const WORDS = {
  loading: 'Looking for live calls…', none: 'No calls are live right now.', failed: 'The live calls didn’t load.', pick: 'Pick up to {max} calls to watch.',
  add: 'Add to the wall', remove: 'Take off the wall', watch: 'Watch these calls', full: 'The wall shows {max} calls at most.',
  people: '{count} in the call', one_person: '1 in the call', listen: 'Listen', stop_listening: 'Stop listening', join: 'Join', untitled: 'A call',
  states: { no_camera: 'No camera', paused: 'Paused', weak: 'Weak connection', listening: 'Listening', ended: 'Ended' },
  mesh: 'These calls run without the school’s media server, so the wall lists them instead.', staff_only: 'The wall is for teachers.',
};
const LIVE = [
  { id: 41, title: 'Binary Beasts', contextType: 'GROUP', count: 4 },
  { id: 42, title: '<img src=x onerror=alert(1)>', contextType: 'GROUP', count: 1 },
  { id: 43, title: 'CSA', contextType: 'COURSE', count: 12 },
];

class FakeWatch {
  static made = [];
  constructor({ onChange }) { this.onChange = onChange; this.picture = null; this.weakNow = false; this.wanted = null; FakeWatch.made.push(this); }
  async connect(pass) { this.pass = pass; }
  stream() { return this.picture; }
  sound() { return null; }
  weak() { return this.weakNow; }
  want(kinds) { this.wanted = kinds; }
  disconnect() { this.gone = true; }
}

async function open({ media = 'galene', max = 2, live = LIVE } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  document.body.appendChild(root);
  FakeWatch.made = [];
  const requests = [];
  const listeners = new Map();
  const target = { addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: (type) => listeners.delete(type) };
  const page = await WallPage.start({
    root, words: WORDS, baseurl: '/site', document, target, Watch: FakeWatch, loadGalene: async () => function ServerConnection() {},
    settings: { media, value: (key) => (key === 'wall.max-rooms' ? max : null) },
    api: {
      live: async () => live,
      request: async (method, path, body, options) => {
        requests.push({ method, path, body, options });
        if (path === '/wall/passes') return body.callIds.map((callId) => ({ callId, title: live.find((call) => call.id === callId).title, contextType: 'GROUP', live: true, count: 3, pass: { url: 'wss://g', group: `g${callId}`, token: 't' } }));
        if (path === '/wall/listen') return { listening: body.callId };
        return undefined;
      },
    },
  });
  return { root, page, requests, listeners, document };
}

test('a teacher picks up to max-rooms calls, and the wall says when it is full', async () => {
  const wall = await open();
  const adds = wall.root.querySelectorAll('[data-wall="add"]');
  assert.equal(adds.length, 3);
  adds[0].click();
  adds[1].click();
  adds[2].click();
  assert.match(wall.root.textContent, /The wall shows 2 calls at most/);
  assert.deepEqual(wall.page.picked, [41, 42]);
  assert.equal(wall.root.querySelectorAll('img').length, 0, 'a title is text');
});

test('Watch asks for passes on each call’s own group and makes one muted tile each', async () => {
  const wall = await open();
  wall.root.querySelectorAll('[data-wall="add"]')[0].click();
  wall.root.querySelectorAll('[data-wall="add"]')[1].click();
  wall.root.querySelector('[data-wall="watch"]').click();
  await settle();
  assert.deepEqual(wall.requests[0], { method: 'POST', path: '/wall/passes', body: { callIds: [41, 42] }, options: undefined });
  const tiles = wall.root.querySelectorAll('figure.ocs__pane');
  assert.equal(tiles.length, 2);
  assert.deepEqual(FakeWatch.made.map((watch) => watch.pass.group), ['g41', 'g42']);
  tiles.forEach((tile) => assert.equal(tile.querySelector('video').muted, true));
  assert.equal(tiles[1].querySelector('figcaption').querySelector('b').textContent, '<img src=x onerror=alert(1)>');
});

// The tile being heard carries the tile grammar's speaking ring: the sound comes from that room.
test('Listen plays one room at a time and rings the tile being heard', async () => {
  const wall = await open();
  wall.root.querySelectorAll('[data-wall="add"]')[0].click();
  wall.root.querySelectorAll('[data-wall="add"]')[1].click();
  wall.root.querySelector('[data-wall="watch"]').click();
  await settle();
  const listens = () => wall.root.querySelectorAll('[data-wall="listen"]');
  listens()[0].click();
  await settle();
  assert.deepEqual(wall.requests.at(-1).body, { callId: 41 });
  let tiles = wall.root.querySelectorAll('figure.ocs__pane');
  assert.ok(tiles[0].classList.contains('ocs__pane--speaking'));
  assert.match(tiles[0].textContent, /Listening/);
  assert.deepEqual(FakeWatch.made.map((watch) => watch.wanted), [{ video: true, audio: true }, { video: true, audio: false }], 'only the room being heard sends its sound');
  listens()[1].click();
  await settle();
  assert.deepEqual(wall.requests.at(-1).body, { callId: 42 });
  tiles = wall.root.querySelectorAll('figure.ocs__pane');
  assert.equal(tiles[0].classList.contains('ocs__pane--speaking'), false, 'one room at a time');
  assert.ok(tiles[1].classList.contains('ocs__pane--speaking'));
  assert.deepEqual(FakeWatch.made.map((watch) => watch.wanted), [{ video: true, audio: false }, { video: true, audio: true }]);
  listens()[1].click();
  await settle();
  assert.deepEqual(wall.requests.at(-1).body, { callId: null });
});

test('tile states: No camera, Paused, Weak connection, Listening, Ended', () => {
  const picture = { getVideoTracks: () => [{}] };
  assert.equal(WallPage.stateOf({ live: true, watch: { stream: () => null, weak: () => false }, listening: false, hidden: false }), 'no_camera');
  assert.equal(WallPage.stateOf({ live: true, watch: { stream: () => picture, weak: () => false }, listening: false, hidden: true }), 'paused');
  assert.equal(WallPage.stateOf({ live: true, watch: { stream: () => picture, weak: () => true }, listening: false, hidden: false }), 'weak');
  assert.equal(WallPage.stateOf({ live: true, watch: { stream: () => picture, weak: () => false }, listening: true, hidden: false }), 'listening');
  assert.equal(WallPage.stateOf({ live: true, watch: { stream: () => null, weak: () => false }, listening: true, hidden: false }), 'listening', 'hearing a room outranks its missing camera');
  assert.equal(WallPage.stateOf({ live: false, watch: null, listening: false, hidden: false }), 'ended');
  assert.equal(WallPage.stateOf({ live: true, watch: { stream: () => picture, weak: () => false, ended: true }, listening: false, hidden: false }), 'ended');
  assert.equal(WallPage.stateOf({ live: true, watch: { stream: () => picture, weak: () => false }, listening: false, hidden: false }), null);
});

test('a hidden tab asks for no video, and leaving tells Spring to forget the wall', async () => {
  const wall = await open();
  wall.root.querySelectorAll('[data-wall="add"]')[0].click();
  wall.root.querySelector('[data-wall="watch"]').click();
  await settle();
  wall.document.visibilityState = 'hidden';
  wall.listeners.get('visibilitychange')?.();
  assert.deepEqual(FakeWatch.made[0].wanted, { video: false, audio: false }, 'a hidden wall asks for nothing it is not playing');
  assert.match(wall.root.textContent, /Paused/);
  wall.document.visibilityState = 'visible';
  wall.listeners.get('visibilitychange')?.();
  assert.deepEqual(FakeWatch.made[0].wanted, { video: true, audio: false });
  wall.listeners.get('pagehide')();
  await settle();
  assert.deepEqual(wall.requests.at(-1), { method: 'DELETE', path: '/wall', body: undefined, options: { keepalive: true } });
  assert.equal(FakeWatch.made[0].gone, true);
});

test('on the mesh the wall is a list of live calls with counts and Join, and asks for no pass', async () => {
  const wall = await open({ media: 'mesh' });
  assert.match(wall.root.textContent, /without the school’s media server/);
  const rows = wall.root.querySelectorAll('li');
  assert.equal(rows.length, 3);
  assert.match(rows[0].textContent, /4 in the call/);
  assert.match(rows[1].textContent, /1 in the call/);
  assert.equal(rows[0].querySelector('a').getAttribute('href'), '/site/calls/?call=41');
  assert.deepEqual(wall.requests, []);
});

test('no live calls says so', async () => {
  const wall = await open({ live: [] });
  assert.match(wall.root.textContent, /No calls are live right now/);
});

// A pill's own display beats [hidden] (tests/hidden_parts.test.mjs), so a tile with nothing to say
// leaves its pill out of the label instead of hiding it.
test('a tile with nothing to say has no pill in its label, and gets one back when it has', async () => {
  const wall = await open();
  wall.root.querySelectorAll('[data-wall="add"]')[0].click();
  wall.root.querySelector('[data-wall="watch"]').click();
  await settle();
  const watch = FakeWatch.made[0];
  watch.picture = { id: 'camera', getAudioTracks: () => [] };
  watch.onChange({ type: 'change' });
  await settle();
  const label = wall.root.querySelector('figcaption');
  assert.equal(label.querySelectorAll('.ocs__status-pill').length, 0, 'no empty pill');
  assert.equal(wall.root.querySelectorAll('[hidden].ocs__status-pill').length, 0);
  watch.weakNow = true;
  watch.onChange({ type: 'change' });
  await settle();
  assert.equal(label.querySelector('.ocs__status-pill').textContent, 'Weak connection');
});

// The wall sits in a page's flow, not a TV's fixed height: its tiles keep a camera's shape
// (ocs__pane--tile) in the call page's gallery grid, two a row up to four, three a row past that.
test('tiles keep a camera’s shape in the gallery grid: two a row up to four, then three', async () => {
  const five = Array.from({ length: 5 }, (_, index) => ({ id: 50 + index, title: `Team ${index + 1}`, contextType: 'GROUP', count: 2 }));
  const two = await open({ max: 6, live: five });
  two.root.querySelectorAll('[data-wall="add"]')[0].click();
  two.root.querySelectorAll('[data-wall="add"]')[1].click();
  two.root.querySelector('[data-wall="watch"]').click();
  await settle();
  const grid = two.root.querySelector('figure.ocs__pane').parentNode;
  assert.equal(grid.className, 'ocs__grid ocs__grid--col2');
  assert.ok(two.root.querySelector('figure.ocs__pane').classList.contains('ocs__pane--tile'));
  const all = await open({ max: 6, live: five });
  all.root.querySelectorAll('[data-wall="add"]').forEach((button) => button.click());
  all.root.querySelector('[data-wall="watch"]').click();
  await settle();
  assert.equal(all.root.querySelector('figure.ocs__pane').parentNode.className, 'ocs__grid ocs__grid--standard');
});
