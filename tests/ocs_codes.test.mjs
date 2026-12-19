// Join codes and QR codes (UI-DIRECTION 5.5): a code read across a room and typed on a phone, and a
// QR code a phone can scan from the back row. Run: node --test tests/ocs_codes.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('codes'));
// A scanner needs dark modules on a light tile with a quiet zone, in every theme.
// The QR code's tile and the code drawn on it keep white and black in every theme, for scanners.
const QR_TILE = /\.ocs__qr-code(?:\s*>\s*:is\(svg, img, canvas\))?\s*\{[^}]*\}/g;

OcsGrammar.registerBasics(test, {
  folder: 'codes', heading: 'Codes', shared: ['ocs__code', 'ocs__qr'], compiled: ['.ocs__qr-code', '.ocs__code > b'],
  except: QR_TILE,
});

test('a code is large, heavy, spaced, uppercase and tabular with slashed zeros, in groups', () => {
  const code = block(rules, /^\.ocs__code\s*\{/m);
  assert.match(code, /display: flex/);
  assert.match(code, /font-weight: 800/);
  assert.match(code, /letter-spacing: 0\.08em/);
  assert.match(code, /font-variant-numeric: tabular-nums slashed-zero/);
  assert.match(code, /text-transform: uppercase/);
  assert.match(code, /font-size: \$text-xxl \* 1\.5/);
  assert.match(rules, /\.ocs__screen \.ocs__code\s*\{\s*@include screen-type\(figure\)/);
  assert.match(rules, /\.ocs__code > b\s*\{/, 'each group is a <b>');
});

test('the QR code is a square white tile with dark modules and a quiet zone, in every theme', () => {
  const tile = rules.match(/\.ocs__qr-code\s*\{[^}]*\}/)[0];
  assert.match(tile, /background-color: white/);
  assert.match(tile, /color: black/);
  assert.match(tile, /aspect-ratio: 1/);
  assert.match(tile, /padding: /);
  assert.match(rules, /\.ocs__screen \.ocs__qr-code\s*\{[^}]*inline-size: min\(36vh, 20vw\)/);
  assert.match(rules, /@media \(max-width: \$breakpoint-mobile\)\s*\{\s*\.ocs__screen \.ocs__qr-code\s*\{\s*inline-size: min\(36vh, 50vw\);/,
    'a screen opened on a phone stacks, so the QR takes half its width instead of a fifth');
  // A preset theme recolours spans and divs with !important, so a code drawn in currentColor
  // takes black from the element itself.
  assert.match(rules, /\.ocs__qr-code > :is\(svg, img, canvas\)\s*\{[^}]*color: black;/);
  assert.match(block(rules, /^\.ocs__qr\s*\{/m), /display: grid/);
});

test('a new code fades in on its own, never rising more than a hair', () => {
  assert.match(rules, /@starting-style/);
  assert.match(rules, /translate: 0 calc\(var\(--ocs-rise\) \* 0\.4\)/, 'a tenth of an em, and none under reduced motion');
});

test('the README shows the code in groups and a QR code with its caption', () => {
  const example = OcsGrammar.example(OcsGrammar.section('Codes'));
  assert.match(example, /<p class="ocs__code"[^>]*><b>/);
  assert.match(example, /<figure class="ocs__qr">/);
  assert.match(example, /<figcaption>/);
});
