// The few element shapes the call page builds, all from the ocs__ grammar: a page made with these
// needs no stylesheet of its own. Text always goes in as text, never as HTML.
import { CallModel } from './call-model.js';

/** Element builders, used like Java's Math: CallDom.button(...). */
export class CallDom {
  /** An element with a class list, optional text and attributes (data-call="x" names a hook). */
  static el(tag, className = '', { text = null, attrs = {} } = {}) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== null) element.textContent = text;
    Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, value));
    return element;
  }

  /**
   * A button with its label (and an optional Font Awesome icon) directly inside the ocs__btn: a
   * theme preset recolors span text, so the label is never wrapped in one.
   */
  static button(label, className = 'ocs__btn small', { hook = null, icon = null, attrs = {} } = {}) {
    const button = CallDom.el('button', icon ? `${className} ocs__btn--icon` : className, { attrs: { type: 'button', ...attrs } });
    if (hook) button.dataset.call = hook;
    if (icon) button.appendChild(CallDom.el('i', `fas ${icon}`, { attrs: { 'aria-hidden': 'true' } }));
    button.appendChild(document.createTextNode(label));
    return button;
  }

  /**
   * A toggle: the label stays and aria-pressed says whether it is on; "on" takes the accent ring,
   * never the fill (Join is the page's one filled button). icons are [on, off] Font Awesome names.
   */
  static setToggle(button, on, icons = null) {
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.classList.toggle('accent', on);
    const icon = button.firstChild;
    if (icons && icon?.tagName === 'I') icon.className = `fas ${on ? icons[0] : icons[1]}`;
  }

  /** A button's label after its icon, as a text node (never a span, which themes recolor). */
  static relabel(button, label) {
    const last = button.lastChild;
    if (last?.nodeType === 3) last.nodeValue = label;
    else button.appendChild(document.createTextNode(label));
  }

  /**
   * An ocs__banner: one line about what is happening now (Reconnecting…, You're muted). tone is
   * warn, live or bad; action is {label, run, hook}; close is {label, run}.
   */
  static banner(text, { tone = null, action = null, close = null, hook = null } = {}) {
    const banner = CallDom.el('div', tone ? `ocs__banner ocs__banner--${tone}` : 'ocs__banner', { attrs: { role: 'status', ...(hook ? { 'data-call': hook } : {}) } });
    banner.appendChild(CallDom.el('p', 'ocs__banner-text', { text }));
    const handlers = [];
    if (action) {
      const button = CallDom.button(action.label, 'ocs__btn small ocs__banner-action', { hook: action.hook ?? null });
      button.addEventListener('click', action.run);
      handlers.push([button, action.run]);
      banner.appendChild(button);
    }
    if (close) {
      const button = CallDom.button(close.label, 'ocs__btn small ocs__btn--icon ocs__banner-close', { icon: 'fa-xmark', attrs: { 'aria-label': close.label } });
      button.addEventListener('click', close.run);
      handlers.push([button, close.run]);
      banner.appendChild(button);
    }
    banner.release = () => handlers.forEach(([button, run]) => button.removeEventListener('click', run));
    return banner;
  }

  /** A status pill with a Font Awesome icon before its words. */
  static iconPill(text, icon, tone = null) {
    const pill = CallDom.pill('', tone);
    pill.replaceChildren(CallDom.el('i', `fas ${icon}`, { attrs: { 'aria-hidden': 'true' } }), document.createTextNode(` ${text}`));
    return pill;
  }

  /** A link out of the call (Back to the event, Team room): marked so CallLinkGuard can guard it. */
  static crossLink(label, href, className = 'ocs__btn small', hook = null) {
    const link = CallDom.link(label, href, className, hook);
    link.setAttribute('data-call-link', '');
    return link;
  }

  /** A link styled as a button. */
  static link(label, href, className = 'ocs__btn accent fill', hook = null) {
    const link = CallDom.el('a', className, { text: label, attrs: { href } });
    if (hook) link.dataset.call = hook;
    return link;
  }

  /** A status pill: tone is good (accent), warn, bad or neutral; none is the plain ring. */
  static pill(text, tone = null) {
    return CallDom.el('b', tone ? `ocs__status-pill ocs__status-pill--${tone}` : 'ocs__status-pill', { text });
  }

  /** A row of links or buttons. */
  static links(...children) {
    const row = CallDom.el('p', 'ocs__links');
    row.append(...children);
    return row;
  }

  /** A notice in the theme's callout box. */
  static callout(text) {
    return CallDom.el('p', 'ocs__callout', { text, attrs: { role: 'status' } });
  }

  /** A person's initials, with their name in the title, as the grammar's avatar asks. */
  static avatar(name, title = name) {
    return CallDom.el('abbr', 'ocs__avatar', { text: CallModel.initials(name), attrs: { title } });
  }

  /**
   * A 16:9 player for a camera or a screen. playsinline keeps iPhone Safari from opening it full
   * screen; muted lets it start without a click (sound plays from separate audio elements).
   */
  static video(label) {
    const video = CallDom.el('video', 'ocs__embed ocs__embed--video', {
      attrs: { autoplay: '', playsinline: '', muted: '', 'aria-label': label },
    });
    video.muted = true;
    return video;
  }
}
