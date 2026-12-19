// Panes (UI-DIRECTION 5.7, MOTION-DIRECTION 5.5): one, two or four shared screens or cameras side by
// side on a room display, each whole and labelled. Run: node --test tests/ocs_panes.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('panes'));

OcsGrammar.registerBasics(test, {
  folder: 'panes', heading: 'Panes', shared: ['ocs__panes'], compiled: ['.ocs__panes--4', '.ocs__pane-media'],
});

test('panes fill the space left in a grid of one, two or four that rows can shrink', () => {
  const panes = block(rules, /^\.ocs__panes\s*\{/m);
  assert.match(panes, /display: grid/);
  assert.match(panes, /min-height: 0/);
  assert.match(panes, /grid-auto-rows: minmax\(0, 1fr\)/);
  assert.match(rules, /\.ocs__panes--2\s*\{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(rules, /\.ocs__panes--4\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(rules, /@media \(max-width: \$breakpoint-mobile\)[\s\S]*grid-template-columns: minmax\(0, 1fr\)/, 'phones stack');
});

test('a pane is a figure: the picture kept whole on the panel, the label under it', () => {
  const pane = block(rules, /^\.ocs__pane\s*\{/m);
  assert.match(pane, /margin: 0/);
  assert.match(pane, /grid-template-rows: minmax\(0, 1fr\) auto/);
  assert.match(pane, /overflow: hidden/);
  assert.match(pane, /border-radius: \$radius-lg/);
  assert.match(pane, /background-color: var\(--panel\)/);
  assert.match(block(rules, /^\.ocs__pane-media\s*\{/m), /object-fit: contain/);
  const label = block(rules, /^\.ocs__pane-label\s*\{/m);
  assert.match(label, /color: var\(--text-muted\)/);
  assert.match(rules, /\.ocs__pane-label > b\s*\{\s*color: var\(--pref-text-color\)/);
  assert.match(rules, /\.ocs__screen \.ocs__pane-label\s*\{\s*@include screen-type\(meta\)/);
  assert.match(rules, /\.ocs__pane--waiting/);
});

test('a new pane grows in, a picture fades up when it arrives, and both join the pane view transitions', () => {
  const pane = block(rules, /^\.ocs__pane\s*\{/m);
  assert.match(pane, /view-transition-class: ocs-pane/);
  assert.match(pane, /@starting-style\s*\{\s*opacity: 0;\s*scale: var\(--ocs-enter-scale\);/);
  assert.match(rules, /\.ocs__pane-media\s*\{[^}]*transition: opacity 0\.25s \$ease-out/);
});

// A pane's view-transition name follows the person it shows, so it is set at run time. The guard
// (tests/ocs_grammar_guard.test.mjs) lets the calls system write only --ocs-* custom properties,
// so the name comes in through one and the grammar turns it into the pane's view-transition-name.
test('a pane takes its view-transition name from --ocs-pane-name, which the kit sets', () => {
  const pane = block(rules, /^\.ocs__pane\s*\{/m);
  assert.match(pane, /view-transition-name: var\(--ocs-pane-name, none\);/);
  const section = OcsGrammar.section('Panes');
  assert.match(section, /--ocs-pane-name/);
  assert.match(section, /setProperty\('--ocs-pane-name', 'ocs-pane-<id>'\)/);
  assert.doesNotMatch(section, /\(`view-transition-name: ocs-pane-<id>`\)/);
});

test('the README shows two panes, one waiting for its picture', () => {
  const example = OcsGrammar.example(OcsGrammar.section('Panes'));
  assert.match(example, /class="ocs__panes ocs__panes--2"/);
  assert.match(example, /<figure class="ocs__pane"/);
  assert.match(example, /ocs__pane--waiting/);
  assert.match(example, /<figcaption class="ocs__pane-label">/);
});
