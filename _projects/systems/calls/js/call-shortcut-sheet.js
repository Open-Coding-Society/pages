// The keyboard shortcut sheet: a native <dialog> on the grammar's modal card, listing M, V, H and ?.
// It opens from ? or Tools and closes with Escape or Close, giving focus back.
import { CallDom } from './call-dom.js';

const KEYS = Object.freeze([['M', 'mic'], ['V', 'camera'], ['H', 'hand'], ['?', 'help']]);

/** new CallShortcutSheet({root, strings}); open(); close(); destroy(). */
export class CallShortcutSheet {
  constructor({ root, strings }) {
    this.t = strings.text;
    // Not ocs__stack: its display would beat the browser's rule that hides a closed <dialog>.
    this.dialog = CallDom.el('dialog', 'ocs__modal-card', { attrs: { 'aria-labelledby': 'callShortcutsTitle', 'data-call': 'shortcut-sheet' } });
    const header = CallDom.el('div', 'ocs__modal-header');
    header.appendChild(CallDom.el('h3', 'ocs__modal-title', { text: this.t.shortcuts, attrs: { id: 'callShortcutsTitle' } }));
    this.closeButton = CallDom.button(this.t.close, 'ocs__btn small ocs__btn--icon', { icon: 'fa-xmark', attrs: { 'aria-label': this.t.close } });
    header.appendChild(this.closeButton);
    const list = CallDom.el('dl', 'ocs__stack');
    KEYS.forEach(([key, action]) => {
      const row = CallDom.el('div', 'ocs__links');
      const term = CallDom.el('dt');
      term.appendChild(CallDom.el('kbd', '', { text: key }));
      row.append(term, CallDom.el('dd', '', { text: this.t.shortcut_list[action] }));
      list.appendChild(row);
    });
    this.dialog.append(header, list);
    root.appendChild(this.dialog);
    this.returnTo = null;
    this.onClose = () => this.close();
    this.closeButton.addEventListener('click', this.onClose);
  }

  get isOpen() {
    return this.dialog.hasAttribute('open');
  }

  open() {
    if (this.isOpen) return;
    this.returnTo = document.activeElement;
    if (typeof this.dialog.showModal === 'function') this.dialog.showModal();
    else this.dialog.setAttribute('open', '');
    this.closeButton.focus();
  }

  close() {
    if (!this.isOpen) return;
    if (typeof this.dialog.close === 'function') this.dialog.close();
    else this.dialog.removeAttribute('open');
    this.returnTo?.focus?.();
    this.returnTo = null;
  }

  destroy() {
    this.close();
    this.closeButton.removeEventListener('click', this.onClose);
    this.dialog.remove();
  }
}
