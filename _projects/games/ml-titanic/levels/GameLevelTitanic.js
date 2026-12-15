import { decodePassengers, isCleanRow } from './TitanicData.js';
import { buildDecisionTree, classifyLeaf, deepestPath, isLeaf, treeAccuracy } from './TitanicTree.js';

/**
 * Would you survive the Titanic?
 *
 * A yes/no question game, the page of this project (/ml-titanic). A decision tree
 * learned from 712 real passengers (TitanicTree.js) asks the questions: each
 * answer follows a branch and sails the ship closer to the iceberg. The leaf the
 * player reaches classifies them, "You will survive!" or "You won't survive.",
 * and its survival rate is shown as their chance. The level draws on the GameEnv
 * canvas from update(), so the runner's pause and stop controls work as for any level.
 */
const COLORS = {
  skyTop: '#050b1a', skyBottom: '#14284a', sea: '#0b2340', wave: 'rgba(160, 200, 255, 0.18)',
  card: 'rgba(8, 18, 36, 0.92)', text: '#eef4ff', muted: '#a9bdd6', accent: '#ffd166',
  survived: '#3ddbc8', perished: '#ff7a6b', hull: '#11151c', ice: '#e6f4ff',
};
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const COUNT_UP_FRAMES = 60;

const percent = (rate) => `${Math.round(rate * 100)}%`;

/** Small seeded generator so the starry sky looks the same on every visit. */
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** The branches a player took, e.g. "Woman or girl? Yes → Third class? No". */
function pathSummary(path) {
  return path.map(({ feature, yes }) => `${feature.label}? ${yes ? 'Yes' : 'No'}`).join(' → ');
}

class GameLevelTitanic {
  static displayName = 'Would you survive the Titanic?';

  constructor(gameEnv) {
    this.gameEnv = gameEnv;
    this.classes = [];
    this.passengers = decodePassengers().filter(isCleanRow);
    this.tree = buildDecisionTree(this.passengers);
    this.accuracy = treeAccuracy(this.tree, this.passengers);
    const random = seededRandom(1912);
    this.stars = Array.from({ length: 70 }, () => ({ x: random(), y: random(), size: 0.6 + random() * 1.2 }));
    this.buttons = [];
    this.pointer = null;
    this.frame = 0;
    this.restart();
  }

  initialize() {
    this.canvas = this.gameEnv.canvas;
    this.ctx = this.gameEnv.ctx;
    this.onPointerMove = (event) => { this.pointer = this.toCanvasPoint(event); };
    this.onPointerLeave = () => { this.pointer = null; };
    this.onPointerDown = (event) => {
      this.pointer = this.toCanvasPoint(event);
      const button = this.buttonAt(this.pointer);
      if (button) button.onClick();
    };
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
  }

  destroy() {
    if (!this.canvas) return;
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
  }

  // ---- game state ----------------------------------------------------------

  /** Back to the intro screen, at the root of the tree. */
  restart() {
    this.screen = 'intro';
    this.node = this.tree;
    this.path = [];
    this.verdict = null;
    this.shipProgress = 0;
    this.shipTilt = 0;
    this.shipSink = 0;
    this.shownRate = 0;
  }

  start() {
    this.screen = 'question';
    if (isLeaf(this.node)) this.finish();
  }

  /** Follow the yes or no branch of the current question; a leaf ends the game. */
  answer(yes) {
    if (this.screen !== 'question') return;
    this.path = [...this.path, { feature: this.node.feature, yes }];
    this.node = yes ? this.node.yes : this.node.no;
    if (isLeaf(this.node)) this.finish();
  }

  /** Classify the player by the leaf they reached. */
  finish() {
    this.verdict = { ...classifyLeaf(this.node), survived: this.node.survived, count: this.node.count };
    this.screen = 'result';
    this.resultFrame = this.frame;
  }

  /** Questions in this player's game so far plus the most still to come. */
  questionTotal() {
    return this.path.length + deepestPath(this.node);
  }

  /** 0 at the dock, 1 at the iceberg. */
  targetProgress() {
    if (this.screen === 'result') return 1;
    return (this.path.length / Math.max(1, this.questionTotal())) * 0.85;
  }

  // ---- frame loop ----------------------------------------------------------

  update() {
    this.syncCanvasResolution();
    this.frame++;
    this.shipProgress += (this.targetProgress() - this.shipProgress) * 0.05;
    if (this.screen === 'result') {
      const elapsed = this.frame - this.resultFrame;
      this.shownRate = this.verdict.rate * Math.min(1, elapsed / COUNT_UP_FRAMES);
      if (!this.verdict.survives && elapsed > COUNT_UP_FRAMES) {
        this.shipTilt += (0.14 - this.shipTilt) * 0.02;
        this.shipSink += (0.6 - this.shipSink) * 0.01;
      }
    }
    this.draw();
  }

  /** Draw at the screen's pixel density; GameEnv sizes the canvas in CSS pixels. */
  syncCanvasResolution() {
    const { canvas, innerWidth: w, innerHeight: h } = this.gameEnv;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(w * ratio);
    const height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  // ---- input ---------------------------------------------------------------

  toCanvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = rect.width ? this.gameEnv.innerWidth / rect.width : 1;
    return { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale };
  }

  buttonAt(point) {
    if (!point) return null;
    return this.buttons.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) || null;
  }

  // ---- drawing -------------------------------------------------------------

  draw() {
    const { innerWidth: w, innerHeight: h } = this.gameEnv;
    this.buttons = [];
    const sceneHeight = Math.round(h * 0.42);
    this.drawScene(w, sceneHeight);
    const pad = 14;
    const card = { x: pad, y: sceneHeight + 10, w: w - 2 * pad, h: h - sceneHeight - 10 - pad };
    this.ctx.fillStyle = COLORS.card;
    this.roundRect(card.x, card.y, card.w, card.h, 14);
    this.ctx.fill();
    if (this.screen === 'intro') this.drawIntro(card);
    else if (this.screen === 'question') this.drawQuestion(card);
    else this.drawResult(card);
    this.canvas.style.cursor = this.buttonAt(this.pointer) ? 'pointer' : 'default';
  }

  drawScene(w, height) {
    const { ctx } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, this.gameEnv.innerHeight);
    sky.addColorStop(0, COLORS.skyTop);
    sky.addColorStop(1, COLORS.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, this.gameEnv.innerHeight);

    const waterline = height * 0.7;
    ctx.fillStyle = COLORS.text;
    for (const star of this.stars) {
      ctx.globalAlpha = 0.4 + 0.4 * Math.sin(this.frame / 40 + star.x * 20);
      ctx.fillRect(star.x * w, star.y * waterline * 0.85, star.size, star.size);
    }
    ctx.globalAlpha = 1;

    const scale = Math.max(0.45, Math.min(1, w / 900));
    const shipLength = 230 * scale;
    const icebergX = w - 70 * scale - 16;
    const startX = 16;
    const endX = icebergX - shipLength - 6;
    const shipX = startX + (endX - startX) * this.shipProgress;
    const sink = this.shipSink * 60 * scale;

    this.drawIceberg(icebergX, waterline, scale);
    this.drawShip(shipX, waterline + sink, scale, shipLength);
    if (this.screen === 'result' && this.verdict.survives) {
      const elapsed = this.frame - this.resultFrame;
      this.drawLifeboat(shipX + shipLength * 0.4 - Math.min(elapsed, 240) * 0.5 * scale, waterline, scale);
    }

    ctx.fillStyle = COLORS.sea;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(0, waterline, w, height - waterline);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = COLORS.wave;
    ctx.lineWidth = 1.5;
    for (let row = 0; row < 3; row++) {
      const y = waterline + 6 + row * 12;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const waveY = y + Math.sin((x + this.frame * (1.2 + row * 0.4)) / 22 + row) * 2;
        if (x === 0) ctx.moveTo(x, waveY);
        else ctx.lineTo(x, waveY);
      }
      ctx.stroke();
    }
  }

  /** The ship's hull, decks and four funnels, tilting as it sinks. */
  drawShip(x, waterline, scale, length) {
    const { ctx } = this;
    const hullHeight = 26 * scale;
    ctx.save();
    ctx.translate(x + length / 2, waterline);
    ctx.rotate(-this.shipTilt);
    ctx.translate(-length / 2, 0);

    ctx.fillStyle = COLORS.hull;
    ctx.beginPath();
    ctx.moveTo(0, -hullHeight);
    ctx.lineTo(length, -hullHeight);
    ctx.lineTo(length - 14 * scale, 8 * scale);
    ctx.lineTo(10 * scale, 8 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8ecf2';
    ctx.fillRect(length * 0.12, -hullHeight - 12 * scale, length * 0.72, 12 * scale);
    ctx.fillStyle = COLORS.accent;
    for (let i = 0; i < 16; i++) {
      ctx.fillRect(length * 0.08 + i * length * 0.055, -hullHeight * 0.6, 2.2 * scale, 2.2 * scale);
    }
    for (let i = 0; i < 4; i++) {
      const funnelX = length * (0.22 + i * 0.16);
      ctx.fillStyle = '#d9a441';
      ctx.fillRect(funnelX, -hullHeight - 40 * scale, 14 * scale, 28 * scale);
      ctx.fillStyle = COLORS.hull;
      ctx.fillRect(funnelX, -hullHeight - 40 * scale, 14 * scale, 7 * scale);
    }
    ctx.restore();
  }

  drawIceberg(x, waterline, scale) {
    const { ctx } = this;
    ctx.fillStyle = COLORS.ice;
    ctx.beginPath();
    ctx.moveTo(x - 8 * scale, waterline);
    ctx.lineTo(x + 18 * scale, waterline - 58 * scale);
    ctx.lineTo(x + 34 * scale, waterline - 40 * scale);
    ctx.lineTo(x + 50 * scale, waterline - 70 * scale);
    ctx.lineTo(x + 78 * scale, waterline);
    ctx.closePath();
    ctx.fill();
  }

  drawLifeboat(x, waterline, scale) {
    const { ctx } = this;
    ctx.fillStyle = '#b5652d';
    ctx.beginPath();
    ctx.moveTo(x - 22 * scale, waterline - 8 * scale);
    ctx.lineTo(x + 22 * scale, waterline - 8 * scale);
    ctx.lineTo(x + 15 * scale, waterline + 2 * scale);
    ctx.lineTo(x - 15 * scale, waterline + 2 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.accent;
    ctx.beginPath();
    ctx.arc(x, waterline - 16 * scale, 5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  drawIntro(card) {
    const centerX = card.x + card.w / 2;
    let y = card.y + 40;
    y = this.paragraph('Would you survive the Titanic?', centerX, y, card.w - 40, { size: 24, weight: 800 });
    y = this.paragraph(`April 1912. A decision tree learned from ${this.passengers.length} real passengers asks you yes/no questions. Each answer sends you down a branch until you reach a leaf, which classifies you: survived or not.`,
      centerX, y + 8, card.w - 40, { size: 14, color: COLORS.muted });
    this.button({ x: centerX - 100, y: y + 14, w: 200, h: 46 }, 'Board the ship ▶', () => this.start(), { fill: COLORS.accent, textColor: COLORS.skyTop });
  }

  drawQuestion(card) {
    const centerX = card.x + card.w / 2;
    this.text(`Question ${this.path.length + 1} of ${this.questionTotal()}`, card.x + 18, card.y + 28, { size: 13, color: COLORS.muted, weight: 600 });
    this.button({ x: card.x + card.w - 104, y: card.y + 12, w: 90, h: 26 }, 'Start over', () => this.restart(), { size: 12 });

    const y = this.paragraph(this.node.feature.question, centerX, card.y + card.h * 0.36, card.w - 40, { size: 24, weight: 700 });
    const buttonWidth = Math.min(160, (card.w - 60) / 2);
    const buttonY = Math.min(y + 18, card.y + card.h - 70);
    this.button({ x: centerX - buttonWidth - 8, y: buttonY, w: buttonWidth, h: 52 }, 'Yes', () => this.answer(true),
      { fill: COLORS.accent, textColor: COLORS.skyTop, size: 18 });
    this.button({ x: centerX + 8, y: buttonY, w: buttonWidth, h: 52 }, 'No', () => this.answer(false), { size: 18 });
  }

  drawResult(card) {
    const centerX = card.x + card.w / 2;
    const { verdict } = this;
    const shown = this.frame - this.resultFrame > COUNT_UP_FRAMES;
    let y = card.y + 30;
    this.text('Your chance of survival', centerX, y, { size: 13, color: COLORS.muted, align: 'center', weight: 600 });
    this.text(percent(this.shownRate), centerX, y + 46, { size: 44, weight: 800, align: 'center', color: COLORS.accent });
    y += 58;
    if (!shown) return;

    const color = verdict.survives ? COLORS.survived : COLORS.perished;
    const className = verdict.survives ? 'Survived' : 'Did not survive';
    y = this.paragraph(verdict.survives ? 'You will survive!' : 'You won’t survive.', centerX, y + 24, card.w - 40, { size: 26, weight: 800, color });
    y = this.paragraph(`Your leaf: ${verdict.survived} of ${verdict.count} passengers survived, so the tree classifies you as “${className}”.`,
      centerX, y + 4, card.w - 40, { size: 14 });
    y = this.paragraph(pathSummary(this.path), centerX, y, card.w - 40, { size: 12, color: COLORS.muted });
    y = this.paragraph(`This tree classifies ${percent(this.accuracy)} of the passengers it learned from correctly.`,
      centerX, y, card.w - 40, { size: 12, color: COLORS.muted });
    this.button({ x: centerX - 80, y: Math.min(y + 8, card.y + card.h - 54), w: 160, h: 42 }, 'Play again ↺', () => this.restart(),
      { fill: COLORS.accent, textColor: COLORS.skyTop });
  }

  // ---- drawing helpers -----------------------------------------------------

  button(rect, label, onClick, { fill = 'rgba(255, 255, 255, 0.1)', textColor = COLORS.text, size = 15 } = {}) {
    const { ctx } = this;
    const point = this.pointer;
    const hovered = point && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
    ctx.fillStyle = fill;
    ctx.globalAlpha = hovered ? 0.85 : 1;
    this.roundRect(rect.x, rect.y, rect.w, rect.h, rect.h / 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    this.text(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + size * 0.36, { size, weight: 700, align: 'center', color: textColor });
    this.buttons.push({ ...rect, label, onClick });
  }

  /** Centred, wrapped text; returns the y just below it. */
  paragraph(value, centerX, y, maxWidth, { size = 14, weight = 400, color = COLORS.text } = {}) {
    const lineHeight = Math.round(size * 1.3);
    for (const row of this.wrap(value, maxWidth, size, weight)) {
      this.text(row, centerX, y, { size, weight, color, align: 'center' });
      y += lineHeight;
    }
    return y;
  }

  text(value, x, y, { size = 14, weight = 400, color = COLORS.text, align = 'left' } = {}) {
    this.ctx.font = `${weight} ${size}px ${FONT}`;
    this.ctx.fillStyle = color;
    this.ctx.textAlign = align;
    this.ctx.fillText(String(value), x, y);
    this.ctx.textAlign = 'left';
  }

  wrap(value, maxWidth, size, weight = 400) {
    this.ctx.font = `${weight} ${size}px ${FONT}`;
    const rows = [];
    let row = '';
    for (const word of value.split(' ')) {
      const candidate = row ? `${row} ${word}` : word;
      if (row && this.ctx.measureText(candidate).width > maxWidth) {
        rows.push(row);
        row = word;
      } else {
        row = candidate;
      }
    }
    if (row) rows.push(row);
    return rows;
  }

  roundRect(x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    this.ctx.beginPath();
    this.ctx.moveTo(x + radius, y);
    this.ctx.arcTo(x + w, y, x + w, y + h, radius);
    this.ctx.arcTo(x + w, y + h, x, y + h, radius);
    this.ctx.arcTo(x, y + h, x, y, radius);
    this.ctx.arcTo(x, y, x + w, y, radius);
    this.ctx.closePath();
  }
}

export default GameLevelTitanic;
