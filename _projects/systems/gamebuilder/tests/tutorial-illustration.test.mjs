/**
 * @module tutorial-illustration-tests
 * @description
 * Behavior tests for the tour's spline barrier diagrams: the drawn curve is
 * the same curve the engine's `SplineBarrier` builds, the animated player stops
 * exactly where the barrier blocks it, and steps can only name real diagrams.
 *
 * @usage
 * `node --test _projects/systems/gamebuilder/tests/tutorial-illustration.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import SplineBarrier from '../../../../assets/js/GameEnginev1.1/essentials/SplineBarrier.js';
import { TUTORIAL_SEQUENCE } from '../js/tutorial-steps.mjs';
import { validateTutorialSequence } from '../js/tutorial-model.mjs';
import {
  BARRIER_LINE_WIDTH,
  PLAYER_RADIUS,
  TUTORIAL_ILLUSTRATIONS,
  TUTORIAL_ILLUSTRATION_NAMES,
  playerStopDistance,
  splinePathData,
  toView
} from '../js/tutorial-illustration-model.mjs';

/** Evaluates the SVG path's cubic segments at the engine's sample positions. */
function samplePath(d, segmentsPerSection) {
  const numbers = d.match(/-?\d+(\.\d+)?/g).map(Number);
  let start = { x: numbers[0], y: numbers[1] };
  const samples = [];
  for (let offset = 2; offset < numbers.length; offset += 6) {
    const [c1x, c1y, c2x, c2y, ex, ey] = numbers.slice(offset, offset + 6);
    for (let segment = 0; segment < segmentsPerSection; segment++) {
      const t = segment / segmentsPerSection;
      const u = 1 - t;
      const bezier = (a, b, c, e) => u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * e;
      samples.push({ x: bezier(start.x, c1x, c2x, ex), y: bezier(start.y, c1y, c2y, ey) });
    }
    start = { x: ex, y: ey };
  }
  samples.push(start);
  return samples;
}

test('every diagram curve is the same spline the engine draws', () => {
  for (const spec of Object.values(TUTORIAL_ILLUSTRATIONS)) {
    const points = (spec.points || spec.wall).map(toView);
    const engine = SplineBarrier.getCurvePoints(points, 8);
    const drawn = samplePath(splinePathData(points), 8);
    assert.equal(drawn.length, engine.length);
    drawn.forEach((point, index) => {
      assert.ok(Math.abs(point.x - engine[index].x) < 0.05, `x differs at sample ${index}`);
      assert.ok(Math.abs(point.y - engine[index].y) < 0.05, `y differs at sample ${index}`);
    });
  }
});

test('a spline diagram needs at least two points, like a finished barrier', () => {
  assert.throws(() => splinePathData([{ x: 1, y: 1 }]), /at least two points/);
});

test('the animated player stops touching the barrier, not inside or short of it', () => {
  const { wall, player } = TUTORIAL_ILLUSTRATIONS['barrier-wall'];
  const stopX = toView(player).x + playerStopDistance(wall, player);
  const curve = SplineBarrier.getCurvePoints(wall.map(toView));
  const nearest = SplineBarrier.getNearestPoint({ x: stopX, y: toView(player).y }, curve);
  assert.ok(Math.abs(nearest.distance - (PLAYER_RADIUS + BARRIER_LINE_WIDTH / 2)) < 0.05);
});

test('illustrated steps name real diagrams and unknown names fail at load', () => {
  const named = TUTORIAL_SEQUENCE.filter((entry) => entry.illustration);
  assert.ok(named.length >= 4);
  for (const entry of named) assert.ok(TUTORIAL_ILLUSTRATION_NAMES.has(entry.illustration), entry.id);

  const step = { id: 'a', kind: 'step', title: 'A', body: 'a' };
  assert.throws(() => validateTutorialSequence([{ ...step, illustration: 'nope' }]), /unknown illustration/);
  assert.throws(
    () => validateTutorialSequence([{ ...step, kind: 'checkpoint', illustration: 'barrier-wall' }]),
    /unknown illustration/
  );
});
