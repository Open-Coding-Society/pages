// Stacks: one even gap between children, tighter for a narrow column, and flush for children that bring margins.
// Run: node --test tests/ocs_stack.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('containers'));

test('a tight stack has a smaller gap than a plain one', () => {
  const stack = block(rules, /^\.ocs__stack\s*\{/m);
  assert.match(stack, /gap: 1rem;/);
  assert.match(block(stack, /&--tight\s*\{/), /gap: 0\.75rem;/);
});

test('a flush stack drops its children\'s margins, and leaves a dialog the ones that center it', () => {
  assert.match(block(rules, /^\.ocs__stack\.ocs__stack--flush > :not\(dialog\)\s*\{/m), /margin-block: 0;/);
});

test('the README documents both, and they compile', (t) => {
  const section = OcsGrammar.section('Layout and containers');
  assert.match(section, /`ocs__stack--tight`/);
  assert.match(section, /`ocs__stack--flush`/);
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.ok(css.includes('.ocs__stack--tight {'));
  assert.ok(css.includes('.ocs__stack.ocs__stack--flush > :not(dialog) {'));
});
