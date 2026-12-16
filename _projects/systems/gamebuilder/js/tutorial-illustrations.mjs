/**
 * @module tutorial-illustrations
 * @description
 * Draws the tour's small animated spline barrier diagrams as inline SVG.
 * Geometry and words come from `tutorial-illustration-model.mjs`; motion uses
 * SVG `<animate>` so the distances stay computed in one place, and colors come
 * from `sass/_tutorial.scss` classes. With reduced motion, each diagram shows
 * its finished state with no animation.
 *
 * @usage
 * `renderTutorialIllustration(name, { reduceMotion })` returns a `<figure>`.
 * `svgElement`, `loopAnimation` and `canvasFrame` are shared with the Build
 * Helper's diagrams (`helper-visuals.mjs`) so both draw the same way.
 */
import {
  BARRIER_LINE_WIDTH,
  PLAYER_RADIUS,
  TUTORIAL_ILLUSTRATIONS,
  VIEW,
  formatNormalizedPoint,
  playerStopDistance,
  polylinePoints,
  splinePathData,
  toView
} from './tutorial-illustration-model.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LOOP = '6s';

export function svgElement(tag, attributes = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  if (text) node.textContent = text;
  return node;
}

/** Repeats forever over one shared loop so every part of a diagram stays in step. */
export function loopAnimation(attributeName, values, keyTimes, extra = {}) {
  return svgElement('animate', {
    attributeName, values: values.join(';'), keyTimes: keyTimes.join(';'),
    dur: LOOP, repeatCount: 'indefinite', ...extra
  });
}

export function canvasFrame(label) {
  const svg = svgElement('svg', {
    class: 'ocs__gamebuilder-tutorial-diagram',
    viewBox: `0 0 ${VIEW.width} ${VIEW.height}`,
    role: 'img',
    'aria-label': label
  });
  svg.append(svgElement('rect', {
    class: 'ocs__gamebuilder-tutorial-diagram-canvas', x: 0.5, y: 0.5,
    width: VIEW.width - 1, height: VIEW.height - 1, rx: 6
  }));
  return svg;
}

function barrierPath(points, className = 'ocs__gamebuilder-tutorial-diagram-curve') {
  return svgElement('path', {
    class: className, d: splinePathData(points.map(toView)), 'stroke-width': BARRIER_LINE_WIDTH
  });
}

/** A player that walks right until the barrier stops it, with a bump at contact. */
function blockedPlayer({ wall, player }, reduceMotion) {
  const start = toView(player);
  const distance = playerStopDistance(wall, player);
  const group = svgElement('g');
  group.append(svgElement('line', {
    class: 'ocs__gamebuilder-tutorial-diagram-path',
    x1: start.x, y1: start.y, x2: start.x + distance, y2: start.y
  }));
  const contact = { x: start.x + distance + PLAYER_RADIUS, y: start.y };
  const bump = svgElement('circle', {
    class: 'ocs__gamebuilder-tutorial-diagram-bump', cx: contact.x, cy: contact.y, r: 7,
    opacity: reduceMotion ? 1 : 0
  });
  const body = svgElement('circle', {
    class: 'ocs__gamebuilder-tutorial-diagram-player',
    cx: start.x + (reduceMotion ? distance : 0), cy: start.y, r: PLAYER_RADIUS
  });
  if (!reduceMotion) {
    // Wait, walk, bump into the wall, hold, then start again.
    body.append(loopAnimation('cx',
      [start.x, start.x, start.x + distance, start.x + distance - 2, start.x + distance, start.x + distance],
      [0, 0.1, 0.55, 0.6, 0.65, 1]));
    bump.append(loopAnimation('opacity', [0, 0, 1, 0, 0], [0, 0.55, 0.6, 0.8, 1]));
  }
  group.append(bump, body);
  return group;
}

function drawBarrierWall(spec, reduceMotion) {
  const svg = canvasFrame(spec.label);
  svg.append(barrierPath(spec.wall), blockedPlayer(spec, reduceMotion));
  return [svg];
}

function drawBarrierPoints(spec, reduceMotion) {
  const svg = canvasFrame(spec.label);
  const curve = barrierPath(spec.points);
  // pathLength 1 lets the dash animation "draw" the curve at any size.
  curve.setAttribute('pathLength', 1);
  curve.setAttribute('stroke-dasharray', 1);
  if (!reduceMotion) {
    curve.append(loopAnimation('stroke-dashoffset', [1, 1, 0, 0], [0, 0.45, 0.7, 1]));
    curve.append(loopAnimation('opacity', [1, 1, 0], [0, 0.92, 1]));
  }
  svg.append(curve);

  spec.points.forEach((point, index) => {
    const { x, y } = toView(point);
    const marker = svgElement('g', { class: 'ocs__gamebuilder-tutorial-diagram-point' });
    marker.append(
      svgElement('circle', { cx: x, cy: y, r: 7 }),
      svgElement('text', { x, y: y + 3, 'text-anchor': 'middle' }, String(index + 1))
    );
    if (!reduceMotion) {
      const appear = 0.05 + index * 0.09;
      marker.append(loopAnimation('opacity', [0, 0, 1, 1, 0], [0, appear, appear + 0.03, 0.92, 1]));
    }
    svg.append(marker);
  });
  return [svg];
}

function drawBarrierCurve(spec) {
  const svg = canvasFrame(spec.label);
  const axis = (text, x, y, anchor = 'middle') => svgElement('text', {
    class: 'ocs__gamebuilder-tutorial-diagram-axis', x, y, 'text-anchor': anchor
  }, text);
  svg.append(
    axis('0', 5, 11, 'start'),
    axis('x = 1', VIEW.width - 5, 11, 'end'),
    axis('y = 1', 5, VIEW.height - 5, 'start'),
    svgElement('polyline', {
      class: 'ocs__gamebuilder-tutorial-diagram-straight', points: polylinePoints(spec.points.map(toView))
    }),
    barrierPath(spec.points)
  );
  spec.points.forEach((point) => {
    const { x, y } = toView(point);
    // Above the point unless that would run off the top of the canvas.
    const above = point.y > 0.15;
    svg.append(
      svgElement('circle', { class: 'ocs__gamebuilder-tutorial-diagram-dot', cx: x, cy: y, r: 3.5 }),
      svgElement('text', {
        class: 'ocs__gamebuilder-tutorial-diagram-coordinate', x, y: above ? y - 9 : y + 15, 'text-anchor': 'middle'
      }, formatNormalizedPoint(point))
    );
  });
  return [svg];
}

function drawBarrierHidden(spec, reduceMotion) {
  return [['Shown', 'ocs__gamebuilder-tutorial-diagram-curve'], ['Hidden', 'ocs__gamebuilder-tutorial-diagram-ghost']]
    .map(([title, curveClass]) => {
      const svg = canvasFrame(`${title}: ${spec.label}`);
      svg.append(
        svgElement('text', { class: 'ocs__gamebuilder-tutorial-diagram-heading', x: 10, y: 20 }, title),
        barrierPath(spec.wall, curveClass),
        blockedPlayer(spec, reduceMotion)
      );
      return svg;
    });
}

const DRAWERS = Object.freeze({
  'barrier-wall': drawBarrierWall,
  'barrier-points': drawBarrierPoints,
  'barrier-curve': drawBarrierCurve,
  'barrier-hidden': drawBarrierHidden
});

export function renderTutorialIllustration(name, { reduceMotion = false } = {}) {
  const spec = TUTORIAL_ILLUSTRATIONS[name];
  const draw = DRAWERS[name];
  if (!spec || !draw) throw new Error(`Unknown tutorial illustration "${name}"`);
  const figure = document.createElement('figure');
  figure.className = 'ocs__gamebuilder-tutorial-figure';
  const diagrams = document.createElement('div');
  diagrams.className = 'ocs__gamebuilder-tutorial-diagrams';
  diagrams.append(...draw(spec, reduceMotion));
  const caption = document.createElement('figcaption');
  caption.className = 'ocs__gamebuilder-tutorial-caption';
  caption.textContent = spec.caption;
  figure.append(diagrams, caption);
  return figure;
}
