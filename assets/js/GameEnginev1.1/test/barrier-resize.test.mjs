import test from 'node:test';
import assert from 'node:assert/strict';
import Barrier from '../essentials/Barrier.js';

function createBarrier(context, data) {
  const drawing = { clearRect() {}, fillRect() {}, strokeRect() {} };
  globalThis.document = { createElement: () => ({ style: {}, getContext: () => drawing }) };
  context.after(() => { delete globalThis.document; });
  const gameEnv = { innerWidth: 1000, innerHeight: 500, canvas: { width: 1000, height: 500 } };
  const barrier = new Barrier(data, gameEnv);
  // GameLevel.resize() resizes the environment and its canvas before the objects.
  const resizeTo = (width, height) => {
    Object.assign(gameEnv, { innerWidth: width, innerHeight: height, canvas: { width, height } });
    barrier.resize();
  };
  const box = () => [barrier.x, barrier.y, barrier.width, barrier.height].map(Math.round);
  return { resizeTo, box };
}

test('a barrier placed in pixels keeps its place in the level when the window is resized', (context) => {
  const { resizeTo, box } = createBarrier(context, { x: 200, y: 100, width: 40, height: 10 });
  assert.deepEqual(box(), [200, 100, 40, 10]);
  resizeTo(500, 250);
  assert.deepEqual(box(), [100, 50, 20, 5]);
  resizeTo(1000, 500);
  assert.deepEqual(box(), [200, 100, 40, 10]);
});

test('dragging the window edge scales thin barriers without rounding drift', (context) => {
  const { resizeTo, box } = createBarrier(context, { x: 200, y: 100, width: 10, height: 10 });
  for (let width = 999; width >= 500; width -= 1) resizeTo(width, 500);
  assert.deepEqual(box(), [100, 100, 5, 10]);
});

test('a barrier placed in fractions still follows the window', (context) => {
  const { resizeTo, box } = createBarrier(context, { x: 0.2, y: 0.2, width: 0.1, height: 0.1 });
  resizeTo(500, 250);
  assert.deepEqual(box(), [100, 50, 50, 25]);
});
