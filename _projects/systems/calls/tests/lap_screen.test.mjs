// Every laptop is the screen: /calls/lap/ shows the room TV's shown screens on a laptop with a watch pass
// from POST /api/calls/{id}/watch, read only. Closed says the teacher hasn't opened it; mesh says the
// room TV shows its board only. The teacher's Lap panel opens and closes it.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { LapPanel, LapScreen } from '../js/lap-screen.js';
import { allowPlayback, createFakeGalene } from './fake-galene.mjs';
import { CONFIG, answer, scriptedFetch } from './helpers.mjs';
import { clockTimers, recordingMotion } from './room-tv-harness.mjs';

const WORDS = {
  lap: {
    title: 'Lap screen', connecting: 'Connecting…', no_room: 'Open the lap screen from your class’s call.', signed_out: 'Sign in to watch the room TV’s screens.', sign_in: 'Sign in',
    not_yours: 'Only the class can watch this screen.', mesh: 'The room TV is showing its board only. Watching screens on a laptop needs the school’s media server.',
    not_live: 'The call hasn’t started.', closed: 'The teacher hasn’t opened the screen yet.', nothing_shown: 'Nothing is on the room TV right now.',
  },
  shown: { screens: 'Shared screens', screen_label: 'Shared screen' },
};
const ROOM = (changes = {}) => ({ id: 41, state: 'LIVE', title: 'CSA', contextType: 'COURSE', contextKey: 'CSA', media: 'galene', participantCount: 3, people: { ada: { name: 'Ada', onDisplay: true } }, serverTime: '2026-12-16T21:00:00Z', ...changes });

async function openLap({ search = '?course=CSA', room = ROOM(), watch = () => answer(200, { url: 'wss://g/ws', group: 'ocs/room-41/screen', token: 'w' }), open = () => answer(200, room) } = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ identity: 'lap-1' });
  allowPlayback(document, kit.galene);
  const connections = [];
  const ServerConnection = class extends kit.ServerConnection { constructor() { super(); connections.push(this); } };
  const root = document.createElement('main');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, (method, path) => {
    if (method === 'POST' && path === '/api/calls') return open();
    if (method === 'GET' && path === '/api/calls/settings') return answer(200, { media: room.media, features: {} });
    if (method === 'GET' && path === '/api/calls/41') return answer(200, room);
    if (method === 'POST' && path === '/api/calls/41/watch') return watch();
    return answer(404, { reason: 'NO_ROUTE' });
  });
  const timers = clockTimers();
  const page = LapScreen.start({ root, baseurl: '', javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, motion: recordingMotion(), words: WORDS,
    location: { search }, fetch: scripted.fetch, timers, document, loadGalene: async () => ServerConnection });
  for (let i = 0; i < 6; i += 1) await settle(); // eslint-disable-line no-await-in-loop
  return { page, root, calls: scripted.calls, connections, timers };
}

const status = (lap) => lap.root.querySelector('[role="status"]').textContent;
const childClasses = (root) => root.children.map((child) => child.className);

// A laptop shows what the TV shows, as big as the window: the page is the room's screen itself, its
// name at the top, the line under it, then the panes, never a screen inside a page column. With
// nothing shown there are no panes, and no empty grid either.
test('the lap screen is the window: the room\'s name, the line under it, then the panes', async () => {
  const lap = await openLap({ room: ROOM({ people: { ada: { name: 'Ada', onDisplay: false } } }) });
  assert.ok(lap.root.classList.contains('ocs__screen'));
  assert.deepEqual(childClasses(lap.root), ['ocs__card-header', 'ocs__text']);
  assert.equal(lap.root.querySelector('h2').textContent, 'CSA');
  assert.equal(lap.root.getAttribute('aria-labelledby'), lap.root.querySelector('h2').id);
  assert.equal(status(lap), 'Nothing is on the room TV right now.');
  assert.equal(lap.root.querySelectorAll('.ocs__screen').length, 0);
});

test('signed out keeps the page\'s title over the line and its Sign in link', async () => {
  const lap = await openLap({ open: () => answer(401, null) });
  assert.equal(lap.root.querySelector('h2').textContent, 'Lap screen');
  assert.equal(status(lap), 'Sign in to watch the room TV’s screens.');
  assert.deepEqual(childClasses(lap.root), ['ocs__card-header', 'ocs__text', 'ocs__links', 'ocs__panes ocs__screen-fill']);
  assert.equal(lap.root.querySelector('a').getAttribute('href'), '/login');
});

test('a shown screen gets a watch pass and joins the screen group read only', async () => {
  const lap = await openLap();
  const watch = lap.calls.filter((call) => call.path === '/api/calls/41/watch');
  assert.equal(watch.length, 1);
  const sc = lap.connections.at(-1);
  assert.equal(sc.sent.find((message) => message.type === 'join').group, 'ocs/room-41/screen');
  assert.deepEqual(sc.sent.find((message) => message.type === 'request').request, { screenshare: ['video'] });
  assert.equal(Object.keys(sc.up).length, 0, 'it sends nothing');
  sc.offer(sc.someoneJoins({ identity: 'ada', camera: false, microphone: false, listed: false }), 'screenshare', ['video']);
  await settle();
  assert.deepEqual(childClasses(lap.root), ['ocs__card-header', 'ocs__text', 'ocs__panes ocs__screen-fill'], 'the panes come under the line');
  assert.equal(lap.root.querySelectorAll('.ocs__pane').length, 1);
});

test('closed says the teacher hasn\'t opened the screen yet, and it asks again on the next poll', async () => {
  let open = false;
  const lap = await openLap({ watch: () => (open ? answer(200, { url: 'wss://g/ws', group: 'ocs/room-41/screen', token: 'w' }) : answer(409, { reason: 'WATCH_CLOSED' })) });
  assert.equal(status(lap), 'The teacher hasn’t opened the screen yet.');
  open = true;
  await lap.timers.advance(6000);
  for (let i = 0; i < 4; i += 1) await settle(); // eslint-disable-line no-await-in-loop
  assert.equal(lap.calls.filter((call) => call.path === '/api/calls/41/watch').length, 2);
  assert.notEqual(status(lap), 'The teacher hasn’t opened the screen yet.');
});

test('under mesh it says the room TV shows its board only and asks for no pass', async () => {
  const lap = await openLap({ room: ROOM({ media: 'mesh' }) });
  assert.match(status(lap), /showing its board only/);
  assert.equal(lap.calls.filter((call) => call.path.endsWith('/watch')).length, 0);
});

test('nothing shown says so', async () => {
  const lap = await openLap({ room: ROOM({ people: { ada: { name: 'Ada', onDisplay: false } } }) });
  assert.equal(status(lap), 'Nothing is on the room TV right now.');
});

test('no room in the address says where to open it', async () => {
  const lap = await openLap({ search: '' });
  assert.equal(status(lap), 'Open the lap screen from your class’s call.');
  assert.equal(lap.root.querySelector('h2').textContent, 'Lap screen');
  assert.equal(lap.calls.length, 0);
});

test('the Lap panel opens and closes it and says how many watch', async () => {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  const sent = [];
  const words = { title: 'Lap screen', open: 'Open on laptops', close: 'Close on laptops', link: 'Lap screen link', open_line: 'Open. {count} watching.', closed_line: 'Closed.', failed: 'No.' };
  const lapState = (lap) => ({ section: (name) => (name === 'lap' ? lap : null) });
  const panel = LapPanel.mount(slot, { text: words, baseurl: '', room: { id: 41, contextType: 'COURSE', contextKey: 'CSA' }, state: lapState({ open: false }),
    api: { request: async (method, path) => { sent.push(`${method} ${path}`); return null; } } });
  assert.equal(slot.querySelector('a').getAttribute('href'), '/calls/lap/?course=CSA');
  slot.querySelector('button').click();
  await settle();
  panel.update(lapState({ open: true, watching: 12 }));
  assert.equal(slot.querySelector('button').getAttribute('aria-pressed'), 'true');
  assert.match(slot.textContent, /Open\. 12 watching\./);
  slot.querySelector('button').click();
  await settle();
  assert.deepEqual(sent, ['POST /41/lap/open', 'POST /41/lap/close']);
});
