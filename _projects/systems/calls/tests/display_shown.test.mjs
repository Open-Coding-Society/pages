// The TV's stage layer (Galène only): while a call is live and someone's screen is allowed onto the
// room TV, the TV joins the room's screen group with a watch-only pass, asks only for shared
// screens, and shows up to four panes with a label under each. A pane leaves with its picture gone
// in the same frame. It tells the page what it shows (starting, showing, idle) for Spring's panel.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { DisplayShown } from '../js/display-shown.js';
import { allowPlayback, createFakeGalene, mediaError } from './fake-galene.mjs';
import { recordingMotion, tvFeed } from './room-tv-harness.mjs';

const TEXT = { screen_label: 'Shared screen', screens: 'Shared screens', reconnecting: 'Reconnecting…', room_device: 'This room’s camera and mic are in the call' };
const PASS = { url: 'wss://galene.test/ws', group: 'ocs/room-41/screen', token: 'watch-pass' };

function stage({ media = 'galene' } = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ identity: 'screen-7' });
  allowPlayback(document, kit.galene);
  const connections = [];
  const ServerConnection = class extends kit.ServerConnection {
    constructor() { super(); connections.push(this); }
  };
  const motion = recordingMotion();
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const statuses = [];
  const sounds = [];
  let refreshes = 0;
  const passes = [];
  const handle = DisplayShown.mount(layer, {
    text: TEXT, motion, media,
    source: { watchPass: async () => { passes.push(1); return PASS; } },
    loadGalene: async () => ServerConnection,
    reportStatus: (status, { soundBlocked } = {}) => { statuses.push(status); sounds.push(soundBlocked); },
    refresh: () => { refreshes += 1; },
  });
  return { layer, handle, motion, connections, statuses, sounds, passes, refreshes: () => refreshes, kit };
}

const live = (shown, names = true) => ({
  ...tvFeed({
    room: { id: 41, name: 'CSA', live: true, media: 'galene' },
    display: { shown: shown.map((identity) => ({ identity, name: names ? identity.toUpperCase() : null, allowed: true })), max: 4, asking: [], destinations: ['room-tv'] },
  }),
  kind: 'paired',
});

async function joined(tv, feed) {
  tv.handle.update(feed);
  await settle();
  await settle();
  await settle();
  return tv.connections.at(-1);
}

test('with nobody shown, or no live call, the stage stays away and asks for no pass', async () => {
  const tv = stage();
  assert.equal(tv.handle.wants({ ...tvFeed(), kind: 'paired' }), false);
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  tv.handle.update(live([]));
  await settle();
  assert.equal(tv.passes.length, 0);
  assert.equal(tv.statuses.at(-1), 'idle');
});

test('an allowed screen joins the screen group with the watch pass and asks only for screens', async () => {
  const tv = stage();
  const sc = await joined(tv, live(['ada']));
  assert.equal(tv.passes.length, 1);
  const join = sc.sent.find((message) => message.type === 'join');
  assert.equal(join.group, 'ocs/room-41/screen');
  assert.equal(join.token, 'watch-pass');
  assert.deepEqual(sc.sent.find((message) => message.type === 'request').request, { screenshare: ['video'] });
  assert.equal(tv.statuses.at(-1), 'starting', 'shown but no picture yet');
});

test('the picture becomes a pane with its label, the stage wants the screen and the page is told', async () => {
  const tv = stage();
  const sc = await joined(tv, live(['ada']));
  const who = sc.someoneJoins({ identity: 'ada', camera: false, microphone: false, listed: false });
  sc.offer(who, 'screenshare', ['video']);
  await settle();
  assert.ok(tv.refreshes() >= 1, 'the host looks again at once');
  assert.equal(tv.handle.wants(live(['ada'])), true);
  tv.handle.update(live(['ada']));
  const panes = tv.layer.querySelectorAll('.ocs__pane');
  assert.equal(panes.length, 1);
  assert.equal(panes[0].querySelector('.ocs__pane-label').textContent, 'ADA');
  assert.ok(panes[0].querySelector('video').srcObject, 'the picture plays');
  assert.equal(tv.statuses.at(-1), 'showing');
  assert.equal(tv.motion.transitions.length, 0, 'no view transition on a TV');
});

test('a picture the TV is not allowed to play is reported, so the Screens page can say so', async () => {
  const tv = stage();
  const sc = await joined(tv, live(['ada']));
  tv.kit.galene.failures.audio = mediaError('NotAllowedError');
  sc.offer(sc.someoneJoins({ identity: 'ada', camera: false, microphone: false, listed: false }), 'screenshare', ['video']);
  await settle();
  tv.handle.update(live(['ada']));
  await settle();
  await settle();
  assert.equal(tv.statuses.at(-1), 'showing');
  assert.equal(tv.sounds.at(-1), true, 'told even though it still shows');
});

test('without a supervisor the feed has no names, and the label says only that it is a shared screen', async () => {
  const tv = stage();
  const sc = await joined(tv, live(['ada'], false));
  sc.offer(sc.someoneJoins({ identity: 'ada', camera: false, microphone: false, listed: false }), 'screenshare', ['video']);
  await settle();
  tv.handle.update(live(['ada'], false));
  assert.equal(tv.layer.querySelector('.ocs__pane-label').textContent, 'Shared screen');
});

test('two screens split the stage in two, three or four in four', async () => {
  const tv = stage();
  const sc = await joined(tv, live(['ada', 'grace', 'alan']));
  ['ada', 'grace', 'alan'].forEach((identity) => sc.offer(sc.someoneJoins({ identity, camera: false, microphone: false, listed: false }), 'screenshare', ['video']));
  await settle();
  tv.handle.update(live(['ada', 'grace']));
  assert.equal(tv.layer.querySelector('.ocs__panes').classList.contains('ocs__panes--2'), true);
  tv.handle.update(live(['ada', 'grace', 'alan']));
  assert.equal(tv.layer.querySelector('.ocs__panes').classList.contains('ocs__panes--4'), true);
  assert.equal(tv.layer.querySelectorAll('.ocs__pane').length, 3);
});

test('a screen taken off leaves with its picture gone at once', async () => {
  const tv = stage();
  const sc = await joined(tv, live(['ada']));
  sc.offer(sc.someoneJoins({ identity: 'ada', camera: false, microphone: false, listed: false }), 'screenshare', ['video']);
  await settle();
  tv.handle.update(live(['ada']));
  const pane = tv.layer.querySelector('.ocs__pane');
  const video = pane.querySelector('video');
  tv.handle.update(live([]));
  assert.equal(video.srcObject, null, 'the picture is gone in the same frame');
  assert.ok(tv.motion.leaves.includes(pane), 'then the frame leaves');
  assert.equal(tv.handle.wants(live([])), false);
  assert.equal(tv.statuses.at(-1), 'idle');
});

test('with no pane the screens grid stays out of the layer, so the stage band\'s card gets the height', async () => {
  const tv = stage();
  const band = tv.layer.ownerDocument.createElement('section'); // the stage band, a later module in the same layer
  tv.layer.appendChild(band);
  tv.handle.update(live([]));
  assert.equal(tv.layer.querySelector('.ocs__panes'), null, 'no grid with nobody shown');
  const sc = await joined(tv, live(['ada']));
  assert.equal(tv.layer.querySelector('.ocs__panes'), null, 'nor while the screen is on its way');
  sc.offer(sc.someoneJoins({ identity: 'ada', camera: false, microphone: false, listed: false }), 'screenshare', ['video']);
  await settle();
  tv.handle.update(live(['ada']));
  const grid = tv.layer.querySelector('.ocs__panes');
  assert.ok(grid, 'the first pane brings the grid');
  assert.equal(grid.getAttribute('aria-label'), 'Shared screens');
  assert.equal(grid.previousSibling, tv.layer.querySelector('.ocs__card-header'), 'under the header');
  assert.equal(grid.nextSibling, band, 'above the band');
  tv.handle.update(live([]));
  await settle();
  assert.equal(tv.layer.querySelector('.ocs__panes'), null, 'the last pane leaves, then the empty grid');
  assert.ok(band.parentNode === tv.layer, 'the band stays');
});

test('a screen that isn\'t allowed is never drawn, whatever arrives', async () => {
  const tv = stage();
  const sc = await joined(tv, live(['ada']));
  sc.offer(sc.someoneJoins({ identity: 'mallory', camera: false, microphone: false, listed: false }), 'screenshare', ['video']);
  await settle();
  tv.handle.update(live(['ada']));
  assert.equal(tv.layer.querySelectorAll('.ocs__pane').length, 0);
});

test('when the call ends the TV lets go of the screen group', async () => {
  const tv = stage();
  const sc = await joined(tv, live(['ada']));
  tv.handle.update({ ...tvFeed(), kind: 'paired' });
  await settle();
  assert.ok(sc.closes > 0 || sc.socket !== 'open', 'disconnected');
});

test('names are text, never markup', async () => {
  const tv = stage();
  const feed = live(['ada']);
  feed.display.shown[0].name = '<img src=x onerror=alert(1)>';
  const sc = await joined(tv, feed);
  sc.offer(sc.someoneJoins({ identity: 'ada', camera: false, microphone: false, listed: false }), 'screenshare', ['video']);
  await settle();
  tv.handle.update(feed);
  assert.equal(tv.layer.querySelectorAll('img').length, 0);
  assert.equal(tv.layer.querySelector('.ocs__pane-label').textContent, '<img src=x onerror=alert(1)>');
});

// The room's notices go inside the stage: the room device's banner across the top, Reconnecting beside the
// room's name. The panes stay in view.
test('the room device\'s banner tops the stage and Reconnecting sits beside the room\'s name, while the panes stay', async () => {
  const tv = stage();
  const feed = live(['ada']);
  feed.sections['room-device'] = { live: true };
  const sc = await joined(tv, feed);
  sc.offer(sc.someoneJoins({ identity: 'ada', camera: false, microphone: false, listed: false }), 'screenshare', ['video']);
  await settle();
  tv.handle.update({ ...feed, connection: 'lost' });
  const banner = tv.layer.children[0];
  assert.equal(banner.className, 'ocs__banner ocs__banner--live');
  assert.equal(banner.textContent, 'This room’s camera and mic are in the call');
  const header = tv.layer.querySelector('.ocs__card-header');
  assert.deepEqual(header.querySelectorAll('.ocs__status-pill').map((pill) => pill.textContent), ['Reconnecting…']);
  assert.equal(tv.layer.querySelectorAll('.ocs__pane').length, 1);
  tv.handle.update(feed);
  assert.equal(tv.layer.children[0], banner, 'the same banner: it drops in once');
  assert.equal(header.querySelectorAll('.ocs__status-pill').length, 0);
  tv.handle.update(live(['ada']));
  assert.deepEqual(tv.motion.leaves.filter((element) => element === banner), [banner], 'the banner leaves with the kit\'s leave');
  assert.equal(tv.layer.querySelector('.ocs__banner'), null);
});
