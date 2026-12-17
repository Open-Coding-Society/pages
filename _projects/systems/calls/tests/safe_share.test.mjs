// Share this box in my call (the lane spec's item 5): only a browser that can capture one element
// (Chrome's RestrictionTarget, or CropTarget) offers it, and any other says to share the screen
// instead without asking Spring anything; on a press it lists my live calls, captures only this box
// and joins that call as my share-only connection (mesh: its own pass; Galène: the Allow pass into
// the screen group); a sharing line with Stop; it stops when the box leaves the page or the browser
// stops the capture. Loading the module asks Spring for nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';

const WORDS = {
  button: 'Share this box in my call', unsupported: 'This browser can’t share just this box. Share your screen from your call instead.',
  none: 'You aren’t in a call right now. Join your call, then share this box.', pick: 'Which call?', sharing: 'Sharing only this box in {title}',
  stop: 'Stop sharing', wrong_tab: 'Pick this tab to share just this box.', failed: 'The box couldn’t be shared. Try again.', untitled: 'Your call',
};

async function setup({ calls = [{ id: 41, title: 'Binary Beasts', contextType: 'GROUP', media: 'mesh' }], restrict = true, crop = false, refuse = null } = {}) {
  const { document } = installFakeDom();
  const box = document.createElement('div');
  box.className = 'challenge-box';
  const button = document.createElement('button');
  box.appendChild(button);
  document.body.appendChild(box);
  const requests = [];
  const connects = [];
  const stopped = [];
  const restrictedTo = [];
  const track = {
    stopped: false,
    listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    removeEventListener(type) { delete this.listeners[type]; },
    stop() { this.stopped = true; stopped.push('track'); },
    restrictTo: async (target) => { restrictedTo.push(target); },
    cropTo: async (target) => { restrictedTo.push(target); },
  };
  const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
  const win = {
    ...(restrict ? { RestrictionTarget: { fromElement: async (element) => ({ element }) } } : {}),
    ...(crop ? { CropTarget: { fromElement: async (element) => ({ element, crop: true }) } } : {}),
    navigator: { mediaDevices: { getDisplayMedia: async (options) => { requests.push(['capture', options]); return stream; } } },
  };
  let observer = null;
  const { SafeShare } = await import(`../js/safe-share.js?${Math.random()}`);
  const share = new SafeShare(button, {
    box, words: WORDS, win, document,
    api: {
      request: async (method, path) => {
        requests.push([method, path]);
        if (refuse) throw Object.assign(new Error(refuse), { reason: refuse });
        return calls;
      },
    },
    connect: async (call, captured) => { connects.push([call.id, call.media, captured]); return { disconnect: async () => { stopped.push('room'); } }; },
    reasonWords: (code) => `because ${code}`,
    MutationObserver: class { constructor(fn) { observer = fn; } observe() {} disconnect() { observer = null; } },
  });
  return { document, box, button, share, requests, connects, stopped, restrictedTo, track, removeBox: () => { box.remove(); observer?.(); } };
}

test('loading the module asks Spring for nothing', async () => {
  installFakeDom();
  let fetched = 0;
  const before = globalThis.fetch;
  globalThis.fetch = async () => { fetched += 1; };
  try {
    await import(`../js/safe-share.js?${Math.random()}`);
  } finally {
    globalThis.fetch = before;
  }
  assert.equal(fetched, 0);
});

test('a browser that would share the whole tab says to share the screen instead, and asks Spring nothing', async () => {
  const page = await setup({ restrict: false });
  await page.share.press();
  assert.deepEqual(page.requests, []);
  assert.match(page.box.textContent, /Share your screen from your call instead/);
  assert.equal(page.share.supported(), false);
});

test('one live call: only the box is captured and joined to that call as my share-only connection', async () => {
  const page = await setup();
  await page.share.press();
  await settle();
  assert.deepEqual(page.requests[0], ['GET', '/live/mine']);
  assert.equal(page.requests[1][0], 'capture');
  assert.equal(page.requests[1][1].audio, false);
  assert.equal(page.restrictedTo[0].element, page.box, 'restricted to the box');
  assert.equal(page.connects[0][0], 41);
  assert.equal(page.connects[0][1], 'mesh');
  assert.match(page.box.textContent, /Sharing only this box in Binary Beasts/);
  page.box.querySelector('[data-call-share="stop"]').click();
  await settle();
  assert.deepEqual(page.stopped, ['room', 'track']);
  assert.doesNotMatch(page.box.textContent, /Sharing only/);
});

test('CropTarget stands in where RestrictionTarget is missing', async () => {
  const page = await setup({ restrict: false, crop: true });
  await page.share.press();
  await settle();
  assert.equal(page.restrictedTo[0].crop, true);
});

test('no live call says to join first; several ask which, with titles as text', async () => {
  const none = await setup({ calls: [] });
  await none.share.press();
  assert.match(none.box.textContent, /Join your call, then share this box/);
  assert.equal(none.requests.filter(([kind]) => kind === 'capture').length, 0);

  const two = await setup({ calls: [{ id: 41, title: '<img src=x onerror=alert(1)>', media: 'galene' }, { id: 42, title: null, media: 'galene' }] });
  await two.share.press();
  assert.match(two.box.textContent, /Which call\?/);
  assert.equal(two.box.querySelectorAll('img').length, 0);
  const choices = two.box.querySelectorAll('[data-call-share="pick"]');
  assert.deepEqual(choices.map((choice) => choice.textContent), ['<img src=x onerror=alert(1)>', 'Your call']);
  choices[1].click();
  await settle();
  assert.equal(two.connects[0][0], 42);
});

test('it stops when the box leaves the page, or when the browser stops the capture', async () => {
  const page = await setup();
  await page.share.press();
  await settle();
  page.removeBox();
  await settle();
  assert.deepEqual(page.stopped, ['room', 'track']);

  const other = await setup();
  await other.share.press();
  await settle();
  other.track.listeners.ended();
  await settle();
  assert.deepEqual(other.stopped.slice(0, 1), ['room']);
});

test('a refusal says why', async () => {
  const page = await setup({ refuse: 'NETWORK' });
  await page.share.press();
  assert.match(page.box.textContent, /because NETWORK/);
});

// A browser sends an element's pixels alone (Element Capture) only while it is its own stacking
// context, so the box takes the grammar's ocs__capture before restrictTo, and loses it when the
// share ends or fails. A box the page had made one itself keeps the class.
test('the box is its own stacking context while it is shared, and only then', async () => {
  const page = await setup();
  let duringRestrict = null;
  const restrictTo = page.track.restrictTo;
  page.track.restrictTo = async (target) => { duringRestrict = page.box.classList.contains('ocs__capture'); return restrictTo(target); };
  await page.share.press();
  await settle();
  assert.equal(duringRestrict, true, 'already one when the browser looks');
  assert.ok(page.box.classList.contains('ocs__capture'));
  page.box.querySelector('[data-call-share="stop"]').click();
  await settle();
  assert.equal(page.box.classList.contains('ocs__capture'), false);

  const refused = await setup();
  refused.track.restrictTo = async () => { throw new Error('not eligible'); };
  await refused.share.press();
  await settle();
  assert.equal(refused.box.classList.contains('ocs__capture'), false, 'a failed share leaves no class behind');

  const own = await setup();
  own.box.classList.add('ocs__capture');
  await own.share.press();
  await settle();
  own.box.querySelector('[data-call-share="stop"]').click();
  await settle();
  assert.ok(own.box.classList.contains('ocs__capture'), 'the page’s own class stays');
});

// The browser's picker takes a while: a second press while the first share is still starting
// opens no second picker and asks Spring nothing more.
test('a second press while a share is starting does nothing', async () => {
  const page = await setup();
  const first = page.share.press();
  const second = page.share.press();
  await Promise.all([first, second]);
  await settle();
  assert.equal(page.requests.filter((request) => request[0] === 'capture').length, 1, 'one picker');
  assert.equal(page.requests.filter((request) => request[0] === 'GET').length, 1, 'one list of calls');
  assert.equal(page.connects.length, 1);
});

test('two quick presses on a call’s name start one share', async () => {
  const page = await setup({ calls: [{ id: 41, title: 'CSA', contextType: 'COURSE', media: 'galene' }, { id: 46, title: 'Binary Beasts', contextType: 'GROUP', media: 'galene' }] });
  await page.share.press();
  await settle();
  const pick = page.box.querySelector('[data-call-share="pick"]');
  pick.click();
  pick.click();
  await settle();
  assert.equal(page.requests.filter((request) => request[0] === 'capture').length, 1, 'one picker');
  assert.equal(page.connects.length, 1);
});
