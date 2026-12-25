/**
 * @module snake-model
 * @description
 * Pure rules for the tutorial's snake mini-game: move on a grid, eat cookies,
 * and win after `goal` cookies. A crash (wall or own body) puts the snake back
 * at the start but keeps the cookies already eaten, so nobody gets stuck.
 *
 * @data
 * State is a plain object: `{ cols, rows, goal, snake: [{x, y}] (head first),
 * direction, queued, cookie: {x, y}, eaten, crashes, won }`. Functions return a
 * new state and never mutate their input. `random` is injected (returns
 * [0, 1)) so tests are deterministic.
 *
 * @usage
 * `createSnakeGame({ cols, rows, goal, random })`, then `turnSnake(state, dir)`
 * on input and `stepSnake(state, random)` on each tick. Rendered by
 * `snake-game.mjs`; tested by `tests/snake-model.test.mjs`.
 */
export const DIRECTIONS = Object.freeze({
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
});

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

function startingSnake(cols, rows) {
  const y = Math.floor(rows / 2);
  const x = Math.floor(cols / 4) + 2;
  return [{ x, y }, { x: x - 1, y }, { x: x - 2, y }];
}

function sameCell(a, b) {
  return a.x === b.x && a.y === b.y;
}

/** Picks a random free cell; scanning from a random index keeps it O(cells). */
export function placeCookie(cols, rows, snake, random) {
  const total = cols * rows;
  const start = Math.floor(random() * total) % total;
  for (let offset = 0; offset < total; offset += 1) {
    const index = (start + offset) % total;
    const cell = { x: index % cols, y: Math.floor(index / cols) };
    if (!snake.some((part) => sameCell(part, cell))) return cell;
  }
  throw new Error('Snake board has no free cell for a cookie');
}

export function createSnakeGame({ cols = 16, rows = 12, goal = 3, random = Math.random } = {}) {
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 8 || rows < 6) {
    throw new RangeError('Snake board must be at least 8 x 6 cells');
  }
  if (!Number.isInteger(goal) || goal < 1) {
    throw new RangeError('Snake goal must be a positive whole number');
  }
  const snake = startingSnake(cols, rows);
  return {
    cols,
    rows,
    goal,
    snake,
    direction: 'right',
    queued: 'right',
    cookie: placeCookie(cols, rows, snake, random),
    eaten: 0,
    crashes: 0,
    won: false
  };
}

/** Queues a turn for the next tick; reversing straight into the body is ignored. */
export function turnSnake(state, direction) {
  if (!DIRECTIONS[direction] || state.won) return state;
  if (direction === OPPOSITE[state.direction]) return state;
  return { ...state, queued: direction };
}

export function stepSnake(state, random = Math.random) {
  if (state.won) return state;
  const direction = state.queued;
  const move = DIRECTIONS[direction];
  const head = { x: state.snake[0].x + move.x, y: state.snake[0].y + move.y };
  const eating = sameCell(head, state.cookie);
  // The tail moves away this tick unless the snake grows, so it is not an obstacle.
  const body = eating ? state.snake : state.snake.slice(0, -1);
  const hitWall = head.x < 0 || head.y < 0 || head.x >= state.cols || head.y >= state.rows;
  const hitSelf = body.some((part) => sameCell(part, head));

  if (hitWall || hitSelf) {
    const snake = startingSnake(state.cols, state.rows);
    const cookie = snake.some((part) => sameCell(part, state.cookie))
      ? placeCookie(state.cols, state.rows, snake, random)
      : state.cookie;
    return { ...state, snake, cookie, direction: 'right', queued: 'right', crashes: state.crashes + 1 };
  }

  const snake = [head, ...body];
  if (!eating) return { ...state, snake, direction };
  const eaten = state.eaten + 1;
  const won = eaten >= state.goal;
  return {
    ...state,
    snake,
    direction,
    eaten,
    won,
    cookie: won ? state.cookie : placeCookie(state.cols, state.rows, snake, random)
  };
}

/** Maps keyboard keys (arrows and WASD) to directions. */
export function directionForKey(key) {
  return {
    ArrowUp: 'up', w: 'up', W: 'up',
    ArrowDown: 'down', s: 'down', S: 'down',
    ArrowLeft: 'left', a: 'left', A: 'left',
    ArrowRight: 'right', d: 'right', D: 'right'
  }[key] ?? null;
}
