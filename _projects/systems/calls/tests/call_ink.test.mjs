// Vanishing ink: points normalized to the picture and quantized to 12 bits, packed three bytes a
// point; strokes simplified (Ramer-Douglas-Peucker) and cut into frames that fit 64 bytes; the TV
// copy split across ticks when one would pass the relay's cap; on a pane, one SVG polyline per stroke
// with its points as an attribute, the drawer's tone, a name at the pen tip, gone ink-seconds after
// the pen lifts (at once under reduced motion), at most ink-max-strokes, oldest first; undo removes
// your own last stroke; Clear takes them all.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallInk, InkCanvas } from '../js/call-ink.js';
import { clockTimers } from './room-tv-harness.mjs';

const OWNER = 'AbCdEfGhIjKlMnOpQrStUv';

test('a point is quantized to 12 bits and packs into three bytes, both ways', () => {
  assert.equal(CallInk.quantize(0), 0);
  assert.equal(CallInk.quantize(1), 4095);
  assert.equal(CallInk.quantize(0.5), 2048);
  assert.equal(CallInk.quantize(-3), 0);
  assert.equal(CallInk.quantize(Number.NaN), 0);
  const points = [[0, 0], [4095, 4095], [2048, 17], [1, 4000]];
  const text = CallInk.encode(points);
  assert.equal(text.length, 16, 'four points, four characters each');
  assert.match(text, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(CallInk.decode(text), points);
  assert.deepEqual(CallInk.decode('not base64!'), []);
  assert.deepEqual(CallInk.decode('abc'), [], 'a partial point is dropped');
});

test('simplification keeps the corners and drops the points on a straight line', () => {
  const line = Array.from({ length: 50 }, (_, i) => [i * 20, i * 20]);
  assert.deepEqual(CallInk.simplify(line, 4), [[0, 0], [980, 980]]);
  const corner = [[0, 0], [500, 2], [1000, 0], [1000, 500], [1000, 1000]];
  assert.deepEqual(CallInk.simplify(corner, 4), [[0, 0], [1000, 0], [1000, 1000]]);
  assert.deepEqual(CallInk.simplify([[5, 5]], 4), [[5, 5]]);
});

test('frames on the call’s own channel never pass 64 bytes, and carry the whole stroke in order', () => {
  const points = Array.from({ length: 37 }, (_, i) => [i * 100, 4095 - i * 100]);
  const frames = CallInk.frames({ o: OWNER, s: 12, points, end: true }, 64);
  frames.forEach((frame) => assert.ok(new TextEncoder().encode(JSON.stringify(frame)).length <= 64, JSON.stringify(frame)));
  assert.deepEqual(frames.flatMap((frame) => CallInk.decode(frame.p ?? '')), points);
  assert.equal(frames.at(-1).e, 1, 'the last frame says the pen lifted');
  assert.ok(frames.slice(0, -1).every((frame) => !frame.e));
});

test('the TV copy is split across ticks when it would pass the relay’s cap', () => {
  const points = Array.from({ length: 400 }, (_, i) => [i * 10, (i * 37) % 4096]);
  const frames = CallInk.frames({ o: OWNER, s: 3, points, tv: 1 }, 512);
  assert.ok(frames.length > 1);
  frames.forEach((frame) => {
    assert.ok(new TextEncoder().encode(JSON.stringify(frame)).length <= 512);
    assert.equal(frame.tv, 1);
  });
  assert.deepEqual(frames.flatMap((frame) => CallInk.decode(frame.p)), points);
});

test('a drawer keeps one tone wherever they draw', () => {
  assert.equal(CallInk.toneOf('ada'), CallInk.toneOf('ada'));
  assert.ok(CallInk.TONES.includes(CallInk.toneOf('niko')));
});

function pane() {
  const { document } = installFakeDom();
  document.createElementNS = (namespace, tag) => document.createElement(tag);
  const figure = document.createElement('figure');
  figure.className = 'ocs__pane';
  figure.dataset.screenOf = OWNER;
  document.body.appendChild(figure);
  const timers = clockTimers(Date.parse('2026-12-17T18:00:00Z'));
  const left = [];
  const motion = { Motion: { leave: (element) => { left.push(element); element.remove(); return Promise.resolve(); } } };
  const canvas = new InkCanvas(figure, { document, timers, motion, inkSeconds: 4, maxStrokes: 3, reducedMotion: () => false });
  return { document, figure, canvas, timers, left };
}

test('a stroke is one polyline with its points as an attribute, the drawer’s tone and their name at the pen tip', () => {
  const { figure, canvas } = pane();
  canvas.stroke('ada:1', { tone: 'go', label: 'Ada' });
  canvas.add('ada:1', [[0, 0], [4095, 2048]]);
  canvas.add('ada:1', [[2048, 4095]]);
  const layer = figure.querySelector('.ocs__ink');
  assert.equal(layer.getAttribute('aria-hidden'), 'true');
  const lines = layer.querySelectorAll('polyline');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].getAttribute('points'), '0,0 4095,2048 2048,4095');
  assert.equal(lines[0].getAttribute('data-tone'), 'go');
  assert.equal(lines[0].getAttribute('class'), 'ocs__ink-stroke');
  const tip = layer.querySelector('.ocs__ink-dot');
  assert.equal(tip.textContent, 'Ada');
  assert.equal(tip.style.getPropertyValue('--ocs-ink-x'), String(2048 / 4095));
});

test('a name is text, never markup', () => {
  const { figure, canvas } = pane();
  canvas.stroke('x:1', { tone: 'accent', label: '<img src=x onerror=alert(1)>' });
  canvas.add('x:1', [[1, 1]]);
  assert.equal(figure.querySelectorAll('img').length, 0);
});

test('a stroke leaves ink-seconds after the pen lifts, through the grammar’s exit, or at once under reduced motion', async () => {
  const { figure, canvas, timers, left } = pane();
  canvas.stroke('ada:1', { tone: 'go', label: 'Ada' });
  canvas.add('ada:1', [[0, 0], [10, 10]]);
  canvas.end('ada:1');
  await timers.advance(3999);
  assert.equal(figure.querySelectorAll('polyline').length, 1);
  await timers.advance(1);
  assert.equal(left.length, 1);
  assert.equal(figure.querySelectorAll('polyline').length, 0);

  const reduced = pane();
  reduced.canvas.reducedMotion = () => true;
  reduced.canvas.stroke('a:1', { tone: 'go', label: 'A' });
  reduced.canvas.end('a:1');
  await reduced.timers.advance(4000);
  assert.equal(reduced.left.length, 0, 'no exit animation');
  assert.equal(reduced.figure.querySelectorAll('polyline').length, 0);
});

test('at most ink-max-strokes on a pane, oldest first; undo and clear', () => {
  const { figure, canvas } = pane();
  ['a:1', 'a:2', 'b:1', 'a:3'].forEach((key) => { canvas.stroke(key, { tone: 'go', label: 'A' }); canvas.add(key, [[1, 1]]); });
  assert.deepEqual(canvas.keys(), ['a:2', 'b:1', 'a:3']);
  assert.equal(figure.querySelectorAll('polyline').length, 3);
  canvas.undo('a:3');
  assert.deepEqual(canvas.keys(), ['a:2', 'b:1']);
  canvas.clear();
  assert.deepEqual(canvas.keys(), []);
  assert.equal(figure.querySelectorAll('polyline').length, 0);
});

test('a pointer dot jumps to each spot and rests after 1.5 s', async () => {
  const { figure, canvas, timers } = pane();
  canvas.point('niko', 1024, 3072, 'Niko');
  const dot = figure.querySelector('.ocs__ink-dot');
  assert.equal(dot.style.getPropertyValue('--ocs-ink-y'), String(3072 / 4095));
  await timers.advance(1499);
  assert.equal(dot.hasAttribute('data-idle'), false);
  await timers.advance(1);
  assert.equal(dot.hasAttribute('data-idle'), true);
  canvas.point('niko', 10, 10, 'Niko');
  assert.equal(dot.hasAttribute('data-idle'), false, 'moving wakes it');
});

test('the ink sits on the picture inside its pane, refitted only when the pane or the picture changes size', () => {
  const { document } = installFakeDom();
  document.createElementNS = (namespace, tag) => document.createElement(tag);
  const figure = document.createElement('figure');
  Object.assign(figure, { clientWidth: 1000, clientHeight: 640 });
  const video = document.createElement('video');
  // A 16:9 picture contained in a 1000x600 box (the label row takes the pane's last 40px).
  Object.assign(video, { videoWidth: 1920, videoHeight: 1080, clientWidth: 1000, clientHeight: 600, offsetTop: 0, offsetLeft: 0 });
  figure.appendChild(video);
  document.body.appendChild(figure);
  const observed = [];
  class FakeResizeObserver {
    constructor(fn) { this.fn = fn; observed.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.target = null; }
  }
  const canvas = new InkCanvas(figure, { document, timers: clockTimers(0), ResizeObserver: FakeResizeObserver });
  const layer = figure.querySelector('.ocs__ink');
  const shown = 1000 * 1080 / 1920; // 562.5
  const top = (600 - shown) / 2;
  assert.equal(layer.style.getPropertyValue('--ocs-ink-inset'), `${top}px 0px ${640 - top - shown}px 0px`);
  assert.equal(observed[0].target, figure);
  Object.assign(figure, { clientWidth: 500, clientHeight: 340 });
  Object.assign(video, { clientWidth: 500, clientHeight: 300 });
  observed[0].fn();
  const round = (value) => Math.round(value * 100) / 100;
  assert.equal(layer.style.getPropertyValue('--ocs-ink-inset'), `${round((300 - shown / 2) / 2)}px 0px ${round(340 - (300 - shown / 2) / 2 - shown / 2)}px 0px`);
  canvas.destroy();
  assert.equal(observed[0].target, null, 'destroy stops watching');
  assert.equal(video.listenerCount(), 0, 'and lets go of the picture');
});

// Two strokes close together would stack two copies of one name: only a person's newest stroke
// carries it, and their earlier strokes keep their lines until they fade.
test('only a person’s newest stroke carries their name; others’ names stay', () => {
  const { figure, canvas } = pane();
  canvas.stroke('ada:1', { tone: 'go', label: 'Ada' });
  canvas.add('ada:1', [[100, 100], [900, 900]]);
  canvas.end('ada:1');
  canvas.stroke('eve:1', { tone: 'warn', label: 'Eve' });
  canvas.add('eve:1', [[2000, 2000]]);
  canvas.stroke('ada:2', { tone: 'go', label: 'Ada' });
  canvas.add('ada:2', [[950, 950], [1200, 800]]);
  const layer = figure.querySelector('.ocs__ink');
  assert.equal(layer.querySelectorAll('polyline').length, 3, 'every line stays');
  assert.deepEqual(Array.from(layer.querySelectorAll('.ocs__ink-dot')).map((dot) => dot.textContent).sort(), ['Ada', 'Eve']);
  canvas.undo('ada:2');
  assert.deepEqual(Array.from(layer.querySelectorAll('.ocs__ink-dot')).map((dot) => dot.textContent), ['Eve']);
});

// One colour per person: the dot at a stroke's tip and a pointer's dot take the tone that person's
// strokes take, so on a busy picture whose dot is whose reads at a glance.
test('a stroke’s tip and a pointer’s dot take the person’s tone', () => {
  const { figure, canvas } = pane();
  canvas.stroke('ada:1', { tone: 'warn', label: 'Ada' });
  canvas.point('niko', 1024, 3072, 'Niko');
  const [tip, dot] = figure.querySelectorAll('.ocs__ink-dot');
  assert.equal(tip.getAttribute('data-tone'), 'warn');
  assert.equal(dot.getAttribute('data-tone'), CallInk.toneOf('niko'));
  canvas.stroke('bob:1', { tone: 'nonsense', label: 'Bob' });
  assert.equal(figure.querySelectorAll('.ocs__ink-dot')[2].getAttribute('data-tone'), CallInk.TONES[0], 'an unknown tone is the first');
});
