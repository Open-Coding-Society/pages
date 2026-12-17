// Toasts: the result of an action whose control is gone or far away ("Unpaired. That screen is
// back to its code.", "Back in the call"). One region per page, a popover="manual" the grammar
// styles (elements/banners/toasts.scss): news goes in its role="status" list, errors in its
// role="alert" list. Put the region in the page's HTML so both lists exist from load and are
// announced; give it data-dismiss-label (the page's word for "Dismiss") so toasts get a close
// button. Without one the kit makes a bare region. Room screens never show toasts.
import { Motion } from './motion.js';

const AT_ONCE = 3;
const WITH_ACTION_MS = 6000;
const FLICK = 0.11; // px per ms: a flick this fast dismisses, however short (Emil's rule)
const FLICK_MIN_PX = 8;
const TONES = Object.freeze({ bad: 'ocs__banner--bad', warn: 'ocs__banner--warn', live: 'ocs__banner--live' });

// One toast's time on screen, which stops while the person reads (hover, focus, hidden tab).
class ToastClock {
  constructor(ms, done) {
    this.left = ms;
    this.done = done;
    this.timer = null;
    this.startedAt = 0;
  }

  run() {
    if (this.timer !== null || !Number.isFinite(this.left)) return;
    this.startedAt = Date.now();
    this.timer = globalThis.setTimeout(() => {
      this.timer = null;
      this.done();
    }, this.left);
  }

  pause() {
    if (this.timer === null) return;
    globalThis.clearTimeout(this.timer);
    this.timer = null;
    this.left = Math.max(0, this.left - (Date.now() - this.startedAt));
  }

  stop() {
    globalThis.clearTimeout(this.timer);
    this.timer = null;
  }
}

export class Toasts {
  static #shown = [];
  static #waiting = [];
  static #holds = new Set();
  static #wired = new WeakSet();
  static #watchedDialogs = new WeakSet();

  // tone: 'neutral' (default), 'warn', 'live' or 'bad'. An error stays until it is dismissed; any
  // other toast leaves after timeoutMs (4 s), or 6 s when it carries an action { label, run }.
  static show(text, { action = null, tone = 'neutral', timeoutMs = 4000 } = {}) {
    const document = globalThis.document;
    if (!document || document.documentElement?.hasAttribute('data-screen')) return;
    const toast = { text: String(text ?? ''), action, tone, timeoutMs };
    const dialog = Toasts.#openModal(document);
    if (dialog) {
      Toasts.#waiting.push(toast);
      Toasts.#waitFor(dialog);
      return;
    }
    Toasts.#put(document, toast);
  }

  // Takes every toast down at once, and forgets the ones waiting on a dialog.
  static clear() {
    Toasts.#waiting = [];
    const shown = Toasts.#shown;
    Toasts.#shown = [];
    shown.forEach(({ item, clock }) => {
      clock.stop();
      item.remove();
    });
    const document = globalThis.document;
    const region = document?.querySelector?.('.ocs__toasts');
    if (region) Toasts.#close(region);
  }

  static #put(document, { text, action, tone, timeoutMs }) {
    const region = Toasts.#region(document);
    const list = region.querySelector(tone === 'bad' ? '[role="alert"]' : '[role="status"]');
    const item = document.createElement('li');
    item.className = ['ocs__banner', 'ocs__banner--toast', TONES[tone]].filter(Boolean).join(' ');
    const words = document.createElement('p');
    words.className = 'ocs__banner-text';
    words.textContent = text;
    item.appendChild(words);
    const entry = { item, clock: null };
    if (action?.label) {
      const button = Toasts.#button(document, 'ocs__btn small ocs__banner-action');
      button.textContent = String(action.label);
      button.addEventListener('click', () => {
        Toasts.#dismiss(entry);
        action.run?.();
      });
      item.appendChild(button);
    }
    const dismiss = region.getAttribute('data-dismiss-label');
    if (dismiss) {
      const close = Toasts.#button(document, 'ocs__btn small ocs__banner-close');
      close.setAttribute('aria-label', dismiss);
      const icon = document.createElement('i');
      icon.className = 'fas fa-xmark';
      icon.setAttribute('aria-hidden', 'true');
      close.appendChild(icon);
      close.addEventListener('click', () => Toasts.#dismiss(entry));
      item.appendChild(close);
    }
    Toasts.#swipeAway(item, entry);
    Toasts.#open(region);
    list.appendChild(item);
    const lasts = tone === 'bad' ? Infinity : (action?.label && timeoutMs === 4000 ? WITH_ACTION_MS : timeoutMs);
    entry.clock = new ToastClock(lasts, () => Toasts.#dismiss(entry));
    Toasts.#shown.push(entry);
    if (!Toasts.#holds.size) entry.clock.run();
    while (Toasts.#shown.length > AT_ONCE) Toasts.#dismiss(Toasts.#shown[0]);
  }

  static #dismiss(entry) {
    const index = Toasts.#shown.indexOf(entry);
    if (index === -1) return;
    Toasts.#shown.splice(index, 1);
    entry.clock?.stop();
    const region = entry.item.closest?.('.ocs__toasts');
    Motion.leave(entry.item).then(() => {
      if (region && !Toasts.#shown.some(({ item }) => region.contains(item))) Toasts.#close(region);
    });
  }

  // The page's region, or a bare one the kit adds at the end of the body.
  static #region(document) {
    let region = document.querySelector('.ocs__toasts');
    if (!region) {
      region = document.createElement('section');
      region.className = 'ocs__toasts';
      region.setAttribute('popover', 'manual');
      ['status', 'alert'].forEach((role) => {
        const list = document.createElement('ol');
        list.setAttribute('role', role);
        region.appendChild(list);
      });
      document.body.appendChild(region);
    }
    if (!Toasts.#wired.has(region)) Toasts.#wire(document, region);
    return region;
  }

  // Timers stop while a pointer or focus is in the region, or the tab is hidden. Escape inside
  // the region sends the newest toast away.
  static #wire(document, region) {
    Toasts.#wired.add(region);
    const hold = (reason, on) => {
      if (on) Toasts.#holds.add(reason);
      else Toasts.#holds.delete(reason);
      Toasts.#shown.forEach(({ clock }) => (Toasts.#holds.size ? clock.pause() : clock.run()));
    };
    region.addEventListener('pointerenter', () => hold('pointer', true));
    region.addEventListener('pointerleave', () => hold('pointer', false));
    region.addEventListener('focusin', () => hold('focus', true));
    region.addEventListener('focusout', () => hold('focus', false));
    region.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !Toasts.#shown.length) return;
      event.preventDefault?.();
      Toasts.#dismiss(Toasts.#shown.at(-1));
    });
    if (!Toasts.#wired.has(document)) {
      Toasts.#wired.add(document);
      document.addEventListener('visibilitychange', () => hold('hidden', document.visibilityState === 'hidden'));
    }
  }

  // A touch flick dismisses: speed decides, not distance.
  static #swipeAway(item, entry) {
    let start = null;
    item.addEventListener('pointerdown', (event) => {
      start = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY, at: Date.now() } : null;
    });
    item.addEventListener('pointerup', (event) => {
      if (!start) return;
      const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      const speed = distance / Math.max(1, Date.now() - start.at);
      start = null;
      if (distance >= FLICK_MIN_PX && speed > FLICK) Toasts.#dismiss(entry);
    });
  }

  // A modal <dialog> makes everything outside it inert, the region too, so toasts wait for it.
  static #openModal(document) {
    const open = [...(document.querySelectorAll?.('dialog[open]') ?? [])];
    return open.find((dialog) => {
      try {
        return dialog.matches(':modal');
      } catch {
        return true;
      }
    }) ?? null;
  }

  static #waitFor(dialog) {
    if (Toasts.#watchedDialogs.has(dialog)) return;
    Toasts.#watchedDialogs.add(dialog);
    dialog.addEventListener('close', () => {
      Toasts.#watchedDialogs.delete(dialog);
      const document = globalThis.document;
      const next = Toasts.#openModal(document);
      if (next) {
        Toasts.#waitFor(next);
        return;
      }
      const waiting = Toasts.#waiting;
      Toasts.#waiting = [];
      waiting.forEach((toast) => Toasts.#put(document, toast));
    }, { once: true });
  }

  static #open(region) {
    if (typeof region.showPopover !== 'function' || Toasts.#isOpen(region)) return;
    try {
      region.showPopover();
    } catch {
      // Already open, or not in the document yet: the toast shows either way.
    }
  }

  static #close(region) {
    if (typeof region.hidePopover !== 'function' || !Toasts.#isOpen(region)) return;
    try {
      region.hidePopover();
    } catch {
      // Already closed.
    }
  }

  static #isOpen(region) {
    try {
      return region.matches(':popover-open');
    } catch {
      return false;
    }
  }

  static #button(document, className) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    return button;
  }
}
