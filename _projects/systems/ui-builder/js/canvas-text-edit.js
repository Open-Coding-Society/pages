// Editing text in place on the canvas: a double-click on a block's text (an element the renderers
// mark data-ui-field in canvas mode) makes it editable right there. Enter (Ctrl/Cmd+Enter in rich
// text) or clicking away keeps the change, Escape drops it. The canvas only reports the new value;
// the editor saves it through updateSettings, the same path as the settings panel, so the field's
// limits, the sanitizer and undo all apply as usual.
import { defOf } from './registry.js';

// The field types that are drawn as their own text, so the words on the page are the value.
export const INLINE_FIELD_TYPES = Object.freeze(['text', 'textarea', 'richtext']);
const FIELD_ID = /^[a-z][a-z0-9_]{0,31}$/;
const VALUE_CAP = 20000;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => (isObject(value) && Object.prototype.hasOwnProperty.call(value, key) ? value[key] : undefined);

// The registry field a block's marked element edits, or null when that block type has no such
// top-level text field (a hostile or stale mark is ignored).
export function inlineFieldOf(registry, type, fieldId) {
  if (typeof fieldId !== 'string' || !FIELD_ID.test(fieldId)) return null;
  const def = defOf(registry, 'block', type);
  const fields = def && Array.isArray(def.fields) ? def.fields : [];
  const field = fields.find((item) => isObject(item) && item.id === fieldId);
  return field && INLINE_FIELD_TYPES.includes(field.type) ? field : null;
}

// What the editable element holds, as the field stores it. A single-line field keeps one line.
// Rich text is cleaned exactly like the settings panel's composer (rich-text.js getHTML).
export function readInlineValue(element, fieldType, richText) {
  if (fieldType === 'richtext') {
    return richText.sanitizeRichText(element.innerHTML).replace(/(?:<br>|\s)+$/g, '').trim();
  }
  // contenteditable keeps typed spaces as no-break spaces; the field stores plain ones.
  const raw = String(element.textContent || '').replace(/​|﻿/g, '').replace(/ /g, ' ');
  const value = fieldType === 'text' ? raw.replace(/\s*[\r\n]+\s*/g, ' ') : raw;
  return value.slice(0, VALUE_CAP);
}

// One edit at a time. blockOf(id) gives the block as last drawn; onFinish({blockId, field, value,
// changed}) runs after the element is back to plain page text.
export function createInlineTextEditor({ doc, registry, richText, blockOf, onFinish }) {
  let editing = null; // {element, blockId, field, original}

  // The caret goes where the double-click was (the words are redrawn from the stored value, so
  // the browser's own selection is gone), else at the end.
  function placeCaret(element, point) {
    const selection = doc.getSelection && doc.getSelection();
    if (!selection) return;
    let range = null;
    if (point && typeof doc.caretRangeFromPoint === 'function') range = doc.caretRangeFromPoint(point.x, point.y);
    else if (point && typeof doc.caretPositionFromPoint === 'function') {
      const position = doc.caretPositionFromPoint(point.x, point.y);
      if (position) {
        range = doc.createRange();
        range.setStart(position.offsetNode, position.offset);
      }
    }
    if (!range || !element.contains(range.startContainer)) {
      range = doc.createRange();
      range.selectNodeContents(element);
    }
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function insertPlainText(event) {
    event.preventDefault();
    const text = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
    if (text) doc.execCommand('insertText', false, editing && editing.field.type === 'text' ? text.replace(/\s*[\r\n]+\s*/g, ' ') : text);
  }

  function onKeyDown(event) {
    if (!editing || event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      finish({ keep: false });
      return;
    }
    if (event.key !== 'Enter') return;
    const rich = editing.field.type === 'richtext';
    const multiline = rich || editing.field.type === 'textarea';
    if (multiline && !(event.ctrlKey || event.metaKey)) {
      // A <br>, not the <div> a browser adds on Enter, which the sanitizer would turn into a gap.
      if (rich) {
        event.preventDefault();
        doc.execCommand('insertLineBreak');
      }
      return;
    }
    event.preventDefault();
    finish({ keep: true });
  }

  function onBlur() {
    if (editing) finish({ keep: true });
  }

  function release(element) {
    element.removeAttribute('contenteditable');
    element.removeAttribute('data-ui-editing');
    element.removeAttribute('role');
    element.removeAttribute('aria-multiline');
    element.removeAttribute('aria-label');
    element.removeEventListener('keydown', onKeyDown);
    element.removeEventListener('blur', onBlur);
    element.removeEventListener('paste', insertPlainText);
  }

  function finish({ keep }) {
    const current = editing;
    if (!current) return;
    editing = null;
    const value = keep ? readInlineValue(current.element, current.field.type, richText) : current.original;
    release(current.element);
    if (current.element.isConnected) current.element.blur();
    onFinish({ blockId: current.blockId, field: current.field.id, value, changed: keep && value !== current.original });
  }

  // Starts editing the marked element under target, if there is one; true when it did. point is
  // the double-click's {x, y} in the canvas window.
  function start(target, point = null) {
    if (editing && !editing.element.isConnected) editing = null; // redrawn away mid-edit
    if (editing || !target || typeof target.closest !== 'function') return false;
    const element = target.closest('[data-ui-field]');
    const blockElement = element && element.closest('[data-ui-kind="block"][data-ui-node]');
    if (!blockElement) return false;
    const blockId = blockElement.getAttribute('data-ui-node');
    const block = blockOf(blockId);
    const field = block ? inlineFieldOf(registry, own(block, 'type'), element.getAttribute('data-ui-field')) : null;
    if (!field) return false;
    const stored = own(own(block, 'settings'), field.id);
    const original = typeof stored === 'string' ? stored : '';
    // Start from the stored value, not the drawn one: an empty title shows "Untitled", and drawn
    // rich text has had its links re-checked.
    if (field.type === 'richtext') {
      element.replaceChildren();
      richText.renderRichMessage(element, original);
    } else {
      element.textContent = original;
    }
    editing = { element, blockId, field, original };
    try {
      element.contentEditable = field.type === 'richtext' ? 'true' : 'plaintext-only';
    } catch (_) {
      element.contentEditable = 'true'; // a browser without plaintext-only; paste is plain anyway
    }
    element.setAttribute('data-ui-editing', '');
    element.setAttribute('role', 'textbox');
    if (field.type !== 'text') element.setAttribute('aria-multiline', 'true');
    if (typeof field.label === 'string') element.setAttribute('aria-label', field.label);
    element.addEventListener('keydown', onKeyDown);
    element.addEventListener('blur', onBlur);
    element.addEventListener('paste', insertPlainText);
    element.focus();
    placeCaret(element, point);
    return true;
  }

  return {
    start,
    get active() { return Boolean(editing && editing.element.isConnected); },
    // A redraw that replaced the element ends the edit without saving it.
    forgetIfGone() { if (editing && !editing.element.isConnected) editing = null; },
  };
}
