// Fold: a part that starts closed, on a native <details>.
// Run: node --test tests/ocs_fold.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('folds'));

OcsGrammar.registerBasics(test, {
  folder: 'folds', heading: 'Fold', shared: ['ocs__fold'], compiled: ['.ocs__fold > summary {', '.ocs__fold[open] > summary {'],
});

test('the summary is easy to press and shows keyboard focus, with room under it only while open', () => {
  const summary = block(rules, /^\.ocs__fold > summary\s*\{/m);
  assert.match(summary, /padding: 0\.5rem 0;/);
  assert.match(summary, /cursor: pointer;/);
  assert.match(summary, /&:focus-visible\s*\{[^}]*outline: 2px solid var\(--pref-accent-color\);/);
  assert.match(block(rules, /^\.ocs__fold\[open\] > summary\s*\{/m), /margin-bottom: 0\.5rem;/);
});

test('it keeps the browser\'s own marker, and the README shows it on a native details', () => {
  assert.doesNotMatch(rules, /list-style|details-marker/);
  assert.match(OcsGrammar.example(OcsGrammar.section('Fold')), /<details class="ocs__fold[^>]*>\s*<summary>/);
});

test('on its own band a closed fold is one line: the summary has the room to press already', () => {
  assert.match(block(rules, /^\.ocs__fold\.ocs__band\s*\{/m), /padding-block: \$spacing-xxs;/);
  assert.match(OcsGrammar.compile(), /\.ocs__fold\.ocs__band \{\s*padding-block: 8px;/);
});
