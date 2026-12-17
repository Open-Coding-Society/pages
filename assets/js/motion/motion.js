// The motion kit's core: what this device allows, the grammar's curves, and the four helpers every
// page's motion goes through (view transitions, FLIP, exits and a video's first frame), plus the
// TV's lite probe. The grammar (_sass/open-coding/elements/motion/) styles the hooks these set; this
// file only decides when to set them. No visible words live here.

// The curves in _sass/open-coding/mixins/_variables.scss, as strings Web Animations accepts.
// tests/ocs_motion_kit.test.mjs checks they still match the Sass.
const CURVES = Object.freeze({
  out: 'cubic-bezier(0.23, 1, 0.32, 1)',
  'in-out': 'cubic-bezier(0.77, 0, 0.175, 1)',
  drawer: 'cubic-bezier(0.32, 0.72, 0, 1)',
  settle: 'linear(0, 0.0046 1.2%, 0.0195 2.5%, 0.0459 4%, 0.0841 5.7%, 0.1627 8.5%, 0.3625 15%, 0.4549 18.2%, 0.5474 21.7%, 0.6283 25.2%, 0.6944 28.5%, 0.7531 32%, 0.8038 35.7%, 0.8467 39.5%, 0.8874 44.2%, 0.9197 49.2%, 0.945 54.7%, 0.9644 60.8%, 0.9876 75.5%, 1)',
  snap: 'linear(0, 0.0068 1.5%, 0.0255 3%, 0.0574 4.7%, 0.1029 6.5%, 0.1981 9.7%, 0.4277 16.5%, 0.5291 19.7%, 0.626 23%, 0.7109 26.3%, 0.7796 29.5%, 0.837 32.7%, 0.886 36%, 0.9262 39.5%, 0.9602 43.5%, 0.9844 47.7%, 1.0014 52.3%, 1.0112 57.5%, 1.0147 68.5%, 1)',
});
// The springs need linear(); a browser without it gets the cubic the Sass declares first.
const SPRINGS = new Set(['settle', 'snap']);

// An exit is a 150ms transition; this is the latest it may take before the element goes anyway.
const LEAVE_AT_MOST_MS = 350;
const FIRST_FRAME_AT_MOST_MS = 1000;

// The TV probe (MOTION-DIRECTION 9.4): 30 frames, 2 s after load, twice slow means lite.
const PROBE = Object.freeze({ frames: 30, afterLoadMs: 2000, slowMedianMs: 24, idleWaitMs: 2000 });
const CHOICE_KEY = 'ocs-motion';
const PROBE_KEY = 'ocs-motion-probe';
const TIERS = new Set(['lite', 'full']);

export class Motion {
  static #running = null;

  static get reduced() {
    return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  }

  static get tier() {
    return globalThis.document?.documentElement?.getAttribute('data-motion') === 'lite' ? 'lite' : 'full';
  }

  // A --ocs-* custom property's value: Motion.token('duration-flap') or Motion.token('--ocs-rise').
  static token(name) {
    const property = String(name).startsWith('--') ? String(name) : `--ocs-${name}`;
    const root = globalThis.document?.documentElement;
    if (!root || typeof globalThis.getComputedStyle !== 'function') return '';
    return globalThis.getComputedStyle(root).getPropertyValue(property).trim();
  }

  static easing(name) {
    const curve = CURVES[name];
    if (!curve) throw new Error(`Motion.easing: there is no easing called "${name}"`);
    return SPRINGS.has(name) && !Motion.#linearWorks() ? CURVES.out : curve;
  }

  // Runs update() as one view transition of `types`, or straight away when the browser has no
  // typed view transitions, there are no types, motion is reduced, the tier is lite or the page
  // is hidden. A newer call skips the transition still running. The promise settles when the new
  // state is in place and any transition is over; it rejects only when update() itself fails.
  static transition(update, { types = [] } = {}) {
    const document = globalThis.document;
    const direct = !types.length || typeof document?.startViewTransition !== 'function'
      || Motion.reduced || Motion.tier === 'lite' || Motion.#hidden();
    if (direct) return Motion.#runNow(update);
    Motion.#running?.skipTransition();
    let view;
    try {
      view = document.startViewTransition({ update, types: [...types] });
    } catch (error) {
      // A browser with view transitions but not types takes only a callback and throws on the
      // options object; the moment then happens without the morph.
      if (error instanceof TypeError) return Motion.#runNow(update);
      throw error;
    }
    Motion.#running = view;
    const settled = () => { if (Motion.#running === view) Motion.#running = null; };
    const finished = view.finished.then(settled, settled);
    return Promise.all([view.updateCallbackDone, finished]).then(() => undefined);
  }

  // Puts node in parent before `before` (or last). A node already on the page moves with
  // moveBefore where the browser has it, which keeps its video playing and doesn't run its
  // entrance again; a new node, or a browser without moveBefore, uses insertBefore.
  static move(parent, node, before = null) {
    if (typeof parent.moveBefore === 'function' && node.isConnected && parent.isConnected) {
      return parent.moveBefore(node, before);
    }
    return parent.insertBefore(node, before);
  }

  // FLIP: measures the children, lets mutate(move) reorder them, then slides each one that moved
  // from where it was. Translate only, never scale, so names don't squash. Nothing animates when
  // motion is reduced, on a lite TV, on a hidden page, for the focused child (keyboard users keep
  // their place) or when nothing moved. move(node, before) is Motion.move into the container.
  static flip(container, mutate, { duration = 300, easing = 'in-out', delay = 0 } = {}) {
    const children = [...container.children];
    const first = new Map(children.map((child) => [child, child.getBoundingClientRect()]));
    mutate((node, before = null) => Motion.move(container, node, before));
    if (Motion.reduced || Motion.tier === 'lite' || Motion.#hidden()) return [];
    const focused = globalThis.document?.activeElement;
    const moved = [];
    for (const child of container.children) {
      const was = first.get(child);
      if (!was || (focused && child.contains?.(focused))) continue;
      const now = child.getBoundingClientRect();
      const dx = Math.round(was.left - now.left);
      const dy = Math.round(was.top - now.top);
      if (dx || dy) moved.push([child, dx, dy]);
    }
    const curve = Motion.easing(easing);
    return moved.map(([child, dx, dy]) => child.animate(
      [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }],
      { duration, delay, easing: curve, fill: 'backwards' },
    ));
  }

  // An exit: data-leaving and inert at once (the grammar fades it and it takes no clicks), then it
  // is removed when its transition ends, or after LEAVE_AT_MOST_MS. With { instant: true } (a
  // person's picture: privacy first) or under reduced motion it is removed at once.
  static leave(element, { instant = false } = {}) {
    if (!element?.parentNode) return Promise.resolve();
    if (instant || Motion.reduced || Motion.#hidden()) {
      element.remove();
      return Promise.resolve();
    }
    element.setAttribute('data-leaving', '');
    element.inert = true;
    return new Promise((resolve) => {
      let timer = null;
      const gone = (event) => {
        if (event && event.target !== element) return;
        element.removeEventListener('transitionend', gone);
        globalThis.clearTimeout(timer);
        element.remove();
        resolve();
      };
      element.addEventListener('transitionend', gone);
      timer = globalThis.setTimeout(() => gone(), LEAVE_AT_MOST_MS);
    });
  }

  // Resolves when the video has painted its first frame, so a tile can show it without a flash
  // of black: requestVideoFrameCallback, else 'loadeddata', and never later than a second.
  static firstFrame(video) {
    return new Promise((resolve) => {
      if (!video || video.readyState >= 2) {
        resolve();
        return;
      }
      let timer = null;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        globalThis.clearTimeout(timer);
        video.removeEventListener?.('loadeddata', finish);
        resolve();
      };
      timer = globalThis.setTimeout(finish, FIRST_FRAME_AT_MOST_MS);
      if (typeof video.requestVideoFrameCallback === 'function') video.requestVideoFrameCallback(() => finish());
      else video.addEventListener('loadeddata', finish);
    });
  }

  // TV pages only. ?motion=lite|full (saved) wins, then a saved choice, then today's probe, then a
  // new probe: 30 frames 2 s after load when the page is idle; two slow probes in a row (median
  // over 24ms) make the TV lite. The probe is kept for the school day.
  static probe() {
    const root = globalThis.document?.documentElement;
    if (!root) return;
    const asked = new URLSearchParams(globalThis.location?.search || '').get('motion');
    if (TIERS.has(asked)) {
      Motion.#store(CHOICE_KEY, asked);
      root.setAttribute('data-motion', asked);
      return;
    }
    const chosen = Motion.#read(CHOICE_KEY);
    if (TIERS.has(chosen)) {
      root.setAttribute('data-motion', chosen);
      return;
    }
    const today = Motion.#today();
    const probed = Motion.#parse(Motion.#read(PROBE_KEY));
    if (probed?.date === today && TIERS.has(probed.tier)) {
      root.setAttribute('data-motion', probed.tier);
      return;
    }
    Motion.#afterLoad(() => Motion.#measure((firstSlow) => {
      if (!firstSlow) {
        Motion.#settleTier(root, 'full', today);
        return;
      }
      Motion.#whenIdle(() => Motion.#measure((secondSlow) => Motion.#settleTier(root, secondSlow ? 'lite' : 'full', today)));
    }));
  }

  static #settleTier(root, tier, date) {
    root.setAttribute('data-motion', tier);
    Motion.#store(PROBE_KEY, JSON.stringify({ date, tier }));
  }

  static #measure(done) {
    const frame = globalThis.requestAnimationFrame;
    if (typeof frame !== 'function') return;
    const stamps = [];
    const step = (time) => {
      stamps.push(time);
      if (stamps.length <= PROBE.frames) frame(step);
      else {
        const gaps = stamps.slice(1).map((time, index) => time - stamps[index]).sort((a, b) => a - b);
        done(gaps[Math.floor(gaps.length / 2)] > PROBE.slowMedianMs);
      }
    };
    frame(step);
  }

  static #afterLoad(run) {
    const later = () => globalThis.setTimeout(() => Motion.#whenIdle(run), PROBE.afterLoadMs);
    if (globalThis.document?.readyState === 'complete') later();
    else globalThis.addEventListener?.('load', later, { once: true });
  }

  static #whenIdle(run) {
    if (typeof globalThis.requestIdleCallback === 'function') globalThis.requestIdleCallback(() => run(), { timeout: PROBE.idleWaitMs });
    else globalThis.setTimeout(run, 0);
  }

  static #runNow(update) {
    try {
      return Promise.resolve(update()).then(() => undefined);
    } catch (error) {
      return Promise.reject(error);
    }
  }

  static #hidden() {
    return globalThis.document?.visibilityState === 'hidden';
  }

  static #linearWorks() {
    return Boolean(globalThis.CSS?.supports?.('transition-timing-function', 'linear(0, 1)'));
  }

  static #today() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  static #read(key) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  static #store(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Storage can be off (a locked-down kiosk); the tier still applies to this visit.
    }
  }

  static #parse(text) {
    try {
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  }
}
