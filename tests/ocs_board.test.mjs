// The ocs__board grammar element: a departure board, one row per thing in fixed columns, read at a
// glance from across a room (UI-DIRECTION 5.2, MOTION-DIRECTION 6). These tests read the Sass and
// the README the way tests/ocs_ticker.test.mjs does.
// Run: node --test tests/ocs_board.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const source = OcsGrammar.folder('boards');
const rules = OcsGrammar.rules(source);
const section = OcsGrammar.section('Board');
const example = OcsGrammar.example(section);

test('the grammar imports the board, and it writes only theme colours', () => {
  OcsGrammar.assertImported('boards');
  OcsGrammar.assertThemeColoursOnly(rules, 'elements/boards');
});

test('every row lays out time, what, where and an end cell in the same columns', () => {
  // Times are short words ("Today", "10:00"); where gives way to what, at most a quarter of the
  // board, so a TV's what column keeps the room.
  assert.match(rules, /\$board-columns: minmax\(3em, max-content\) minmax\(0, 1fr\) fit-content\(25%\) max-content;/);
  const row = block(rules, /\.ocs__board \.ocs__board-row\s*\{/);
  assert.match(row, /grid-template-columns: \$board-columns;\s*grid-template-columns: subgrid;/, 'subgrid lines the columns up, with a per-row fallback');
  assert.match(row, /padding: \$board-row-padding/);
  assert.match(rules, /\$board-row-padding: 0\.45em 0\.6em;/);
  assert.match(row, /border-radius: \$radius-md/);
  assert.match(block(rules, /^\.ocs__board\s*\{/m), /gap: \$board-row-gap/);
  assert.match(rules, /\$board-row-gap: 0\.2em;/);
  assert.doesNotMatch(block(rules, /^\.ocs__board\s*\{/m), /background|border:/, 'the board has no surface of its own');
});

test('on a phone each row folds into two lines: what and end, then time and where', () => {
  const phone = block(rules, /@media \(max-width: \$breakpoint-mobile\)/);
  assert.match(phone, /grid-template-areas: "what what end" "time where where";/);
});

test('in a narrow box each row folds the same way, by the board\'s own width', () => {
  assert.match(block(rules, /^\.ocs__board\s*\{[^}]*container-type/m), /container-type: inline-size;\s*container-name: ocs-board;/);
  const narrow = block(rules, /@container ocs-board \(max-width: 26rem\)/);
  assert.match(narrow, /grid-template-areas: "what what end" "time where where";/);
  assert.match(narrow, /\.ocs__board-end\s*\{\s*grid-area: end;/);
  assert.match(section, /size container \(`ocs-board`\)/, 'the README says a board folds in a narrow box');
});

test('a board whose rows end in actions gives them their own line when it folds, so what keeps the width', () => {
  const folds = [block(rules, /@media \(max-width: \$breakpoint-mobile\)/), block(rules, /@container ocs-board \(max-width: 26rem\)/)];
  for (const fold of folds) {
    assert.match(fold, /\.ocs__board--actions \.ocs__board-row\s*\{\s*grid-template-columns: max-content minmax\(0, 1fr\);\s*grid-template-areas: "what what" "time where" "end end";/);
    assert.match(fold, /\.ocs__board--actions \.ocs__board-end\s*\{\s*justify-self: start;/);
    assert.ok(fold.indexOf('.ocs__board--actions .ocs__board-row') > fold.indexOf('.ocs__board .ocs__board-row'), 'after the plain fold, which it overrides');
  }
  assert.match(section, /`ocs__board--actions`: a board whose rows end in actions/);
});

test('the now row carries the now edge and a 12% accent tint; next steps up; done rows step back', () => {
  assert.match(rules, /\$board-edge: 0\.25em;/);
  assert.match(block(rules, /\.ocs__board \.ocs__board-row\s*\{/), /border-inline-start: \$board-edge solid transparent/, 'every row keeps the edge\'s room, so the columns don\'t jump');
  const now = block(rules, /\.ocs__board \.ocs__board-row--now\s*\{/);
  assert.match(now, /border-inline-start-color: var\(--pref-accent-color\)/);
  assert.match(now, /background-color: \$board-tint/);
  assert.match(rules, /\$board-tint: color-mix\(in srgb, var\(--pref-accent-color\) 12%, var\(--panel\)\);/);
  assert.match(block(rules, /\.ocs__board \.ocs__board-row--next\s*\{/), /background-color: var\(--panel-mid\)/);
  // A preset forces li text, so a done row colours its parts.
  assert.match(block(rules, /\.ocs__board-row--done :is\(\.ocs__board-time, \.ocs__board-what, \.ocs__board-where\)/), /color: var\(--text-muted\)/);
});

test('the parts: tabular times, a what that wraps on pages and keeps one line on a TV, a muted where', () => {
  assert.match(block(rules, /^\.ocs__board-time\s*\{/m), /font-variant-numeric: tabular-nums[\s\S]*white-space: nowrap/);
  assert.match(block(rules, /^\.ocs__board-what\s*\{/m), /overflow-wrap: anywhere/);
  assert.match(rules, /\.ocs__screen \.ocs__board-what\s*\{[^}]*@extend \.ocs__truncate/);
  assert.match(block(rules, /^\.ocs__board-where\s*\{/m), /font-style: normal[\s\S]*color: var\(--text-muted\)/);
  // Accent text on the now row's accent tint falls under 4.5:1 in most presets, so a board link
  // keeps the row's text colour and shows it is a link with an accent underline.
  const link = block(rules, /^a\.ocs__board-what\s*\{/m);
  assert.match(link, /color: inherit/);
  assert.match(link, /text-decoration-color: var\(--pref-accent-color\)/);
  assert.match(link, /&:focus-visible\s*\{\s*outline: 2px solid var\(--pref-accent-color\);\s*outline-offset: 2px;/);
  assert.match(block(rules, /^\.ocs__board-more\s*\{/m), /color: var\(--text-muted\)/);
});

test('in a screen, rows read at row size, the now row\'s what at lead, times and places a step smaller', () => {
  assert.match(rules, /\.ocs__screen \.ocs__board-row--now \.ocs__board-what\s*\{\s*@include screen-type\(lead\)/);
  assert.match(rules, /\.ocs__screen \.ocs__board-time,\s*\.ocs__screen \.ocs__board-where\s*\{\s*font-size: 0\.875em/);
  assert.match(rules, /\.ocs__screen \.ocs__board-more\s*\{\s*@include screen-type\(meta\)/);
});

test('changed cells rise on pages and flap on a TV, staggered, through the shared motion-change mixin', () => {
  assert.match(rules, /\.ocs__board \[data-changed\]\s*\{\s*@include motion-change;/);
  const change = block(OcsGrammar.rules(OcsGrammar.read('_sass/open-coding/mixins/_motion.scss')), /@mixin motion-change\b/);
  assert.match(change, /animation: ocs-rise-in \$transition-base \$ease-out backwards;/, 'pages: rises (--ocs-rise is 0 under reduced motion)');
  assert.match(change, /@include motion-stagger\(\$motion-stagger, \$max, animation-delay, var\(--ocs-delay, 0ms\)\)/);
  assert.match(change, /\.ocs__screen &\s*\{\s*@media \(prefers-reduced-motion: no-preference\)\s*\{[\s\S]*animation: ocs-flap-in \$motion-flap \$ease-out backwards;\s*animation: ocs-flap-in \$motion-flap \$ease-snap backwards;/,
    'a TV flaps (a lite TV too: MOTION 9.4 keeps single flips), unless asked for less motion');
  assert.doesNotMatch(change, /motion-full/);
  OcsGrammar.assertReducedMotion(rules, 'elements/boards');
  OcsGrammar.assertNoLoops(rules, 'elements/boards');
});

// MOTION-DIRECTION: the now row changes at once on pages and laptops, and its tint crosses over
// 200ms on a TV; a fresh row's tint settles over 1.2s. Both end on the plain row, so the fresh tint
// lives on a layer of its own (motion-land's $layer) and each keeps its own timing.
test('the now row changes at once on a page and crosses over 200ms on a screen', () => {
  assert.doesNotMatch(block(rules, /^\.ocs__board \.ocs__board-row\s*\{/m), /transition:/);
  assert.match(block(rules, /^\.ocs__screen \.ocs__board-row\s*\{/m), /transition: background-color \$transition-base ease, border-color \$transition-base ease;/);
});

test('a fresh row lands, and its tint settles over 1.2s on a layer of its own', (t) => {
  assert.match(block(rules, /^\.ocs__board \.ocs__board-row\s*\{/m), /@include motion-land\(\$layer: true\);/);
  assert.doesNotMatch(rules, /motion-land\(\$settle: null\)/);
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.match(css, /\.ocs__board \.ocs__board-row::after \{[^}]*z-index: -1;[^}]*opacity: 0;[^}]*transition: opacity 1\.2s ease;/);
  assert.match(css, /\.ocs__board \.ocs__board-row\[data-fresh\]::after \{\s*opacity: 1;/);
  assert.match(css, /\.ocs__board \.ocs__board-row \{[^}]*position: relative;[^}]*isolation: isolate;/);
  assert.doesNotMatch(css, /\.ocs__board \.ocs__board-row\[data-fresh\] \{[^}]*background-color/, 'the row\'s own colour is left to the now row');
});

test('a TV board\'s edge is its own element so it can travel', () => {
  const edge = block(rules, /^\.ocs__board-edge\s*\{/m);
  assert.match(edge, /view-transition-name: ocs-now-edge/);
  assert.match(edge, /position: absolute/);
  assert.match(rules, /\.ocs__board--edge \.ocs__board-row--now\s*\{\s*border-inline-start-color: transparent/, 'the edge element replaces the border');
  assert.match(rules, /@include motion-leave/);
});

test('hover is a 6% text tint on rows that open something, for fine pointers only', () => {
  const hover = block(rules, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(hover, /\.ocs__board-row(:not\([^)]*\))*:has\(> a\.ocs__board-what\):hover\s*\{\s*background-color: \$board-hover/);
  assert.match(rules, /\$board-hover: color-mix\(in srgb, var\(--pref-text-color\) 6%, transparent\);/);
});

test('the README shows a board with one now row, documents every class and says why it isn\'t a ticker', () => {
  assert.match(example, /<ol class="ocs__board"/);
  assert.equal((example.match(/ocs__board-row--now/g) || []).length, 1, 'one now row');
  assert.match(example, /aria-current="true"/);
  for (const name of OcsGrammar.publicClasses(source)) assert.ok(section.includes(`\`${name.slice(1)}\``), `README documents ${name}`);
  assert.match(section, /ocs__ticker/);
  assert.match(section, /TickerItems/);
  assert.match(section, /6 rows/);
  assert.ok(OcsGrammar.sharedRow('ocs__board'), 'a Shared pieces row');
});

test('the board compiles with Ruby Sass 3.7.4', (t) => {
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.match(css, /\.ocs__board \.ocs__board-row \{[^}]*grid-template-columns: subgrid;/);
  assert.match(css, /\.ocs__screen \.ocs__board-what/);
});

test('a grid cell can hold the now edge along its start, so the edge can mark a tile on a TV', () => {
  const grids = OcsGrammar.rules(OcsGrammar.read('_sass/open-coding/elements/grids/_main.scss'));
  assert.match(block(grids, /^\.ocs__grid-cell--edge\s*\{/m), /position: relative/);
  const edge = block(grids, /^\.ocs__grid-cell--edge > \.ocs__board-edge\s*\{/m);
  assert.match(edge, /inset-inline-start: -1px/, 'over the cell\'s border');
  assert.match(edge, /border-radius: \$radius-md 0 0 \$radius-md/);
  assert.match(section, /`ocs__grid-cell--edge`/);
});

test('a call\'s panel slot whose panels all hide takes no room', () => {
  const containers = OcsGrammar.rules(OcsGrammar.read('_sass/open-coding/elements/containers/common.scss'));
  assert.match(containers, /\.ocs__stack\[data-call-slot\]:not\(:has\(> :not\(\[hidden\]\)\)\)\s*\{\s*display: none;/);
});
