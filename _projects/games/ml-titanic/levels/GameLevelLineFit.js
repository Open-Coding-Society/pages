import MLCanvasLevel, { ML_COLORS } from './MLCanvasLevel.js';
import { centeredGradientStep, leastSquaresLine, makeLineData, meanSquaredError, predictLine } from './MLLessonModels.js';

/**
 * Watch a model train: a line starts flat and gradient descent nudges it
 * towards the least-squares regression line (LSRL), while the loss (MSE)
 * curve beside it falls over the epochs. Plays on a loop; the Replay button
 * starts over. Shown under the "How does a model learn?" table in /ml/intro.
 */
export const LEARNING_RATE = 0.04;
export const EPOCHS = 60;
const HOLD_FRAMES = 200;
/** About five seconds of training at 60 frames per second. */
const EPOCHS_PER_FRAME = 1 / 5;

class GameLevelLineFit extends MLCanvasLevel {
  static displayName = 'Training a best-fit line';

  constructor(gameEnv) {
    super(gameEnv);
    this.points = makeLineData();
    this.lsrl = leastSquaresLine(this.points);
    this.bestLoss = meanSquaredError(this.points, this.lsrl);
    this.restart();
  }

  restart() {
    this.line = { slope: 0, intercept: 0 };
    this.losses = [meanSquaredError(this.points, this.line)];
    this.progress = 0;
    this.heldFrames = 0;
  }

  get epoch() { return this.losses.length - 1; }

  get trained() { return this.epoch >= EPOCHS; }

  /**
   * Train one epoch: one gradient step, then record the new loss. The step uses
   * a centered intercept so the loss curve falls smoothly (see MLLessonModels.js).
   */
  trainEpoch() {
    this.line = centeredGradientStep(this.points, this.line, LEARNING_RATE);
    this.losses.push(meanSquaredError(this.points, this.line));
  }

  step() {
    if (this.trained) {
      this.heldFrames++;
      if (this.heldFrames > HOLD_FRAMES) this.restart();
      return;
    }
    this.progress += EPOCHS_PER_FRAME;
    while (this.progress >= 1 && !this.trained) {
      this.progress -= 1;
      this.trainEpoch();
    }
  }

  draw(w, h) {
    const pad = 14;
    const wide = w >= 560;
    const top = 40;
    this.heading('Training a model to fit a line', 'Training a line', pad, 24, w - pad * 2 - 96);
    this.button({ x: w - pad - 84, y: 8, w: 84, h: 24 }, 'Replay ↺', () => this.restart(), { size: 12 });

    const left = 34;
    const bottom = 30;
    if (wide) {
      const plotW = (w - left * 2 - pad * 2) / 2;
      this.drawData({ x: left, y: top, w: plotW, h: h - top - bottom });
      this.drawLoss({ x: left * 2 + plotW + pad, y: top, w: plotW, h: h - top - bottom });
    } else {
      const plotH = (h - top - bottom * 2 - 6) / 2;
      this.drawData({ x: left, y: top, w: w - left - pad, h: plotH });
      this.drawLoss({ x: left, y: top + plotH + bottom + 6, w: w - left - pad, h: plotH });
    }
  }

  /** Scatter plot with the current line, its errors (residuals) and, once trained, the LSRL. */
  drawData(rect) {
    const plot = this.plot(rect, [0, 10], [0, 10], { xLabel: 'x', yLabel: 'y' });
    const { ctx } = this;
    this.clipped(rect, () => {
      ctx.strokeStyle = ML_COLORS.bad;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.5;
      for (const p of this.points) this.segment(plot.toX(p.x), plot.toY(p.y), plot.toX(p.x), plot.toY(predictLine(this.line, p.x)));
      ctx.globalAlpha = 1;
      if (this.trained) {
        ctx.strokeStyle = ML_COLORS.accent;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        this.segment(plot.toX(0), plot.toY(predictLine(this.lsrl, 0)), plot.toX(10), plot.toY(predictLine(this.lsrl, 10)));
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = ML_COLORS.line;
      ctx.lineWidth = 3;
      this.segment(plot.toX(0), plot.toY(predictLine(this.line, 0)), plot.toX(10), plot.toY(predictLine(this.line, 10)));
    });
    for (const p of this.points) this.dot(plot.toX(p.x), plot.toY(p.y), 4, ML_COLORS.point);

    const equation = `y = ${this.line.slope.toFixed(2)}x + ${this.line.intercept.toFixed(2)}`;
    this.text(this.trained ? `${equation}  ✓ best possible line` : equation, rect.x + 8, rect.y + 18,
      { size: 12, weight: 700, color: this.trained ? ML_COLORS.accent : ML_COLORS.line });
  }

  /** Loss (MSE) after each epoch so far. */
  drawLoss(rect) {
    const maxLoss = this.losses[0];
    const plot = this.plot(rect, [0, EPOCHS], [0, maxLoss * 1.05], { xLabel: 'epoch (training round)', yLabel: 'loss' });
    const { ctx } = this;
    ctx.strokeStyle = ML_COLORS.accent;
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    this.segment(rect.x, plot.toY(this.bestLoss), rect.x + rect.w, plot.toY(this.bestLoss));
    ctx.setLineDash([]);
    ctx.strokeStyle = ML_COLORS.bad;
    ctx.lineWidth = 2.5;
    this.polyline(this.losses.map((loss, epoch) => ({ x: plot.toX(epoch), y: plot.toY(loss) })));
    const last = this.losses[this.epoch];
    this.dot(plot.toX(this.epoch), plot.toY(last), 4, ML_COLORS.bad);

    const align = 'right';
    const x = rect.x + rect.w - 8;
    this.text(`Epoch ${this.epoch}`, x, rect.y + 18, { size: 12, weight: 700, align });
    this.text(`Loss ${last.toFixed(2)}`, x, rect.y + 34, { size: 12, weight: 700, color: ML_COLORS.bad, align });
    this.text(`lowest possible ${this.bestLoss.toFixed(2)}`, x, rect.y + 50, { size: 11, color: ML_COLORS.accent, align });
  }
}

export default GameLevelLineFit;
