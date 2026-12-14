// GameRunner demos in the /ml/intro lesson: the models must behave as the
// lesson text says (training reaches the LSRL, k-means finds the fruit, a
// leaked test set looks perfect), and every level must play on a canvas at
// desktop and phone widths with all of its buttons inside the canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  centeredGradientStep, classifyNearest, curveError, fitPolynomial, gradientStep, kMeansStep, leastSquaresLine, lineThrough,
  makeCurveData, makeFruitData, makeLineData, meanSquaredError, seededRandom, startCentroids,
} from '../assets/js/GameEnginev1.1/MLLessonModels.js';
import GameLevelLineFit, { EPOCHS, LEARNING_RATE } from '../assets/js/GameEnginev1.1/GameLevelLineFit.js';
import GameLevelTrainingLoop, { GOOD_ENOUGH, LEARNING_RATES } from '../assets/js/GameEnginev1.1/GameLevelTrainingLoop.js';
import GameLevelSupervised from '../assets/js/GameEnginev1.1/GameLevelSupervised.js';
import GameLevelDataLeakage from '../assets/js/GameEnginev1.1/GameLevelDataLeakage.js';

// ---- models ------------------------------------------------------------------

test('seeded data is the same on every visit', () => {
  assert.deepEqual(makeLineData(), makeLineData());
  assert.notDeepEqual(makeLineData({ seed: 1 }), makeLineData({ seed: 2 }));
  const random = seededRandom(3);
  assert.ok(Array.from({ length: 100 }, random).every((v) => v >= 0 && v < 1));
});

test('the LSRL has the lowest loss, and gradient descent trains towards it', () => {
  const points = makeLineData();
  const lsrl = leastSquaresLine(points);
  const best = meanSquaredError(points, lsrl);
  for (const nudge of [{ slope: 0.05, intercept: 0 }, { slope: 0, intercept: -0.1 }]) {
    assert.ok(meanSquaredError(points, { slope: lsrl.slope + nudge.slope, intercept: lsrl.intercept + nudge.intercept }) > best);
  }
  let line = { slope: 0, intercept: 0 };
  let previous = meanSquaredError(points, line);
  for (let epoch = 0; epoch < 300; epoch++) {
    line = gradientStep(points, line, 0.02);
    const loss = meanSquaredError(points, line);
    assert.ok(loss <= previous + 1e-12, `loss never rises (epoch ${epoch})`);
    previous = loss;
  }
  assert.ok(previous < best * 1.01, 'the trained line is within 1% of the LSRL');
});

test('the graphic\'s centered steps reach the LSRL in its 60 epochs, falling every epoch', () => {
  const points = makeLineData();
  const best = meanSquaredError(points, leastSquaresLine(points));
  let line = { slope: 0, intercept: 0 };
  const losses = [meanSquaredError(points, line)];
  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    line = centeredGradientStep(points, line, LEARNING_RATE);
    losses.push(meanSquaredError(points, line));
  }
  assert.ok(losses.every((loss, i) => i === 0 || loss < losses[i - 1] + 1e-12), 'loss never rises');
  assert.ok(losses[10] > best * 3, 'it is still visibly falling after 10 epochs');
  assert.ok(losses.at(-1) < best * 1.01, 'it ends within 1% of the LSRL');
});

test('a line through two handles passes through both', () => {
  assert.deepEqual(lineThrough({ x: 1, y: 3 }, { x: 9, y: 7 }), { slope: 0.5, intercept: 2.5 });
});

test('k-nearest neighbours labels a fruit by its closest labelled fruit', () => {
  const fruit = makeFruitData();
  assert.equal(fruit.length, 36);
  assert.equal(classifyNearest(fruit, { x: 2, y: 8 }).label, 'grape');
  assert.equal(classifyNearest(fruit, { x: 4.5, y: 2 }).label, 'lemon');
  assert.equal(classifyNearest(fruit, { x: 8, y: 6.5 }).label, 'apple');
  assert.equal(classifyNearest(fruit, { x: 8, y: 6.5 }, 5).neighbors.length, 5);
});

test('k-means converges on groups that each hold mostly one kind of fruit', () => {
  const fruit = makeFruitData();
  let centroids = startCentroids(fruit, 3, 4);
  let result;
  for (let round = 0; round < 50; round++) {
    result = kMeansStep(fruit, centroids);
    centroids = result.centroids;
    if (result.converged) break;
  }
  assert.ok(result.converged);
  for (let group = 0; group < 3; group++) {
    const members = fruit.filter((_, i) => result.assignments[i] === group);
    const top = Math.max(...['grape', 'lemon', 'apple'].map((id) => members.filter((p) => p.label === id).length));
    assert.ok(top / members.length >= 0.75, `group ${group} is mostly one fruit`);
  }
});

test('a curve that memorizes its training points fails the fair test, and leaking hides it', () => {
  const data = makeCurveData();
  const learned = fitPolynomial(data.train, 3);
  const memorized = fitPolynomial(data.train, data.train.length - 1);
  assert.ok(curveError(data.train, memorized) < 1e-6, 'memorizing reaches zero training error');
  assert.ok(curveError(data.test, memorized) > curveError(data.test, learned) * 5, 'the honest test set catches it');

  const leakedPoints = [...data.train, ...data.test];
  const leaked = fitPolynomial(leakedPoints, leakedPoints.length - 1);
  assert.ok(curveError(data.test, leaked) < 1e-6, 'a leaked test set looks perfect');
  assert.ok(curveError(data.museum, leaked) > curveError(data.museum, learned) * 5, 'brand-new data exposes it');
});

// ---- levels on a canvas --------------------------------------------------------

/** A canvas whose 2D context accepts every drawing call. */
function fakeCanvas(width) {
  const listeners = {};
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') return (text) => ({ width: String(text).length * 7 });
      if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  const canvas = {
    width: 0, height: 0, style: {}, listeners,
    addEventListener(type, handler) { listeners[type] = handler; },
    removeEventListener(type, handler) { if (listeners[type] === handler) delete listeners[type]; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width }),
  };
  return { canvas, ctx };
}

/** Run a level on a fake canvas; returns helpers to advance frames and click or drag. */
function play(LevelClass, width, height) {
  globalThis.window = { devicePixelRatio: 2 };
  const { canvas, ctx } = fakeCanvas(width);
  const level = new LevelClass({ canvas, ctx, innerWidth: width, innerHeight: height });
  level.initialize();
  const frames = (count) => { for (let i = 0; i < count; i++) level.update(); };
  const buttonFor = (label) => {
    const button = level.buttons.find((b) => b.label === label);
    assert.ok(button, `button "${label}" is drawn (have: ${level.buttons.map((b) => b.label).join(', ')})`);
    return button;
  };
  const press = (x, y) => canvas.listeners.pointerdown({ clientX: x, clientY: y });
  const click = (label) => {
    const button = buttonFor(label);
    press(button.x + button.w / 2, button.y + button.h / 2);
    frames(2);
  };
  /** Every button and line of text drawn this frame lies inside the canvas. */
  const assertButtonsFit = () => {
    assert.ok(level.textBottom <= height - 2, `text ends at ${Math.round(level.textBottom)} inside a ${width}×${height} canvas`);
    for (const b of level.buttons) {
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= width + 0.5 && b.y + b.h <= height + 0.5,
        `"${b.label}" fits a ${width}×${height} canvas (at ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${b.h})`);
    }
  };
  frames(3);
  return { level, canvas, frames, click, press, assertButtonsFit };
}

const SIZES = [['desktop', 960], ['phone', 360]];

for (const [name, width] of SIZES) {
  test(`line fit graphic trains to the LSRL, holds, then loops (${name})`, () => {
    const { level, canvas, frames, click, assertButtonsFit } = play(GameLevelLineFit, width, 340);
    assert.equal(canvas.width, width * 2, 'canvas draws at the device pixel ratio');
    assert.equal(level.epoch, 0);
    frames(400);
    assert.ok(level.trained);
    assert.ok(level.losses.at(-1) < level.losses[0] / 20, 'the loss fell');
    assertButtonsFit();
    frames(250);
    assert.ok(level.epoch < EPOCHS, 'it starts over after holding the result');
    click('Replay ↺');
    assert.ok(level.epoch <= 1);
    level.destroy();
    assert.deepEqual(Object.keys(canvas.listeners), []);
  });

  test(`training loop steps predict, evaluate, adjust and trains to "small enough" (${name})`, () => {
    const { level, canvas, frames, click, assertButtonsFit } = play(GameLevelTrainingLoop, width, 540);
    assertButtonsFit();
    const firstLoss = level.loss;
    click('2. Evaluate');
    assert.equal(level.phase, 'predict', 'only the highlighted next step runs');
    click('1. Predict');
    click('2. Evaluate');
    assert.deepEqual([...level.shown], ['predict', 'evaluate']);
    click('3. Adjust');
    assert.equal(level.epoch, 1);
    assert.ok(level.loss < firstLoss);
    assertButtonsFit();

    click('Train ▶');
    frames(400);
    assert.equal(level.status, 'trained');
    assert.ok(level.loss <= level.bestLoss * GOOD_ENOUGH);
    assertButtonsFit();
    level.destroy();
    assert.deepEqual(Object.keys(canvas.listeners), []);
  });

  test(`supervised mode classifies a click and unsupervised mode clusters (${name})`, () => {
    const { level, frames, click, press, assertButtonsFit } = play(GameLevelSupervised, width, 540);
    const { toX, toY } = level.dataPlot;
    press(toX(2), toY(8));
    assert.equal(level.mystery.label, 'grape');
    frames(2);
    click('Show what it learned');
    assert.ok(level.showRegions);
    assertButtonsFit();

    click('Unsupervised');
    assert.equal(level.mystery, null);
    press(toX(2), toY(8));
    assert.equal(level.mystery, null, 'clicks do not classify without labels');
    click('Step');
    assert.ok(level.assignments);
    click('Run ▶');
    frames(400);
    assert.ok(level.converged);
    assert.equal(level.running, false);
    assert.equal(level.groupContents().reduce((sum, g) => sum + g.size, 0), 36);
    assertButtonsFit();
    click('New start ↺');
    assert.equal(level.assignments, null);
  });

  test(`data leakage demo shows memorizing and a leaked perfect test (${name})`, () => {
    const { level, click, assertButtonsFit } = play(GameLevelDataLeakage, width, 540);
    assertButtonsFit();
    assert.match(level.message(), /^Learned/);
    while (level.degree < level.maxDegree) click('+');
    assert.match(level.message(), /^Memorized/);
    click('+');
    assert.equal(level.degree, level.maxDegree, 'complexity stops at memorizing every point');

    click('Leak test data into training: OFF');
    while (level.degree < level.maxDegree) click('+');
    assert.ok(level.errors.test < 0.01, 'the leaked test error looks perfect');
    click('Night of the museum: new data ▶');
    assert.match(level.message(), /^Leaked!/);
    assertButtonsFit();

    click('Test data leaked into training: ON');
    assert.equal(level.degree, level.maxDegree, 'turning the leak off clamps the degree');
    while (level.degree > 1) click('−');
    assert.match(level.message(), /^Too simple/);
  });
}

test('learning rates: tiny steps are slow, too big explodes', () => {
  const { level, frames, click } = play(GameLevelTrainingLoop, 960, 540);
  const [tiny, right, big] = LEARNING_RATES;
  click(big.label);
  click('Train ▶');
  frames(400);
  assert.equal(level.status, 'exploded');
  assert.match(level.statusMessage(), /exploded/);
  click(tiny.label);
  assert.equal(level.status, 'training', 'choosing a new rate after exploding starts over');
  click('Train ▶');
  frames(60);
  const tinyEpochs = level.epoch;
  assert.equal(level.status, 'training', 'tiny steps are still training');
  click('Pause ❚❚');
  click(right.label);
  assert.ok(tinyEpochs > 100);
});

test('dragging a handle moves the line and restarts training from the guess', () => {
  const { level, canvas, frames, press } = play(GameLevelTrainingLoop, 960, 540);
  const { toX, toY } = level.dataPlot;
  press(toX(1), toY(3));
  canvas.listeners.pointermove({ clientX: toX(1), clientY: toY(2) });
  canvas.listeners.pointerup({});
  frames(2);
  assert.ok(Math.abs(level.line.slope * 1 + level.line.intercept - 2) < 1e-9, 'the left handle follows the pointer');
  assert.equal(level.epoch, 0);
  assert.equal(level.idleCursor({ x: toX(5), y: toY(5) }), 'grab');
});
