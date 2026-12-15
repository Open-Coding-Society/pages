import MLCanvasLevel, { ML_COLORS } from './MLCanvasLevel.js';
import { curveError, fitPolynomial, makeCurveData, truePattern } from './MLLessonModels.js';

/**
 * Learning vs. memorizing, and why data leakage hides the difference. A
 * polynomial curve is fitted to training points; more complexity (a higher
 * degree) lets it bend through every point. The test set is the fair check,
 * unless it leaks into training: then the test error looks perfect, and only
 * brand-new "museum night" data shows what the model really learned. Shown
 * under the data leakage paragraphs in /ml/intro.
 */
export const FIRST_DEGREE = 3;
/** Average miss (root mean squared error) at which a bar fills its track. */
const BAR_MAX = 0.3;
const COLORS = { train: '#5ec8ff', test: '#ff9f43', museum: '#b48cff' };

const rootMeanSquared = (points, curve) => Math.sqrt(curveError(points, curve));

class GameLevelDataLeakage extends MLCanvasLevel {
  static displayName = 'Learning vs. memorizing';

  constructor(gameEnv) {
    super(gameEnv);
    this.data = makeCurveData();
    this.degree = FIRST_DEGREE;
    this.leak = false;
    this.museumShown = false;
    this.refit();
  }

  /** The points the model trains on: the test set too, when it leaks. */
  get trainingPoints() {
    return this.leak ? [...this.data.train, ...this.data.test] : this.data.train;
  }

  /** A degree one below the number of points lets the curve pass through all of them. */
  get maxDegree() { return this.trainingPoints.length - 1; }

  refit() {
    this.degree = Math.min(Math.max(1, this.degree), this.maxDegree);
    this.curve = fitPolynomial(this.trainingPoints, this.degree);
    this.errors = {
      train: rootMeanSquared(this.trainingPoints, this.curve),
      test: rootMeanSquared(this.data.test, this.curve),
      museum: rootMeanSquared(this.data.museum, this.curve),
    };
  }

  setDegree(degree) {
    this.degree = degree;
    this.refit();
  }

  toggleLeak() {
    this.leak = !this.leak;
    this.refit();
  }

  toggleMuseum() {
    this.museumShown = !this.museumShown;
  }

  /** What the current settings show, in one or two sentences. */
  message() {
    const { train, test, museum } = this.errors;
    const fair = !this.leak;
    if (!fair && this.museumShown && museum > test * 2) {
      return `Leaked! The test error (${test.toFixed(2)}) looked great because the model had already seen those answers. On museum night, brand-new data shows its real error: ${museum.toFixed(2)}.`;
    }
    if (!fair) return 'The test points are now in the training data, so a low test error proves nothing. Try the most complexity, then open museum night.';
    if (this.degree === this.maxDegree) {
      return `Memorized: the curve passes through all ${this.trainingPoints.length} training points (training error ≈ 0), but the honest test set catches it.`;
    }
    if (test > train * 2 && this.degree >= 5) return 'Training error keeps falling, but test error is rising: the curve is starting to memorize noise.';
    if (this.degree <= 2) return 'Too simple: this curve cannot bend enough to follow the pattern, so every error is high.';
    return 'Learned: training and test errors are both low and close together, so the curve follows the real pattern.';
  }

  // ---- drawing ---------------------------------------------------------------

  draw(w, h) {
    const pad = 14;
    this.heading('Learning vs. memorizing: fit a curve, then check it fairly', 'Learning vs. memorizing', pad, 24, w - pad * 2);
    const plotLeft = 34;
    const wide = w >= 640;
    if (wide) {
      const plotW = Math.round((w - plotLeft - pad * 2) * 0.55);
      this.drawData({ x: plotLeft, y: 40, w: plotW, h: h - 40 - 30 });
      this.drawPanel({ x: plotLeft + plotW + pad * 1.5, y: 40, w: w - plotLeft - plotW - pad * 2.5 });
    } else {
      const plotH = Math.round((h - 40) * 0.36);
      this.drawData({ x: plotLeft, y: 40, w: w - plotLeft - pad, h: plotH });
      this.drawPanel({ x: pad, y: 40 + plotH + 26, w: w - pad * 2 });
    }
  }

  drawData(rect) {
    const plot = this.plot(rect, [0, 1], [-0.1, 1.2], { xLabel: 'x', yLabel: 'y' });
    const { ctx } = this;
    this.clipped(rect, () => {
      ctx.strokeStyle = ML_COLORS.grid;
      ctx.lineWidth = 6;
      this.polyline(this.sample(truePattern, plot));
      ctx.strokeStyle = ML_COLORS.accent;
      ctx.lineWidth = 2.5;
      this.polyline(this.sample(this.curve, plot));
    });
    if (this.museumShown) for (const p of this.data.museum) this.dot(plot.toX(p.x), plot.toY(p.y), 3, COLORS.museum);
    for (const p of this.data.train) this.dot(plot.toX(p.x), plot.toY(p.y), 5, COLORS.train);
    for (const p of this.data.test) {
      if (this.leak) this.dot(plot.toX(p.x), plot.toY(p.y), 5, COLORS.train);
      this.dot(plot.toX(p.x), plot.toY(p.y), 6, COLORS.test, { hollow: true });
    }
    let x = rect.x + 8;
    const legend = [['● training', COLORS.train], ['○ test', COLORS.test]];
    if (this.museumShown) legend.push(['● museum night', COLORS.museum]);
    for (const [label, color] of legend) {
      this.text(label, x, rect.y + 16, { size: 11, weight: 700, color });
      x += this.textWidth(label, 11, 700) + 12;
    }
  }

  /** Canvas points along a curve, one every few pixels. */
  sample(curve, plot) {
    const steps = Math.max(60, Math.round(plot.rect.w / 3));
    return Array.from({ length: steps + 1 }, (_, i) => {
      const x = i / steps;
      return { x: plot.toX(x), y: plot.toY(Math.max(-5, Math.min(5, curve(x)))) };
    });
  }

  drawPanel({ x, y, w }) {
    this.text('Complexity (polynomial degree):', x, y + 8, { size: 11, color: ML_COLORS.muted });
    const memorizes = this.degree === this.maxDegree ? '  (can memorize)' : '';
    let rowBottom = this.buttonRow([
      { label: '−', onClick: () => this.setDegree(this.degree - 1) },
      { label: `degree ${this.degree} of ${this.maxDegree}${memorizes}`, onClick: () => {} },
      { label: '+', onClick: () => this.setDegree(this.degree + 1) },
    ], x, y + 16, w);
    rowBottom = this.buttonRow([
      { label: this.leak ? 'Test data leaked into training: ON' : 'Leak test data into training: OFF', onClick: () => this.toggleLeak(), active: this.leak },
    ], x, rowBottom + 10, w);
    rowBottom = this.buttonRow([
      { label: this.museumShown ? 'Hide museum night' : 'Night of the museum: new data ▶', onClick: () => this.toggleMuseum(),
        fill: COLORS.museum, textColor: ML_COLORS.background },
    ], x, rowBottom + 10, w);

    y = rowBottom + 26;
    this.text('Average miss (lower is better)', x, y, { size: 11, color: ML_COLORS.muted });
    y += 10;
    y = this.errorBar('Training', this.errors.train, COLORS.train, x, y, w);
    y = this.errorBar(this.leak ? 'Test (leaked!)' : 'Test', this.errors.test, COLORS.test, x, y, w);
    y = this.errorBar('Museum night', this.museumShown ? this.errors.museum : null, COLORS.museum, x, y, w);
    this.paragraph(this.message(), x, y + 14, w, { size: 12 });
  }

  /** One labelled error bar; `value` null shows a hidden result. Returns the y below it. */
  errorBar(label, value, color, x, y, w) {
    const labelW = 108;
    const valueW = 58;
    const track = { x: x + labelW, y: y + 6, w: Math.max(30, w - labelW - valueW), h: 12 };
    this.text(label, x, y + 16, { size: 12, weight: 700 });
    this.ctx.fillStyle = ML_COLORS.panel;
    this.roundRect(track.x, track.y, track.w, track.h, 6);
    this.ctx.fill();
    if (value === null) {
      this.text('?', track.x + track.w + 8, y + 16, { size: 12, weight: 700, color: ML_COLORS.muted });
      return y + 24;
    }
    this.ctx.fillStyle = color;
    this.roundRect(track.x, track.y, Math.max(4, track.w * Math.min(1, value / BAR_MAX)), track.h, 6);
    this.ctx.fill();
    this.text(value > BAR_MAX ? `${value.toFixed(2)}+` : value.toFixed(2), track.x + track.w + 8, y + 16, { size: 12, weight: 700, color });
    return y + 24;
  }
}

export default GameLevelDataLeakage;
