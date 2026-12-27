// A pinned modal: a long form whose header and foot stay in reach while its fields scroll.
// Run: node --test tests/ocs_modal.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.read('_sass/open-coding/elements/modals/pinned.scss'));

test('the header and the foot stick to the card\'s two ends, over what scrolls behind them', () => {
  const card = block(rules, /^\.ocs__modal-card\.ocs__modal-card--pinned\s*\{/m);
  const ends = { header: [block(card, /> \.ocs__modal-header\s*\{\s*position/), /top: 0;/], foot: [block(rules, /^\.ocs__modal-foot\s*\{/m), /bottom: 0;/] };
  for (const [name, [rule, edge]] of Object.entries(ends)) {
    assert.match(rule, /position: sticky;/, name);
    assert.match(rule, edge, name);
    assert.match(rule, /background: var\(--panel\);/, `${name}: the fields don't show through`);
  }
  assert.match(card, /scroll-padding-block: 5\.5rem;/, 'a focused field stops clear of both');
  assert.doesNotMatch(card, /position: (fixed|relative|static)|margin: |display: /, 'the native dialog keeps its own place, and closes');
  OcsGrammar.assertThemeColoursOnly(rules, 'modals/pinned.scss');
});

test('a long reason scrolls by itself instead of covering the form', () => {
  assert.match(block(rules, /> \[role="alert"\]\s*\{/), /max-height: 30dvh;[^}]*overflow-y: auto;/);
});

test('the README shows the dialog with its form and foot, and it compiles', (t) => {
  const section = OcsGrammar.section('Modals');
  assert.match(section, /<dialog class="ocs__modal-card ocs__modal-card--pinned"[\s\S]*<form[\s\S]*class="ocs__modal-foot"[\s\S]*class="ocs__modal-actions"/);
  assert.ok(OcsGrammar.sharedRow('ocs__modal-card--pinned'));
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.ok(css.includes('.ocs__modal-card.ocs__modal-card--pinned {'));
  assert.ok(css.includes('.ocs__modal-foot {'));
});
