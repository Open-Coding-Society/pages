// Print (UI-DIRECTION 6.17): cards and sheets a teacher prints, in ink on paper whatever theme is on
// screen. Run: node --test tests/ocs_print.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('print'));

OcsGrammar.registerBasics(test, {
  folder: 'print', heading: 'Print', shared: ['ocs__print'], compiled: ['.ocs__print-card', '.ocs__print-edge--left'],
});

test('in print the theme turns into paper and ink, so a dark theme prints dark ink on white', () => {
  const print = block(rules, /@media print\s*\{/);
  for (const name of ['--pref-bg-color', '--panel', '--panel-mid', '--ui-bg']) assert.match(print, new RegExp(`${name}: Canvas;`));
  for (const name of ['--pref-text-color', '--text-muted', '--field-border', '--pref-accent-color']) {
    assert.match(print, new RegExp(`${name}: CanvasText;`));
  }
});

test('cards keep whole on a page, and answer cards carry a number and a letter on each edge', () => {
  assert.match(block(rules, /^\.ocs__print-card\s*\{/m), /break-inside: avoid/);
  assert.match(rules, /\.ocs__print-sheet\s*\{[^}]*display: grid/);
  for (const edge of ['top', 'right', 'bottom', 'left']) assert.match(rules, new RegExp(`\\.ocs__print-edge--${edge}\\s*\\{`));
  assert.match(rules, /\.ocs__print-edge--right\s*\{[^}]*rotate: 90deg/, 'each letter reads from its own edge');
});

test('the README shows an answer card', () => {
  const example = OcsGrammar.example(OcsGrammar.section('Print'));
  assert.match(example, /class="ocs__print-card ocs__print-card--answer"/);
  assert.match(example, /ocs__print-edge--top/);
});

test('inside a printed sheet the ink beats a saved theme, which colours text with !important', () => {
  const print = block(rules, /@media print\s*\{/);
  assert.match(print, /html\.user-theme-active \.ocs__print :is\(h1, h2, h3, h4, h5, h6, p, li, span, div\)\s*\{\s*color: CanvasText !important;/);
});

test('a QR code on a card shrinks to fit a narrow card', () => {
  assert.match(rules, /\.ocs__print-card \.ocs__qr-code\s*\{\s*inline-size: min\(12rem, 100%\);/);
});
