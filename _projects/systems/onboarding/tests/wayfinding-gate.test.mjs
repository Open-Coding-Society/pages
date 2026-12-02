import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../../assets/js/GameEnginev1.1/test/register-assets.mjs';

const { configureOnboardingGame, createOnboardingGame } = await import('../js/onboarding-game.js');
const { default: WayfindingWorldGate } = await import('../js/wayfinding-world-gate.js');
const { MazeWalker, SIGNS, START, COLUMNS, MAZE, isOpen } = await import('../js/wayfinding-maze.js');
const { default: GameLevel } = await import('../../../../assets/js/GameEnginev1.1/essentials/GameLevel.js');

const KEYS = [87, 65, 83, 68];
const MOVES = { 87: [0, -1], 65: [-1, 0], 83: [0, 1], 68: [1, 0] };
const same = (a, b) => a.x === b.x && a.y === b.y;

// Shortest key presses from one cell to another without touching the blocked cells.
function route(from, to, blocked) {
  const queue = [{ cell: from, keys: [] }];
  const seen = new Set([`${from.x},${from.y}`]);
  for (const { cell, keys } of queue) {
    if (same(cell, to)) return keys;
    for (const key of KEYS) {
      const next = { x: cell.x + MOVES[key][0], y: cell.y + MOVES[key][1] };
      const id = `${next.x},${next.y}`;
      if (seen.has(id) || !isOpen(next.x, next.y) || blocked.some(post => same(post, next))) continue;
      seen.add(id);
      queue.push({ cell: next, keys: [...keys, key] });
    }
  }
  return null;
}

const legs = () => SIGNS.map((sign, index) => route(index ? SIGNS[index - 1] : START, sign, SIGNS.slice(index + 1)));

function press(walker, keyCode) {
  walker.handleKeyDown({ keyCode, preventDefault() {} });
}

function fixture() {
  const reports = [];
  const control = { isPaused: false, reportProgress: () => reports.push(true) };
  const counter = {};
  const env = {
    gameControl: control,
    game: { environment: { wayfindingSignpostGate: {
      challenge: { id: 'wayfinding-world' }, save: async () => 'saved', counter, errorMessage: {},
    } } },
  };
  const gate = new WayfindingWorldGate(env);
  const walker = Object.create(MazeWalker.prototype);
  Object.assign(walker, { gameEnv: env, gate, cell: { ...START } });
  return { gate, walker, control, counter, reports };
}

test('the maze has five signposts reachable in order, in about a minute of walking', () => {
  assert.equal(SIGNS.length, 5);
  assert.ok(MAZE.every(row => row.length === COLUMNS));
  assert.ok(legs().every(Boolean));
  const steps = legs().flat().length;
  assert.ok(steps >= 40 && steps <= 150, `${steps} steps`);
});

test('collecting signposts in order wins, and a collected one does not reset', () => {
  const { gate, counter } = fixture();
  gate.visitSign(1);
  gate.visitSign(2);
  gate.visitSign(1);
  assert.equal(counter.textContent, 'Signposts: 2 / 5');
  [3, 4, 5].forEach(number => gate.visitSign(number));
  assert.equal(gate.isComplete(), true);
  gate.visitSign(1);
  assert.equal(gate.progress.current, 5);
});

test('a wrong signpost resets the score', () => {
  const { gate, counter, reports } = fixture();
  gate.visitSign(1);
  gate.visitSign(4);
  assert.equal(counter.textContent, 'Signposts: 0 / 5');
  assert.equal(reports.length, 2);
  gate.visitSign(2);
  assert.equal(gate.progress.current, 0);
});

test('WASD and arrow keys walk, while walls, pause and typing block movement', () => {
  const { walker, control } = fixture();
  press(walker, 65);
  press(walker, 87);
  assert.deepEqual(walker.cell, START);
  press(walker, 68);
  assert.deepEqual(walker.cell, { x: START.x + 1, y: START.y });
  press(walker, 37);
  assert.deepEqual(walker.cell, START);
  walker.handleKeyDown({ keyCode: 68, target: { tagName: 'INPUT' }, preventDefault() {} });
  control.isPaused = true;
  press(walker, 68);
  assert.deepEqual(walker.cell, START);
});

test('the maze stays inside the visible game box when it shrinks', () => {
  const { walker } = fixture();
  const box = { clientWidth: 800, clientHeight: 580 };
  Object.assign(walker.gameEnv, { innerWidth: 800, innerHeight: 580 });
  Object.assign(walker, { canvas: { style: {}, parentElement: box }, draw() {} });
  walker.update();
  assert.ok(walker.canvas.width <= 800);
  box.clientWidth = 534;
  walker.update();
  const left = parseFloat(walker.canvas.style.left);
  assert.ok(left >= 0 && left + walker.canvas.width <= 534);
});

test('Wayfinding gate retries a failed save without replaying, then is skipped', async t => {
  const originalCreate = GameLevel.prototype.create;
  const originalDestroy = GameLevel.prototype.destroy;
  const previousDocument = globalThis.document;
  const previousFrame = globalThis.requestAnimationFrame;
  const previousError = console.error;
  const frames = [];
  globalThis.document = { addEventListener() {}, removeEventListener() {} };
  globalThis.requestAnimationFrame = callback => frames.push(callback);
  console.error = () => {};
  GameLevel.prototype.create = function (Level) {
    this.continue = true;
    this.gameLevel = new Level(this.gameEnv);
  };
  GameLevel.prototype.destroy = function () { this.gameLevel.destroy?.(); };
  t.after(() => {
    GameLevel.prototype.create = originalCreate;
    GameLevel.prototype.destroy = originalDestroy;
    globalThis.document = previousDocument;
    globalThis.requestAnimationFrame = previousFrame;
    console.error = previousError;
  });

  let attempts = 0;
  const statuses = [];
  const session = {
    challenge: { id: 'wayfinding-world', gate: 'wayfinding-signposts' }, unlocked: false,
    counter: {}, error: {},
    onProgress: event => statuses.push(event.status),
    async save() {
      if (++attempts === 1) throw new Error('save failed');
      return { unlocked: ['wayfinding-world'] };
    },
  };
  configureOnboardingGame(session);
  class Game { constructor() { this.classes = []; } }
  const { GameControl, gameLevelClasses } = createOnboardingGame(Game, WayfindingWorldGate);
  const control = new GameControl({ path: '', environment: {}, gameContainer: null }, gameLevelClasses);
  control.transitionToLevel();
  const gate = control.currentLevel.gameLevel;
  const walker = Object.create(MazeWalker.prototype);
  Object.assign(walker, { gameEnv: control.currentLevel.gameEnv, gate, cell: { ...START }, draw() {} });
  control.currentLevel.gameEnv.gameObjects = [walker];
  legs().flat().forEach(key => press(walker, key));
  assert.equal(gate.isComplete(), true);
  frames.shift()();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(statuses.at(-1), 'failed');
  assert.equal(session.error.textContent, 'Unlock could not be saved: save failed');
  assert.equal(control.currentLevelIndex, 0);
  control.retryLevelCompletion();
  await new Promise(resolve => setImmediate(resolve));
  frames.shift()();
  assert.equal(attempts, 2);
  assert.ok(statuses.includes('completed'));
  assert.equal(gate.progress.current, 5);
  assert.equal(control.currentLevelIndex, 1);
  assert.ok(control.currentLevel.gameLevel instanceof Game);
  session.unlocked = true;
  assert.deepEqual(createOnboardingGame(Game, WayfindingWorldGate).gameLevelClasses, [Game]);
  control.destroy();
});
