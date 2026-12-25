/**
 * @module helper-visuals
 * @description
 * Draws the small animated diagram the Build Helper shows under an answer.
 * Data and names come from `helper-visuals-model.mjs`; barrier diagrams are the
 * tour's own (`renderTutorialIllustration`). Motion uses SVG `<animate>` on the
 * same 6 s loop as the tour, colors come from classes in `sass/_tutorial.scss`
 * and `sass/_build-helper.scss`, and with reduced motion each diagram shows
 * its finished state.
 *
 * @usage
 * `renderHelperVisual(name, { reduceMotion })` returns a `<figure>`.
 */
import { HELPER_DIAGRAMS, HELPER_VISUAL_NAMES } from './helper-visuals-model.mjs';
import { PLAYER_RADIUS, VIEW, formatNormalizedPoint, toView } from './tutorial-illustration-model.mjs';
import { canvasFrame, loopAnimation, renderTutorialIllustration, svgElement } from './tutorial-illustrations.mjs';

const DIAGRAM = 'ocs__gamebuilder-tutorial-diagram';
const HELPER_DIAGRAM = 'ocs__gamebuilder-helper-diagram';

const text = (className, x, y, words, anchor = 'middle') =>
  svgElement('text', { class: className, x, y, 'text-anchor': anchor }, words);

/** Two players on the same clock: the faster one covers more ground. */
function drawPlayerSpeed(spec, reduceMotion) {
  const svg = canvasFrame(spec.label);
  const fastest = Math.max(...spec.lanes.map((lane) => lane.speed));
  for (const lane of spec.lanes) {
    const start = toView({ x: spec.startX, y: lane.y });
    const end = start.x + (spec.fastDistanceX * VIEW.width * lane.speed) / fastest;
    svg.append(
      text(`${DIAGRAM}-coordinate`, 8, start.y - PLAYER_RADIUS - 5, `speed: ${lane.speed}`, 'start'),
      svgElement('line', { class: `${DIAGRAM}-path`, x1: start.x, y1: start.y, x2: VIEW.width - 12, y2: start.y })
    );
    const player = svgElement('circle', {
      class: `${DIAGRAM}-player`, cx: reduceMotion ? end : start.x, cy: start.y, r: PLAYER_RADIUS
    });
    if (!reduceMotion) player.append(loopAnimation('cx', [start.x, start.x, end, end], [0, 0.1, 0.7, 1]));
    svg.append(player);
  }
  return svg;
}

// Hold at each stop, then glide to the next; the last glide returns to the first stop.
const STOP_WINDOWS = [[0, 0.2], [0.33, 0.53], [0.66, 0.86]];

function stopKeyframes(stops, pick) {
  const values = [];
  const times = [];
  stops.forEach((stop, index) => {
    values.push(pick(stop), pick(stop));
    times.push(...STOP_WINDOWS[index]);
  });
  values.push(pick(stops[0]));
  times.push(1);
  return { values, times };
}

/** A coordinate label that is visible only while the player waits at its stop. */
function stopLabelOpacity(index) {
  const [arrive, leave] = STOP_WINDOWS[index];
  return index === 0
    ? loopAnimation('opacity', [1, 1, 0, 0, 1], [0, leave, leave + 0.02, 0.98, 1])
    : loopAnimation('opacity', [0, 0, 1, 1, 0, 0], [0, arrive, arrive + 0.02, leave, leave + 0.02, 1]);
}

function drawCanvasPosition(spec, reduceMotion) {
  const svg = canvasFrame(spec.label);
  const stops = spec.stops.map(toView);
  const first = stops[0];
  svg.append(
    text(`${DIAGRAM}-axis`, 5, 11, '(0, 0)', 'start'),
    text(`${DIAGRAM}-axis`, VIEW.width - 5, VIEW.height - 5, '(1, 1)', 'end'),
    // Placed between the stops so the moving guide lines never cross them.
    text(`${DIAGRAM}-axis`, VIEW.width * 0.35, 11, 'x →'),
    text(`${DIAGRAM}-axis`, 5, 24, 'y ↓', 'start')
  );

  const xs = stopKeyframes(stops, (stop) => stop.x);
  const ys = stopKeyframes(stops, (stop) => stop.y);
  const vertical = svgElement('line', { class: `${DIAGRAM}-path`, x1: first.x, y1: 0, x2: first.x, y2: first.y });
  const horizontal = svgElement('line', { class: `${DIAGRAM}-path`, x1: 0, y1: first.y, x2: first.x, y2: first.y });
  const player = svgElement('circle', { class: `${DIAGRAM}-player`, cx: first.x, cy: first.y, r: PLAYER_RADIUS });
  if (!reduceMotion) {
    vertical.append(loopAnimation('x1', xs.values, xs.times), loopAnimation('x2', xs.values, xs.times),
      loopAnimation('y2', ys.values, ys.times));
    horizontal.append(loopAnimation('y1', ys.values, ys.times), loopAnimation('y2', ys.values, ys.times),
      loopAnimation('x2', xs.values, xs.times));
    player.append(loopAnimation('cx', xs.values, xs.times), loopAnimation('cy', ys.values, ys.times));
  }
  svg.append(vertical, horizontal, player);

  spec.stops.forEach((stop, index) => {
    if (reduceMotion && index > 0) return;
    const { x, y } = stops[index];
    // Above the player unless that would run off the top of the canvas.
    const labelY = stop.y > 0.25 ? y - PLAYER_RADIUS - 5 : y + PLAYER_RADIUS + 12;
    const label = text(`${DIAGRAM}-coordinate ${HELPER_DIAGRAM}-strong`, x, labelY, formatNormalizedPoint(stop));
    if (!reduceMotion) label.append(stopLabelOpacity(index));
    svg.append(label);
  });
  return svg;
}

const BOX = Object.freeze({ width: 44, height: 36, y: 44, xs: [6, 78, 150] });
// When the dot sits inside each box (Panel, Code, Game), as fractions of the loop.
const BOX_WINDOWS = [[0, 0.12], [0.35, 0.5], [0.75, 1]];

function drawPushRun(spec, reduceMotion) {
  const svg = canvasFrame(spec.label);
  const middleY = BOX.y + BOX.height / 2;
  const centers = BOX.xs.map((x) => x + BOX.width / 2);

  spec.arrows.forEach((words, index) => {
    const from = BOX.xs[index] + BOX.width + 3;
    const to = BOX.xs[index + 1] - 3;
    svg.append(
      svgElement('line', { class: `${HELPER_DIAGRAM}-arrow`, x1: from, y1: middleY, x2: to - 4, y2: middleY }),
      svgElement('polygon', {
        class: `${HELPER_DIAGRAM}-arrowhead`, points: `${to},${middleY} ${to - 6},${middleY - 4} ${to - 6},${middleY + 4}`
      }),
      text(`${DIAGRAM}-coordinate ${HELPER_DIAGRAM}-strong`, (from + to) / 2, middleY - 8, words)
    );
  });

  spec.boxes.forEach((words, index) => {
    const x = BOX.xs[index];
    const highlight = svgElement('rect', {
      class: `${HELPER_DIAGRAM}-box-active`, x, y: BOX.y, width: BOX.width, height: BOX.height, rx: 5,
      opacity: reduceMotion ? Number(index === spec.boxes.length - 1) : 0
    });
    if (!reduceMotion) {
      const [enter, leave] = BOX_WINDOWS[index];
      highlight.append(index === 0
        ? loopAnimation('opacity', [1, 1, 0, 0], [0, leave, leave + 0.05, 1])
        : loopAnimation('opacity', [0, 0, 1, 1, 0], [0, enter, enter + 0.03, Math.min(leave, 0.97), 1]));
    }
    svg.append(
      svgElement('rect', { class: `${HELPER_DIAGRAM}-box`, x, y: BOX.y, width: BOX.width, height: BOX.height, rx: 5 }),
      highlight,
      text(`${DIAGRAM}-coordinate ${HELPER_DIAGRAM}-strong`, centers[index], BOX.y + BOX.height + 13, words)
    );
  });

  const dot = svgElement('circle', {
    class: `${DIAGRAM}-dot`, cx: reduceMotion ? centers[2] : centers[0], cy: middleY, r: 5
  });
  if (!reduceMotion) {
    dot.append(loopAnimation('cx',
      [centers[0], centers[0], centers[1], centers[1], centers[2], centers[2]],
      [0, 0.12, 0.35, 0.5, 0.75, 1]));
  }
  svg.append(dot);
  return svg;
}

function drawNpcDialogue(spec, reduceMotion) {
  const svg = canvasFrame(spec.label);
  const npc = toView(spec.npc);
  const start = toView(spec.player);
  const walk = npc.x - start.x - PLAYER_RADIUS * 4;

  svg.append(
    svgElement('line', { class: `${DIAGRAM}-path`, x1: start.x, y1: start.y, x2: start.x + walk, y2: start.y }),
    svgElement('circle', { class: `${HELPER_DIAGRAM}-npc`, cx: npc.x, cy: npc.y, r: PLAYER_RADIUS }),
    text(`${DIAGRAM}-coordinate`, npc.x, npc.y + PLAYER_RADIUS + 12, 'NPC')
  );

  const player = svgElement('g', reduceMotion ? { transform: `translate(${walk} 0)` } : {});
  player.append(
    svgElement('circle', { class: `${DIAGRAM}-player`, cx: start.x, cy: start.y, r: PLAYER_RADIUS }),
    text(`${DIAGRAM}-coordinate`, start.x, start.y + PLAYER_RADIUS + 12, 'You')
  );
  if (!reduceMotion) {
    player.append(svgElement('animateTransform', {
      attributeName: 'transform', type: 'translate',
      values: ['0 0', '0 0', `${walk} 0`, `${walk} 0`].join(';'), keyTimes: '0;0.1;0.5;1',
      dur: '6s', repeatCount: 'indefinite'
    }));
  }
  svg.append(player);

  const bubbleWidth = 68;
  const bubbleBottom = npc.y - PLAYER_RADIUS - 8;
  const bubble = svgElement('g', { opacity: reduceMotion ? 1 : 0 });
  bubble.append(
    svgElement('rect', {
      class: `${HELPER_DIAGRAM}-bubble`, x: npc.x - bubbleWidth / 2, y: bubbleBottom - 22,
      width: bubbleWidth, height: 22, rx: 6
    }),
    svgElement('polygon', {
      class: `${HELPER_DIAGRAM}-bubble`,
      points: `${npc.x - 5},${bubbleBottom - 1} ${npc.x + 5},${bubbleBottom - 1} ${npc.x},${bubbleBottom + 6}`
    }),
    text(`${DIAGRAM}-coordinate ${HELPER_DIAGRAM}-strong`, npc.x, bubbleBottom - 8, spec.greeting)
  );
  if (!reduceMotion) bubble.append(loopAnimation('opacity', [0, 0, 1, 1, 0], [0, 0.5, 0.55, 0.92, 1]));
  svg.append(bubble);
  return svg;
}

const DRAWERS = Object.freeze({
  'player-speed': drawPlayerSpeed,
  'canvas-position': drawCanvasPosition,
  'push-run': drawPushRun,
  'npc-dialogue': drawNpcDialogue
});

/**
 * @param {string} name one of `HELPER_VISUAL_NAMES`
 * @param {{reduceMotion?: boolean}} options
 * @returns {HTMLElement} a figure with the diagram and its caption
 */
export function renderHelperVisual(name, { reduceMotion = false } = {}) {
  if (!HELPER_VISUAL_NAMES.has(name)) throw new Error(`Unknown helper visual "${name}"`);
  if (!DRAWERS[name]) return renderTutorialIllustration(name, { reduceMotion });

  const spec = HELPER_DIAGRAMS[name];
  const figure = document.createElement('figure');
  figure.className = 'ocs__gamebuilder-tutorial-figure';
  const diagrams = document.createElement('div');
  diagrams.className = 'ocs__gamebuilder-tutorial-diagrams';
  diagrams.append(DRAWERS[name](spec, reduceMotion));
  const caption = document.createElement('figcaption');
  caption.className = 'ocs__gamebuilder-tutorial-caption';
  caption.textContent = spec.caption;
  figure.append(diagrams, caption);
  return figure;
}
