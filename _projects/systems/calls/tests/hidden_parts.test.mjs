// Many grammar elements set their own display (a stack is flex, a button is inline-flex), and an
// author's display beats the browser's rule for [hidden], so `hidden` alone doesn't hide them. The
// page hides plain elements instead, or leaves a part out of the page. This walks the page through
// its states and checks that nothing it hides carries one of those classes, and that no <dialog>
// does either (a closed dialog is hidden by the same kind of rule).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { settle } from '../../messages/tests/fake-dom.mjs';
import { click, hook, joinCall, moderator, open, sc } from './page-harness.mjs';

// Grammar classes whose rules set display.
const DISPLAYED = ['ocs__stack', 'ocs__links', 'ocs__btn', 'ocs__field', 'ocs__status-pill', 'ocs__banner', 'ocs__split', 'ocs__pane',
  'ocs__readout', 'ocs__board', 'ocs__hub-grid', 'ocs__hub-card', 'ocs__label', 'ocs__toggle', 'ocs__card-header', 'ocs__tabs-list'];

function walk(element, out = []) {
  out.push(element);
  element.children.forEach((child) => walk(child, out));
  return out;
}

function hiddenWithDisplay(root) {
  return walk(root)
    .filter((element) => element.hasAttribute('hidden') || element.tagName === 'DIALOG')
    .filter((element) => DISPLAYED.some((name) => element.classList.contains(name)))
    .map((element) => `${element.tagName.toLowerCase()}[data-call=${element.getAttribute('data-call')}].${[...element.classList].join('.')}`);
}

test('the lobby hides nothing the grammar would show anyway', async () => {
  const env = await open();
  assert.deepEqual(hiddenWithDisplay(env.root), []);
});

test('in a call, a teacher\'s page hides nothing the grammar would show anyway, with or without hands up', async () => {
  const env = await joinCall({ routes: moderator() });
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  assert.deepEqual(hiddenWithDisplay(env.root), []);
  sc(env).setGroupData({ v: 1, seq: 5, serverTime: new Date().toISOString(), people: sc(env).people, hands: ['ada-id'] });
  await settle();
  await click(hook(env.root, 'react'));
  await click(hook(env.root, 'tab-people'));
  assert.deepEqual(hiddenWithDisplay(env.root), []);
});

test('a class call\'s lobby, with no chat beside it, hides nothing the grammar would show anyway', async () => {
  const env = await open({ search: '?course=csa' });
  assert.equal(hook(env.root, 'aside').hidden, true, 'no chat, so no aside');
  assert.deepEqual(hiddenWithDisplay(env.root), []);
});
