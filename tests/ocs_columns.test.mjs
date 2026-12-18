// Columns (UI-DIRECTION 5.2, MOTION-DIRECTION 5.10): a count over time as a row of bars, such as a capstone
// team's commits week by week. The bars land once, left to right, and hold still. Run: node --test tests/ocs_columns.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('columns'));

OcsGrammar.registerBasics(test, {
  folder: 'columns', heading: 'Columns', shared: ['ocs__columns'], compiled: ['.ocs__column::before', '.ocs__columns-axis'],
});

test('the bars share the row, each on a quiet track, filled from its foot by a scale the kit sets', () => {
  const columns = block(rules, /^\.ocs__columns\s*\{/m);
  assert.match(columns, /display: flex/);
  assert.match(columns, /list-style: none/);
  const column = block(rules, /^\.ocs__column\s*\{/m);
  assert.match(column, /flex: 1 1 0/);
  assert.match(column, /min-width: 0/, 'many weeks still fit a phone');
  assert.match(column, /color-mix\(in srgb, var\(--pref-text-color\) 6%, transparent\)/, 'the track');
  assert.match(column, /background-color: var\(--pref-accent-color\)/, 'the bar');
  assert.match(column, /transform-origin: 50% 100%/);
  assert.match(column, /scale: 1 var\(--ocs-value, 0\)/, 'a scale, so a bar never lays the row out');
});

test('a new chart lands left to right in one move after --ocs-delay, only when motion is welcome, and never loops', () => {
  const landing = block(rules, /^\.ocs__columns\[data-changed\]\s*\{/m);
  assert.match(landing, /@include motion-full/);
  assert.match(landing, /animation: ocs-land \$motion-reveal \$ease-out backwards/);
  assert.match(landing, /animation-delay: var\(--ocs-delay, 0ms\)/);
  assert.doesNotMatch(rules, /\binfinite\b/);
});

test('the periods sit under the bars; on a screen the bars take the height left and the periods read at meta size', () => {
  assert.match(block(rules, /^\.ocs__columns-axis\s*\{/m), /justify-content: space-between/);
  assert.match(block(rules, /^\.ocs__screen \.ocs__columns\s*\{/m), /min-height: 12em/);
  assert.match(rules, /\.ocs__screen \.ocs__columns-axis\s*\{\s*@include screen-type\(meta\)/);
});

test('the README shows the bars with their labels and the axis', () => {
  const example = OcsGrammar.example(OcsGrammar.section('Columns'));
  assert.match(example, /<ol class="ocs__columns" aria-label=/);
  assert.match(example, /class="ocs__column" style="--ocs-value: [\d.]+" aria-label=/);
  assert.match(example, /<p class="ocs__columns-axis"><time datetime=/);
});
