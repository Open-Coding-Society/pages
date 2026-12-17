// Ink (UI-DIRECTION 5.11): where someone is pointing on a shared screen, a dot with a name that jumps
// to each new spot and fades when the pointer rests. Run: node --test tests/ocs_ink.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('ink'));

OcsGrammar.registerBasics(test, {
  folder: 'ink', heading: 'Ink', shared: ['ocs__ink'], compiled: ['.ocs__ink-dot[data-idle]'],
});

test('the ink layer covers the picture, takes no clicks and is a size container', () => {
  const ink = block(rules, /^\.ocs__ink\s*\{/m);
  assert.match(ink, /position: absolute/);
  assert.match(ink, /inset: var\(--ocs-ink-inset, 0\)/);
  assert.match(ink, /pointer-events: none/);
  assert.match(ink, /container-type: size/);
});

test('a dot sits where the kit puts it, as a share of the picture, and jumps rather than slides', () => {
  const dot = block(rules, /^\.ocs__ink-dot\s*\{/m);
  assert.match(dot, /translate: calc\(var\(--ocs-ink-x, 0\) \* 100cqw\) calc\(var\(--ocs-ink-y, 0\) \* 100cqh\)/);
  assert.doesNotMatch(dot, /transition: [^;]*translate/, 'no tween: a pointer jumps');
  assert.match(dot, /&::before\s*\{[^}]*background-color: var\(--pref-accent-color\)/);
  assert.match(dot, /&::before\s*\{[^}]*outline: [^;]*var\(--pref-text-color\)/);
  assert.match(rules, /\.ocs__ink-dot\[data-idle\]\s*\{\s*opacity: 0/);
  assert.match(dot, /transition: opacity \$transition-slow ease/);
  assert.match(rules, /\.ocs__screen \.ocs__ink-dot\s*\{\s*@include screen-type\(meta\)/);
});

test('the README shows a dot with its label and names the position variables', () => {
  const section = OcsGrammar.section('Ink');
  assert.match(OcsGrammar.example(section), /class="ocs__ink-dot"/);
  for (const name of ['--ocs-ink-x', '--ocs-ink-y', '--ocs-ink-inset', 'data-idle']) assert.ok(section.includes(name), name);
});
