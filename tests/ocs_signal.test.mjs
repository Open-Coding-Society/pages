// Signals (UI-DIRECTION 5.8): go, soon, stop and off, each a shape in a status tone with a word, so
// colour is never the only cue. Run: node --test tests/ocs_signal.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block, read } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('signals'));
const mark = () => block(OcsGrammar.rules(read('_sass/open-coding/mixins/_panel.scss')), /@mixin status-mark\(/);

OcsGrammar.registerBasics(test, {
  folder: 'signals', heading: 'Signal', shared: ['ocs__signal'], compiled: ['.ocs__signal--soon::after', '.ocs__signal--live::after'],
});

test('a signal is a word on a tinted surface with room at its start for the mark', () => {
  const signal = block(rules, /^\.ocs__signal\s*\{/m);
  assert.match(signal, /display: inline-flex/);
  assert.match(signal, /border-radius: \$radius-lg/);
  assert.match(signal, /padding-inline-start: /);
  assert.match(signal, /transition: background-color \$transition-base ease, border-color \$transition-base ease/);
});

test('each state is a shape: go a circle, soon a triangle, stop a square, off an empty ring', () => {
  assert.match(rules, /\$signal-tones: \(/);
  assert.match(rules, /@each \$state, \$tone in \$signal-tones/);
  for (const [state, shape] of [['go', 'circle'], ['soon', 'triangle'], ['stop', 'square']]) {
    assert.match(rules, new RegExp(`${state}: \\(${shape}, map-get\\(\\$status-tones, `), `${state} is a ${shape}`);
  }
  assert.match(rules, /\.ocs__signal--off\s*\{[^}]*@include status-mark\(circle, var\(--panel\), \$edge: var\(--field-border\)/);
});

test('the mark is two layers: an edge in the text colour, so the shape meets 3:1 by itself, and the tone inside', () => {
  assert.match(mark(), /\$edge: var\(--pref-text-color\)/);
  assert.match(mark(), /&::before\s*\{[^}]*background-color: \$edge/);
  assert.match(mark(), /&::after\s*\{[^}]*background-color: \$tone/);
  assert.match(mark(), /clip-path: polygon\(50% 0, 100% 100%, 0 100%\)/, 'the soon triangle');
  assert.match(rules, /\.ocs__screen \.ocs__signal\s*\{\s*@include screen-type\(row\)/);
});

test('the README shows every state with its word', () => {
  const example = OcsGrammar.example(OcsGrammar.section('Signal'));
  for (const state of ['go', 'soon', 'stop', 'off', 'live']) assert.match(example, new RegExp(`ocs__signal--${state}`));
});

test('a moment that just happened is a diamond in the live tone, edged like the others', () => {
  assert.match(rules, /live: \(diamond, map-get\(\$status-tones, live\)\)/);
  const diamond = mark().slice(mark().indexOf('$shape == diamond'));
  assert.match(diamond, /clip-path: polygon\(50% 0, 100% 50%, 50% 100%, 0 50%\)/);
  assert.match(diamond, /width: \$size \* 0\.64/, 'the fill is the edge scaled about its centre, so every side shows an edge');
});
