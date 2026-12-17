// The ocs__readout grammar element: a few figures in a row that a room reads at a glance, such as
// people in the room, raised hands or minutes left (UI-DIRECTION 5.3). It reads the Sass and the
// README the way tests/ocs_ticker.test.mjs does.
// Run: node --test tests/ocs_readout.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('readouts'));

OcsGrammar.registerBasics(test, {
  folder: 'readouts', heading: 'Readout', shared: ['ocs__readout'], compiled: ['.ocs__readout-item > dd'],
});

test('figures sit in a wrapping row of term and number pairs', () => {
  const readout = block(rules, /^\.ocs__readout\s*\{/m);
  assert.match(readout, /display: flex/);
  assert.match(readout, /flex-wrap: wrap/);
  assert.match(readout, /gap: 0\.5em 2em/);
  assert.match(readout, /margin: 0/);
});

test('the term is a quiet sentence-case label and the number is large, bold and tabular', () => {
  const term = block(rules, /\.ocs__readout-item > dt\s*\{/);
  assert.match(term, /color: var\(--text-muted\)/);
  assert.match(term, /font-size: \$text-sm/);
  assert.doesNotMatch(term, /text-transform|kicker/, 'UI-DIRECTION: sentence case, not a kicker');
  const number = block(rules, /\.ocs__readout-item > dd\s*\{/);
  assert.match(number, /margin: 0/);
  assert.match(number, /font-size: \$text-xl/);
  assert.match(number, /font-weight: 700/);
  assert.match(number, /font-variant-numeric: tabular-nums/, 'a changing number keeps its width');
  assert.match(rules, /\.ocs__readout--large \.ocs__readout-item > dd\s*\{\s*font-size: \$text-xxl/);
});

test('in a screen the term reads at meta size and the number at lead size', () => {
  assert.match(rules, /\.ocs__screen \.ocs__readout-item > dt\s*\{\s*@include screen-type\(meta\)/);
  assert.match(rules, /\.ocs__screen \.ocs__readout-item > dd\s*\{\s*@include screen-type\(lead\)/);
});

test('a number that just changed rises in on pages and flaps on a TV', () => {
  assert.match(rules, /\.ocs__readout \[data-changed\]\s*\{\s*@include motion-change;/);
});

test('the README shows a readout as a description list', () => {
  const example = OcsGrammar.example(OcsGrammar.section('Readout'));
  assert.match(example, /<dl class="ocs__readout/);
  assert.match(example, /<dt>/);
  assert.match(example, /<dd>/);
});
