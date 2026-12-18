// A ship moment on the team's own room TV (data/display_modules/ship.yml, js/display-ship.js; MOTION
// 5.10): the overlay shows each new moment of the feed's "ship" section once, at room scale, with the
// laptops' beats, and goes after holdSeconds. It never takes a layer (the overlay is drawn over whatever
// shows) and never the alert layer. A TV is read by the whole room: words, a number, a title and counts,
// never a person, no link and no sound. A classroom TV shows merges on the pulse row instead.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallRegistry } from '../../calls/js/call-registry.js';
import { DisplayShip } from '../js/display-ship.js';
import { XSS, burst, fakeTimers, merge, readData, showcaseMotion, shown } from './showcase_fixtures.mjs';

const ENTRY = readData('display_modules/ship');

const feed = (ship, room = { id: 41, name: 'OCS Comm and Cap', contextType: 'GROUP', live: true }) => ({
  kind: 'paired',
  serverTime: '2026-12-17T18:42:00Z',
  room,
  sections: { tv: { course: null, groupId: 7 }, ...(ship ? { ship } : {}) },
});
const ship = (seq, banner) => ({ seq, holdSeconds: 6, banner });

function mountTv({ reduced = false, sounds = true } = {}) {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  layer.className = 'ocs__screen-layer';
  layer.dataset.layer = 'overlay';
  const corner = document.createElement('div');
  corner.className = 'ocs__screen-corner';
  layer.appendChild(corner); // the teacher badge, already there
  const motion = showcaseMotion({ reduced, sounds });
  const timers = fakeTimers();
  const handle = DisplayShip.mount(layer, { text: ENTRY.text, motion, timers, entry: ENTRY });
  return { layer, corner, motion, timers, handle };
}

const banner = layer => layer.querySelector('[data-ship]');

test('the module draws in the overlay, after the teacher badge, while githubShip is on', () => {
  assert.equal(ENTRY.layer, 'overlay', 'drawn over whatever layer shows, never a layer of its own');
  assert.notEqual(ENTRY.layer, 'alert');
  assert.ok(ENTRY.order > 20);
  assert.equal(ENTRY.setting, 'githubShip');
  assert.equal(ENTRY.media, 'any');
  const kept = CallRegistry.from({ display_modules: [{ system: 'capstone', id: 'ship', entry: ENTRY }] }).entries('display_modules');
  assert.deepEqual(kept.map(entry => entry.id), ['ship']);
});

test('the first feed sets where the TV starts; a new seq shows the banner at the top of the overlay', () => {
  const { layer, corner, handle, motion } = mountTv();
  handle.update(feed(ship(2, merge(41, 'Earlier'))));
  assert.equal(banner(layer), null, 'a TV that pairs late never replays an old moment');
  handle.update(feed(ship(3, merge(42, 'Split the login form'))));
  const shownBanner = banner(layer);
  assert.ok(shownBanner);
  assert.equal(layer.firstChild.contains(shownBanner), true, 'above the corner badge');
  assert.equal(layer.lastChild, corner);
  assert.equal(shown(shownBanner), 'Merged · #42 · Split the login form');
  assert.deepEqual(motion.calls.flap.map(call => call.text), ['#42']);
  assert.equal(layer.hidden, false);
});

test('it holds for holdSeconds, leaves, and the overlay keeps only what it held before', async () => {
  const { layer, handle, timers, corner } = mountTv();
  handle.update(feed(ship(1, null)));
  handle.update(feed(ship(2, merge(42, 'Split the login form'))));
  timers.tick(6000);
  await settle();
  assert.equal(banner(layer), null);
  assert.deepEqual(layer.children, [corner], 'its own root is gone too');
  assert.equal(layer.hidden, false, 'the badge is still there, so the overlay stays');
});

test('with nothing else in the overlay, it hides again once the banner has gone', async () => {
  const { layer, handle, timers, corner } = mountTv();
  corner.remove();
  layer.hidden = true;
  handle.update(feed(ship(1, null)));
  handle.update(feed(ship(2, burst(2))));
  assert.equal(layer.hidden, false);
  timers.tick(6000);
  await settle();
  assert.equal(layer.hidden, true);
});

test('no link and no sound on a TV, and never a person: only the moment\'s words, number and title', () => {
  const { layer, handle, motion } = mountTv({ sounds: true });
  handle.update(feed(ship(1, null)));
  handle.update(feed(ship(2, { ...merge(7, XSS), author: 'octocat', login: 'octocat', mergedBy: 'Ana Student' })));
  assert.equal(banner(layer).querySelector('a'), null);
  assert.deepEqual(motion.calls.played, []);
  assert.equal(banner(layer).querySelector('img'), null, 'a title is text');
  assert.doesNotMatch(shown(banner(layer)), /octocat|Ana Student/);
  assert.ok(shown(banner(layer)).includes(XSS));
});

test('a classroom TV never shows the banner: a course shows merges on its pulse row', () => {
  const { layer, handle } = mountTv();
  const course = { id: 30, name: 'CSA', contextType: 'COURSE', live: false };
  handle.update(feed(ship(1, null), course));
  handle.update(feed(ship(2, merge(42, 'x')), course));
  assert.equal(banner(layer), null);
});

test('reduced motion: the number is just text', () => {
  const { layer, handle, motion } = mountTv({ reduced: true });
  handle.update(feed(ship(1, null)));
  handle.update(feed(ship(2, merge(42, 'Split the login form'))));
  assert.deepEqual(motion.calls.flap, []);
  assert.match(shown(banner(layer)), /#42/);
});

test('it never asks for a layer, and destroy takes away only its own root', () => {
  const { layer, handle, corner } = mountTv();
  handle.update(feed(ship(1, null)));
  handle.update(feed(ship(2, merge(42, 'x'))));
  assert.equal(handle.wants(feed(ship(2, merge(42, 'x')))), false, 'the overlay always shows; it never asks the host for a layer');
  handle.destroy();
  assert.equal(banner(layer), null);
  assert.deepEqual(layer.children, [corner]);
});
