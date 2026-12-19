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

test('chapters: each item has its edge on its start side and folds by the room the readout has', () => {
  assert.match(block(rules, /^\.ocs__readout--chapters\s*\{/m), /container-type: inline-size;\s*container-name: ocs-readout/);
  const item = block(rules, /^\.ocs__readout--chapters > \.ocs__readout-item\s*\{/m);
  assert.match(item, /position: relative/);
  assert.match(item, /flex: 1 1 100%/, 'one across in a narrow box');
  assert.match(item, /padding-inline: \$spacing-md \$spacing-xxs/, 'room on the start side for the edge');
  assert.match(item, /@include motion-land;/);
  assert.match(rules, /@container ocs-readout \(min-width: 26rem\)\s*\{\s*\.ocs__readout--chapters > \.ocs__readout-item\s*\{\s*flex-basis: calc\(50% - #\{\$spacing-sm\}\)/);
  assert.match(rules, /@container ocs-readout \(min-width: 52rem\)\s*\{\s*\.ocs__readout--chapters > \.ocs__readout-item\s*\{\s*flex-basis: calc\(25% - #\{\$spacing-sm\}\)/);
  const edge = block(rules, /^\.ocs__readout--chapters > \.ocs__readout-item::before\s*\{/m);
  assert.match(edge, /inset-block: 0;\s*inset-inline-start: 0/);
  assert.match(edge, /background-color: color-mix\(in srgb, var\(--pref-accent-color\) 40%, var\(--panel\)\)/, 'quiet at rest');
  assert.match(edge, /transform-origin: 50% 0/, 'it grows down from its top');
});

test('chapters: the edge takes the accent for news and the status tones for a warning or a failure', () => {
  assert.match(rules, /\.ocs__readout-item\[data-edge\]::before,\s*\.ocs__readout--chapters > \.ocs__readout-item\[data-tone="good"\]::before\s*\{\s*background-color: map-get\(\$status-tones, live\)/);
  assert.match(rules, /\.ocs__readout-item\[data-tone="warn"\]::before\s*\{\s*background-color: map-get\(\$status-tones, warn\)/);
  assert.match(rules, /\.ocs__readout-item\[data-tone="bad"\]::before\s*\{\s*background-color: map-get\(\$status-tones, bad\)/);
});

test('chapters land a scene step apart, the one with news grows its edge, and a figure flaps once (MOTION 5.11)', () => {
  assert.match(rules, /\.ocs__readout--chapters > \.ocs__readout-item\[data-fresh="landing"\]\s*\{\s*animation-delay: calc\(var\(--ocs-stagger-index, 0\) \* #\{\$motion-stagger-scene\}\)/);
  const grow = block(rules, /^\.ocs__readout--chapters > \.ocs__readout-item\[data-edge\]\[data-fresh="landing"\]::before\s*\{/m);
  assert.match(grow, /animation: ocs-edge-grow \$motion-reveal \$ease-out backwards/);
  const flap = block(rules, /^\.ocs__readout--chapters \.ocs__flap-cell\[data-changed\]\s*\{/m);
  assert.match(flap, /@include motion-full\s*\{\s*animation: ocs-flap-in \$motion-flap \$ease-out backwards;\s*animation: ocs-flap-in \$motion-flap \$ease-snap backwards/, 'a flap on a page too, never under lite or reduced motion');
  assert.match(flap, /@include motion-stagger\(\$motion-stagger-flap, 12, animation-delay, var\(--ocs-delay, 0ms\)\)/, 'after its chapter lands');
  assert.match(rules, /@include motion-reduce\s*\{\s*\.ocs__readout--chapters > \.ocs__readout-item\[data-edge\]\[data-fresh="landing"\]::before\s*\{\s*animation: none/);
});

test('a note under a figure is body text: a sentence or a short list, never a number', () => {
  const note = block(rules, /^\.ocs__readout-item > \.ocs__readout-note\s*\{/m);
  assert.match(note, /margin: 0/);
  assert.match(note, /font-size: \$text-md/);
  assert.match(note, /font-variant-numeric: normal/);
  assert.match(note, /font-weight: 400/);
  assert.match(note, /overflow-wrap: anywhere/, 'a long title breaks instead of running past its chapter');
  assert.match(block(rules, /^\.ocs__readout-note > ul\s*\{/m), /list-style: none/);
});

test('the README shows chapters with an edge, a tone and a note, and Shared pieces names what they reuse', () => {
  const section = OcsGrammar.section('Readout');
  assert.match(section, /<dl class="ocs__readout ocs__readout--chapters">/);
  assert.match(section, /data-edge/);
  assert.match(section, /data-tone="bad"/);
  assert.match(section, /<dd class="ocs__readout-note">/);
  assert.match(OcsGrammar.sharedRow('ocs__readout'), /motion-land/);
  assert.match(OcsGrammar.sharedRow('ocs__readout'), /\$status-tones/);
});

test('chapters compile to a size container query and an edge per item', (t) => {
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.match(css, /@container ocs-readout \(min-width: 26rem\)/);
  assert.ok(css.includes('.ocs__readout--chapters > .ocs__readout-item[data-edge]::before'));
  return undefined;
});

test('the README shows a readout as a description list', () => {
  const example = OcsGrammar.example(OcsGrammar.section('Readout'));
  assert.match(example, /<dl class="ocs__readout/);
  assert.match(example, /<dt>/);
  assert.match(example, /<dd>/);
});
