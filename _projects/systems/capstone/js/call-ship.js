import { ShipModel } from './ship-model.js';

// A ship moment in a team's call (data/call_panels/ship.yml; docs/github-showcase.md, MOTION-DIRECTION
// 5.10). Spring's GitHubShipWatcher puts what shipped into the room state's "ship" section, which Galène
// and the mesh both deliver, and every laptop in the call shows each new seq once: an ocs__banner rises at
// the top of the stage with the moment's words, its accent edge grows (the grammar's ocs__banner--edge),
// the pull request's number flaps once 120ms in, and after holdSeconds it leaves through the kit. A pointer
// or the keyboard on it keeps it until they move on. A newer moment replaces the one showing at once. A
// title is only ever text, a link only ever github.com, and the sound only plays where someone turned
// sounds on. ShipBanner draws the same banner at room scale on the team's TV (display-ship.js).

const FLAP_DELAY = `${ShipModel.BEATS.flap[0]}ms`;
const GRACE_MS = 2000; // after a pointer or focus leaves a held banner
const CUE = 'ship';

/** One ship banner at a time in a host element: show(event, holdMs), clear(), destroy(). */
export class ShipBanner {
  #host;
  #words;
  #motion;
  #timers;
  #hook;
  #link;
  #sound;
  #first;
  #warn;
  #onGone;
  #banner = null;
  #timer = null;
  #held = false;
  #warnedCue = false;

  /**
   * @param {object} options host (the element the banner goes in), words (the registry file's text),
   *   motion (the kit), timers (setTimeout and clearTimeout), hook ([attribute, value] that marks the
   *   banner), link (whether it offers Open on GitHub), sound (whether it may play the opt-in cue),
   *   first (put it before the host's other children), onGone (called once a banner has left and no
   *   other took its place).
   */
  constructor({ host, words = {}, motion = null, timers = globalThis, hook = ['data-ship', ''], link = true, sound = true, first = false, onGone = null, warn = (message, error) => console.warn(message, error) }) {
    this.#host = host;
    this.#words = words;
    this.#motion = motion;
    this.#timers = timers;
    this.#hook = hook;
    this.#link = link;
    this.#sound = sound;
    this.#first = first;
    this.#onGone = onGone;
    this.#warn = warn;
  }

  get showing() {
    return this.#banner !== null;
  }

  /** Shows a moment for holdMs, replacing any banner showing now. */
  show(event, holdMs) {
    this.clear({ instant: true });
    const banner = this.#build(event);
    this.#banner = banner;
    this.#host.insertBefore(banner, this.#first ? this.#host.firstChild : null);
    this.#hold(holdMs);
    this.#chime();
  }

  /** The banner showing leaves (at once with instant); nothing showing is nothing to do. */
  clear({ instant = false } = {}) {
    this.#stopTimer();
    const banner = this.#banner;
    this.#banner = null;
    this.#held = false;
    if (!banner) return;
    const left = this.#motion?.Motion?.leave ? this.#motion.Motion.leave(banner, { instant }) : banner.remove();
    Promise.resolve(left).then(() => {
      if (!this.#banner) this.#onGone?.();
    });
  }

  destroy() {
    this.clear({ instant: true });
  }

  #build(event) {
    const document = this.#host.ownerDocument;
    const make = (tag, className = '', text = null) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== null) element.textContent = text;
      return element;
    };
    const words = this.#words;
    const line = ShipModel.line(event, words);
    // Something shipped is the accent's news, with the growing edge; checks that went red are a warning.
    const failing = event.kind === 'checks' && event.state === 'failing';
    const banner = make('div', failing ? 'ocs__banner ocs__banner--warn' : 'ocs__banner ocs__banner--live ocs__banner--edge');
    banner.setAttribute(this.#hook[0], this.#hook[1]);
    banner.setAttribute('role', 'status'); // said once, politely, as it arrives
    const text = make('p', 'ocs__banner-text');
    text.appendChild(make('strong', '', line.lead));
    const separator = ` ${words.separator ?? '·'} `;
    if (line.number) text.append(separator, this.#number(make('b'), line.number));
    if (line.title) text.append(separator, line.title);
    banner.appendChild(text);
    const url = this.#link ? ShipModel.safeUrl(event.url) : null;
    if (url && event.kind === 'merge' && event.count === 1) {
      const open = make('a', 'ocs__btn small ocs__btn--press ocs__banner-action', words.open ?? '');
      open.setAttribute('href', url);
      open.setAttribute('target', '_blank');
      open.setAttribute('rel', 'noopener noreferrer');
      banner.appendChild(open);
    }
    banner.addEventListener('pointerenter', () => this.#pause());
    banner.addEventListener('focusin', () => this.#pause());
    banner.addEventListener('pointerleave', () => this.#resume());
    banner.addEventListener('focusout', () => this.#resume());
    return banner;
  }

  // The number turns over once as a whole word, 120ms in; under reduced motion it is just there. Its
  // cell stays readable, so a screen reader hears the number with the rest of the line.
  #number(element, number) {
    const { Flap, Motion } = this.#motion ?? {};
    if (!Flap || Motion?.reduced) {
      element.textContent = number;
      return element;
    }
    element.style.setProperty('--ocs-delay', FLAP_DELAY);
    Flap.set(element, number, { unit: 'word', label: number });
    element.querySelectorAll('[aria-hidden]').forEach(cell => cell.removeAttribute('aria-hidden'));
    return element;
  }

  #hold(ms) {
    this.#stopTimer();
    this.#timer = this.#timers.setTimeout(() => {
      this.#timer = null;
      this.clear();
    }, ms);
  }

  #pause() {
    this.#held = true;
    this.#stopTimer();
  }

  #resume() {
    if (!this.#held || !this.#banner) return;
    this.#held = false;
    this.#hold(GRACE_MS);
  }

  #stopTimer() {
    if (this.#timer === null) return;
    this.#timers.clearTimeout(this.#timer);
    this.#timer = null;
  }

  // The opt-in cue: only where this device turned sounds on, and a kit without it still shows the banner.
  #chime() {
    const sounds = this.#motion?.SoundCues;
    if (!this.#sound || !sounds?.enabled) return;
    try {
      sounds.play(CUE);
    } catch (error) {
      if (!this.#warnedCue) this.#warn('Capstone: the motion kit has no ship sound cue yet', error);
      this.#warnedCue = true;
    }
  }
}

/** The call panel: CallShip.mount(slot, context) gives { update(state), destroy() }. */
export class CallShip {
  #slot;
  #context;
  #banner;
  #lastSeq = null;
  #unsubscribe = null;
  #destroyed = false;

  constructor(slot, context) {
    this.#slot = slot;
    this.#context = context;
    this.#banner = new ShipBanner({
      host: slot,
      words: context.text ?? {},
      motion: context.motion ?? null,
      timers: context.timers ?? globalThis,
      hook: ['data-call', 'ship'],
      onGone: () => { this.#slot.hidden = this.#slot.children.length === 0; },
      ...(typeof context.warn === 'function' ? { warn: context.warn } : {}),
    });
  }

  static mount(slot, context) {
    const panel = new CallShip(slot, context);
    panel.#start();
    return { update: envelope => panel.#take(envelope?.ship ?? null), destroy: () => panel.#destroy() };
  }

  #start() {
    // A plain wrapper, so `hidden` holds (the grammar's stack sets display): an idle panel takes no room
    // on the stage, and it shows only while a banner is in it.
    this.#slot.className = '';
    this.#slot.hidden = true;
    const state = this.#context.state;
    this.#lastSeq = ShipModel.read(state?.section('ship') ?? null)?.seq ?? null;
    this.#unsubscribe = state?.subscribe('ship', section => this.#take(section)) ?? null;
  }

  #take(raw) {
    if (this.#destroyed) return;
    const section = ShipModel.read(raw);
    if (!section) return;
    const banner = this.#lastSeq === null ? null : ShipModel.fresh(this.#lastSeq, section);
    this.#lastSeq = section.seq;
    if (!banner) return;
    this.#slot.hidden = false;
    this.#banner.show(banner, ShipModel.holdMs(section));
  }

  #destroy() {
    this.#destroyed = true;
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.#banner.destroy();
  }
}
