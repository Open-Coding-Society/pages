// A page drawn small with the real renderer, for the steps of Build with AI: the person's page beside
// the questions, and the looks to pick from. Drawing it again keeps the parts that are still there, so
// a new color fades in, a new part rises in and the others glide to make room.
import { contentRenderers } from './blocks-content.js';
import { el } from './editor-fields.js';
import { updatePageSettings } from './page-model.js';
import { renderPage } from './render.js';
import { toDOM } from './vnode.js';

const PAGE_WIDTH = 960;
const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
const GLIDE_MS = 420;

export class AiPreview {
  #deps;
  #article = null;
  #watch = null;

  // renderRich, baseurl, pageOrigin: as the start screen's template cards.
  constructor({ doc, registry, renderRich, baseurl = '', pageOrigin = '', className = '' }) {
    this.#deps = { doc, registry, renderRich, baseurl, pageOrigin };
    this.sheet = el(doc, 'div', { class: 'ui-builder-ai-sheet' });
    this.element = el(doc, 'div', { class: `ui-builder-ai-page ${className}`.trim(), 'aria-hidden': 'true' }, this.sheet);
    this.element.inert = true;
    const view = doc.defaultView;
    if (view && typeof view.ResizeObserver === 'function') {
      this.#watch = new view.ResizeObserver(() => this.#fit());
      this.#watch.observe(this.element);
    }
  }

  // A preview in a step that isn't open has no width yet; it is fitted when it gets one.
  #fit() {
    if (!this.element.clientWidth) return;
    this.element.style.setProperty('--ui-ai-scale', String(this.element.clientWidth / PAGE_WIDTH));
  }

  get #moves() {
    const view = this.#deps.doc.defaultView;
    return Boolean(this.#article && view && view.matchMedia && !view.matchMedia('(prefers-reduced-motion: reduce)').matches && this.#article.animate);
  }

  // Drawn without the page's own motion: its parts wait for a scroll, and nothing scrolls in here.
  show(page) {
    const { doc, registry, renderRich, baseurl, pageOrigin } = this.#deps;
    const still = updatePageSettings(page, registry, { motion: 'still' });
    const next = toDOM(renderPage(still, { registry, mode: 'canvas', baseurl, pageOrigin, renderers: contentRenderers }), { doc, renderRich });
    if (!this.#article) {
      this.#article = next;
      this.sheet.replaceChildren(next);
      return;
    }
    this.#change(next);
  }

  // The article on screen becomes `next`, part by part.
  #change(next) {
    const article = this.#article;
    const moves = this.#moves;
    const idOf = (node) => node.getAttribute('data-ui-node');
    const here = new Map([...article.children].map((node) => [idOf(node), node]));
    const before = new Map([...here].map(([id, node]) => [id, node.offsetTop]));
    const kept = [...next.children].map((fresh) => {
      const node = here.get(idOf(fresh));
      if (!node) return fresh;
      node.className = fresh.className;
      if (node.innerHTML !== fresh.innerHTML) node.replaceChildren(...fresh.childNodes);
      return node;
    });
    article.className = next.className;
    article.replaceChildren(...kept);
    if (!moves) return;
    for (const node of kept) {
      const was = before.get(idOf(node));
      if (was === undefined) node.animate([{ opacity: 0, transform: 'translateY(48px) scale(0.97)' }, { opacity: 1, transform: 'none' }], { duration: GLIDE_MS, easing: EASE });
      else if (was !== node.offsetTop) node.animate([{ transform: `translateY(${was - node.offsetTop}px)` }, { transform: 'none' }], { duration: GLIDE_MS, easing: EASE });
    }
  }

  // Scrolls slowly through all of it, while there is nothing to pick.
  tour() {
    const scale = this.element.clientWidth / PAGE_WIDTH || 1;
    const far = Math.max(0, this.sheet.offsetHeight - this.element.clientHeight / scale);
    this.sheet.setAttribute('data-tour', '');
    this.element.style.setProperty('--ui-ai-pan', `${-Math.round(far)}px`);
  }

  // Scrolls the page so the section with this block is in view; nothing scrolls to the top.
  look(id = '') {
    this.sheet.removeAttribute('data-tour');
    const node = this.#article && id ? [...this.#article.children].find((one) => one.querySelector(`[data-ui-node="${id}"]`)) : null;
    const scale = this.element.clientWidth / PAGE_WIDTH || 1;
    const most = Math.max(0, this.sheet.offsetHeight - this.element.clientHeight / scale);
    const middle = node ? node.offsetTop - (this.element.clientHeight / scale - node.offsetHeight) / 2 : 0;
    this.element.style.setProperty('--ui-ai-pan', `${-Math.round(Math.min(most, Math.max(0, middle)))}px`);
  }

  destroy() { if (this.#watch) this.#watch.disconnect(); }
}
