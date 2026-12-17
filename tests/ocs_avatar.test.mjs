// The empty avatar (UI-DIRECTION 5.2): a seat nobody has taken yet, a quiet ring with no tint.
// Run: node --test tests/ocs_avatar.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.read('_sass/open-coding/elements/avatars/_main.scss'));

test('an empty avatar is a field-border ring with no tint and muted letters', () => {
  const empty = block(rules, /\.ocs__avatar--empty\s*\{/);
  assert.match(empty, /border-color: var\(--field-border\)/);
  assert.match(empty, /background-color: transparent/);
  assert.match(empty, /color: var\(--text-muted\)/);
  OcsGrammar.assertThemeColoursOnly(rules, 'elements/avatars');
});

test('the README documents the empty avatar, and it compiles', (t) => {
  assert.match(OcsGrammar.section('Avatars'), /`ocs__avatar--empty`/);
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.ok(css.includes('.ocs__avatar--empty'));
});
