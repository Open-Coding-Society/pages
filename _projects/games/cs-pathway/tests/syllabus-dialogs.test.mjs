import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom, fakeEvent } from '../../../systems/messages/tests/fake-dom.mjs';
import { mountSyllabuses } from '../js/syllabus-dialogs.js';

function setup() {
  const { document } = installFakeDom();
  const root = document.createElement('main');
  document.body.append(root);
  function element(tag, attributes = {}, parent = root) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  }
  const status = element('p', { 'data-syllabus-status': '' });
  const pause = element('button', { 'data-hook': 'pause' });
  const dialog = element('dialog', { 'data-syllabus-dialog': '' });
  const title = element('h2', { id: 'syllabus-dialog-title' }, dialog);
  const body = element('div', { 'data-syllabus-body': '' }, dialog);
  const query = dialog.querySelector.bind(dialog);
  dialog.querySelector = selector => selector === '#syllabus-dialog-title' ? title : query(selector);
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => {
    dialog.open = false;
    dialog.dispatchEvent(fakeEvent('close'));
  };
  const buttons = ['csse', 'csh'].map(code => {
    const button = element('button', { 'data-syllabus-open': code });
    const syllabus = element('template', {
      'data-syllabus': code, 'data-course-title': code.toUpperCase(),
    });
    syllabus.content = document.createDocumentFragment();
    syllabus.content.cloneNode = () => {
      const copy = document.createElement('p');
      copy.textContent = `${code} mission and roadmap`;
      return copy;
    };
    return button;
  });
  mountSyllabuses(root);
  return { root, document, dialog, title, body, buttons, status, pause };
}

test('syllabus buttons open template content and restore focus after Escape', () => {
  const { root, dialog, title, body, buttons, document } = setup();
  const lifecycle = [];
  root.addEventListener('ocs:syllabus-opened', () => lifecycle.push('opened'));
  root.addEventListener('ocs:syllabus-closed', () => lifecycle.push('closed'));
  for (const [index, code] of ['csse', 'csh'].entries()) {
    buttons[index].dispatchEvent(fakeEvent('click'));
    assert.equal(dialog.open, true);
    assert.equal(title.textContent, `${code.toUpperCase()} syllabus`);
    assert.equal(body.textContent, `${code} mission and roadmap`);
    const escape = fakeEvent('keydown', { key: 'Escape' });
    dialog.dispatchEvent(escape);
    assert.equal(escape.defaultPrevented, true);
    assert.equal(escape.propagationStopped, true);
    assert.equal(dialog.open, false);
    assert.equal(document.activeElement, buttons[index]);
    assert.equal(body.children.length, 0);
  }
  assert.deepEqual(lifecycle, ['opened', 'closed', 'opened', 'closed']);
});

test('game selections share the same dialog and return focus to an enabled game control', () => {
  const { root, dialog, title, document, pause } = setup();
  root.dispatchEvent(fakeEvent('ocs:course-syllabus', { detail: { code: 'csh' } }));
  assert.equal(title.textContent, 'CSH syllabus');
  root.dispatchEvent(fakeEvent('ocs:course-syllabus', { detail: { code: 'csse' } }));
  assert.equal(title.textContent, 'CSH syllabus');
  dialog.close();
  assert.equal(document.activeElement, pause);
});
