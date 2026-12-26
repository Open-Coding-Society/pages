// Buttons that read as links, and the tight row of small ones.
// Run: node --test tests/ocs_buttons.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('buttons'));

test('a link button has no box, takes the size of the words around it and wraps with them', () => {
  const link = block(rules, /^\.ocs__btn\.ocs__btn--link\s*\{/m);
  assert.match(link, /height: auto;\s*padding: 0;\s*border: 0;\s*background: none;/);
  assert.match(link, /font: inherit;/);
  assert.match(link, /text-decoration: underline;/);
  assert.match(link, /color: var\(--ocs-btn-tone\) !important;/, 'a preset makes every button inherit its colour');
  OcsGrammar.assertThemeColoursOnly(link, 'buttons/link.scss');
});

test('the open one is underlined heavily, not marked by colour alone', () => {
  const open = block(rules, /&\[aria-current\]:not\(\[aria-current="false"\]\)\s*\{/);
  assert.match(open, /text-decoration-thickness: 3px;/);
});

test('a tight row closes the gap of a row of links', () => {
  assert.match(block(rules, /^\.ocs__links--tight\s*\{/m), /gap: 0\.25rem;/);
  assert.ok(rules.indexOf('.ocs__links--tight') > rules.indexOf('.ocs__links {'), 'after the gap it changes');
});

test('the README documents both, and they compile', (t) => {
  const section = OcsGrammar.section('Buttons and links');
  assert.match(section, /`ocs__btn--link`/);
  assert.match(section, /`ocs__links--tight`/);
  assert.ok(OcsGrammar.sharedRow('ocs__btn--link'));
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  // .ocs__btn:hover weighs the same as the class and loads again after it, so the hover says it again.
  assert.match(css, /\.ocs__btn\.ocs__btn--link:hover[^{]*\{[^}]*background: none;[^}]*transform: none;/);
  assert.match(css, /\.ocs__btn\.ocs__btn--link::after[^{]*\{[^}]*inset: -12px 0;/);
  assert.ok(css.includes('.ocs__links--tight {'));
});
