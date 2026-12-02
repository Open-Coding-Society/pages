import Player from '@assets/js/GameEnginev1.1/essentials/Player.js';

// '#' is a wall, 'S' the start, and the digits are signposts in collection order.
export const MAZE = [
  'S...#.....#.4',
  '.##.#.###.#..',
  '.#..#...#...#',
  '.#.####.###.#',
  '...#2.......#',
  '##.#..#.##.##',
  '5..#..#.#1...',
  '.#.##.#.####.',
  '.#....#...3..',
];
export const COLUMNS = MAZE[0].length;
export const ROWS = MAZE.length;
export const SIGNS = [];
let start;
MAZE.forEach((row, y) => [...row].forEach((value, x) => {
  if (value === 'S') start = { x, y };
  else if (value >= '1' && value <= '9') SIGNS[Number(value) - 1] = { x, y };
}));
export const START = start;

const DIRECTIONS = {
  87: { x: 0, y: -1 }, 38: { x: 0, y: -1 },
  65: { x: -1, y: 0 }, 37: { x: -1, y: 0 },
  83: { x: 0, y: 1 }, 40: { x: 0, y: 1 },
  68: { x: 1, y: 0 }, 39: { x: 1, y: 0 },
};

export function isOpen(x, y) {
  return y >= 0 && y < ROWS && x >= 0 && x < COLUMNS && MAZE[y][x] !== '#';
}

// The walker moves one cell per key press and draws the whole maze on its own canvas.
export class MazeWalker extends Player {
  constructor(data, env) {
    super(data, env);
    this.gate = data.gate;
    this.cell = { ...START };
    const interact = this.touchControls.controlsContainer.querySelector('.interact-button');
    if (interact) interact.style.display = 'none';
  }

  handleKeyDown(event) {
    const direction = DIRECTIONS[event.keyCode];
    const editing = event.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || '');
    if (!direction || editing || event.altKey || event.ctrlKey || event.metaKey ||
        this.gameEnv.gameControl.isPaused || this.gate?.isComplete()) return;
    event.preventDefault();
    this.step(direction);
  }

  handleKeyUp() {}

  step(direction) {
    const x = this.cell.x + direction.x;
    const y = this.cell.y + direction.y;
    if (!isOpen(x, y)) return;
    this.cell = { x, y };
    const sign = SIGNS.findIndex(post => post.x === x && post.y === y);
    if (sign >= 0) this.gate.visitSign(sign + 1);
  }

  update() {
    // The game box can shrink without the engine updating its size, so refit when it changes.
    const box = this.canvas?.parentElement;
    if (box && `${box.clientWidth}x${box.clientHeight}` !== this.fitted) this.resize();
    this.draw();
  }

  resize() {
    // Fit inside the visible box; the engine's own size can be wider than the page shows.
    const box = this.canvas.parentElement;
    if (box) this.fitted = `${box.clientWidth}x${box.clientHeight}`;
    const innerWidth = box?.clientWidth || this.gameEnv.innerWidth;
    const innerHeight = box?.clientHeight || this.gameEnv.innerHeight;
    const size = Math.floor(Math.min(innerWidth / COLUMNS, innerHeight / ROWS) * 0.9);
    this.canvas.width = COLUMNS * size;
    this.canvas.height = ROWS * size;
    Object.assign(this.canvas.style, {
      position: 'absolute',
      left: `${(innerWidth - this.canvas.width) / 2}px`,
      top: `${(innerHeight - this.canvas.height) / 2}px`,
      width: `${this.canvas.width}px`, height: `${this.canvas.height}px`, zIndex: '1',
    });
  }

  draw() {
    const size = this.canvas.width / COLUMNS;
    const ctx = this.ctx;
    ctx.fillStyle = '#1f3d2b';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = '#d9c79e';
    MAZE.forEach((row, y) => [...row].forEach((_value, x) => {
      if (isOpen(x, y)) ctx.fillRect(x * size, y * size, size, size);
    }));
    ctx.font = `bold ${Math.floor(size * 0.55)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    SIGNS.forEach((post, index) => {
      const left = post.x * size;
      const top = post.y * size;
      // Collected signposts turn green and show a check, so state does not rely on colour.
      const collected = index < this.gate.progress.current;
      ctx.fillStyle = '#5a3b1f';
      ctx.fillRect(left + size * 0.45, top + size * 0.6, size * 0.1, size * 0.35);
      ctx.fillStyle = collected ? '#2f8f46' : '#8a4b16';
      ctx.fillRect(left + size * 0.12, top + size * 0.08, size * 0.76, size * 0.62);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(collected ? '✓' : String(index + 1), left + size / 2, top + size * 0.4);
    });
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc((this.cell.x + 0.5) * size, (this.cell.y + 0.5) * size, size * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
