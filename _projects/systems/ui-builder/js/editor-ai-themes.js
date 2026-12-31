// "See it as" under the page beside the steps: everybody on OCS picks their own theme, so a page is
// never seen in one. Each button draws the page in one of the site's themes; the rest of the screen stays
// in the person's own.
import { el } from './editor-fields.js';

export class AiThemes {
  #target;
  #colors;
  #buttons = new Map();
  #set = [];

  // target: the element to draw in the theme. themes: {names, colors(name)}: what the site has, and one's
  // colors as CSS variables.
  constructor({ doc, say, target, themes }) {
    this.#target = target;
    this.#colors = themes.colors;
    const button = (name, label) => {
      const made = el(doc, 'button', { type: 'button', class: 'ocs__btn small pill ui-builder-ai-pill', 'data-theme-name': name, 'aria-pressed': String(!name), onclick: () => this.show(name) }, label);
      this.#buttons.set(name, made);
      return made;
    };
    this.element = el(doc, 'div', { class: 'ocs__links ui-builder-ai-pills ui-builder-ai-themes', role: 'group', 'aria-labelledby': 'ui-ai-themes' },
      el(doc, 'small', { class: 'ui-builder-note', id: 'ui-ai-themes' }, say('ai_themes')), button('', say('ai_theme_mine')), themes.names.map((name) => button(name, name)));
    this.element.hidden = !themes.names.length;
  }

  // name: '' for the person's own theme.
  show(name) {
    for (const variable of this.#set) this.#target.style.removeProperty(variable);
    const colors = Object.entries(name ? this.#colors(name) : {});
    for (const [variable, value] of colors) this.#target.style.setProperty(variable, value);
    this.#set = colors.map(([variable]) => variable);
    for (const [key, button] of this.#buttons) button.setAttribute('aria-pressed', String(key === name));
  }
}
