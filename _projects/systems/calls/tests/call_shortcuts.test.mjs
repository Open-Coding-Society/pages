// CallShortcuts: M, V, H and ? in a call, never while typing.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallShortcuts } from '../js/call-shortcuts.js';

function press(document, key, target, extra = {}) {
  const event = Object.assign(fakeEvent('keydown'), { key, target, ctrlKey: false, metaKey: false, altKey: false, ...extra });
  document.dispatchEvent(event);
  return event.defaultPrevented;
}

test('M, V, H and ? run their actions, case and all', () => {
  const { document } = installFakeDom();
  const ran = [];
  const shortcuts = new CallShortcuts({ document, actions: { mic: () => ran.push('mic'), camera: () => ran.push('camera'), hand: () => ran.push('hand'), help: () => ran.push('help') } });
  const body = document.createElement('div');
  ['m', 'M', 'v', 'h', '?'].forEach((key) => press(document, key, body));
  assert.deepEqual(ran, ['mic', 'mic', 'camera', 'hand', 'help']);
  shortcuts.destroy();
  press(document, 'm', body);
  assert.equal(ran.length, 5);
});

test('never inside inputs, text areas, selects or editable text, nor with a modifier key', () => {
  const { document } = installFakeDom();
  const ran = [];
  new CallShortcuts({ document, actions: { mic: () => ran.push('mic') } });
  ['input', 'textarea', 'select'].forEach((tag) => press(document, 'm', document.createElement(tag)));
  const editable = document.createElement('div');
  editable.setAttribute('contenteditable', 'true');
  press(document, 'm', editable);
  const inside = document.createElement('p');
  editable.append(inside);
  press(document, 'm', inside);
  const body = document.createElement('div');
  press(document, 'm', body, { ctrlKey: true });
  press(document, 'm', body, { metaKey: true });
  assert.deepEqual(ran, []);
  assert.equal(press(document, 'm', body), true, 'a shortcut it runs is taken');
  assert.deepEqual(ran, ['mic']);
});
