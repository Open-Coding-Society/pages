// The GitHub loop's elements, made the one way (docs/github-loop.md): text always goes in as text, a
// button's label is its own text node beside its icon (never a span, which the theme presets
// recolour), and a link to GitHub opens in a new tab without the opener.

/** LoopDom.el(tag, className, { text, attrs }), used like Java's Math. */
export class LoopDom {
  static el(tag, className = '', { text = null, attrs = {} } = {}) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== null && text !== undefined) element.textContent = String(text);
    Object.entries(attrs).forEach(([name, value]) => {
      if (value !== null && value !== undefined && value !== false) element.setAttribute(name, value === true ? '' : String(value));
    });
    return element;
  }

  /** A button: its icon, then its label as a text node. */
  static button(label, className = 'ocs__btn small', { icon = null, hook = null, attrs = {} } = {}) {
    const button = LoopDom.el('button', icon ? `${className} ocs__btn--icon` : className, { attrs: { type: 'button', 'data-loop': hook, ...attrs } });
    if (icon) button.append(LoopDom.el('i', `fas ${icon}`, { attrs: { 'aria-hidden': 'true' } }));
    button.append(document.createTextNode(label ?? ''));
    return button;
  }

  /** A link that looks like a button. External links open in a new tab, without the opener. */
  static link(label, href, className = 'ocs__btn small', { icon = null, external = false, hook = null, attrs = {} } = {}) {
    const link = LoopDom.el('a', icon ? `${className} ocs__btn--icon` : className, {
      attrs: { href, 'data-loop': hook, ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}), ...attrs },
    });
    if (icon) link.append(LoopDom.el('i', `fas ${icon}`, { attrs: { 'aria-hidden': 'true' } }));
    link.append(document.createTextNode(label ?? ''));
    return link;
  }

  /** A row of actions (ocs__links). */
  static links(...children) {
    const row = LoopDom.el('p', 'ocs__links');
    row.append(...children.filter(Boolean));
    return row;
  }

  /** A status pill: tone good, bad, waiting, live or neutral. A <b>, so the theme can't recolour it. */
  static pill(text, tone = 'neutral', { hook = null } = {}) {
    return LoopDom.el('b', `ocs__status-pill ocs__status-pill--${tone}`, { text, attrs: { 'data-loop': hook } });
  }

  /** A banner (ocs__banner) in a tone, with an action button when given ({ label, run, icon }). */
  static banner(text, tone = 'warn', { action = null, alert = tone === 'bad', hook = null } = {}) {
    const banner = LoopDom.el('div', `ocs__banner ocs__banner--${tone}`, { attrs: { role: alert ? 'alert' : null, 'data-loop': hook } });
    banner.append(LoopDom.el('p', 'ocs__banner-text', { text }));
    if (action) {
      const button = LoopDom.button(action.label, 'ocs__btn small ocs__banner-action', { icon: action.icon ?? 'fa-rotate-right' });
      button.addEventListener('click', action.run);
      banner.append(button);
    }
    return banner;
  }

  /** Flat rows standing in while something loads (the grammar shows them only past 150ms). */
  static skeleton(rows = 3) {
    const stack = LoopDom.el('div', 'ocs__stack', { attrs: { 'aria-hidden': 'true' } });
    for (let row = 0; row < rows; row += 1) stack.append(LoopDom.el('i', 'ocs__skeleton'));
    return stack;
  }

  /** A heading and what it heads, together, so a stack's gap falls between groups. */
  static group(heading, ...content) {
    const group = LoopDom.el('div');
    group.append(heading, ...content.filter(Boolean));
    return group;
  }

  /** A GitHub page's address, or null when it isn't one (only https://github.com/... is linked). */
  static githubUrl(url) {
    if (typeof url !== 'string') return null;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && parsed.hostname === 'github.com' && !parsed.username && !parsed.password ? parsed.href : null;
    } catch {
      return null;
    }
  }

  /** A template's {slots} filled in. */
  static fill(template, values = {}) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : slot));
  }
}
