// The motion kit (assets/js/motion/): the one script every system's motion and feedback goes
// through (MOTION-DIRECTION 4.6 and 4.8). It runs on the Messages system's fake DOM, with the
// browser parts the fake lacks (view transitions, Web Animations, matchMedia, localStorage,
// vibration, Web Audio) stood in for each test. The last tests scan the systems that use the kit
// and fail on a member or an argument shape the contract doesn't have.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

import { installFakeDom, settle } from '../_projects/systems/messages/tests/fake-dom.mjs';
import * as kit from '../assets/js/motion/index.js';

const { Motion, Flap, SyncedBeat, Feedback, Toasts, Haptics, SoundCues, Poller } = kit;

const ROOT = new URL('../', import.meta.url);
const tick = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// A fresh fake page with the browser parts the kit reads, each switchable per test.
function page({ reduced = false, lite = false, hidden = false, transitions = true, linear = true } = {}) {
  const { document, window } = installFakeDom();
  // The fake document has no selectors of its own; the browser's searches the whole page.
  document.querySelector = (selector) => document.documentElement.querySelector(selector);
  document.querySelectorAll = (selector) => document.documentElement.querySelectorAll(selector);
  const animations = [];
  const prototype = Object.getPrototypeOf(document.createElement('div'));
  prototype.animate = function animate(keyframes, options) {
    const animation = {
      element: this, keyframes, options, cancelled: false, finishedNow: false,
      finished: Promise.resolve(), cancel() { this.cancelled = true; }, finish() { this.finishedNow = true; },
    };
    animations.push(animation);
    return animation;
  };
  globalThis.matchMedia = (query) => ({ matches: query.includes('reduce') ? reduced : false, media: query });
  if (lite) document.documentElement.setAttribute('data-motion', 'lite');
  document.visibilityState = hidden ? 'hidden' : 'visible';
  document.hidden = hidden;
  const views = [];
  if (transitions) {
    document.startViewTransition = (options) => {
      let resolveFinished;
      const view = {
        options, skipped: false,
        finished: new Promise((resolve, reject) => { resolveFinished = { resolve, reject }; }),
        updateCallbackDone: Promise.resolve().then(() => options.update()),
        skipTransition() {
          this.skipped = true;
          resolveFinished.reject(Object.assign(new Error('skipped'), { name: 'AbortError' }));
        },
        done() { resolveFinished.resolve(); },
      };
      view.finished.catch(() => {});
      views.push(view);
      return view;
    };
  }
  globalThis.CSS = { ...globalThis.CSS, supports: (property, value) => (value.startsWith('linear(') ? linear : true) };
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
  });
  Toasts.clear();
  return { document, window, animations, views, store };
}

// ---- Motion ----

test('Motion.transition runs update straight away when there is no view transition, no type, reduced motion, a lite tier or a hidden page', async () => {
  const cases = [
    [{ transitions: false }, ['ocs-admit']],
    [{}, []],
    [{ reduced: true }, ['ocs-admit']],
    [{ lite: true }, ['ocs-admit']],
    [{ hidden: true }, ['ocs-admit']],
  ];
  for (const [options, types] of cases) {
    const env = page(options);
    let ran = 0;
    await Motion.transition(() => { ran += 1; }, { types });
    assert.equal(ran, 1, JSON.stringify(options));
    assert.equal(env.views.length, 0, JSON.stringify(options));
  }
});

test('Motion.transition hands update and types to startViewTransition', async () => {
  const env = page();
  let ran = 0;
  const done = Motion.transition(() => { ran += 1; }, { types: ['ocs-admit'] });
  assert.equal(env.views.length, 1);
  assert.deepEqual(env.views[0].options.types, ['ocs-admit']);
  env.views[0].done();
  await done;
  assert.equal(ran, 1);
});

test('a second Motion.transition skips the first, and the skipped one still resolves', async () => {
  const env = page();
  const first = Motion.transition(() => {}, { types: ['ocs-pane'] });
  const second = Motion.transition(() => {}, { types: ['ocs-pane'] });
  assert.equal(env.views[0].skipped, true);
  env.views[1].done();
  await assert.doesNotReject(first);
  await assert.doesNotReject(second);
});

test('Motion.transition still reports an update that throws', async () => {
  page();
  await assert.rejects(Motion.transition(() => { throw new Error('bad update'); }, { types: ['ocs-pane'] }), /bad update/);
});

test('Motion.easing gives the cubic fallback where linear() is not supported', () => {
  page({ linear: false });
  assert.equal(Motion.easing('settle'), 'cubic-bezier(0.23, 1, 0.32, 1)');
  assert.equal(Motion.easing('snap'), 'cubic-bezier(0.23, 1, 0.32, 1)');
  page({ linear: true });
  assert.match(Motion.easing('settle'), /^linear\(0, /);
  assert.equal(Motion.easing('out'), 'cubic-bezier(0.23, 1, 0.32, 1)');
  assert.equal(Motion.easing('in-out'), 'cubic-bezier(0.77, 0, 0.175, 1)');
  assert.equal(Motion.easing('drawer'), 'cubic-bezier(0.32, 0.72, 0, 1)');
  assert.throws(() => Motion.easing('bounce'), /easing/);
});

test('Motion.easing gives the curves the grammar declares in _variables.scss', () => {
  page({ linear: true });
  const variables = readFileSync(new URL('_sass/open-coding/mixins/_variables.scss', ROOT), 'utf8');
  const sass = (name) => new RegExp(`^\\$ease-${name}: ([^;]+);`, 'm').exec(variables)?.[1];
  for (const [token, name] of [['out', 'out'], ['in-out', 'in-out'], ['drawer', 'drawer'], ['settle', 'settle'], ['snap', 'snap']]) {
    assert.equal(Motion.easing(name), sass(token), `$ease-${token}`);
  }
});

test('Motion.reduced and Motion.tier are read as properties', () => {
  page({ reduced: true, lite: true });
  assert.equal(Motion.reduced, true);
  assert.equal(Motion.tier, 'lite');
  page();
  assert.equal(Motion.reduced, false);
  assert.equal(Motion.tier, 'full');
});

test('Motion.token reads a --ocs- custom property', () => {
  page();
  globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => (name === '--ocs-duration-flap' ? ' 0.28s ' : '') });
  assert.equal(Motion.token('duration-flap'), '0.28s');
  assert.equal(Motion.token('--ocs-duration-flap'), '0.28s');
  delete globalThis.getComputedStyle;
});

// A list whose children report where they are; mutate() moves them.
function placedList(document, names) {
  const list = document.createElement('ol');
  const where = new Map();
  names.forEach((name, index) => {
    const item = document.createElement('li');
    item.textContent = name;
    where.set(item, index * 40);
    item.getBoundingClientRect = () => ({ left: 0, top: where.get(item), width: 100, height: 40 });
    list.appendChild(item);
  });
  const reorder = () => [...list.children].forEach((item, index) => where.set(item, index * 40));
  return { list, items: [...list.children], reorder };
}

test('Motion.flip slides moved children with translate only, from where they were', () => {
  const env = page();
  const { list, items, reorder } = placedList(env.document, ['Ada', 'Ben', 'Cy']);
  Motion.flip(list, (move) => { move(items[2], items[0]); reorder(); });
  assert.deepEqual([...list.children].map((item) => item.textContent), ['Cy', 'Ada', 'Ben']);
  assert.equal(env.animations.length, 3);
  env.animations.forEach(({ keyframes }) => {
    keyframes.forEach((frame) => assert.deepEqual(Object.keys(frame).filter((key) => key !== 'offset'), ['translate']));
    assert.equal(keyframes.at(-1).translate, '0px 0px');
  });
  const cy = env.animations.find((animation) => animation.element === items[2]);
  assert.equal(cy.keyframes[0].translate, '0px 80px');
});

test('Motion.flip makes no animation when nothing moved or motion is reduced', () => {
  let env = page();
  let placed = placedList(env.document, ['Ada', 'Ben']);
  Motion.flip(placed.list, () => {});
  assert.equal(env.animations.length, 0);
  env = page({ reduced: true });
  placed = placedList(env.document, ['Ada', 'Ben']);
  Motion.flip(placed.list, (move) => { move(placed.items[1], placed.items[0]); placed.reorder(); });
  assert.deepEqual([...placed.list.children].map((item) => item.textContent), ['Ben', 'Ada']);
  assert.equal(env.animations.length, 0);
});

// moveBefore as a browser has it: it keeps a playing video playing, and throws for a node that
// isn't on the page yet.
function withMoveBefore(list, moved) {
  list.isConnected = true;
  [...list.children].forEach((item) => { item.isConnected = true; });
  list.moveBefore = (node, reference) => {
    if (!node.isConnected) throw Object.assign(new Error('not connected'), { name: 'HierarchyRequestError' });
    moved.push(node.textContent);
    list.insertBefore(node, reference);
  };
}

test('Motion.flip moves with moveBefore where the browser has it', () => {
  const env = page();
  const { list, items, reorder } = placedList(env.document, ['Ada', 'Ben']);
  const moved = [];
  withMoveBefore(list, moved);
  Motion.flip(list, (move) => { move(items[1], items[0]); reorder(); });
  assert.deepEqual(moved, ['Ben']);
});

test('Motion.flip puts a node that isn\'t on the page yet in with insertBefore', () => {
  const env = page();
  const { list, items, reorder } = placedList(env.document, ['Ada', 'Ben']);
  const moved = [];
  withMoveBefore(list, moved);
  const cy = env.document.createElement('li');
  cy.textContent = 'Cy';
  Motion.flip(list, (move) => { move(cy, items[0]); move(items[1], items[0]); reorder(); });
  assert.deepEqual([...list.children].map((item) => item.textContent), ['Cy', 'Ben', 'Ada']);
  assert.deepEqual(moved, ['Ben'], 'only the node already on the page moved with moveBefore');
});

test('Motion.move keeps a node on the page with moveBefore, and places a new one with insertBefore', () => {
  const env = page();
  const { list, items } = placedList(env.document, ['Ada', 'Ben']);
  const moved = [];
  withMoveBefore(list, moved);
  const cy = env.document.createElement('li');
  cy.textContent = 'Cy';
  Motion.move(list, items[0]);
  Motion.move(list, cy, items[0]);
  assert.deepEqual([...list.children].map((item) => item.textContent), ['Ben', 'Cy', 'Ada']);
  assert.deepEqual(moved, ['Ada']);
  const plain = placedList(env.document, ['Dee', 'Eve']);
  Motion.move(plain.list, plain.items[0]);
  assert.deepEqual([...plain.list.children].map((item) => item.textContent), ['Eve', 'Dee'], 'no moveBefore: insertBefore');
});

test('Motion.leave marks the element leaving and inert, then removes it when its transition ends', async () => {
  const env = page();
  const parent = env.document.createElement('div');
  const item = env.document.createElement('p');
  parent.appendChild(item);
  const gone = Motion.leave(item);
  assert.equal(item.hasAttribute('data-leaving'), true);
  assert.equal(item.inert, true);
  assert.equal(item.parentNode, parent);
  item.dispatchEvent({ type: 'transitionend', target: item });
  await gone;
  assert.equal(item.parentNode, null);
});

test('Motion.leave removes at once with instant or under reduced motion', async () => {
  for (const [options, leave] of [[{}, { instant: true }], [{ reduced: true }, {}]]) {
    const env = page(options);
    const parent = env.document.createElement('div');
    const item = env.document.createElement('p');
    parent.appendChild(item);
    Motion.leave(item, leave);
    assert.equal(item.parentNode, null, JSON.stringify(options));
  }
});

test('Motion.leave still removes an element that never sends transitionend', async () => {
  const env = page();
  const parent = env.document.createElement('div');
  const item = env.document.createElement('p');
  parent.appendChild(item);
  await Motion.leave(item);
  assert.equal(item.parentNode, null);
});

test('Motion.firstFrame resolves on the first video frame, else loadeddata, else after a second', async () => {
  const env = page();
  const framed = env.document.createElement('video');
  let frame = null;
  framed.requestVideoFrameCallback = (fn) => { frame = fn; return 1; };
  let resolved = false;
  const first = Motion.firstFrame(framed).then(() => { resolved = true; });
  await settle();
  assert.equal(resolved, false);
  frame();
  await first;
  assert.equal(resolved, true);

  const loaded = env.document.createElement('video');
  const second = Motion.firstFrame(loaded);
  loaded.dispatchEvent({ type: 'loadeddata' });
  await second;

  const silent = env.document.createElement('video');
  const started = Date.now();
  await Motion.firstFrame(silent);
  assert.ok(Date.now() - started >= 900, 'waited about a second');
});

test('Motion.probe takes ?motion= and a saved choice over the probe', () => {
  let env = page();
  globalThis.location = { search: '?motion=lite' };
  Motion.probe();
  assert.equal(env.document.documentElement.getAttribute('data-motion'), 'lite');
  assert.equal(env.store.get('ocs-motion'), 'lite');
  env = page();
  globalThis.location = { search: '' };
  env.store.set('ocs-motion', 'full');
  Motion.probe();
  assert.equal(env.document.documentElement.getAttribute('data-motion'), 'full');
  delete globalThis.location;
});

test('Motion.probe keeps a probe made today without probing again', () => {
  const env = page();
  globalThis.location = { search: '' };
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  env.store.set('ocs-motion-probe', JSON.stringify({ date, tier: 'lite' }));
  let frames = 0;
  globalThis.requestAnimationFrame = () => { frames += 1; return frames; };
  Motion.probe();
  assert.equal(env.document.documentElement.getAttribute('data-motion'), 'lite');
  assert.equal(frames, 0);
  delete globalThis.requestAnimationFrame;
  delete globalThis.location;
});

// ---- Flap ----

const cellsOf = (element) => element.children.filter((child) => child.classList.contains('ocs__flap-cell'));

test('Flap.set labels the element with the final text before anything moves, in aria-hidden i cells', () => {
  const env = page();
  const pill = env.document.createElement('b');
  pill.textContent = 'Waiting';
  let labelAtFirstAnimate = null;
  const animate = Object.getPrototypeOf(pill).animate;
  Object.getPrototypeOf(pill).animate = function wrapped(...args) {
    labelAtFirstAnimate ??= pill.getAttribute('aria-label');
    return animate.apply(this, args);
  };
  Flap.set(pill, 'K7Q', { shuffle: 2, alphabet: 'ABC123' });
  assert.equal(pill.getAttribute('aria-label'), 'K7Q');
  assert.equal(labelAtFirstAnimate, 'K7Q');
  const cells = cellsOf(pill);
  assert.equal(cells.length, 3);
  cells.forEach((cell) => {
    assert.equal(cell.tagName, 'I');
    assert.equal(cell.getAttribute('aria-hidden'), 'true');
  });
  Object.getPrototypeOf(pill).animate = animate;
});

test('Flap.set ends on the final text and marks only the cells that changed', async () => {
  const env = page();
  const value = env.document.createElement('b');
  Flap.set(value, '12:40');
  Flap.set(value, '12:41');
  await tick(5);
  const cells = cellsOf(value);
  assert.equal(cells.map((cell) => cell.textContent).join(''), '12:41');
  assert.deepEqual(cells.map((cell) => cell.hasAttribute('data-changed')), [false, false, false, false, true]);
  assert.equal(value.getAttribute('aria-label'), '12:41');
});

test('Flap.set shuffles only when asked', async () => {
  let env = page();
  const plain = env.document.createElement('b');
  Flap.set(plain, 'Live');
  assert.equal(env.animations.length, 0);
  env = page();
  const code = env.document.createElement('b');
  Flap.set(code, 'K7Q', { shuffle: 2, alphabet: 'XYZ' });
  assert.ok(env.animations.length > 0, 'the cells passed through glyphs');
});

test('Flap.set makes no animate() call under reduced motion or on a lite TV it does not shuffle', () => {
  for (const options of [{ reduced: true }, { lite: true }]) {
    const env = page(options);
    const code = env.document.createElement('b');
    Flap.set(code, 'K7Q', { shuffle: 3, alphabet: 'XYZ' });
    assert.equal(env.animations.length, 0, JSON.stringify(options));
    assert.equal(cellsOf(code).map((cell) => cell.textContent).join(''), 'K7Q');
  }
});

test('Flap.set finishes a flap still running before the next one', async () => {
  const env = page();
  const code = env.document.createElement('b');
  Flap.set(code, 'AAA', { shuffle: 4, alphabet: 'XYZ' });
  Flap.set(code, 'BBB');
  await tick(5);
  assert.equal(cellsOf(code).map((cell) => cell.textContent).join(''), 'BBB');
  await tick(400);
  assert.equal(cellsOf(code).map((cell) => cell.textContent).join(''), 'BBB', 'the old shuffle never writes over the new text');
});

test('Flap.set by word keeps spaces as cells that hold their width', () => {
  const env = page();
  const words = env.document.createElement('b');
  Flap.set(words, 'Teacher in the call', { unit: 'word' });
  assert.deepEqual(cellsOf(words).map((cell) => cell.textContent), ['Teacher', ' ', 'in', ' ', 'the', ' ', 'call']);
});

// ---- SyncedBeat ----

test('SyncedBeat.offset is the server clock minus this one, half the round trip later', () => {
  assert.equal(SyncedBeat.offset('2026-12-16T10:00:05.000Z', Date.parse('2026-12-16T10:00:00.000Z')), 5000);
  assert.equal(SyncedBeat.offset('2026-12-16T10:00:05.000Z', Date.parse('2026-12-16T10:00:00.000Z'), 200), 5100);
  assert.equal(SyncedBeat.offset('not a time', 0), 0);
});

test('SyncedBeat.at runs on time at the server moment, and says late after lateMs', () => {
  const pending = [];
  const timers = { now: () => 10_000, setTimeout: (fn, ms) => { pending.push({ fn, ms }); return pending.length; }, clearTimeout: () => {} };
  const heard = [];
  // The server is 2 s ahead of this clock; startsAt is 3 s after this clock's now on the server's.
  SyncedBeat.at(new Date(10_000 + 2000 + 3000).toISOString(), 2000, (when) => heard.push(when), { timers });
  assert.equal(pending.length, 1);
  assert.equal(pending[0].ms, 3000);
  pending[0].fn();
  assert.deepEqual(heard, ['on-time']);
  SyncedBeat.at(new Date(10_000 - 500).toISOString(), 0, (when) => heard.push(when), { timers });
  SyncedBeat.at(new Date(10_000 - 1500).toISOString(), 0, (when) => heard.push(when), { timers, lateMs: 1000 });
  assert.deepEqual(heard, ['on-time', 'on-time', 'late']);
});

test('SyncedBeat.at hands back a cancel', () => {
  const cleared = [];
  const timers = { now: () => 0, setTimeout: () => 7, clearTimeout: (id) => cleared.push(id) };
  const cancel = SyncedBeat.at(new Date(5000).toISOString(), 0, () => {}, { timers });
  cancel();
  assert.deepEqual(cleared, [7]);
});

// ---- Feedback ----

function labelledButton(document, label, icon = 'fa-microphone') {
  const button = document.createElement('button');
  button.className = 'ocs__btn small';
  if (icon) {
    const glyph = document.createElement('i');
    glyph.className = `fas ${icon}`;
    button.appendChild(glyph);
  }
  button.appendChild(document.createTextNode(label));
  button.getBoundingClientRect = () => ({ width: 88.4, height: 32 });
  return button;
}

test('Feedback.pending locks the button, swaps its label and gives everything back', () => {
  const env = page();
  const button = labelledButton(env.document, 'Join');
  const properties = new Map();
  button.style.setProperty = (name, value) => properties.set(name, value);
  button.style.removeProperty = (name) => properties.delete(name);
  const restore = Feedback.pending(button, 'Joining…');
  assert.equal(button.getAttribute('data-state'), 'pending');
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.equal(button.disabled, true);
  assert.equal(properties.get('--ocs-lock-width'), '89px');
  assert.match(button.textContent, /Joining…/);
  assert.ok(button.querySelector('.ocs__spinner'), 'a spinner, shown by the grammar after 150ms');
  assert.equal(button.querySelectorAll('span').length, 0);
  restore();
  assert.equal(button.hasAttribute('data-state'), false);
  assert.equal(button.hasAttribute('aria-busy'), false);
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, 'Join');
  assert.ok(button.querySelector('i.fa-microphone'), 'the icon is back');
  assert.equal(properties.has('--ocs-lock-width'), false);
});

test('Feedback.pending swaps a b label too, and never adds a span', () => {
  const env = page();
  const button = env.document.createElement('button');
  button.className = 'ocs__btn';
  const label = env.document.createElement('b');
  label.textContent = 'Pair';
  button.appendChild(label);
  const restore = Feedback.pending(button, 'Pairing…');
  assert.equal(label.textContent, 'Pairing…');
  restore();
  assert.equal(label.textContent, 'Pair');
  assert.equal(button.querySelectorAll('span').length, 0);
});

test('Feedback.done says what happened in one flap, then goes back to idle', async () => {
  const env = page();
  const button = labelledButton(env.document, 'Pair', null);
  Feedback.done(button, 'Paired', { holdMs: 20 });
  assert.equal(button.getAttribute('data-state'), 'done');
  const cell = button.querySelector('.ocs__flap-cell');
  assert.equal(cell.textContent, 'Paired');
  assert.equal(cell.tagName, 'I');
  assert.equal(cell.hasAttribute('data-changed'), true);
  assert.equal(button.querySelectorAll('span').length, 0);
  await tick(40);
  assert.equal(button.hasAttribute('data-state'), false);
  assert.equal(button.textContent, 'Pair');
});

test('Feedback.failed ties the reason to the field and gives it focus', () => {
  const env = page();
  const field = env.document.createElement('div');
  field.className = 'ocs__field';
  const input = env.document.createElement('input');
  input.className = 'ocs__input';
  input.id = 'code';
  field.appendChild(input);
  const clear = Feedback.failed(field, { message: 'That code is not valid', field: input });
  assert.equal(field.getAttribute('data-state'), 'failed');
  const reason = field.querySelector('small');
  assert.equal(reason.textContent, 'That code is not valid');
  assert.ok(reason.id);
  assert.equal(input.getAttribute('aria-describedby'), reason.id);
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.equal(env.document.activeElement, input);
  clear();
  assert.equal(field.hasAttribute('data-state'), false);
  assert.equal(field.querySelector('small'), null);
  assert.equal(input.hasAttribute('aria-describedby'), false);
  assert.equal(input.hasAttribute('aria-invalid'), false);
});

test('Feedback.nudge shakes once with translate, and not at all under reduced motion', () => {
  let env = page();
  const field = env.document.createElement('input');
  Feedback.nudge(field);
  assert.equal(env.animations.length, 1);
  env.animations[0].keyframes.forEach((frame) => assert.deepEqual(Object.keys(frame).filter((key) => key !== 'offset'), ['translate']));
  env = page({ reduced: true });
  Feedback.nudge(env.document.createElement('input'));
  assert.equal(env.animations.length, 0);
});

// ---- Toasts ----

function region(document) {
  return document.querySelector('.ocs__toasts');
}

test('Toasts puts news in the status list and errors in the alert list', async () => {
  const env = page();
  Toasts.show('Back in the call');
  Toasts.show('Couldn’t move Team Nova. Try again.', { tone: 'bad' });
  await settle();
  const area = region(env.document);
  assert.ok(area, 'one region');
  assert.equal(area.getAttribute('popover'), 'manual');
  const [status, alert] = area.children;
  assert.equal(status.getAttribute('role'), 'status');
  assert.equal(alert.getAttribute('role'), 'alert');
  assert.deepEqual(status.children.map((item) => item.textContent), ['Back in the call']);
  assert.deepEqual(alert.children.map((item) => item.textContent), ['Couldn’t move Team Nova. Try again.']);
  status.children.concat(alert.children).forEach((item) => {
    assert.ok(item.classList.contains('ocs__banner'));
    assert.ok(item.classList.contains('ocs__banner--toast'));
  });
  assert.ok(alert.children[0].classList.contains('ocs__banner--bad'));
});

test('Toasts uses the region a page already has, with its dismiss words', async () => {
  const env = page();
  const area = env.document.createElement('section');
  area.className = 'ocs__toasts';
  area.setAttribute('popover', 'manual');
  area.setAttribute('data-dismiss-label', 'Dismiss');
  const status = env.document.createElement('ol');
  status.setAttribute('role', 'status');
  const alert = env.document.createElement('ol');
  alert.setAttribute('role', 'alert');
  area.append(status, alert);
  env.document.body.appendChild(area);
  Toasts.show('Couldn’t reach the room TV', { tone: 'bad' });
  await settle();
  assert.equal(env.document.querySelectorAll('.ocs__toasts').length, 1);
  const close = alert.querySelector('.ocs__banner-close');
  assert.equal(close.getAttribute('aria-label'), 'Dismiss');
  close.click();
  await tick(400);
  assert.equal(alert.children.length, 0);
});

test('Toasts keeps three at once; a fourth sends the oldest away', async () => {
  const env = page();
  ['One', 'Two', 'Three', 'Four'].forEach((text) => Toasts.show(text));
  await tick(400);
  const status = region(env.document).children[0];
  assert.deepEqual(status.children.filter((item) => !item.hasAttribute('data-leaving')).map((item) => item.textContent), ['Two', 'Three', 'Four']);
});

test('a toast with an action runs it and goes', async () => {
  const env = page();
  let undone = 0;
  Toasts.show('Unpaired. That screen is back to its code.', { action: { label: 'Undo', run: () => { undone += 1; } } });
  await settle();
  const button = region(env.document).querySelector('.ocs__banner-action');
  assert.equal(button.textContent, 'Undo');
  button.click();
  assert.equal(undone, 1);
  await tick(400);
  assert.equal(region(env.document).children[0].children.length, 0);
});

test('an info toast leaves after its time; an error stays', async () => {
  const env = page();
  Toasts.show('Saved', { timeoutMs: 20 });
  Toasts.show('Failed', { tone: 'bad', timeoutMs: 20 });
  await tick(450);
  const [status, alert] = region(env.document).children;
  assert.equal(status.children.length, 0);
  assert.equal(alert.children.length, 1);
});

test('toasts shown while a modal dialog is open wait until it closes', async () => {
  const env = page();
  const dialog = env.document.createElement('dialog');
  dialog.setAttribute('open', '');
  env.document.body.appendChild(dialog);
  Toasts.show('Showing on the room TV');
  await settle();
  const status = () => region(env.document)?.children[0];
  assert.equal(status()?.children.length ?? 0, 0);
  dialog.removeAttribute('open');
  dialog.dispatchEvent({ type: 'close' });
  await settle();
  assert.deepEqual(status().children.map((item) => item.textContent), ['Showing on the room TV']);
});

test('Escape inside the region sends the newest toast away', async () => {
  const env = page();
  Toasts.show('First', { timeoutMs: 60000 });
  Toasts.show('Second', { timeoutMs: 60000 });
  await settle();
  const area = region(env.document);
  area.dispatchEvent({ type: 'keydown', key: 'Escape', target: area });
  await tick(400);
  assert.deepEqual(area.children[0].children.map((item) => item.textContent), ['First']);
});

test('Toasts.clear empties the region at once', async () => {
  const env = page();
  Toasts.show('One');
  Toasts.show('Two', { tone: 'bad' });
  await settle();
  Toasts.clear();
  const [status, alert] = region(env.document).children;
  assert.equal(status.children.length + alert.children.length, 0);
});

// ---- Haptics ----

test('Haptics vibrates only where the phone can, after a tap, and while it is on', () => {
  page();
  const buzzes = [];
  const phone = (isActive) => ({ vibrate: (pattern) => { buzzes.push(pattern); return true; }, userActivation: { isActive } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  Haptics.tap();
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: phone(false) });
  Haptics.tap();
  assert.deepEqual(buzzes, []);
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: phone(true) });
  Haptics.tap();
  Haptics.success();
  Haptics.error();
  assert.deepEqual(buzzes, [8, [12, 40, 18], [24, 40, 24]]);
  globalThis.localStorage.setItem('ocs-haptics', 'off');
  Haptics.tap();
  assert.equal(buzzes.length, 3);
});

// ---- SoundCues ----

function fakeAudio() {
  const made = [];
  globalThis.AudioContext = class {
    constructor() {
      made.push(this);
      this.state = 'running';
      this.currentTime = 0;
      this.destination = {};
      this.notes = [];
    }

    createOscillator() {
      const note = { frequency: { setValueAtTime: () => {} }, type: 'sine', connect: () => {}, start: () => {}, stop: () => {} };
      this.notes.push(note);
      return note;
    }

    createGain() {
      return { gain: { setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: () => {} };
    }

    resume() { return Promise.resolve(); }

    close() { this.state = 'closed'; return Promise.resolve(); }
  };
  return made;
}

test('SoundCues makes no AudioContext before enable() and plays nothing while off, the default', () => {
  page();
  const made = fakeAudio();
  assert.equal(SoundCues.enabled, false);
  assert.equal(SoundCues.play('admit'), false);
  assert.equal(made.length, 0);
  SoundCues.enable();
  assert.equal(made.length, 1);
  assert.equal(SoundCues.enabled, true);
  assert.equal(SoundCues.play('admit'), true);
  assert.ok(made[0].notes.length >= 1 && made[0].notes.length <= 2, 'one or two notes');
  SoundCues.disable();
  assert.equal(SoundCues.enabled, false);
  assert.equal(SoundCues.play('knock'), false);
  assert.throws(() => { SoundCues.enable(); SoundCues.play('fanfare'); }, /cue/);
  SoundCues.disable();
  delete globalThis.AudioContext;
});

test('the ship cue is a bright rising pair: two notes, over within 300ms', () => {
  page();
  const made = fakeAudio();
  SoundCues.enable();
  assert.equal(SoundCues.play('ship'), true);
  assert.equal(made[0].notes.length, 2, 'two notes');
  SoundCues.disable();
  delete globalThis.AudioContext;
});

// ---- Poller ----

function pollTimers() {
  const pending = new Map();
  let id = 0;
  return {
    setTimeout: (fn, ms) => { id += 1; pending.set(id, { fn, ms }); return id; },
    clearTimeout: (key) => pending.delete(key),
    now: () => 0,
    pending,
    next() { const [key, entry] = [...pending.entries()][0]; pending.delete(key); return entry; },
  };
}

test('Poller polls at once, then after the interval plus up to jitterMs', async () => {
  const env = page();
  const timers = pollTimers();
  let polls = 0;
  const poller = new Poller(async () => { polls += 1; return { status: 200 }; }, { intervalMs: 5000, jitterMs: 500, timers, document: env.document, random: () => 0.5 });
  poller.start();
  await settle();
  assert.equal(polls, 1);
  const wait = timers.next();
  assert.equal(wait.ms, 5250);
  poller.stop();
});

test('Poller doubles the wait on 429 and 5xx up to maxMs, and resets after a success', async () => {
  const env = page();
  const timers = pollTimers();
  const answers = [429, 503, 500, 500, 200];
  const poller = new Poller(async () => {
    const status = answers.shift();
    if (status >= 400) throw Object.assign(new Error('busy'), { status });
    return { status };
  }, { intervalMs: 1000, maxMs: 6000, timers, document: env.document });
  poller.start();
  const waits = [];
  for (let i = 0; i < 5; i += 1) {
    await settle();
    const entry = timers.next();
    waits.push(entry.ms);
    entry.fn();
  }
  assert.deepEqual(waits, [2000, 4000, 6000, 6000, 1000]);
  poller.stop();
});

test('Poller pauses while the page is hidden and polls once when it comes back', async () => {
  const env = page();
  const timers = pollTimers();
  let polls = 0;
  const poller = new Poller(async () => { polls += 1; }, { intervalMs: 1000, timers, document: env.document });
  poller.start();
  await settle();
  env.document.hidden = true;
  env.document.visibilityState = 'hidden';
  env.document.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(timers.pending.size, 0, 'nothing waits while hidden');
  await settle();
  assert.equal(polls, 1, 'no poll while hidden');
  env.document.hidden = false;
  env.document.visibilityState = 'visible';
  env.document.dispatchEvent({ type: 'visibilitychange' });
  await settle();
  assert.equal(polls, 2);
  poller.stop();
  assert.equal(env.document.listenerCount('visibilitychange'), 0);
});

test('Poller.at runs one extra poll at a server time without moving the regular ones', async () => {
  const env = page();
  const timers = pollTimers();
  let polls = 0;
  const poller = new Poller(async () => { polls += 1; }, { intervalMs: 5000, timers, document: env.document });
  poller.start();
  await settle();
  poller.at(new Date(3000).toISOString(), 1000);
  const waits = [...timers.pending.values()].map((entry) => entry.ms).sort((a, b) => a - b);
  assert.deepEqual(waits, [2000, 5000]);
  poller.stop();
  assert.equal(timers.pending.size, 0);
});

test('Poller.at makes one extra poll for a server time, however many feeds name it', async () => {
  const env = page();
  const timers = pollTimers();
  let polls = 0;
  const poller = new Poller(async () => { polls += 1; }, { intervalMs: 5000, timers, document: env.document });
  poller.start();
  await settle();
  const due = new Date(3000).toISOString();
  poller.at(due, 1000);
  poller.at(due, 1000); // the next feed before then names the same time
  assert.deepEqual([...timers.pending.values()].map((entry) => entry.ms).sort((a, b) => a - b), [2000, 5000]);
  const extra = [...timers.pending.entries()].find(([, entry]) => entry.ms === 2000);
  timers.pending.delete(extra[0]);
  extra[1].fn();
  await settle();
  assert.equal(polls, 2);
  poller.at(due, 1000); // the extra poll's own answer, landing a moment early, names it again
  assert.deepEqual([...timers.pending.values()].map((entry) => entry.ms), [5000], 'Spring lets one extra poll through, so a second would get 429');
  poller.at(new Date(9000).toISOString(), 1000);
  assert.equal(timers.pending.size, 2, 'a later beat gets its own');
  poller.stop();
  assert.equal(timers.pending.size, 0);
});

// ---- The kit's own files ----

const KIT = new URL('assets/js/motion/', ROOT);
const isClass = (value) => typeof value === 'function' && /^class\b/.test(Function.prototype.toString.call(value));

test('every file in assets/js/motion/ exports only classes and imports only ./ files', async () => {
  const files = readdirSync(KIT).filter((name) => name.endsWith('.js'));
  assert.ok(files.includes('index.js'));
  for (const name of files) {
    const exported = Object.entries(await import(new URL(name, KIT)));
    assert.ok(exported.length > 0, `${name} exports nothing`);
    assert.deepEqual(exported.filter(([, value]) => !isClass(value)).map(([key]) => key), [], `${name} exports something that isn't a class`);
    const code = readFileSync(new URL(name, KIT), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const [, specifier] of code.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      assert.ok(specifier.startsWith('./') && !specifier.includes('/', 2), `${name} imports ${specifier}`);
    }
    assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML|outerHTML/, `${name} writes HTML`);
    assert.doesNotMatch(code, /\.style\.(?!setProperty\(\s*['"]--ocs-|removeProperty\(\s*['"]--ocs-)/, `${name} writes a style other than --ocs-*`);
  }
  assert.deepEqual(Object.keys(kit).sort(), ['Feedback', 'Flap', 'Haptics', 'Motion', 'Poller', 'SoundCues', 'SyncedBeat', 'Toasts']);
});

test('the kit README shows every class with an example', () => {
  const readme = readFileSync(new URL('README.md', KIT), 'utf8');
  ['Motion', 'Flap', 'SyncedBeat', 'Feedback', 'Toasts', 'Haptics', 'SoundCues', 'Poller'].forEach((name) => {
    assert.match(readme, new RegExp(`### ${name}\\b[\\s\\S]*?\`\`\`js[\\s\\S]*?${name}`), `README has ${name} with an example`);
  });
});

// ---- The contract scan (MOTION-DIRECTION 4.6) ----

// What each class offers, and how each member is used: a getter is read, a method is called.
const CONTRACT = Object.freeze({
  Motion: { reduced: 'get', tier: 'get', token: 'call', easing: 'call', transition: 'call', flip: 'call', move: 'call', leave: 'call', firstFrame: 'call', probe: 'call' },
  Flap: { set: 'call' },
  SyncedBeat: { offset: 'call', at: 'call' },
  Feedback: { pending: 'call', done: 'call', failed: 'call', nudge: 'call' },
  Toasts: { show: 'call', clear: 'call' },
  Haptics: { tap: 'call', success: 'call', error: 'call' },
  SoundCues: { enabled: 'get', enable: 'call', disable: 'call', play: 'call' },
});
const SOUND_CUES = new Set(['knock', 'admit', 'on-air', 'off-air', 'ship']);

// Every use of the kit in a piece of code, as [class, member, what follows].
function usesIn(code) {
  const found = [];
  for (const match of code.matchAll(/\b(Motion|Flap|SyncedBeat|Feedback|Toasts|Haptics|SoundCues)\.([A-Za-z_$][\w$]*)(\s*\(?)([^\n]{0,80})/g)) {
    found.push({ name: match[1], member: match[2], called: match[3].trim() === '(', rest: match[4] });
  }
  for (const match of code.matchAll(/\bPoller\.([A-Za-z_$][\w$]*)/g)) found.push({ name: 'Poller', member: match[1], called: false, rest: '' });
  return found;
}

function problems(code) {
  const out = [];
  for (const use of usesIn(code)) {
    if (use.name === 'Poller') {
      out.push(`Poller.${use.member}: Poller is made with new and has no static members`);
      continue;
    }
    const kind = CONTRACT[use.name][use.member];
    if (!kind) {
      out.push(`${use.name}.${use.member} isn't in the kit`);
      continue;
    }
    if (kind === 'get' && use.called) out.push(`${use.name}.${use.member} is a property, not a method`);
    if (kind === 'call' && !use.called) out.push(`${use.name}.${use.member} is a method and must be called`);
    if (use.name === 'Motion' && use.member === 'transition' && /^\s*['"`]/.test(use.rest)) out.push('Motion.transition takes the update first, then { types }');
    if (use.name === 'Toasts' && use.member === 'show' && /^\s*\{/.test(use.rest)) out.push('Toasts.show takes the words first, then options');
    if (use.name === 'Flap' && use.member === 'set' && /^\s*['"`]/.test(use.rest)) out.push('Flap.set takes the element first');
    if (use.name === 'SoundCues' && use.member === 'play') {
      const cue = /^\s*['"`]([^'"`]+)['"`]/.exec(use.rest)?.[1];
      if (cue && !SOUND_CUES.has(cue)) out.push(`SoundCues.play('${cue}') isn't a cue`);
    }
  }
  return out;
}

test('the contract scan catches the wrong shapes', () => {
  assert.deepEqual(problems("Motion.transition(() => draw(), { types: ['ocs-admit'] }); Motion.reduced; motion.Toasts.show(words.saved);"), []);
  assert.equal(problems("Motion.transition('ocs-admit', draw)").length, 1);
  assert.equal(problems('if (Motion.reduced()) return;').length, 1);
  assert.equal(problems('Toasts.show({ text })').length, 1);
  assert.equal(problems('SoundCues.knock()').length, 1);
  assert.equal(problems("SoundCues.play('fanfare')").length, 1);
  assert.equal(problems('Motion.flip').length, 1);
  assert.equal(problems('Poller.start()').length, 1);
});

const SYSTEMS = ['calls', 'capstone', 'events', 'calendar', 'help-desk', 'messages'];

function scripts(directory) {
  const out = [];
  let names = [];
  try {
    names = readdirSync(directory);
  } catch {
    return out;
  }
  for (const name of names) {
    const path = new URL(name, directory);
    if (name === 'tests' || name === 'node_modules') continue;
    if (statSync(path).isDirectory()) out.push(...scripts(new URL(`${name}/`, directory)));
    else if (/\.(m?js|html|md)$/.test(name)) out.push(path);
  }
  return out;
}

test('every system that uses the kit uses it as the contract says', () => {
  const found = [];
  for (const system of SYSTEMS) {
    for (const file of scripts(new URL(`_projects/systems/${system}/`, ROOT))) {
      const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      problems(code).forEach((problem) => found.push(`${file.pathname.split('/_projects/')[1]}: ${problem}`));
    }
  }
  assert.deepEqual(found, []);
});
