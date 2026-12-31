// The Style part of Page settings: the looks, each drawn as a small page in its own color, and the
// dots a page color is picked from. Both draw with the grammar's ocs__accent classes, so a dot shows
// the tone this visitor's theme gives that color.
import { el } from './editor-fields.js';
import { PageLooks } from './page-looks.js';

const listOf = (value) => (Array.isArray(value) ? value : []);
const accentClass = (value) => (value && value !== 'theme' ? ` ocs__accent--${value}` : '');

// A choice field as a row of color dots: radio buttons, so the arrow keys work, with the picked
// color's name written beside the label.
export function swatchWidget(field, ctx) {
  const { doc } = ctx;
  const name = ctx.nextId();
  const picked = el(doc, 'span', { class: 'ui-builder-note' });
  const inputs = new Map();
  const dots = listOf(field.options).map((option) => {
    const input = el(doc, 'input', { type: 'radio', class: 'ocs__sr-only', name, value: option.value, 'aria-label': option.label, disabled: ctx.readOnly });
    input.addEventListener('change', () => { write(option.value); ctx.onChange(option.value, { coalesce: false, path: '' }); });
    inputs.set(option.value, input);
    const tried = (value) => () => { if (!ctx.readOnly && ctx.onTry) ctx.onTry(field, value); };
    return el(doc, 'label', { class: `ui-builder-swatch${accentClass(option.value)}`, title: option.label, 'data-color': option.value, onmouseenter: tried(option.value), onmouseleave: tried('') }, input);
  });
  const element = el(doc, 'fieldset', { class: 'ocs__field ui-builder-swatches', 'data-ui-field': field.id },
    el(doc, 'legend', { class: 'ocs__label' }, field.label, ' ', picked), el(doc, 'div', { class: 'ui-builder-swatch-row' }, dots),
    field.help ? el(doc, 'small', null, field.help) : null);
  function write(value) {
    const option = listOf(field.options).find((one) => one.value === value) || field.options[0];
    inputs.get(option.value).checked = true;
    picked.textContent = option.label;
  }
  write(ctx.value);
  return { element, setValue: write, setIssues() {}, focus: () => [...inputs.values()].find((input) => input.checked).focus(), destroy() {} };
}

// The looks as small pages to press. onPick gets a look's key, onTry the one under the mouse ('' when it left);
// show(page) marks the one it has.
export function createLooks({ doc, registry, say, readOnly = false, onPick, onTry = () => {} }) {
  const buttons = new Map(PageLooks.list(registry).map((look) => {
    const parts = [look.header, look.parts[0], look.parts[1 % look.parts.length], look.ending];
    const button = el(doc, 'button', { type: 'button', class: 'ui-builder-look', 'aria-pressed': 'false', disabled: readOnly, 'data-ui-action': `look-${look.key}`, onclick: () => onPick(look.key), onmouseenter: () => { if (!readOnly) onTry(look.key); }, onmouseleave: () => { if (!readOnly) onTry(''); } },
      el(doc, 'span', { class: `ui-builder-look-page${accentClass(look.accent)}`, 'data-backdrop': look.backdrop, 'aria-hidden': 'true' }, parts.map((style) => el(doc, 'i', { 'data-style': style }))),
      look.label);
    return [look.key, button];
  }));
  const element = el(doc, 'div', { class: 'ocs__field', role: 'group', 'aria-label': say('looks') },
    el(doc, 'strong', { class: 'ocs__label' }, say('looks')), el(doc, 'div', { class: 'ui-builder-looks' }, [...buttons.values()]),
    el(doc, 'small', null, say('looks_help')));
  return {
    element,
    show(page) {
      const current = PageLooks.current(page, registry);
      for (const [key, button] of buttons) button.setAttribute('aria-pressed', String(key === current));
    },
  };
}
