// Tabs that are links mark the open one with aria-current="page", drawn as aria-selected draws a tab.
// Run: node --test tests/ocs_tabs.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('tabs'));
const declarations = (rule) => rule.slice(rule.indexOf('{') + 1, rule.lastIndexOf('}')).trim().split(/\s*\n\s*/);

test('the open link tab is drawn as the selected tab is', () => {
  const current = block(rules, /^\.ocs__tabs-btn\[aria-current="page"\]\s*\{/m);
  assert.deepEqual(declarations(current), declarations(block(rules, /&\[aria-selected="true"\]\s*\{/)));
  assert.ok(rules.indexOf(current) > rules.lastIndexOf('[data-call] .ocs__tabs-btn'), 'after the call rule it ties with');
});

test('the README documents it, and it compiles', (t) => {
  assert.match(OcsGrammar.section('Tabs'), /`aria-current="page"`/);
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.ok(css.includes('.ocs__tabs-btn[aria-current="page"] {'));
});
