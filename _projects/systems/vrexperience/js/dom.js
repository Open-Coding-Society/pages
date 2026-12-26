// Element builders the OCS VR pages share. Text always goes in as text, never as HTML.

/**
 * An element with its properties and children set. A property the element doesn't have as a plain
 * property (data-*, aria-*, for) is set as an attribute.
 */
export function make(tag, properties = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) {
    if (value === undefined || value === null) continue;
    if (name in element) element[name] = value;
    else element.setAttribute(name, value);
  }
  element.append(...children.filter((child) => child !== null && child !== undefined));
  return element;
}

/** Text with its line breaks kept, as children for make(). */
export function lines(text) {
  return text.split('\n').flatMap((line, index) => (index ? [document.createElement('br'), line] : [line]));
}

/** `about` names what a repeated button acts on, for a screen reader: "Edit" is read as "Edit hop". */
export function button(text, look, onClick, about) {
  return make('button', {
    type: 'button', className: `ocs__btn small ${look}`.trim(), onclick: onClick, 'aria-label': about ? `${text} ${about}` : null,
  }, text);
}

/** Something that couldn't be loaded, in its place on the page, with a button to try again. `label` is the button's word. */
export function problem(text, tryAgain, label) {
  return make('div', { className: 'ocs__banner ocs__banner--bad', role: 'status' },
    make('p', { className: 'ocs__banner-text' }, text),
    make('button', {
      type: 'button',
      className: 'ocs__btn ocs__banner-action',
      onclick: (event) => { event.currentTarget.disabled = true; tryAgain(); }, // one click, one try
    }, label));
}

/** `text` with each {name} replaced by its value. A name without a value stays as it is, so a mistake shows. */
export function fill(text, values = {}) {
  return String(text).replace(/\{(\w+)\}/g, (whole, name) => (name in values ? String(values[name]) : whole));
}
