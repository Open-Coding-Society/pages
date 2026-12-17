// Captions (UI-DIRECTION 5.9): the last lines of what was said, under a speaker's picture or along
// the foot of a room screen. Run: node --test tests/ocs_captions.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('captions'));

OcsGrammar.registerBasics(test, {
  folder: 'captions', heading: 'Captions', shared: ['ocs__captions'], compiled: ['.ocs__captions > p'],
});

test('captions sit centred on the panel at a readable measure, in a heavy weight', () => {
  const captions = block(rules, /^\.ocs__captions\s*\{/m);
  assert.match(captions, /background-color: var\(--panel\)/);
  assert.match(captions, /border-radius: \$radius-lg/);
  assert.match(captions, /max-width: 42ch/);
  assert.match(captions, /margin-inline: auto/);
  assert.match(captions, /text-align: center/);
  assert.match(captions, /font-weight: 600/);
  assert.match(captions, /font-size: \$text-xl/);
  assert.match(rules, /\.ocs__captions > p\s*\{[^}]*overflow-wrap: anywhere/);
  assert.match(rules, /\.ocs__captions b\s*\{\s*font-weight: 800/, 'the speaker\'s name');
  assert.match(rules, /\.ocs__screen \.ocs__captions\s*\{\s*@include screen-type\(caption\)/);
});

test('captions never move: a new line replaces the old in place', () => {
  assert.doesNotMatch(rules, /\b(transition|animation)\s*:/);
});

test('the README says captions are not a live region', () => {
  const section = OcsGrammar.section('Captions');
  assert.match(OcsGrammar.example(section), /class="ocs__captions"/);
  assert.match(section, /not a live region/);
});
