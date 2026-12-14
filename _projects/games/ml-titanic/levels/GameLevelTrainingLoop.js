import MLCanvasLevel, { ML_COLORS } from './MLCanvasLevel.js';
import {
  gradientStep, leastSquaresLine, lineThrough, makeLineData, meanSquaredError, predictLine,
} from './MLLessonModels.js';

/**
 * The training feedback loop, one step at a time. The student drags (or taps)
 * the line's two handles to make a first guess, then steps through
 * 1. Predict → 2. Evaluate → 3. Adjust, or presses Train to repeat the loop
 * until the error is small enough. Three learning rates show steps that are
 * too small, just right and so big that the loss explodes. Shown under the
 * training flowchart in /ml/intro.
 */
export const LEARNING_RATES = [
  { id: 'tiny', label: 'Tiny steps', rate: 0.003, epochsPerFrame: 3 },
  { id: 'right', label: 'Just right', rate: 0.02, epochsPerFrame: 1 },
  { id: 'big', label: 'Too big', rate: 0.034, epochsPerFrame: 1 / 6 },
];
export const PHASES = ['predict', 'evaluate', 'adjust'];
const PHASE_LABELS = { predict: '1. Predict', evaluate: '2. Evaluate', adjust: '3. Adjust' };
const HANDLE_X = [1, 9];
/** "Small enough": within 2% of the lowest loss any line can reach. */
export const GOOD_ENOUGH = 1.02;
const EXPLODED_LOSS = 1e4;
const FIRST_GUESS = { slope: -0.4, intercept: 7.5 };

class GameLevelTrainingLoop extends MLCanvasLevel {
  static displayName = 'The training loop';

  constructor(gameEnv) {
    super(gameEnv);
    this.points = makeLineData({ seed: 11, slope: 0.55, intercept: 2.4, noise: 0.8 });
    this.lsrl = leastSquaresLine(this.points);
    this.bestLoss = meanSquaredError(this.points, this.lsrl);
    this.learningRate = LEARNING_RATES[1];
    this.reset();
  }

  /** Back to the first guess. */
  reset() {
    this.setLine(FIRST_GUESS);
  }

  /** A new starting line (a reset or the student's own guess) clears training. */
  setLine(line) {
    this.line = line;
    this.phase = 'predict';
    this.shown = new Set();
    this.losses = [this.loss];
    this.autoTraining = false;
    this.progress = 0;
  }

  get loss() { return meanSquaredError(this.points, this.line); }

  get epoch() { return this.losses.length - 1; }

  get status() {
    if (!Number.isFinite(this.loss) || this.loss > EXPLODED_LOSS) return 'exploded';
    if (this.loss <= this.bestLoss * GOOD_ENOUGH) return 'trained';
    return 'training';
  }

  chooseRate(rate) {
    this.learningRate = rate;
    if (this.status === 'exploded') this.reset();
  }

  /** Run the next phase of the loop: predict and evaluate reveal, adjust moves the line. */
  stepPhase() {
    if (this.status !== 'training') return;
    if (this.phase === 'adjust') {
      this.adjust();
      this.phase = 'predict';
      this.shown = new Set();
      return;
    }
    this.shown.add(this.phase);
    this.phase = PHASES[PHASES.indexOf(this.phase) + 1];
  }

  /** One gradient step: the "tune the model to shrink the error" box. */
  adjust() {
    this.line = gradientStep(this.points, this.line, this.learningRate.rate);
    this.losses.push(this.loss);
  }

  toggleTraining() {
    if (this.status !== 'training') this.reset();
    this.autoTraining = !this.autoTraining;
    this.shown = new Set(['predict', 'evaluate']);
    this.phase = 'adjust';
  }

  step() {
    if (!this.autoTraining) return;
    if (this.status !== 'training') {
      this.autoTraining = false;
      return;
    }
    this.progress += this.learningRate.epochsPerFrame;
    while (this.progress >= 1 && this.status === 'training') {
      this.progress -= 1;
      this.adjust();
    }
  }

  // ---- dragging the handles ----------------------------------------------------

  /** A press in the plot moves the nearer handle there, so a tap works as well as a drag. */
  onPress(point) {
    if (!this.dataPlot || !this.dataPlot.contains(point)) return false;
    const x = this.dataPlot.fromX(point.x);
    this.dragging = Math.abs(x - HANDLE_X[0]) < Math.abs(x - HANDLE_X[1]) ? 0 : 1;
    this.onDrag(point);
    return true;
  }

  onDrag(point) {
    const y = Math.min(11, Math.max(-1, this.dataPlot.fromY(point.y)));
    const handles = HANDLE_X.map((x) => ({ x, y: predictLine(this.line, x) }));
    handles[this.dragging] = { x: HANDLE_X[this.dragging], y };
    this.setLine(lineThrough(handles[0], handles[1]));
  }

  idleCursor(point) {
    return this.dataPlot && this.dataPlot.contains(point) ? 'grab' : 'default';
  }

  // ---- drawing ---------------------------------------------------------------

  draw(w, h) {
    const pad = 14;
    this.heading('Be the model: drag the dots to guess a line, then run the loop', 'Be the model: drag the dots, then train', pad, 24, w - pad * 2);
    const wide = w >= 640;
    const plotLeft = 34;
    if (wide) {
      const plotW = Math.round((w - plotLeft - pad * 2) * 0.56);
      this.drawData({ x: plotLeft, y: 40, w: plotW, h: h - 40 - 30 });
      this.drawPanel({ x: plotLeft + plotW + pad * 1.5, y: 40, w: w - plotLeft - plotW - pad * 2.5, h: h - 40 - pad });
    } else {
      const plotH = Math.round((h - 40) * 0.42);
      this.drawData({ x: plotLeft, y: 40, w: w - plotLeft - pad, h: plotH });
      this.drawPanel({ x: pad, y: 40 + plotH + 26, w: w - pad * 2, h: h - plotH - 66 - pad });
    }
  }

  drawData(rect) {
    const plot = this.plot(rect, [0, 10], [0, 10], { xLabel: 'x', yLabel: 'y' });
    this.dataPlot = plot;
    const { ctx } = this;
    const predicted = this.shown.has('predict');
    const evaluated = this.shown.has('evaluate');
    this.clipped(rect, () => {
      if (evaluated) {
        ctx.strokeStyle = ML_COLORS.bad;
        ctx.lineWidth = 2;
        for (const p of this.points) this.segment(plot.toX(p.x), plot.toY(p.y), plot.toX(p.x), plot.toY(predictLine(this.line, p.x)));
      }
      ctx.strokeStyle = ML_COLORS.line;
      ctx.lineWidth = 3;
      this.segment(plot.toX(-1), plot.toY(predictLine(this.line, -1)), plot.toX(11), plot.toY(predictLine(this.line, 11)));
      if (predicted) for (const p of this.points) this.dot(plot.toX(p.x), plot.toY(predictLine(this.line, p.x)), 4, ML_COLORS.line, { hollow: true });
      for (const x of HANDLE_X) {
        this.dot(plot.toX(x), plot.toY(predictLine(this.line, x)), 9, ML_COLORS.accent);
        this.dot(plot.toX(x), plot.toY(predictLine(this.line, x)), 4, ML_COLORS.background);
      }
    });
    for (const p of this.points) this.dot(plot.toX(p.x), plot.toY(p.y), 4.5, ML_COLORS.point);
    if (predicted) this.text('○ predictions', rect.x + 8, rect.y + 18, { size: 11, weight: 700, color: ML_COLORS.line });
    if (evaluated) this.text('| errors', rect.x + 100, rect.y + 18, { size: 11, weight: 700, color: ML_COLORS.bad });
  }

  /** Loop steps, controls, loss and a mini loss chart. */
  drawPanel(rect) {
    const { x, w } = rect;
    let y = rect.y + 4;
    const manual = !this.autoTraining && this.status === 'training';
    // Only the next step in the loop runs; the others are shown so the cycle is visible.
    const loop = PHASES.map((phase) => ({
      label: PHASE_LABELS[phase],
      onClick: () => { if (manual && phase === this.phase) this.stepPhase(); },
      active: manual && phase === this.phase,
      textColor: ML_COLORS.muted,
    }));
    this.text('Step through the loop (the highlighted step runs next):', x, y + 8, { size: 11, color: ML_COLORS.muted });
    y = this.buttonRow(loop, x, y + 16, w) + 12;

    this.text('Learning rate (how big each adjustment is):', x, y + 8, { size: 11, color: ML_COLORS.muted });
    const rates = LEARNING_RATES.map((rate) => ({ label: rate.label, onClick: () => this.chooseRate(rate), active: rate === this.learningRate }));
    y = this.buttonRow(rates, x, y + 16, w) + 12;

    const trainLabel = this.autoTraining ? 'Pause ❚❚' : 'Train ▶';
    y = this.buttonRow([
      { label: trainLabel, onClick: () => this.toggleTraining(), fill: ML_COLORS.good, textColor: ML_COLORS.background },
      { label: 'Reset ↺', onClick: () => this.reset() },
    ], x, y, w, { height: 32 }) + 22;

    const exploded = this.status === 'exploded';
    const lossText = `Loss (MSE) ${exploded ? 'too big to show' : this.loss.toFixed(2)}`;
    const bestText = `lowest possible ${this.bestLoss.toFixed(2)}`;
    this.text(`Epoch ${this.epoch}`, x, y, { size: 12, weight: 700 });
    this.text(lossText, x + 80, y, { size: 12, weight: 700, color: ML_COLORS.bad });
    // The lowest loss goes on its own line when it would run into the current loss.
    const roomy = 80 + this.textWidth(lossText, 12, 700) + 16 + this.textWidth(bestText, 11) <= w;
    if (!roomy) y += 16;
    this.text(bestText, roomy ? x + w : x, y, { size: 11, color: ML_COLORS.accent, align: roomy ? 'right' : 'left' });
    y = this.paragraph(this.statusMessage(), x, y + 20, w, { size: 12, color: exploded ? ML_COLORS.bad : ML_COLORS.text });

    const chartH = rect.y + rect.h - y - 4;
    if (chartH > 40) this.drawLossChart({ x: x + 22, y: y + 2, w: w - 22, h: chartH - 16 });
  }

  statusMessage() {
    if (this.status === 'exploded') return 'The loss exploded! Each step jumps past the best line and lands even farther away. Pick a smaller learning rate.';
    if (this.status === 'trained') {
      return this.epoch === 0
        ? 'Your guess is already within 2% of the best line. Nice eye!'
        : `✓ Error small enough after ${this.epoch} epochs: a trained model, ready for testing.`;
    }
    if (this.autoTraining) return 'Training: predict, evaluate, adjust, again and again…';
    if (this.phase === 'predict') return 'Next: predict a y for every x using the current line.';
    if (this.phase === 'evaluate') return 'Next: measure each error (red). Loss is the average squared error.';
    return 'Next: adjust the slope and intercept a little in the direction that lowers the loss.';
  }

  drawLossChart(rect) {
    const finite = this.losses.filter((loss) => Number.isFinite(loss) && loss <= EXPLODED_LOSS);
    const top = Math.max(...finite, this.bestLoss * 2);
    const epochs = Math.max(20, this.epoch);
    const plot = this.plot(rect, [0, epochs], [0, top * 1.05], { yLabel: 'loss', gridLines: 4 });
    const { ctx } = this;
    ctx.strokeStyle = ML_COLORS.accent;
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    this.segment(rect.x, plot.toY(this.bestLoss), rect.x + rect.w, plot.toY(this.bestLoss));
    ctx.setLineDash([]);
    this.clipped(rect, () => {
      ctx.strokeStyle = ML_COLORS.bad;
      ctx.lineWidth = 2;
      this.polyline(this.losses.map((loss, epoch) => ({ x: plot.toX(epoch), y: plot.toY(Math.min(loss, top * 2)) })));
    });
    this.text('loss over epochs', rect.x + rect.w, rect.y + rect.h + 13, { size: 10, color: ML_COLORS.muted, align: 'right' });
  }
}

export default GameLevelTrainingLoop;
