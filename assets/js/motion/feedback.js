// What a control says while the server answers: pending (the label swaps, the width holds, a
// spinner shows if the wait passes 150ms), done (one flap of the new word), failed (the reason
// under the field, tied to it, focus back) and a single nudge. The grammar styles each state
// (elements/motion/hooks.scss); this sets the attributes and the words the caller passes in.
import { Motion } from './motion.js';
import { Flap } from './flap.js';

// ocs-nudge in the grammar's keyframes, for the one shake a wrong input gets.
const NUDGE = Object.freeze([
  { translate: '0px 0px', offset: 0 },
  { translate: '-0.3em 0px', offset: 0.25 },
  { translate: '0.25em 0px', offset: 0.5 },
  { translate: '-0.12em 0px', offset: 0.75 },
  { translate: '0px 0px', offset: 1 },
]);
const NUDGE_MS = 280;

export class Feedback {
  // button -> how to put it back, while it is pending or saying it's done.
  static #restores = new WeakMap();
  static #failures = 0;

  // The button waits on the server: data-state="pending", aria-busy, disabled, its width held,
  // its label swapped ("Joining…") and a spinner in place of its icon. Returns restore().
  static pending(button, label) {
    Feedback.#restores.get(button)?.();
    const width = Math.ceil(button.getBoundingClientRect().width);
    const wasDisabled = button.disabled;
    const icon = Feedback.#icon(button);
    const spinner = button.ownerDocument.createElement('i');
    spinner.className = 'ocs__spinner';
    spinner.setAttribute('aria-hidden', 'true');
    const putLabelBack = Feedback.#swapLabel(button, label);
    if (icon) {
      button.insertBefore(spinner, icon);
      icon.remove();
    } else {
      button.insertBefore(spinner, button.firstChild);
    }
    Feedback.#lockWidth(button, width);
    button.setAttribute('data-state', 'pending');
    button.setAttribute('aria-busy', 'true');
    button.disabled = true;
    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      if (Feedback.#restores.get(button) === restore) Feedback.#restores.delete(button);
      if (icon) button.insertBefore(icon, spinner);
      spinner.remove();
      putLabelBack();
      Feedback.#lockWidth(button, 0);
      button.removeAttribute('data-state');
      button.removeAttribute('aria-busy');
      button.disabled = wasDisabled;
    };
    Feedback.#restores.set(button, restore);
    return restore;
  }

  // Says what happened ("Paired", "Posted") with one flap of the word for holdMs, then goes back
  // to the button's own label. A pending state is put back first.
  static done(button, label, { holdMs = 1200 } = {}) {
    Feedback.#restores.get(button)?.();
    const words = button.ownerDocument.createElement('b');
    const hidden = [...button.childNodes].filter((node) => node.nodeType === 3 || node.nodeName === 'B' || Feedback.#isIcon(node));
    const anchor = hidden[0] ?? null;
    button.insertBefore(words, anchor);
    hidden.forEach((node) => node.remove());
    Flap.set(words, label, { unit: 'word' });
    button.setAttribute('data-state', 'done');
    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      globalThis.clearTimeout(timer);
      if (Feedback.#restores.get(button) === restore) Feedback.#restores.delete(button);
      hidden.forEach((node) => button.insertBefore(node, words));
      words.remove();
      button.removeAttribute('data-state');
    };
    const timer = globalThis.setTimeout(restore, holdMs);
    Feedback.#restores.set(button, restore);
    return restore;
  }

  // The server turned down what was typed: data-state="failed" on the ocs__field, the reason in a
  // <small> under it, tied with aria-describedby, aria-invalid on the input (the grammar shakes it
  // once) and focus back in the field. Returns clear().
  static failed(control, { message, field } = {}) {
    Feedback.#clearFailure(control, field);
    Feedback.#failures += 1;
    const reason = control.ownerDocument.createElement('small');
    reason.id = `ocs-failed-${Feedback.#failures}`;
    reason.textContent = String(message ?? '');
    control.appendChild(reason);
    control.setAttribute('data-state', 'failed');
    if (field) {
      const described = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      field.setAttribute('aria-describedby', [...described, reason.id].join(' '));
      field.setAttribute('aria-invalid', 'true');
      field.focus?.();
    }
    return () => Feedback.#clearFailure(control, field);
  }

  // One head-shake, for a wrong input only (a bad code, an empty required field). None under
  // reduced motion: the words already say what's wrong.
  static nudge(element) {
    if (Motion.reduced || typeof element?.animate !== 'function') return null;
    return element.animate(NUDGE, { duration: NUDGE_MS, easing: Motion.easing('out') });
  }

  static #clearFailure(control, field) {
    const reason = [...control.childNodes].find((node) => node.nodeName === 'SMALL' && /^ocs-failed-\d+$/.test(node.id));
    if (!reason) return;
    reason.remove();
    control.removeAttribute('data-state');
    if (!field) return;
    const described = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== reason.id);
    if (described.length) field.setAttribute('aria-describedby', described.join(' '));
    else field.removeAttribute('aria-describedby');
    field.removeAttribute('aria-invalid');
  }

  // The label is the button's own text node, or a `b` it keeps its words in; never a span (the
  // theme presets recolour spans, which would hide the words on a filled button).
  static #swapLabel(button, label) {
    const words = [...button.childNodes].find((node) => node.nodeName === 'B');
    if (words) {
      const before = words.textContent;
      words.textContent = label;
      return () => { words.textContent = before; };
    }
    const texts = [...button.childNodes].filter((node) => node.nodeType === 3 && node.textContent.trim());
    const text = texts.at(-1);
    if (text) {
      const before = text.textContent;
      text.textContent = label;
      return () => { text.textContent = before; };
    }
    const added = button.ownerDocument.createTextNode(label);
    button.appendChild(added);
    return () => added.remove();
  }

  // Holds the button at its measured width while the shorter or longer label shows, through the
  // grammar's --ocs-lock-width (0 lets it go). The Messages fake DOM has no setProperty.
  static #lockWidth(button, width) {
    const style = button.style;
    if (width > 0 && typeof style?.setProperty === 'function') style.setProperty('--ocs-lock-width', `${width}px`);
    if (!width && typeof style?.removeProperty === 'function') style.removeProperty('--ocs-lock-width');
  }

  static #icon(button) {
    return [...button.childNodes].find(Feedback.#isIcon) ?? null;
  }

  static #isIcon(node) {
    return node.nodeName === 'I' && /\bfa[srb]?\b|\bfa-/.test(node.getAttribute?.('class') || '');
  }
}
