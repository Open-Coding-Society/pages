// The answer pad (UI-DIRECTION 5.10, MOTION-DIRECTION 7.2): two to four big lettered keys a phone
// answers with, shown read-only on the room screen with the right answer revealed.
// Run: node --test tests/ocs_pad.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('pads'));

OcsGrammar.registerBasics(test, {
  folder: 'pads', heading: 'Pad', shared: ['ocs__pad'], compiled: ['.ocs__pad-key[aria-pressed="true"]'],
});

test('keys sit two across, thumb-sized, lettered, on the panel', () => {
  assert.match(block(rules, /^\.ocs__pad\s*\{/m), /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(rules, /\.ocs__pad--row\s*\{[^}]*grid-auto-flow: column/);
  const key = block(rules, /^\.ocs__pad-key\s*\{/m);
  assert.match(key, /min-height: 4rem/);
  assert.match(key, /border-radius: \$radius-xl/);
  assert.match(key, /border: 1px solid var\(--field-border\)/);
  assert.match(key, /background-color: var\(--panel\)/);
  assert.match(key, /touch-action: manipulation/);
  assert.match(rules, /\.ocs__pad-key > b\s*\{[^}]*inline-size: 1\.8em/);
});

test('keys can sit one under another, and a long word or a line of code breaks inside its key', () => {
  assert.match(rules, /\.ocs__pad--column\s*\{\s*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(block(rules, /^\.ocs__pad-key\s*\{/m), /overflow-wrap: anywhere/);
  assert.match(OcsGrammar.section('Pad'), /`ocs__pad--column`: the keys one under another/);
});

test('the picked key fills with the accent, the rest step back once locked, and the right one is ringed', () => {
  assert.match(block(rules, /\.ocs__pad-key\[aria-pressed="true"\]\s*\{/), /background-color: var\(--pref-accent-color\)/);
  assert.match(rules, /\.ocs__pad--locked \.ocs__pad-key:not\(\[aria-pressed="true"\]\)\s*\{\s*opacity: 0\.45/);
  assert.match(block(rules, /\.ocs__pad-key--right\s*\{/), /map-get\(\$status-tones, go\)/);
  assert.match(rules, /\.ocs__pad--show\s*\{[^}]*pointer-events: none/, 'the room screen\'s pad is read-only');
  assert.match(rules, /\.ocs__screen \.ocs__pad-key\s*\{\s*@include screen-type\(lead\)/);
});

test('a key that does nothing right now steps back, keeps its edge on hover and never gives', () => {
  const key = block(rules, /\.ocs__pad-key\[aria-disabled="true"\]\s*\{/);
  assert.match(key, /opacity: 0\.45/);
  assert.match(key, /cursor: default/);
  assert.match(key, /@include motion-hover\s*\{\s*border-color: var\(--field-border\)/);
  const press = OcsGrammar.rules(OcsGrammar.read('_sass/open-coding/mixins/_motion.scss'));
  assert.match(press, /&:active:not\(:disabled\):not\(\[aria-disabled="true"\]\)\s*\{\s*scale: \$scale/);
  const buttons = OcsGrammar.rules(OcsGrammar.read('_sass/open-coding/elements/buttons/_states.scss'));
  assert.match(buttons, /\.ocs__btn:disabled,\s*\.ocs__btn\[aria-disabled="true"\]\s*\{\s*opacity: 0\.5/);
  const css = OcsGrammar.compile();
  if (css) assert.match(css, /\.ocs__pad-key\[aria-disabled="true"\]\s*\{[^}]*opacity: 0\.45/);
});

test('keys press through ocs__btn--press, colour changes ease and focus shows a ring', () => {
  assert.match(OcsGrammar.example(OcsGrammar.section('Pad')), /class="ocs__pad-key ocs__btn--press"/);
  assert.match(block(rules, /^\.ocs__pad-key\s*\{/m), /&:focus-visible\s*\{\s*outline: 2px solid var\(--pref-accent-color\)/);
});

test('a picked key keeps page-coloured words on its accent fill when a theme is saved', () => {
  // The theme sheet makes every button inherit its colour with !important, so the fill pair lives
  // with the grammar's other accent fills in the theme file.
  const theme = OcsGrammar.read('_sass/open-coding/theme/user-preferences.scss');
  assert.match(theme, /\.ocs__btn\.accent\.fill,\s*\.ocs__pad-key\[aria-pressed="true"\]\s*\{\s*color: var\(--pref-bg-color\) !important;/);
});

test('the right answer keeps its tone over a pick, a locked pad and a key that does nothing right now', () => {
  const right = block(rules, /\.ocs__pad \.ocs__pad-key\.ocs__pad-key--right\s*\{/);
  assert.match(right, /background-color: color-mix\(in srgb, \$tone 14%, var\(--panel\)\)/);
  assert.match(right, /color: var\(--pref-text-color\)/, 'readable on the tint, not the picked fill');
  assert.match(right, /opacity: 1/);
  assert.ok(rules.indexOf('.ocs__pad .ocs__pad-key.ocs__pad-key--right') > rules.indexOf('.ocs__pad--locked .ocs__pad-key:not'),
    'after the locked rule, which has the same weight');
});
