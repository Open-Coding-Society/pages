/**
 * @module snake-model-tests
 * @description
 * Behavior tests for the tutorial's snake mini-game: movement, turning,
 * eating, winning at the goal, and crashes that restart the snake while
 * keeping eaten cookies. A fixed `random` keeps cookie placement deterministic.
 *
 * @usage
 * `node --test _projects/systems/gamebuilder/tests/snake-model.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSnakeGame,
  directionForKey,
  placeCookie,
  stepSnake,
  turnSnake
} from '../js/snake-model.mjs';

const zero = () => 0;

/** A game whose cookie sits directly in front of the snake's head. */
function gameWithCookieAhead(goal = 3) {
  const game = createSnakeGame({ goal, random: zero });
  const head = game.snake[0];
  return { ...game, cookie: { x: head.x + 1, y: head.y } };
}

test('starts as a three-cell snake heading right with a cookie off its body', () => {
  const game = createSnakeGame({ random: zero });
  assert.equal(game.snake.length, 3);
  assert.equal(game.direction, 'right');
  assert.equal(game.eaten, 0);
  assert.equal(game.won, false);
  assert.ok(!game.snake.some((part) => part.x === game.cookie.x && part.y === game.cookie.y));
});

test('moves one cell per step without growing', () => {
  const game = { ...createSnakeGame({ random: zero }), cookie: { x: 0, y: 0 } };
  const next = stepSnake(game, zero);
  assert.deepEqual(next.snake[0], { x: game.snake[0].x + 1, y: game.snake[0].y });
  assert.equal(next.snake.length, 3);
  assert.deepEqual(game.snake[0], createSnakeGame({ random: zero }).snake[0], 'input is not mutated');
});

test('turns on the next step but ignores reversing into itself', () => {
  const game = { ...createSnakeGame({ random: zero }), cookie: { x: 0, y: 0 } };
  assert.equal(turnSnake(game, 'left').queued, 'right');
  const turned = stepSnake(turnSnake(game, 'up'), zero);
  assert.equal(turned.direction, 'up');
  assert.deepEqual(turned.snake[0], { x: game.snake[0].x, y: game.snake[0].y - 1 });
});

test('eating a cookie grows the snake, counts it and places a new cookie', () => {
  const next = stepSnake(gameWithCookieAhead(), zero);
  assert.equal(next.eaten, 1);
  assert.equal(next.snake.length, 4);
  assert.equal(next.won, false);
  assert.ok(!next.snake.some((part) => part.x === next.cookie.x && part.y === next.cookie.y));
});

test('wins after eating the goal number of cookies and then stops moving', () => {
  const almost = { ...gameWithCookieAhead(3), eaten: 2 };
  const won = stepSnake(almost, zero);
  assert.equal(won.eaten, 3);
  assert.equal(won.won, true);
  assert.equal(stepSnake(won, zero), won);
  assert.equal(turnSnake(won, 'up'), won);
});

test('hitting a wall restarts the snake but keeps eaten cookies', () => {
  const game = createSnakeGame({ random: zero });
  const atWall = {
    ...game,
    eaten: 2,
    snake: [{ x: game.cols - 1, y: 3 }, { x: game.cols - 2, y: 3 }, { x: game.cols - 3, y: 3 }],
    cookie: { x: 0, y: 0 }
  };
  const crashed = stepSnake(atWall, zero);
  assert.equal(crashed.crashes, 1);
  assert.equal(crashed.eaten, 2);
  assert.deepEqual(crashed.snake, game.snake);
  assert.equal(crashed.direction, 'right');
});

test('running into its own body restarts the snake', () => {
  const game = createSnakeGame({ random: zero });
  // A 5-cell snake curled so moving up hits its own body.
  const curled = {
    ...game,
    cookie: { x: 0, y: 0 },
    direction: 'left',
    queued: 'up',
    snake: [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 4 }, { x: 5, y: 4 }, { x: 4, y: 4 }]
  };
  assert.equal(stepSnake(curled, zero).crashes, 1);
});

test('the tail cell is free to move into because it leaves on the same step', () => {
  const game = createSnakeGame({ random: zero });
  const loop = {
    ...game,
    cookie: { x: 0, y: 0 },
    direction: 'left',
    queued: 'up',
    snake: [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 4 }, { x: 5, y: 4 }]
  };
  const next = stepSnake(loop, zero);
  assert.equal(next.crashes, 0);
  assert.deepEqual(next.snake[0], { x: 5, y: 4 });
});

test('cookies never land on the snake and a full board is an error', () => {
  const snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
  assert.deepEqual(placeCookie(8, 6, snake, zero), { x: 2, y: 0 });
  const full = Array.from({ length: 48 }, (_, i) => ({ x: i % 8, y: Math.floor(i / 8) }));
  assert.throws(() => placeCookie(8, 6, full, zero), /no free cell/);
});

test('rejects boards that are too small and goals that are not positive', () => {
  assert.throws(() => createSnakeGame({ cols: 4 }), /at least 8 x 6/);
  assert.throws(() => createSnakeGame({ goal: 0 }), /positive whole number/);
});

test('maps arrow keys and WASD to directions', () => {
  assert.equal(directionForKey('ArrowUp'), 'up');
  assert.equal(directionForKey('a'), 'left');
  assert.equal(directionForKey('D'), 'right');
  assert.equal(directionForKey('Enter'), null);
});
