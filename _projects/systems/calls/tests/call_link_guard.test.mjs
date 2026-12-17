// CallLinkGuard: while live, cross-links open a new tab and say so, and leaving the page asks first.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallLinkGuard } from '../js/call-link-guard.js';
import { readStrings } from './helpers.mjs';

const t = readStrings().text;

test('live: every cross-link opens a new tab with "(opens a new tab)" in its name; after: back as it was', () => {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  const link = document.createElement('a');
  link.setAttribute('href', '/events/demo-night/');
  link.setAttribute('data-call-link', '');
  link.textContent = 'Back to the event';
  const plain = document.createElement('a');
  plain.setAttribute('href', '#');
  root.append(link, plain);
  const listeners = new Map();
  const target = { addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: (type, fn) => { if (listeners.get(type) === fn) listeners.delete(type); } };
  const guard = new CallLinkGuard({ root, strings: readStrings(), windowTarget: target });
  guard.live(true);
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener');
  assert.equal(link.getAttribute('aria-label'), `Back to the event ${t.opens_new_tab}`);
  assert.equal(plain.getAttribute('target'), null);
  const event = { preventDefault() { this.prevented = true; }, returnValue: undefined };
  listeners.get('beforeunload')(event);
  assert.equal(event.prevented, true);
  guard.live(false);
  assert.equal(link.getAttribute('target'), null);
  assert.equal(link.getAttribute('aria-label'), null);
  assert.equal(listeners.has('beforeunload'), false);
});

test('a link added while live is guarded too', () => {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  const guard = new CallLinkGuard({ root, strings: readStrings(), windowTarget: { addEventListener() {}, removeEventListener() {} } });
  guard.live(true);
  const link = document.createElement('a');
  link.setAttribute('data-call-link', '');
  link.textContent = 'Team room';
  root.append(link);
  guard.refresh();
  assert.equal(link.getAttribute('target'), '_blank');
  guard.destroy();
  assert.equal(link.getAttribute('target'), null);
});
