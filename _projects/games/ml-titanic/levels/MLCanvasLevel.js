/**
 * Base class for the canvas-drawn demos in the /ml/intro lesson
 * (GameLevelLineFit, GameLevelTrainingLoop, GameLevelSupervised and
 * GameLevelDataLeakage). Each demo draws the whole canvas from update(), so the
 * GameRunner's pause and stop controls work as for any level. This class owns
 * pointer input, buttons and drawing helpers; subclasses implement draw(w, h)
 * and may override onPress/onDrag/onRelease for dragging.
 */
export const ML_COLORS = {
  background: '#0b1326', panel: 'rgba(255, 255, 255, 0.05)', grid: 'rgba(255, 255, 255, 0.08)',
  text: '#eef4ff', muted: '#a9bdd6', accent: '#ffd166', line: '#5ec8ff', good: '#3ddbc8', bad: '#ff7a6b',
  point: '#c9d7ff', button: 'rgba(255, 255, 255, 0.1)',
};
export const ML_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export default class MLCanvasLevel {
  constructor(gameEnv) {
    this.gameEnv = gameEnv;
    this.classes = [];
    this.buttons = [];
    this.pointer = null;
    this.pressed = false;
    this.frame = 0;
  }

  initialize() {
    this.canvas = this.gameEnv.canvas;
    this.ctx = this.gameEnv.ctx;
    this.handlePointerMove = (event) => {
      this.pointer = this.toCanvasPoint(event);
      if (this.pressed) this.onDrag(this.pointer);
    };
    this.handlePointerLeave = () => { this.pointer = null; };
    this.handlePointerDown = (event) => {
      this.pointer = this.toCanvasPoint(event);
      const button = this.buttonAt(this.pointer);
      if (button) {
        button.onClick();
        return;
      }
      this.pressed = this.onPress(this.pointer) === true;
      // Keep receiving moves while dragging outside the canvas.
      if (this.pressed && this.canvas.setPointerCapture && event.pointerId !== undefined) {
        this.canvas.setPointerCapture(event.pointerId);
      }
    };
    this.handlePointerUp = () => {
      if (this.pressed) this.onRelease();
      this.pressed = false;
    };
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
  }

  destroy() {
    if (!this.canvas) return;
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.style.cursor = 'default';
  }

  /** A press that is not on a button; return true to start a drag. */
  onPress() { return false; }

  onDrag() {}

  onRelease() {}

  /** Cursor over the canvas when it is not over a button. */
  idleCursor() { return 'default'; }

  /** Subclasses advance their animation here, before drawing. */
  step() {}

  update() {
    this.syncCanvasResolution();
    this.frame++;
    this.step();
    const { innerWidth: w, innerHeight: h } = this.gameEnv;
    this.buttons = [];
    this.textBottom = 0;
    this.ctx.fillStyle = ML_COLORS.background;
    this.ctx.fillRect(0, 0, w, h);
    this.draw(w, h);
    this.canvas.style.cursor = this.buttonAt(this.pointer) ? 'pointer' : this.idleCursor(this.pointer);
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

  toCanvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = rect.width ? this.gameEnv.innerWidth / rect.width : 1;
    return { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale };
  }

  buttonAt(point) {
    if (!point) return null;
    return this.buttons.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) || null;
  }

  // ---- plots -----------------------------------------------------------------

  /**
   * A plot area: `rect` in canvas pixels showing data in xRange × yRange.
   * Returns converters both ways and draws the panel, grid and axis labels.
   */
  plot(rect, xRange, yRange, { xLabel = '', yLabel = '', gridLines = 5 } = {}) {
    const { ctx } = this;
    const toX = (x) => rect.x + ((x - xRange[0]) / (xRange[1] - xRange[0])) * rect.w;
    const toY = (y) => rect.y + rect.h - ((y - yRange[0]) / (yRange[1] - yRange[0])) * rect.h;
    const fromX = (px) => xRange[0] + ((px - rect.x) / rect.w) * (xRange[1] - xRange[0]);
    const fromY = (py) => yRange[0] + ((rect.y + rect.h - py) / rect.h) * (yRange[1] - yRange[0]);
    ctx.fillStyle = ML_COLORS.panel;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = ML_COLORS.grid;
    ctx.lineWidth = 1;
    for (let i = 1; i < gridLines; i++) {
      const gx = rect.x + (rect.w * i) / gridLines;
      const gy = rect.y + (rect.h * i) / gridLines;
      this.segment(gx, rect.y, gx, rect.y + rect.h);
      this.segment(rect.x, gy, rect.x + rect.w, gy);
    }
    if (xLabel) this.text(xLabel, rect.x + rect.w / 2, rect.y + rect.h + 15, { size: 11, color: ML_COLORS.muted, align: 'center' });
    if (yLabel) {
      ctx.save();
      ctx.translate(rect.x - 8, rect.y + rect.h / 2);
      ctx.rotate(-Math.PI / 2);
      this.text(yLabel, 0, 0, { size: 11, color: ML_COLORS.muted, align: 'center' });
      ctx.restore();
    }
    return { rect, toX, toY, fromX, fromY, contains: (p) => p && p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h };
  }

  /** Run drawing calls clipped to a rectangle, so wild curves stay inside their plot. */
  clipped(rect, drawInside) {
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(rect.x, rect.y, rect.w, rect.h);
    this.ctx.clip();
    drawInside();
    this.ctx.restore();
  }

  segment(x1, y1, x2, y2) {
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
  }

  /** Stroke a path through canvas points. */
  polyline(points) {
    if (points.length < 2) return;
    this.ctx.beginPath();
    points.forEach((p, i) => (i ? this.ctx.lineTo(p.x, p.y) : this.ctx.moveTo(p.x, p.y)));
    this.ctx.stroke();
  }

  dot(x, y, radius, color, { hollow = false } = {}) {
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (hollow) {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
    } else {
      this.ctx.fillStyle = color;
      this.ctx.fill();
    }
  }

  // ---- controls and text ------------------------------------------------------

  /** A pill button; `active` marks the selected one of a group. */
  button(rect, label, onClick, { fill = ML_COLORS.button, textColor = ML_COLORS.text, size = 13, active = false } = {}) {
    const { ctx } = this;
    const point = this.pointer;
    const hovered = point && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
    ctx.fillStyle = active ? ML_COLORS.accent : fill;
    ctx.globalAlpha = hovered ? 0.85 : 1;
    this.roundRect(rect.x, rect.y, rect.w, rect.h, rect.h / 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    const color = active ? ML_COLORS.background : textColor;
    this.text(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + size * 0.36, { size, weight: 700, align: 'center', color });
    this.buttons.push({ ...rect, label, onClick });
  }

  /**
   * Lay out buttons left to right from (x, y), wrapping inside maxWidth.
   * Each item is {label, onClick, active?, fill?, textColor?}. Returns the y below the last row.
   */
  buttonRow(items, x, y, maxWidth, { height = 28, gap = 8, size = 12 } = {}) {
    let cursorX = x;
    let rowY = y;
    for (const item of items) {
      const width = this.textWidth(item.label, size, 700) + 24;
      if (cursorX > x && cursorX + width > x + maxWidth) {
        cursorX = x;
        rowY += height + gap;
      }
      this.button({ x: cursorX, y: rowY, w: width, h: height }, item.label, item.onClick, { ...item, size });
      cursorX += width + gap;
    }
    return rowY + height;
  }

  /** Wrapped text from (x, y); returns the y just below it. */
  paragraph(value, x, y, maxWidth, { size = 13, weight = 400, color = ML_COLORS.text, align = 'left' } = {}) {
    const lineHeight = Math.round(size * 1.35);
    for (const row of this.wrap(value, maxWidth, size, weight)) {
      this.text(row, x, y, { size, weight, color, align });
      y += lineHeight;
    }
    return y;
  }

  /** A title at the top left; the short form is used when the full one is wider than maxWidth. */
  heading(full, short, x, y, maxWidth) {
    const size = 14;
    this.text(this.textWidth(full, size, 700) <= maxWidth ? full : short, x, y, { size, weight: 700 });
  }

  text(value, x, y, { size = 13, weight = 400, color = ML_COLORS.text, align = 'left' } = {}) {
    this.ctx.font = `${weight} ${size}px ${ML_FONT}`;
    this.ctx.fillStyle = color;
    this.ctx.textAlign = align;
    this.ctx.fillText(String(value), x, y);
    this.ctx.textAlign = 'left';
    // Lowest baseline drawn this frame, so tests can check that text fits the canvas.
    this.textBottom = Math.max(this.textBottom, y);
  }

  textWidth(value, size, weight = 400) {
    this.ctx.font = `${weight} ${size}px ${ML_FONT}`;
    return this.ctx.measureText(String(value)).width;
  }

  wrap(value, maxWidth, size, weight = 400) {
    const rows = [];
    let row = '';
    for (const word of String(value).split(' ')) {
      const candidate = row ? `${row} ${word}` : word;
      if (row && this.textWidth(candidate, size, weight) > maxWidth) {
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
