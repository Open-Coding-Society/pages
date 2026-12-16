/**
 * @module tutorial-illustration-model
 * @description
 * Pure data and geometry for the tour's spline barrier diagrams. Curves use
 * the same uniform Catmull–Rom spline as the engine's `SplineBarrier`
 * (end points repeated), written as SVG cubic Béziers so the diagram matches
 * what the game draws. No DOM access, so it is unit-testable in Node.
 *
 * @data
 * Every diagram is drawn in a `VIEW` (200 × 120) box from normalized 0–1
 * points, like barrier control points. `TUTORIAL_ILLUSTRATIONS[name]` holds
 * `{ label, caption, ... }`; `label` is the SVG's accessible description.
 *
 * @usage
 * Steps name a diagram with `illustration: '<name>'`; `tutorial.mjs` draws it
 * with `renderTutorialIllustration` from `tutorial-illustrations.mjs`.
 */
export const VIEW = Object.freeze({ width: 200, height: 120 });
export const BARRIER_LINE_WIDTH = 4;
export const PLAYER_RADIUS = 8;

/** Normalized 0–1 point → SVG user units inside `VIEW`. */
export function toView({ x, y }) {
  return { x: x * VIEW.width, y: y * VIEW.height };
}

const round = (value) => Math.round(value * 100) / 100;

/**
 * SVG path for the open spline through `points` (already in view units).
 * Uniform Catmull–Rom from p1 to p2 equals the Bézier with handles
 * p1 + (p2 − p0) / 6 and p2 − (p3 − p1) / 6.
 */
export function splinePathData(points) {
  if (!Array.isArray(points) || points.length < 2) {
    throw new TypeError('A spline needs at least two points');
  }
  const parts = [`M ${round(points[0].x)} ${round(points[0].y)}`];
  for (let index = 0; index < points.length - 1; index++) {
    const p0 = points[index - 1] || points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] || p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    parts.push(`C ${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(p2.x)} ${round(p2.y)}`);
  }
  return parts.join(' ');
}

/** Straight segments through the same points, to contrast with the curve. */
export function polylinePoints(points) {
  return points.map(({ x, y }) => `${round(x)},${round(y)}`).join(' ');
}

/** "(0.15, 0.8)" — how a barrier card lists a control point. */
export function formatNormalizedPoint({ x, y }) {
  return `(${x}, ${y})`;
}

// The wall bulges left at its middle point, which sits on the player's path,
// so the player stops exactly one radius plus half the line width before it.
const WALL = Object.freeze([{ x: 0.6, y: 0.05 }, { x: 0.68, y: 0.5 }, { x: 0.6, y: 0.95 }]);
const PLAYER_START = Object.freeze({ x: 0.15, y: 0.5 });

/** How far (view units) the player walks before the wall stops it. */
export function playerStopDistance(wall = WALL, start = PLAYER_START) {
  const blockingPoint = toView(wall[1]);
  return round(blockingPoint.x - BARRIER_LINE_WIDTH / 2 - PLAYER_RADIUS - toView(start).x);
}

export const TUTORIAL_ILLUSTRATIONS = Object.freeze({
  'barrier-wall': Object.freeze({
    label: 'A player walks right toward a curved barrier and stops when it touches the curve.',
    caption: 'The player walks into the curve and stops there.',
    wall: WALL,
    player: PLAYER_START
  }),
  'barrier-points': Object.freeze({
    label: 'Four numbered points appear one at a time, then a smooth curve is drawn through them in order.',
    caption: 'Click 1 → 2 → 3 → 4. The curve joins them in that order.',
    points: Object.freeze([
      { x: 0.1, y: 0.75 }, { x: 0.37, y: 0.28 }, { x: 0.63, y: 0.72 }, { x: 0.9, y: 0.25 }
    ])
  }),
  'barrier-curve': Object.freeze({
    label: 'A canvas from 0 to 1 on each side with three labelled points. A dashed straight line and a smooth solid curve both pass through them.',
    caption: 'Solid: the smooth barrier. Dashed: plain straight lines. Both hit every point.',
    points: Object.freeze([{ x: 0.15, y: 0.8 }, { x: 0.5, y: 0.25 }, { x: 0.85, y: 0.7 }])
  }),
  'barrier-hidden': Object.freeze({
    label: 'Two panels. In Shown, the curve is drawn and stops the player. In Hidden, the curve is invisible but still stops the player.',
    caption: 'Hide only changes what you see. A hidden barrier still blocks the player.',
    wall: WALL,
    player: PLAYER_START
  })
});

export const TUTORIAL_ILLUSTRATION_NAMES = Object.freeze(new Set(Object.keys(TUTORIAL_ILLUSTRATIONS)));
