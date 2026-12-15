/**
 * @module snake-level-tests
 * @description
 * Behavior tests for the "Snack break" GameEngine level: it has GameBuilder's
 * level shape (background from the GameBuilder catalog, then the snake), and
 * its SnakeObject ticks on time, reacts to keys, reports progress and a win,
 * and removes its key listener when the engine destroys it. Engine classes
 * and `document` are small fakes, so no browser is needed.
 *
 * @usage
 * `node --test _projects/systems/gamebuilder/tests/snake-level.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SNAKE_BACKGROUND_SRC, SNAKE_TICK_MS, defineSnakeLevel } from '../js/snake-level.mjs';

class FakeGameObject {
  constructor(gameEnv) {
    this.gameEnv = gameEnv;
  }
}
class FakeBackground extends FakeGameObject {}

function fakeDocument() {
  const listeners = new Set();
  return {
    listeners,
    addEventListener: (type, fn) => type === 'keydown' && listeners.add(fn),
    removeEventListener: (type, fn) => type === 'keydown' && listeners.delete(fn),
    press(key) {
      const event = { key, target: {}, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      listeners.forEach((fn) => fn(event));
      return event;
    }
  };
}

function setup({ goal = 3 } = {}) {
  globalThis.document = fakeDocument();
  let clock = 0;
  const events = { progress: [], wins: [] };
  const bridge = {
    onReady: (snake) => { events.snake = snake; },
    onProgress: (state) => events.progress.push(state),
    onWin: (state) => events.wins.push(state)
  };
  const { GameLevelSnackBreak, SnakeObject } = defineSnakeLevel(
    { GameObject: FakeGameObject, GameEnvBackground: FakeBackground },
    { goal, now: () => clock }
  );
  const gameEnv = { path: '/base', game: { snakeBridge: bridge }, innerWidth: 320, innerHeight: 240, ctx: null, gameObjects: [] };
  const level = new GameLevelSnackBreak(gameEnv);
  // Instantiate like the engine's GameLevel.create does.
  for (const entry of level.classes) gameEnv.gameObjects.push(new entry.class(entry.data, gameEnv));
  return { level, gameEnv, events, SnakeObject, tick: (ms) => { clock += ms; events.snake.update(); } };
}

test('the level uses GameBuilder\'s shape: catalog background, then the snake object', () => {
  const { level, SnakeObject, gameEnv } = setup();
  assert.equal(level.constructor.displayName, 'Snack Break');
  assert.equal(level.classes[0].class, FakeBackground);
  assert.equal(level.classes[0].data.src, `/base${SNAKE_BACKGROUND_SRC}`);
  assert.equal(level.classes[1].class, SnakeObject);
  assert.equal(level.classes[1].data.goal, 3);
  assert.ok(gameEnv.gameObjects[1] instanceof FakeGameObject, 'snake is an engine GameObject');
  const catalog = JSON.parse(readFileSync(new URL('../images/bg/index.json', import.meta.url), 'utf8'));
  assert.ok(catalog.some((entry) => SNAKE_BACKGROUND_SRC.endsWith(`/bg/${entry.src}`)), 'background is in the GameBuilder catalog');
});

test('waits for the first key, then moves once per tick', () => {
  const { events, tick } = setup();
  const start = events.snake.game.snake[0];
  tick(SNAKE_TICK_MS * 3);
  assert.deepEqual(events.snake.game.snake[0], start, 'does not move before a key');
  const event = document.press('ArrowDown');
  assert.equal(event.defaultPrevented, true, 'arrow keys do not scroll the page');
  tick(SNAKE_TICK_MS - 1);
  assert.deepEqual(events.snake.game.snake[0], start, 'waits a full tick');
  tick(1);
  assert.deepEqual(events.snake.game.snake[0], { x: start.x, y: start.y + 1 });
});

test('reports each cookie and the win through the bridge', () => {
  const { events, tick } = setup({ goal: 1 });
  const snake = events.snake;
  const head = snake.game.snake[0];
  snake.game = { ...snake.game, cookie: { x: head.x + 1, y: head.y } };
  document.press('d');
  tick(SNAKE_TICK_MS);
  assert.equal(snake.game.eaten, 1);
  assert.equal(events.wins.length, 1);
  assert.ok(events.progress.some((state) => state.eaten === 1));
});

test('ignores keys typed into form fields', () => {
  const { events } = setup();
  const listener = [...document.listeners][0];
  listener({ key: 'ArrowUp', target: { closest: () => ({}) }, preventDefault() { throw new Error('should not prevent'); } });
  assert.equal(events.snake.started, false);
});

test('destroy removes the key listener and the object from the level', () => {
  const { events, gameEnv } = setup();
  assert.equal(document.listeners.size, 1);
  events.snake.destroy();
  assert.equal(document.listeners.size, 0);
  assert.ok(!gameEnv.gameObjects.includes(events.snake));
});

test('requires the engine classes', () => {
  assert.throws(() => defineSnakeLevel({}), /GameObject and GameEnvBackground/);
});
