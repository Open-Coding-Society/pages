// The color that spreads over the Build with AI card from the mouse when the page's color changes: a
// layer in the new color grows as a circle over the one before it.
import { el } from './editor-fields.js';

const SPREAD_MS = 560;
const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';

export class AiWash {
  #doc;
  #root;
  #at = null; // where the mouse is on the card
  #accent = 'theme';

  // root: the card. Its first child becomes the layers' holder.
  constructor(doc, root) {
    this.#doc = doc;
    this.#root = root;
    this.element = el(doc, 'div', { class: 'ui-builder-ai-wash', 'aria-hidden': 'true' });
    root.addEventListener('pointermove', (event) => { this.#at = { x: event.clientX, y: event.clientY }; });
    this.#layer('theme');
  }

  #layer(accent) {
    const layer = el(this.#doc, 'div', { class: `ocs__accent--${accent}` });
    this.element.append(layer);
    return layer;
  }

  spread(accent) {
    if (accent === this.#accent) return;
    this.#accent = accent;
    const layer = this.#layer(accent);
    const old = [...this.element.children].filter((one) => one !== layer);
    const settle = () => old.forEach((one) => one.remove());
    const view = this.#doc.defaultView;
    if (!layer.animate || !view.matchMedia || view.matchMedia('(prefers-reduced-motion: reduce)').matches) { settle(); return; }
    const box = this.#root.getBoundingClientRect();
    const at = this.#at ? { x: this.#at.x - box.left, y: this.#at.y - box.top } : { x: box.width / 2, y: 0 };
    const reach = Math.hypot(Math.max(at.x, box.width - at.x), Math.max(at.y, box.height - at.y));
    const circle = (radius) => `circle(${Math.round(radius)}px at ${Math.round(at.x)}px ${Math.round(at.y)}px)`;
    layer.animate([{ clipPath: circle(0) }, { clipPath: circle(reach) }], { duration: SPREAD_MS, easing: EASE }).finished.then(settle, () => {});
  }
}
