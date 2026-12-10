/**
 * @module snake-level
 * @description
 * The tutorial's "Snack break" snake game as a GameEngine level, written in
 * the same shape GameBuilder generates: a level class whose constructor builds
 * data objects and lists `this.classes` (a `GameEnvBackground` from the
 * GameBuilder catalog, then the game's objects). The engine's `GameLevel`
 * creates, updates, draws and destroys them like any GameBuilder level.
 *
 * @data
 * `SnakeObject` is a GameObject that keeps its rules in `snake-model.mjs`
 * (grid moves, 3 cookies, crash restarts the snake but keeps cookies) and
 * draws the snake and cookie on the shared engine canvas. `data.bridge` links
 * the object to the page: `{ onReady(snake), onProgress(state), onWin(state) }`;
 * the level reads it from the host game object (`gameEnv.game.snakeBridge`).
 *
 * @usage
 * Engine classes are passed in rather than imported, so the engine version is
 * chosen in one place (`snake-game.mjs`) and tests can supply small fakes:
 * `const { GameLevelSnackBreak } = defineSnakeLevel({ GameObject, GameEnvBackground }, options)`.
 */
import { createSnakeGame, directionForKey, stepSnake, turnSnake } from './snake-model.mjs';

export const SNAKE_BACKGROUND_SRC = '/images/projects/gamebuilder/bg/alien_planet.jpg';
export const SNAKE_TICK_MS = 180;

const COLORS = Object.freeze({
  board: 'rgba(0, 0, 0, 0.45)',
  snake: '#7ee787',
  snakeHead: '#3fb950',
  eye: '#0d1117',
  cookie: '#c68642',
  chip: '#4a2c17'
});

export function defineSnakeLevel(engine, { goal = 3, tickMs = SNAKE_TICK_MS, now = () => performance.now() } = {}) {
  const { GameObject, GameEnvBackground } = engine;
  if (typeof GameObject !== 'function' || typeof GameEnvBackground !== 'function') {
    throw new TypeError('defineSnakeLevel needs the engine GameObject and GameEnvBackground classes');
  }

  class SnakeObject extends GameObject {
    constructor(data = {}, gameEnv = null) {
      super(gameEnv);
      this.data = data;
      this.bridge = data.bridge || {};
      this.game = createSnakeGame({ cols: data.cols, rows: data.rows, goal: data.goal });
      this.started = false;
      this.lastTick = 0;
      this.handleKeydown = this.handleKeydown.bind(this);
      document.addEventListener('keydown', this.handleKeydown);
      this.bridge.onReady?.(this);
    }

    /** Called by keys and the on-screen arrows; the first turn starts the game. */
    turn(direction) {
      if (this.game.won) return;
      this.game = turnSnake(this.game, direction);
      if (!this.started) {
        this.started = true;
        this.lastTick = now();
        this.bridge.onProgress?.(this.game, this.started);
      }
    }

    handleKeydown(event) {
      if (event.target.closest?.('input, select, textarea, [contenteditable="true"]')) return;
      const direction = directionForKey(event.key);
      if (!direction) return;
      event.preventDefault(); // keep arrow keys from scrolling the page
      this.turn(direction);
    }

    update() {
      if (this.started && !this.game.won && now() - this.lastTick >= tickMs) {
        this.lastTick = now();
        const before = this.game;
        this.game = stepSnake(this.game);
        if (this.game.eaten !== before.eaten || this.game.crashes !== before.crashes) {
          this.bridge.onProgress?.(this.game, this.started);
        }
        if (this.game.won) this.bridge.onWin?.(this.game);
      }
      this.draw();
    }

    cellSize() {
      return Math.floor(Math.min(this.gameEnv.innerWidth / this.game.cols, this.gameEnv.innerHeight / this.game.rows));
    }

    draw() {
      const ctx = this.gameEnv?.ctx;
      if (!ctx) return;
      const cell = this.cellSize();
      const offsetX = Math.floor((this.gameEnv.innerWidth - cell * this.game.cols) / 2);
      const offsetY = Math.floor((this.gameEnv.innerHeight - cell * this.game.rows) / 2);
      const at = (part) => ({ x: offsetX + part.x * cell, y: offsetY + part.y * cell });

      ctx.fillStyle = COLORS.board;
      ctx.fillRect(offsetX, offsetY, cell * this.game.cols, cell * this.game.rows);

      if (!this.game.won) this.drawCookie(ctx, at(this.game.cookie), cell);

      this.game.snake.forEach((part, index) => {
        const { x, y } = at(part);
        ctx.fillStyle = index === 0 ? COLORS.snakeHead : COLORS.snake;
        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      });
      const head = at(this.game.snake[0]);
      const eye = Math.max(2, Math.floor(cell / 6));
      ctx.fillStyle = COLORS.eye;
      ctx.fillRect(head.x + cell * 0.25, head.y + cell * 0.3, eye, eye);
      ctx.fillRect(head.x + cell * 0.6, head.y + cell * 0.3, eye, eye);
    }

    drawCookie(ctx, { x, y }, cell) {
      const cx = x + cell / 2;
      const cy = y + cell / 2;
      ctx.fillStyle = COLORS.cookie;
      ctx.beginPath();
      ctx.arc(cx, cy, cell / 2 - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.chip;
      const chip = Math.max(1, cell / 14);
      for (const [dx, dy] of [[-0.15, -0.1], [0.15, -0.15], [0, 0.15], [-0.2, 0.15], [0.2, 0.1]]) {
        ctx.beginPath();
        ctx.arc(cx + dx * cell, cy + dy * cell, chip, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Size is recomputed from gameEnv on every draw.
    resize() {
      this.draw();
    }

    destroy() {
      document.removeEventListener('keydown', this.handleKeydown);
      const objects = this.gameEnv?.gameObjects;
      const index = objects ? objects.indexOf(this) : -1;
      if (index !== -1) objects.splice(index, 1);
    }
  }

  // Same layout as GameBuilder's generated levels: data objects, then this.classes.
  class GameLevelSnackBreak {
    static displayName = 'Snack Break';

    constructor(gameEnv) {
      const path = gameEnv.path;
      const backgroundData = {
        name: 'Alien Planet',
        src: path + SNAKE_BACKGROUND_SRC
      };
      const snakeData = {
        id: 'snake',
        cols: 16,
        rows: 12,
        goal,
        bridge: gameEnv.game?.snakeBridge || {}
      };

      this.classes = [
        { class: GameEnvBackground, data: backgroundData },
        { class: SnakeObject, data: snakeData }
      ];
    }
  }

  return { GameLevelSnackBreak, SnakeObject };
}
