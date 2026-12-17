// The few element shapes the help line and the mentor lounge build, all from the ocs__ grammar, so
// neither needs a stylesheet. Text always goes in as text, never as HTML.

/** Element builders, used like Java's Math: HelpDeskDom.el(...). */
export class HelpDeskDom {
  /** An element with a class list, optional text and attributes. */
  static el(tag, className = '', { text = null, attrs = {} } = {}) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== null && text !== undefined) element.textContent = String(text);
    Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, String(value)));
    return element;
  }

  /** A button with its icon and label directly inside the ocs__btn: themes recolor span text. */
  static button(label, className = 'ocs__btn small', { icon = null, attrs = {} } = {}) {
    const button = HelpDeskDom.el('button', icon ? `${className} ocs__btn--icon` : className, { attrs: { type: 'button', ...attrs } });
    if (icon) button.append(HelpDeskDom.el('i', `fas ${icon}`, { attrs: { 'aria-hidden': 'true' } }));
    button.append(document.createTextNode(label));
    return button;
  }

  /** A link styled as a button, with an optional icon before its label. */
  static link(label, href, className = 'ocs__btn small', { icon = null } = {}) {
    const link = HelpDeskDom.el('a', icon ? `${className} ocs__btn--icon` : className, { attrs: { href } });
    if (icon) link.append(HelpDeskDom.el('i', `fas ${icon}`, { attrs: { 'aria-hidden': 'true' } }));
    link.append(document.createTextNode(label));
    return link;
  }

  /** A status pill: tone is good, warn, bad or neutral; live and waiting add their mark. */
  static pill(text, tone = null, mark = null) {
    const classes = ['ocs__status-pill', tone ? `ocs__status-pill--${tone}` : '', mark ? `ocs__status-pill--${mark}` : ''];
    return HelpDeskDom.el('b', classes.filter(Boolean).join(' '), { text });
  }

  /** A readout: a <dl> of [label, value] figures. */
  static readout(figures, className = 'ocs__readout') {
    const list = HelpDeskDom.el('dl', className);
    figures.forEach(([label, value]) => {
      const item = HelpDeskDom.el('div', 'ocs__readout-item');
      item.append(HelpDeskDom.el('dt', '', { text: label }), HelpDeskDom.el('dd', '', { text: value }));
      list.append(item);
    });
    return list;
  }

  /** "{name} waited {minutes} min" with each {key} filled from values. */
  static fill(template, values = {}) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
  }
}
