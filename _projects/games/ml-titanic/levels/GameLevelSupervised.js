import MLCanvasLevel, { ML_COLORS } from './MLCanvasLevel.js';
import {
  FRUIT_KINDS, assignClusters, classifyNearest, kMeansStep, makeFruitData, startCentroids,
} from './MLLessonModels.js';

/**
 * Supervised vs. unsupervised learning on the same fruit, measured by size and
 * sweetness. Supervised: every fruit has a label, and clicking the plot drops a
 * mystery fruit that k-nearest neighbours classifies from its 5 closest
 * labelled fruit. Unsupervised: the labels are hidden, and k-means finds three
 * groups on its own, without being able to name them. Shown under the
 * "Supervised vs. Unsupervised Learning" table in /ml/intro.
 */
export const NEIGHBORS = 5;
export const FIRST_SEED = 4;
const FRUIT_COLORS = { grape: '#b48cff', lemon: '#ffe066', apple: '#ff6b6b' };
const GROUP_COLORS = ['#3ddbc8', '#ff9f43', '#f78fb3'];
const GROUP_NAMES = ['Group A', 'Group B', 'Group C'];
const GLIDE_FRAMES = 18;
const RUN_DELAY_FRAMES = 40;
const REGION_CELLS = 28;

const fruitLabel = (id) => FRUIT_KINDS.find((kind) => kind.id === id).label;

class GameLevelSupervised extends MLCanvasLevel {
  static displayName = 'Supervised vs. unsupervised learning';

  constructor(gameEnv) {
    super(gameEnv);
    this.points = makeFruitData();
    this.mode = 'supervised';
    this.mystery = null;
    this.showRegions = false;
    this.regions = this.learnRegions();
    this.seed = FIRST_SEED;
    this.restartClustering();
  }

  /** k-NN's answer for every cell of a coarse grid, drawn as the "what it learned" map. */
  learnRegions() {
    const size = 10 / REGION_CELLS;
    const cells = [];
    for (let i = 0; i < REGION_CELLS; i++) {
      for (let j = 0; j < REGION_CELLS; j++) {
        const query = { x: (i + 0.5) * size, y: (j + 0.5) * size };
        cells.push({ x: i * size, y: j * size, label: classifyNearest(this.points, query, NEIGHBORS).label });
      }
    }
    return cells;
  }

  setMode(mode) {
    this.mode = mode;
    this.mystery = null;
  }

  /** Drop a mystery fruit and classify it by its nearest labelled neighbours. */
  classifyAt(point) {
    this.mystery = { ...point, ...classifyNearest(this.points, point, NEIGHBORS) };
  }

  // ---- k-means ---------------------------------------------------------------

  /** New random starting centroids; points have no group until the first step. */
  restartClustering() {
    this.centroids = startCentroids(this.points, 3, this.seed);
    this.shownCentroids = this.centroids;
    this.previousCentroids = this.centroids;
    this.glide = GLIDE_FRAMES;
    this.assignments = null;
    this.iteration = 0;
    this.converged = false;
    this.running = false;
  }

  newStart() {
    this.seed++;
    this.restartClustering();
  }

  /** One k-means round: every point joins its closest centroid, then each centroid moves to its group's middle. */
  clusterStep() {
    if (this.converged) return;
    const result = kMeansStep(this.points, this.centroids);
    this.previousCentroids = this.shownCentroids;
    this.assignments = result.assignments;
    this.centroids = result.centroids;
    this.converged = result.converged;
    this.glide = 0;
    if (!result.converged) this.iteration++;
    if (this.converged) this.running = false;
  }

  toggleRun() {
    if (this.converged) this.restartClustering();
    this.running = !this.running;
    this.runFrames = RUN_DELAY_FRAMES;
  }

  step() {
    if (this.glide < GLIDE_FRAMES) {
      this.glide++;
      const t = this.glide / GLIDE_FRAMES;
      this.shownCentroids = this.centroids.map((c, i) => ({
        x: this.previousCentroids[i].x + (c.x - this.previousCentroids[i].x) * t,
        y: this.previousCentroids[i].y + (c.y - this.previousCentroids[i].y) * t,
      }));
    }
    if (this.mode === 'unsupervised' && this.running && ++this.runFrames >= RUN_DELAY_FRAMES) {
      this.runFrames = 0;
      this.clusterStep();
    }
  }

  /** For each group k-means found, how many of each (hidden) fruit it holds. */
  groupContents() {
    const assignments = this.assignments || assignClusters(this.points, this.centroids);
    return GROUP_NAMES.map((name, group) => {
      const members = this.points.filter((_, i) => assignments[i] === group);
      const counts = FRUIT_KINDS.map((kind) => ({ kind, count: members.filter((p) => p.label === kind.id).length }))
        .filter(({ count }) => count > 0)
        .sort((a, b) => b.count - a.count);
      return { name, color: GROUP_COLORS[group], size: members.length, counts };
    });
  }

  // ---- input -----------------------------------------------------------------

  onPress(point) {
    if (this.mode === 'supervised' && this.dataPlot && this.dataPlot.contains(point)) {
      this.classifyAt({ x: this.dataPlot.fromX(point.x), y: this.dataPlot.fromY(point.y) });
    }
    return false;
  }

  idleCursor(point) {
    return this.mode === 'supervised' && this.dataPlot && this.dataPlot.contains(point) ? 'crosshair' : 'default';
  }

  // ---- drawing ---------------------------------------------------------------

  draw(w, h) {
    const pad = 14;
    const bottom = this.buttonRow([
      { label: 'Supervised', onClick: () => this.setMode('supervised'), active: this.mode === 'supervised' },
      { label: 'Unsupervised', onClick: () => this.setMode('unsupervised'), active: this.mode === 'unsupervised' },
    ], pad, 10, w - pad * 2, { height: 30, size: 13 });

    const top = bottom + 14;
    const plotLeft = 34;
    const wide = w >= 640;
    if (wide) {
      const size = Math.min(h - top - 30, (w - plotLeft - pad) * 0.55);
      this.drawData({ x: plotLeft, y: top, w: size, h: size });
      this.drawPanel({ x: plotLeft + size + pad * 2, y: top, w: w - plotLeft - size - pad * 3, h: h - top - pad });
    } else {
      const size = Math.min(w - plotLeft - pad, (h - top) * 0.42);
      this.drawData({ x: plotLeft, y: top, w: w - plotLeft - pad, h: size });
      this.drawPanel({ x: pad, y: top + size + 28, w: w - pad * 2, h: h - top - size - 28 - pad });
    }
  }

  drawData(rect) {
    const plot = this.plot(rect, [0, 10], [0, 10], { xLabel: 'size →', yLabel: 'sweetness →' });
    this.dataPlot = plot;
    const { ctx } = this;
    const supervised = this.mode === 'supervised';
    if (supervised && this.showRegions) {
      const cell = 10 / REGION_CELLS;
      ctx.globalAlpha = 0.16;
      for (const region of this.regions) {
        ctx.fillStyle = FRUIT_COLORS[region.label];
        const x = plot.toX(region.x);
        const y = plot.toY(region.y + cell);
        ctx.fillRect(x, y, plot.toX(region.x + cell) - x + 0.5, plot.toY(region.y) - y + 0.5);
      }
      ctx.globalAlpha = 1;
    }
    if (supervised && this.mystery) {
      ctx.strokeStyle = ML_COLORS.text;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      for (const n of this.mystery.neighbors) this.segment(plot.toX(this.mystery.x), plot.toY(this.mystery.y), plot.toX(n.x), plot.toY(n.y));
      ctx.setLineDash([]);
    }
    this.points.forEach((p, i) => {
      let color = ML_COLORS.point;
      if (supervised) color = FRUIT_COLORS[p.label];
      else if (this.assignments) color = GROUP_COLORS[this.assignments[i]];
      this.dot(plot.toX(p.x), plot.toY(p.y), 5, color);
    });
    if (supervised && this.mystery) {
      const x = plot.toX(this.mystery.x);
      const y = plot.toY(this.mystery.y);
      this.dot(x, y, 10, FRUIT_COLORS[this.mystery.label]);
      this.text('?', x, y + 5, { size: 14, weight: 800, color: ML_COLORS.background, align: 'center' });
    }
    if (!supervised) {
      this.shownCentroids.forEach((c, i) => this.drawCentroid(plot.toX(c.x), plot.toY(c.y), GROUP_COLORS[i]));
    }
  }

  /** A centroid: a cross in its group's colour, outlined so it shows on top of points. */
  drawCentroid(x, y, color) {
    const { ctx } = this;
    for (const [width, stroke] of [[7, ML_COLORS.background], [3.5, color]]) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      this.segment(x - 9, y - 9, x + 9, y + 9);
      this.segment(x - 9, y + 9, x + 9, y - 9);
    }
  }

  drawPanel(rect) {
    if (this.mode === 'supervised') this.drawSupervisedPanel(rect);
    else this.drawUnsupervisedPanel(rect);
  }

  drawSupervisedPanel({ x, y, w }) {
    let cursorX = x;
    for (const kind of FRUIT_KINDS) {
      this.dot(cursorX + 6, y + 6, 6, FRUIT_COLORS[kind.id]);
      this.text(kind.label, cursorX + 17, y + 11, { size: 13, weight: 700 });
      cursorX += this.textWidth(kind.label, 13, 700) + 34;
    }
    y = this.paragraph('Every fruit comes with a label a person gave it. Click anywhere on the plot to drop a mystery fruit.',
      x, y + 36, w, { size: 13 });
    if (this.mystery) {
      const label = fruitLabel(this.mystery.label);
      y = this.paragraph(`Prediction: ${label}`, x, y + 12, w, { size: 18, weight: 800, color: FRUIT_COLORS[this.mystery.label] });
      y = this.paragraph(`${this.mystery.votes} of its ${NEIGHBORS} nearest labeled neighbors are ${label.toLowerCase()}s, so the model labels it ${label.toLowerCase()} (k-nearest neighbors).`,
        x, y, w, { size: 12, color: ML_COLORS.muted });
    }
    const label = this.showRegions ? 'Hide what it learned' : 'Show what it learned';
    this.buttonRow([{ label, onClick: () => { this.showRegions = !this.showRegions; } }], x, y + 12, w);
  }

  drawUnsupervisedPanel({ x, y, w }) {
    y = this.paragraph('Same fruit, no labels. k-means finds 3 groups by itself: each point joins its closest ✕, then each ✕ moves to the middle of its group.',
      x, y + 12, w, { size: 13 });
    const runLabel = this.running ? 'Pause ❚❚' : 'Run ▶';
    y = this.buttonRow([
      { label: 'Step', onClick: () => { this.running = false; this.clusterStep(); } },
      { label: runLabel, onClick: () => this.toggleRun(), fill: ML_COLORS.good, textColor: ML_COLORS.background },
      { label: 'New start ↺', onClick: () => this.newStart() },
    ], x, y + 6, w, { height: 30 }) + 22;

    if (!this.assignments) {
      this.paragraph('Press Step to run the first round.', x, y, w, { size: 13, color: ML_COLORS.muted });
      return;
    }
    const status = this.converged
      ? `Done after ${this.iteration} rounds: nothing moves any more.`
      : `Round ${this.iteration}`;
    y = this.paragraph(status, x, y, w, { size: 14, weight: 700, color: this.converged ? ML_COLORS.good : ML_COLORS.text });
    if (!this.converged) return;
    y = this.paragraph('It cannot name its groups. Here is what each holds, by the labels it never saw:',
      x, y + 2, w, { size: 12, color: ML_COLORS.muted });
    for (const group of this.groupContents()) {
      const contents = group.counts.map(({ kind, count }) => `${count} ${kind.label.toLowerCase()}${count === 1 ? '' : 's'}`).join(', ');
      this.dot(x + 6, y + 2, 6, group.color);
      y = this.paragraph(`${group.name}: ${contents || 'empty'}`, x + 18, y + 7, w - 18, { size: 12, weight: 700 });
    }
  }
}

export default GameLevelSupervised;
