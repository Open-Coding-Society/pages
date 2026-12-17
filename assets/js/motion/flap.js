// A value that turns over like a departure board's flap. Each character (or word) is an
// <i class="ocs__flap-cell"> so the grammar can flip it; a cell that changed is new and carries
// data-changed, which plays the grammar's flip once (a rise on pages, a flap on room screens, a
// fade under reduced motion). Codes and clocks can also shuffle: a cell passes a few glyphs on its
// way, flipped here with Web Animations. Cells are `i`, never span, div, p or li, because the theme
// presets recolour those with !important.
import { Motion } from './motion.js';

const NBSP = ' ';
// $motion-shuffle and $motion-flap in the grammar's tokens.
const SHUFFLE_STEP_MS = 70;
const LAND_MS = 280;
const TURN = Object.freeze([
  { opacity: 0, transform: 'perspective(12em) rotateX(-90deg)' },
  { opacity: 1, transform: 'perspective(12em) rotateX(0deg)' },
]);

export class Flap {
  // element -> the shuffle still running there: its timers, animations and each cell's last glyph.
  static #running = new WeakMap();

  static set(element, text, { label, unit = 'char', shuffle = 0, alphabet = '', stagger = 30 } = {}) {
    const value = String(text ?? '');
    // Screen readers hear the whole value once, before any cell moves.
    element.setAttribute('aria-label', label ?? value);
    Flap.#finish(element);
    element.classList.add('ocs__flap');
    const changed = Flap.#reconcile(element, Flap.#parts(value, unit));
    const shuffles = shuffle > 0 && alphabet.length > 0 && !Motion.reduced && Motion.tier !== 'lite';
    if (shuffles && changed.length) Flap.#shuffle(element, changed, { shuffle, alphabet, stagger });
  }

  // Splits the value into cells. A space becomes a no-break space so its cell keeps its width.
  static #parts(value, unit) {
    if (unit === 'word') return value.split(/(\s+)/).filter(Boolean).map((part) => (/^\s+$/.test(part) ? NBSP : part));
    return [...value].map((part) => (/\s/.test(part) ? NBSP : part));
  }

  // Keeps the cells whose text is unchanged and swaps in a new cell for each one that changed.
  // A new element starts the grammar's flip by itself, so nothing waits for a frame.
  static #reconcile(element, parts) {
    const nodes = [...element.childNodes];
    const cells = nodes.filter(Flap.#isCell);
    nodes.filter((node) => !Flap.#isCell(node)).forEach((node) => node.remove());
    const changed = [];
    parts.forEach((part, index) => {
      const old = cells[index];
      if (old && old.textContent === part) {
        old.removeAttribute('data-changed');
        return;
      }
      const cell = element.ownerDocument.createElement('i');
      cell.className = 'ocs__flap-cell';
      cell.setAttribute('aria-hidden', 'true');
      cell.setAttribute('data-changed', '');
      cell.textContent = part;
      element.insertBefore(cell, old ?? null);
      old?.remove();
      changed.push(cell);
    });
    cells.slice(parts.length).forEach((cell) => cell.remove());
    return changed;
  }

  // Each changed cell shows `shuffle` glyphs from the alphabet, then its own, one cell after
  // another. The script flips these cells itself, so they drop the grammar's data-changed flip.
  static #shuffle(element, cells, { shuffle, alphabet, stagger }) {
    const state = { timers: [], animations: [], finals: new Map() };
    Flap.#running.set(element, state);
    const step = Motion.easing('out');
    const land = Motion.easing('snap');
    let last = 0;
    cells.forEach((cell, index) => {
      const final = cell.textContent;
      state.finals.set(cell, final);
      cell.removeAttribute('data-changed');
      const glyphs = Array.from({ length: shuffle }, () => alphabet[Math.floor(Math.random() * alphabet.length)]);
      const start = index * stagger;
      cell.textContent = glyphs[0];
      state.animations.push(cell.animate(TURN, { duration: SHUFFLE_STEP_MS, delay: start, easing: step, fill: 'backwards' }));
      [...glyphs.slice(1), final].forEach((glyph, turn) => {
        const at = start + (turn + 1) * SHUFFLE_STEP_MS;
        const landing = turn === glyphs.length - 1;
        last = Math.max(last, at + (landing ? LAND_MS : SHUFFLE_STEP_MS));
        state.timers.push(globalThis.setTimeout(() => {
          cell.textContent = glyph;
          state.animations.push(cell.animate(TURN, { duration: landing ? LAND_MS : SHUFFLE_STEP_MS, easing: landing ? land : step }));
        }, at));
      });
    });
    state.timers.push(globalThis.setTimeout(() => {
      if (Flap.#running.get(element) === state) Flap.#running.delete(element);
    }, last));
  }

  // A newer value lands on top of the old one: the old shuffle stops and its cells take their
  // final glyphs, so the comparison above sees the value the screen was turning to.
  static #finish(element) {
    const state = Flap.#running.get(element);
    if (!state) return;
    Flap.#running.delete(element);
    state.timers.forEach((timer) => globalThis.clearTimeout(timer));
    state.animations.forEach((animation) => animation.cancel());
    state.finals.forEach((final, cell) => { cell.textContent = final; });
  }

  static #isCell(node) {
    return node.nodeType === 1 && node.classList.contains('ocs__flap-cell');
  }
}
