// The grammar's tabs (ocs__tabs) for the call: the aside's Chat | People | Tools and the stage's
// Gallery | Speaker. Buttons with role="tab"; the arrow keys move between them; a tab can carry a
// count ("Chat 3"). Switching is colour only (tabs are pressed often).
import { CallDom } from './call-dom.js';

/**
 * new CallTabs({label, tabs: [{id, label, hook}], selected, onSelect, panels: true});
 * select(id); setCount(id, count, words); destroy().
 */
export class CallTabs {
  constructor({ label, tabs, selected = tabs[0]?.id, onSelect = () => {}, panels = false, hook = null }) {
    this.onSelect = onSelect;
    this.element = CallDom.el('div', 'ocs__tabs', hook ? { attrs: { 'data-call': hook } } : {});
    this.list = CallDom.el('ul', 'ocs__tabs-list', { attrs: { role: 'tablist', 'aria-label': label } });
    this.element.append(this.list);
    this.buttons = new Map();
    this.labels = new Map();
    this.panels = new Map();
    this.panelArea = panels ? CallDom.el('div', 'ocs__tabs-panels') : null;
    this.listeners = [];
    tabs.forEach((tab) => {
      const item = CallDom.el('li', '', { attrs: { role: 'presentation' } });
      const button = CallDom.el('button', 'ocs__tabs-btn', {
        text: tab.label,
        attrs: { type: 'button', role: 'tab', 'aria-selected': 'false', 'data-tab': tab.id, ...(tab.hook ? { 'data-call': tab.hook } : {}) },
      });
      const onClick = () => this.choose(tab.id);
      const onKey = (event) => this.key(event, tab.id);
      button.addEventListener('click', onClick);
      button.addEventListener('keydown', onKey);
      this.listeners.push([button, 'click', onClick], [button, 'keydown', onKey]);
      item.append(button);
      this.list.append(item);
      this.buttons.set(tab.id, button);
      this.labels.set(tab.id, tab.label);
      if (this.panelArea) {
        // No ocs__stack here: a class that sets display beats `hidden`, and each panel holds one card.
        const panel = CallDom.el('div', 'ocs__tabs-panel', { attrs: { role: 'tabpanel', 'data-panel': tab.id, hidden: '' } });
        this.panels.set(tab.id, panel);
        this.panelArea.append(panel);
      }
    });
    this.selected = null;
    this.select(selected);
  }

  /** The panel for a tab (with panels: true). */
  panel(id) {
    return this.panels.get(id) ?? null;
  }

  /** Shows a tab without telling onSelect (the page chose it). */
  select(id) {
    if (!this.buttons.has(id)) return;
    this.selected = id;
    this.buttons.forEach((button, key) => {
      const on = key === id;
      button.setAttribute('aria-selected', on ? 'true' : 'false');
      button.classList.toggle('active', on);
      button.setAttribute('tabindex', on ? '0' : '-1');
    });
    this.panels.forEach((panel, key) => { panel.hidden = key !== id; });
  }

  choose(id) {
    const changed = id !== this.selected;
    this.select(id);
    if (changed) this.onSelect(id);
  }

  // Left and Right move along the tabs, as a tab list does.
  key(event, id) {
    const ids = [...this.buttons.keys()];
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = ids[(ids.indexOf(id) + step + ids.length) % ids.length];
    this.choose(next);
    this.buttons.get(next).focus();
  }

  /** A count after a tab's name ("Chat 3"), in a <b>; words is its accessible name. */
  setCount(id, count, words = '') {
    const button = this.buttons.get(id);
    if (!button) return;
    const label = this.labels.get(id);
    if (!count) {
      button.replaceChildren(document.createTextNode(label));
      button.removeAttribute('aria-label');
      return;
    }
    button.replaceChildren(document.createTextNode(`${label} `), CallDom.el('b', '', { text: String(count) }));
    button.setAttribute('aria-label', `${label}, ${words}`);
  }

  destroy() {
    this.listeners.forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.listeners = [];
    this.element.remove();
    this.panelArea?.remove();
  }
}
