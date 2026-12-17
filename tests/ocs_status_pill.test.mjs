// Live and waiting status pills (UI-DIRECTION 5.2): a filled dot for live, an empty ring for waiting,
// each edged in the text colour so the mark meets 3:1 by itself in every theme.
// Run: node --test tests/ocs_status_pill.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.read('_sass/open-coding/elements/capstone/status-pills.scss'));

test('a live pill leads with a filled dot in the accent, edged in the text colour', () => {
  const live = block(rules, /\.ocs__status-pill--live::before\s*\{/);
  assert.match(live, /border-radius: 50%/);
  assert.match(live, /background-color: var\(--pref-accent-color\)/);
  assert.match(live, /outline: [^;]*solid var\(--pref-text-color\)/);
  assert.match(live, /animation: ocs-dot-fill 0\.24s \$ease-out backwards/, 'the dot fills as the pill goes live');
});

test('a waiting pill leads with an empty ring in the warn tone, edged in the text colour', () => {
  const waiting = block(rules, /\.ocs__status-pill--waiting::before\s*\{/);
  assert.match(waiting, /border: 0\.12em solid map-get\(\$status-tones, warn\)/);
  assert.match(waiting, /background-color: transparent/);
  assert.match(waiting, /outline: [^;]*solid var\(--pref-text-color\)/);
});

test('the dot only fades in under reduced motion, and the pills write only theme colours', () => {
  OcsGrammar.assertReducedMotion(rules, 'capstone/status-pills.scss');
  assert.match(rules, /@include motion-reduce\s*\{[\s\S]*ocs-fade-in/);
  OcsGrammar.assertThemeColoursOnly(rules, 'capstone/status-pills.scss');
});

test('the README documents both and how to pair them with a tone', (t) => {
  const readme = OcsGrammar.read('_sass/open-coding/README.md');
  assert.match(readme, /`ocs__status-pill--live`/);
  assert.match(readme, /`ocs__status-pill--waiting`/);
  assert.match(readme, /ocs__status-pill--good ocs__status-pill--live/);
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.ok(css.includes('.ocs__status-pill--waiting::before'));
});
