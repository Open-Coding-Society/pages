import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INLINE_FIELD_TYPES, createInlineTextEditor, inlineFieldOf, readInlineValue } from '../js/canvas-text-edit.js';
import { createDocument, createEvent } from './fixtures/live/dom.mjs';
import { loadRegistry, needsRuby } from './helpers.mjs';

// rich-text.js stand-in: tags are kept as typed text, so a test sees exactly what was read.
const richText = {
  sanitizeRichText: (html) => `clean(${html})`,
  renderRichMessage: (container, raw) => container.appendChild(container.ownerDocument.createTextNode(`drawn(${raw})`)),
};

// The fake DOM has no layout, so connection and blur are added here.
function connectable(doc, element) {
  Object.defineProperty(element, 'isConnected', { get() { let at = this; while (at.parentNode) at = at.parentNode; return at === doc; } });
  element.blur = () => { if (doc.activeElement === element) doc.activeElement = null; };
  return element;
}

// A canvas block: the wrapper the renderer draws, with one marked field inside.
function drawBlock(doc, { id = 'b-000001', tag = 'h2', field = 'text', words = 'Plan' } = {}) {
  const wrapper = doc.createElement('div');
  wrapper.setAttribute('data-ui-node', id);
  wrapper.setAttribute('data-ui-kind', 'block');
  const element = connectable(doc, doc.createElement(tag));
  element.setAttribute('data-ui-field', field);
  element.textContent = words;
  wrapper.appendChild(element);
  doc.body.appendChild(wrapper);
  return element;
}

function editorFor(registry, blocks) {
  const doc = createDocument();
  const finished = [];
  const editor = createInlineTextEditor({ doc, registry, richText, blockOf: (id) => blocks[id] || null, onFinish: (result) => finished.push(result) });
  return { doc, editor, finished };
}

const key = (name, extra = {}) => createEvent('keydown', { key: name, ...extra });

test('only a block type\'s own top-level text fields can be edited in place', needsRuby, () => {
  const registry = loadRegistry();
  assert.deepEqual(INLINE_FIELD_TYPES, ['text', 'textarea', 'richtext']);
  assert.equal(inlineFieldOf(registry, 'hero', 'title').type, 'text');
  assert.equal(inlineFieldOf(registry, 'hero', 'lead').type, 'textarea');
  assert.equal(inlineFieldOf(registry, 'text', 'body').type, 'richtext');
  assert.equal(inlineFieldOf(registry, 'hero', 'links'), null, 'a list of buttons is not text');
  assert.equal(inlineFieldOf(registry, 'heading', 'level'), null, 'a choice is not text');
  assert.equal(inlineFieldOf(registry, 'keypoints', 'title'), null, 'a list item\'s field is not the block\'s');
  assert.equal(inlineFieldOf(registry, 'nope', 'title'), null);
  for (const hostile of ['__proto__', 'constructor', 'Title', '', null, 7]) assert.equal(inlineFieldOf(registry, 'hero', hostile), null, String(hostile));
});

test('edited words are read the way each field stores them', () => {
  const doc = createDocument();
  const element = doc.createElement('p');
  element.textContent = 'Two spaces\nand a line​';
  assert.equal(readInlineValue(element, 'text', richText), 'Two spaces and a line', 'a single-line field keeps one line');
  assert.equal(readInlineValue(element, 'textarea', richText), 'Two spaces\nand a line');
  const rich = doc.createElement('div');
  const bold = doc.createElement('b');
  bold.textContent = 'Hi';
  rich.appendChild(bold);
  assert.equal(readInlineValue(rich, 'richtext', { sanitizeRichText: (html) => `${html}<br> ` }), '<b>Hi</b>', 'sanitized like the panel\'s composer, trailing breaks dropped');
});

test('a double-click starts from the stored value, Enter keeps the change and Escape drops it', needsRuby, () => {
  const registry = loadRegistry();
  const blocks = { 'b-000001': { id: 'b-000001', type: 'hero', settings: { title: '' } } };
  const { doc, editor, finished } = editorFor(registry, blocks);
  const element = drawBlock(doc, { tag: 'h1', field: 'title', words: 'Untitled page' });
  assert.equal(editor.start(element), true);
  assert.equal(element.textContent, '', 'the fallback title is not typed into the field');
  assert.equal(element.getAttribute('data-ui-editing'), '');
  assert.equal(element.getAttribute('role'), 'textbox');
  assert.equal(element.getAttribute('aria-label'), 'Title');
  assert.equal(doc.activeElement, element);
  assert.equal(editor.start(element), false, 'one edit at a time');
  element.textContent = 'Flood Watch';
  const enter = key('Enter');
  element.dispatchEvent(enter);
  assert.equal(enter.defaultPrevented, true);
  assert.deepEqual(finished, [{ blockId: 'b-000001', field: 'title', value: 'Flood Watch', changed: true }]);
  assert.equal(element.hasAttribute('data-ui-editing'), false);
  assert.equal(element.listenerCount('keydown') + element.listenerCount('blur') + element.listenerCount('paste'), 0, 'listeners are removed');

  blocks['b-000001'].settings.title = 'Flood Watch';
  editor.start(element);
  element.textContent = 'Something else';
  element.dispatchEvent(key('Escape'));
  assert.deepEqual(finished[1], { blockId: 'b-000001', field: 'title', value: 'Flood Watch', changed: false });

  editor.start(element);
  element.dispatchEvent(createEvent('blur'));
  assert.deepEqual(finished[2], { blockId: 'b-000001', field: 'title', value: 'Flood Watch', changed: false }, 'clicking away with nothing typed changes nothing');
});

test('rich text redraws from the stored HTML; Enter is a new line and Ctrl+Enter keeps it', needsRuby, () => {
  const registry = loadRegistry();
  const blocks = { 'b-000001': { id: 'b-000001', type: 'text', settings: { body: 'Hi <b>team</b>' } } };
  const { doc, editor, finished } = editorFor(registry, blocks);
  const commands = [];
  doc.execCommand = (name) => commands.push(name);
  const element = drawBlock(doc, { tag: 'div', field: 'body', words: 'Hi team' });
  editor.start(element);
  assert.equal(element.textContent, 'drawn(Hi <b>team</b>)');
  assert.equal(element.getAttribute('aria-multiline'), 'true');
  const enter = key('Enter');
  element.dispatchEvent(enter);
  assert.equal(enter.defaultPrevented, true);
  assert.deepEqual(commands, ['insertLineBreak'], 'a <br>, not the <div> a browser would add');
  assert.equal(finished.length, 0);
  element.dispatchEvent(key('Enter', { ctrlKey: true }));
  assert.equal(finished[0].field, 'body');
  assert.match(finished[0].value, /^clean\(/, 'the HTML went through the sanitizer');
  assert.equal(finished[0].changed, true);
});

test('marks the block type does not have, and blocks the canvas does not know, open no editor', needsRuby, () => {
  const registry = loadRegistry();
  const blocks = { 'b-000001': { id: 'b-000001', type: 'heading', settings: { text: 'Plan', level: '2' } } };
  const { doc, editor } = editorFor(registry, blocks);
  assert.equal(editor.start(drawBlock(doc, { field: 'level' })), false, 'a choice field');
  assert.equal(editor.start(drawBlock(doc, { id: 'b-000009' })), false, 'a block that is not on the page');
  const loose = connectable(doc, doc.createElement('p'));
  loose.setAttribute('data-ui-field', 'text');
  doc.body.appendChild(loose);
  assert.equal(editor.start(loose), false, 'a mark outside any block');
  assert.equal(editor.start(null), false);
});

test('an edit whose element was redrawn away is forgotten, and the next double-click works', needsRuby, () => {
  const registry = loadRegistry();
  const blocks = { 'b-000001': { id: 'b-000001', type: 'heading', settings: { text: 'Plan' } } };
  const { doc, editor, finished } = editorFor(registry, blocks);
  const first = drawBlock(doc);
  editor.start(first);
  assert.equal(editor.active, true);
  doc.body.replaceChildren();
  editor.forgetIfGone();
  assert.equal(editor.active, false);
  const second = drawBlock(doc);
  assert.equal(editor.start(second), true);
  assert.equal(finished.length, 0, 'the lost edit was not saved');
});
