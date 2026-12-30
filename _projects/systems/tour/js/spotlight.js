import { TourDom } from './tour-dom.js';

/**
 * Dims the page except for one part of it, which stays usable. The dim layer has a hole cut in it, so
 * a click inside the hole reaches the page and a click anywhere else doesn't.
 */
export class Spotlight {
    static PAD = 8;
    static EDGE = 2;       // the ring stays inside the window
    static RADIUS = 10;
    static HEADER = 72;    // the site header covers this much of the top

    #layer = null;
    #target = null;
    #timer = null;
    #last = '';
    #aside = false;
    #onMove;
    #onAside;
    #follow = () => this.#place();
    #soon = () => setTimeout(this.#follow, 50);

    /**
     * @param {(hole: object|null) => void} onMove told where the lit part is whenever it moves
     * @param {(aside: boolean) => void} onAside told when a window of the page's own opens or closes
     */
    constructor(onMove = () => {}, onAside = () => {}) {
        this.#onMove = onMove;
        this.#onAside = onAside;
    }

    /** True while the page shows a window of its own, such as New chat in Messages: the dim is out of its way. */
    get aside() { return this.#aside; }

    show(target) {
        this.hide();
        this.#target = target;
        this.#layer = TourDom.make('div', { class: 'ocs__spotlight', popover: 'manual', 'aria-hidden': 'true' },
            TourDom.make('div', { class: 'ocs__spotlight-dim' }),
            target && TourDom.make('div', { class: 'ocs__spotlight-ring' }));
        TourDom.raise(this.#layer);
        this.#place();
        window.addEventListener('scroll', this.#follow, { capture: true, passive: true });
        window.addEventListener('resize', this.#follow);
        document.addEventListener('click', this.#soon, { capture: true });
        // Pages keep moving while their data loads, and nothing announces every kind of move.
        this.#timer = setInterval(this.#follow, 250);
    }

    hide() {
        clearInterval(this.#timer);
        window.removeEventListener('scroll', this.#follow, { capture: true });
        window.removeEventListener('resize', this.#follow);
        document.removeEventListener('click', this.#soon, { capture: true });
        this.#layer?.remove();
        this.#layer = null;
        this.#target = null;
        this.#aside = false;
        this.#last = '';
    }

    #place() {
        if (!this.#layer) return;
        const aside = Spotlight.#firstVisible(['[aria-modal="true"]', '.ocs__modal', 'dialog[open]']) !== null;
        if (aside !== this.#aside) {
            this.#aside = aside;
            this.#layer.toggleAttribute('data-aside', aside);
            this.#onAside(aside);
        }
        const view = Spotlight.view();
        const hole = this.#target?.isConnected ? Spotlight.hole(this.#target.getBoundingClientRect(), view, Spotlight.#ceiling(this.#target)) : null;
        const now = JSON.stringify([hole, view]);
        if (now === this.#last) return;
        this.#last = now;
        const style = this.#layer.style;
        style.setProperty('--ocs-spotlight-hole', hole ? Spotlight.cut(hole, view) : 'none');
        if (hole) for (const side of ['x', 'y', 'width', 'height']) style.setProperty(`--ocs-spotlight-${side}`, `${hole[side]}px`);
        this.#layer.toggleAttribute('data-empty', !hole);
        this.#onMove(hole);
    }

    static view() {
        const { clientWidth, clientHeight } = document.documentElement;
        return { width: clientWidth, height: Math.min(clientHeight, window.innerHeight) };
    }

    /**
     * The lit box: the target with room around it, kept inside the window and below `ceiling`, the top of the
     * panel it scrolls in. Null when it is off screen.
     */
    static hole(rect, view, ceiling = 0) {
        const left = Math.max(rect.left - Spotlight.PAD, Spotlight.EDGE);
        const top = Math.max(rect.top - Spotlight.PAD, ceiling, Spotlight.EDGE);
        const right = Math.min(rect.right + Spotlight.PAD, view.width - Spotlight.EDGE);
        const bottom = Math.min(rect.bottom + Spotlight.PAD, view.height - Spotlight.EDGE);
        if (right - left < 24 || bottom - top < 24) return null;
        return { x: Math.round(left), y: Math.round(top), width: Math.round(right - left), height: Math.round(bottom - top) };
    }

    /** The clip that keeps the whole window except the lit box, with the ring's round corners. */
    static cut({ x, y, width, height }, view) {
        const r = Math.min(Spotlight.RADIUS, width / 2, height / 2);
        const corner = (dx, dy) => `a${r} ${r} 0 0 1 ${dx * r} ${dy * r}`;
        return `path(evenodd, "M0 0H${view.width}V${view.height}H0Z M${x + r} ${y}h${width - 2 * r}${corner(1, 1)}`
            + `v${height - 2 * r}${corner(-1, 1)}h${2 * r - width}${corner(-1, -1)}v${2 * r - height}${corner(1, -1)}Z")`;
    }

    /**
     * The part to light up. A page that loads its own content gets a moment for the first choice to
     * appear; after that, the first of the rest that is there.
     */
    static async find(selectors, { patience = 2000, step = 100 } = {}) {
        for (let waited = 0; waited < patience; waited += step) {
            const found = Spotlight.#firstVisible(selectors.slice(0, 1));
            if (found) return found;
            await new Promise(resolve => setTimeout(resolve, step));
        }
        return Spotlight.#firstVisible(selectors);
    }

    static #firstVisible(selectors) {
        for (const selector of selectors) {
            for (const element of document.querySelectorAll(selector)) {
                const { width, height } = element.getBoundingClientRect();
                if (width > 0 && height > 0 && getComputedStyle(element).visibility !== 'hidden') return element;
            }
        }
        return null;
    }

    /** How far to scroll so the target sits in the free part of the window, below the header and above a docked card. */
    static scrollFor(rect, view, docked = 0, ceiling = 0) {
        const top = Math.max(Spotlight.HEADER, ceiling) + Spotlight.PAD;
        const free = view.height - docked - top - 2 * Spotlight.PAD;
        if (rect.top >= top && rect.bottom <= top + free) return 0;
        return Math.round(rect.height >= free ? rect.top - top : rect.top - top - (free - rect.height) / 2);
    }

    /**
     * Scrolls the lit part into the free part of the window, and again while the page is still moving
     * things around as it loads, until the visitor scrolls, types or clicks for themselves.
     */
    async keepInView(docked = 0, { seconds = 4 } = {}) {
        const target = this.#target;
        if (!target) return;
        const taken = new AbortController();
        for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
            window.addEventListener(event, () => taken.abort(), { once: true, passive: true, capture: true, signal: taken.signal });
        }
        for (let left = seconds * 2; left > 0 && !taken.signal.aborted && this.#target === target; left -= 1) {
            Spotlight.#scrollTo(target, docked);
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        taken.abort();
    }

    static #scrollTo(target, docked) {
        const view = Spotlight.view();
        const distance = Spotlight.scrollFor(target.getBoundingClientRect(), view, docked, Spotlight.#ceiling(target));
        if (!distance) return;
        // A long way down a lesson is a jump: gliding past all of it takes longer than reading the card.
        const glide = Math.abs(distance) < 1.5 * view.height && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        Spotlight.#scrollerOf(target).scrollBy({ top: distance, behavior: glide ? 'smooth' : 'instant' });
    }

    /** Where the target can start to show: the top of the panel it scrolls in, such as a lesson under the reader's toolbar. */
    static #ceiling(target) {
        const scroller = Spotlight.#scrollerOf(target);
        return scroller === window ? 0 : Math.round(scroller.getBoundingClientRect().top);
    }

    /** What scrolls the target: a panel of the page's own, or the page. */
    static #scrollerOf(target) {
        for (let parent = target.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
            if (parent.scrollHeight > parent.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
        }
        return window;
    }
}
