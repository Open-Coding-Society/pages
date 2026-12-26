// A table heading that sorts its column: a real button drawn as the heading, with an arrow that follows aria-sort.
// Run: node --test tests/ocs_table_sort.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('tables'));

test('the button is drawn as the heading it is in, with a ring for the keyboard', () => {
  const button = block(rules, /^button\.ocs__table-sort\s*\{/m);
  assert.match(button, /padding: 0;\s*border: 0;\s*background: none;\s*color: inherit;\s*font: inherit;/);
  assert.match(button, /&:focus-visible\s*\{\s*outline: 2px solid var\(--pref-accent-color\);/);
  OcsGrammar.assertThemeColoursOnly(button, 'ocs__table-sort');
});

test('the arrow follows aria-sort and has no name of its own', () => {
  assert.match(block(rules, /^\[aria-sort="ascending"\] > button\.ocs__table-sort::after\s*\{/m), /content: "\\00a0\\2191" \/ "";/);
  assert.match(block(rules, /^\[aria-sort="descending"\] > button\.ocs__table-sort::after\s*\{/m), /content: "\\00a0\\2193" \/ "";/);
});

test('the README documents it, and it compiles after the preset rule and the button rule it ties with', (t) => {
  assert.match(OcsGrammar.section('Tables'), /`ocs__table-sort`/);
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  const sort = css.indexOf('button.ocs__table-sort {');
  assert.ok(sort > css.lastIndexOf('.user-theme-active button:where(:not(.ocs__btn))'), 'after the preset\'s box');
  assert.ok(sort > css.lastIndexOf('\nbutton:hover'), 'after the plain button\'s hover');
});
