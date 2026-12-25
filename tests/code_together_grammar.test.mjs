// Code together's grammar: the diff (a pull request's lines as text), the walkthrough's layout, a live
// site on a room screen, a countdown in a screen's overlay, a board on a screen and the dock's line.
// The diff's tints against every theme preset are in tests/theme_contrast.test.mjs.
// Run: node --test tests/code_together_grammar.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { read, rules: strip, block } = OcsGrammar;

// The diff's one move is motion-land, whose reduced-motion branch is in the mixin itself, so the diff's
// own Sass has none: the basics are checked here, with that branch read from the mixin.
test('the grammar imports diffs/ and the README documents it', () => {
  OcsGrammar.assertImported('diffs');
  const section = OcsGrammar.section('Diff');
  assert.ok(section, 'the README has a "### Diff" section');
  const classes = OcsGrammar.publicClasses(OcsGrammar.folder('diffs'));
  assert.ok(classes.length >= 14, 'elements/diffs lists its classes under "Public grammar:"');
  for (const name of classes) assert.ok(section.includes(`\`${name.slice(1)}\``), `README Diff documents ${name}`);
});

test('diffs/ writes only theme colours, moves only cheap, named properties and lands gently when asked', () => {
  const rules = strip(OcsGrammar.folder('diffs'));
  OcsGrammar.assertThemeColoursOnly(rules, 'elements/diffs');
  OcsGrammar.assertTransitionsListed(rules, 'elements/diffs');
  OcsGrammar.assertNoLoops(rules, 'elements/diffs');
  assert.doesNotMatch(rules, /\banimation(-name)?\s*:|@keyframes|transition\s*:/, 'its only move is motion-land');
  const land = block(strip(read('_sass/open-coding/mixins/_motion.scss')), /@mixin motion-land\(/);
  assert.match(land, /@include motion-reduce\s*\{\s*&\[data-fresh="landing"\]\s*\{\s*animation: ocs-fade-in/, 'motion-land fades under reduced motion');
});

test('diffs/ compiles with Ruby Sass 3.7.4', (t) => {
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  for (const selector of ['.ocs__diff-line--added', '.ocs__diff-line--selected .ocs__diff-number', '.ocs__screen .ocs__diff--room .ocs__diff-numbers', '.ocs__diff[data-fresh="landing"]']) {
    assert.ok(css.includes(selector), `the compiled grammar has ${selector}`);
  }
});

OcsGrammar.registerBasics(test, {
  folder: 'walks',
  heading: 'Walk',
  compiled: ['.ocs__walk-layout', '@container ocs-walk (min-width: 44rem)'],
});

const diff = strip(OcsGrammar.folder('diffs'));
const walk = strip(OcsGrammar.folder('walks'));

test('a diff line keeps one row of four columns, its sign beside its numbers, its code keeping its spaces', () => {
  const line = block(diff, /^\.ocs__diff-line\s*\{/m);
  assert.match(line, /grid-template-columns: \[numbers\] \$diff-numbers \[note\] 2\.5ch \[sign\] 2ch \[code\] minmax\(0, 1fr\);/);
  assert.match(line, /> \*\s*\{\s*grid-row: 1;/, 'a part never wraps to a row of its own');
  assert.match(block(diff, /^\.ocs__diff-code\s*\{/m), /white-space: pre-wrap;/);
  assert.match(block(diff, /^\.ocs__diff-sign\s*\{/m), /font-weight: 800;/);
});

test('added and removed lines take the go and bad tones at 12%, and the chosen line never stacks a tint on them', () => {
  assert.match(diff, /\$diff-tone: 12%;/);
  assert.match(block(diff, /^\.ocs__diff-line--added\s*\{/m), /color-mix\(in srgb, #\{map-get\(\$status-tones, go\)\} #\{\$diff-tone\}, var\(--panel\)\)/);
  assert.match(block(diff, /^\.ocs__diff-line--removed\s*\{/m), /color-mix\(in srgb, #\{map-get\(\$status-tones, bad\)\} #\{\$diff-tone\}, var\(--panel\)\)/);
  const selected = block(diff, /^\.ocs__diff-line--selected\s*\{/m);
  assert.match(selected, /\.ocs__diff-number\s*\{\s*color: var\(--pref-text-color\);/, 'its numbers in the text colour');
  const highlight = block(selected, /&::before\s*\{/);
  assert.match(highlight, /border-inline-start: \$listing-edge solid var\(--pref-accent-color\);/, 'the accent edge');
  assert.match(highlight, /background-color: color-mix\(in srgb, var\(--pref-accent-color\) \$diff-tone, transparent\);/, 'the 12% tint, over the diff\'s panel');
  assert.match(diff, /\.ocs__diff-line--added\.ocs__diff-line--selected::before,\s*\.ocs__diff-line--removed\.ocs__diff-line--selected::before\s*\{\s*background-color: transparent;/,
    'a tone wins: only the edge marks an added or removed line');
  assert.match(block(diff, /^\.ocs__diff-line\s*\{/m), /border-inline-start: \$listing-edge solid transparent;/, 'the listing\'s 0.25em edge');
});

// A follower's view Settles the highlight from the last line to the presenter's (call-walkthrough.js animates the
// ::before alone), so the highlight is its own layer under the line's code and the line sits over its neighbours.
test('the chosen line\'s highlight is a layer of its own under its code, so it can travel while no code moves', () => {
  const selected = block(diff, /^\.ocs__diff-line--selected\s*\{/m);
  assert.match(selected, /position: relative;\s*z-index: 1;/, 'over its neighbours while the layer travels');
  const highlight = block(selected, /&::before\s*\{/);
  assert.match(highlight, /content: "";/);
  assert.match(highlight, /position: absolute;/);
  assert.match(highlight, /inset-block: 0;/);
  assert.match(highlight, /inset-inline: calc\(-1 \* #\{\$listing-edge\}\) 0;/, 'from the row\'s own edge');
  assert.match(highlight, /z-index: -1;/, 'under the line\'s code');
  assert.match(highlight, /transform-origin: top;/, 'a taller or shorter last line scales from its top');
  assert.match(highlight, /pointer-events: none;/);
  assert.match(block(diff, /^\.ocs__diff\s*\{/m), /isolation: isolate;/, 'the line stays under the pointer and ink drawn over the diff');
});

test('a diff line\'s numbers are its target, with the focus ring inside the row', () => {
  const button = block(diff, /^button\.ocs__diff-numbers\s*\{/m);
  assert.match(button, /background: transparent;/);
  assert.match(button, /&:focus-visible\s*\{\s*outline: 2px solid var\(--pref-accent-color\);\s*outline-offset: -2px;/);
  assert.match(diff, /@media \(hover: hover\) and \(pointer: fine\)\s*\{\s*button\.ocs__diff-numbers:hover > \.ocs__diff-number/);
});

test('a new hunk lands, and on a room screen a hunk reads at row size with no leading spaces', () => {
  assert.match(block(diff, /^\.ocs__diff\s*\{/m), /@include motion-land;/);
  const room = block(diff, /^\.ocs__screen \.ocs__diff--room\s*\{/m);
  assert.match(room, /@include screen-type\(row\);/);
  assert.match(room, /overflow: hidden;/);
  assert.match(room, /\.ocs__diff-numbers\s*\{\s*@include screen-type\(meta\);/);
});

// Page and TV alike: a line's own indent is padding (--ocs-diff-indent characters) and a wrapped line hangs 2ch under
// its code, so a long first word starts on its line instead of leaving the line empty.
test('a diff line\'s indent is padding, and a wrapped line hangs under its code', () => {
  const code = block(diff, /^\.ocs__diff-code\s*\{/m);
  assert.match(code, /padding-inline-start: calc\(\(var\(--ocs-diff-indent, 0\) \+ 2\) \* 1ch\);/);
  assert.match(code, /text-indent: -2ch;/);
  assert.match(code, /white-space: pre-wrap;/, 'spaces inside a line still count');
  assert.doesNotMatch(block(diff, /^\.ocs__screen \.ocs__diff--room\s*\{/m), /--ocs-diff-indent/, 'one rule for both');
});

test('the walkthrough lays out by its own width: a picker when narrow, three columns from 64rem', () => {
  assert.match(block(walk, /^\.ocs__walk\s*\{/m), /container-type: inline-size;\s*container-name: ocs-walk;/);
  assert.match(block(walk, /^\.ocs__walk-layout\s*\{/m), /grid-template-areas: "summary" "files" "diff" "notes";/);
  const medium = block(walk, /@container ocs-walk \(min-width: 44rem\)/);
  assert.match(medium, /grid-template-areas: "summary summary" "files diff" "notes notes";/);
  assert.match(medium, /\.ocs__walk-picker\s*\{\s*display: none;/);
  const wide = block(walk, /@container ocs-walk \(min-width: 64rem\)/);
  assert.match(wide, /grid-template-areas: "files diff summary" "files diff notes";/);
  assert.match(wide, /\.ocs__walk \.ocs__diff-line--note\s*\{\s*display: none;/, 'wide, the notes column holds the notes');
  const current = block(walk, /^button\.ocs__walk-file\s*\{/m);
  assert.match(current, /&\[aria-current="true"\]\s*\{\s*border-inline-start-color: var\(--pref-accent-color\);\s*background-color: color-mix\(in srgb, var\(--pref-accent-color\) 12%, var\(--panel\)\);/);
});

// Narrow, the notes sit under their lines, so the column holds only Copy and Open: a "Notes" heading over two
// buttons reads as a list that failed to load. With no notes yet it keeps the heading over "No notes yet".
test('a narrow walkthrough\'s notes column drops its heading while its notes sit under their lines', () => {
  assert.match(block(walk, /^\.ocs__walk-notes:has\(> ul\) > \.ocs__section-title\s*\{/m), /display: none;/);
  const wide = walk.slice(walk.indexOf('@container ocs-walk (min-width: 64rem)'));
  assert.match(wide, /\.ocs__walk-notes:has\(> ul\) > \.ocs__section-title\s*\{\s*display: block;/, 'the list and its heading come back together');
});

test('a live site fills the screen under its top line, and its frame lands once, or fades when asked', () => {
  const screens = read('_sass/open-coding/elements/screens/_main.scss');
  assert.match(screens, /^@import "site";$/m);
  for (const name of ['ocs__screen-layer--site', 'ocs__screen-line', 'ocs__screen-frame']) {
    assert.match(screens, new RegExp(`^//\\s+\\.${name}\\s`, 'm'), `screens lists .${name}`);
    assert.ok(OcsGrammar.section('Screen').includes(`\`${name}\``), `README Screen documents ${name}`);
  }
  const site = strip(read('_sass/open-coding/elements/screens/site.scss'));
  assert.match(block(site, /^\.ocs__screen-layer--site\s*\{/m), /padding: 0;/, 'edge to edge');
  const line = block(site, /^\.ocs__screen-line\s*\{/m);
  assert.match(line, /@include screen-type\(meta\);/);
  assert.match(line, /@include motion-enter;/);
  assert.match(line, /padding: 0\.35em max\(#\{\$spacing-md\}, 5vw\);/, 'kept in from the TV\'s edges');
  const frame = block(site, /^\.ocs__screen-frame\s*\{/m);
  assert.match(frame, /flex: 1 1 0;/);
  assert.match(frame, /border: 0;/);
  assert.match(frame, /&\[data-fresh="landing"\]\s*\{\s*animation: ocs-land \$motion-land \$ease-out backwards;/);
  assert.match(frame, /@include motion-reduce\s*\{\s*&\[data-fresh="landing"\]\s*\{\s*animation: ocs-fade-in \$transition-base ease backwards;/);
  assert.match(block(site, /^\.ocs__stack > \.ocs__screen-frame\s*\{/m), /aspect-ratio: 16 \/ 9;/, 'Watch along');
  OcsGrammar.assertThemeColoursOnly(site, 'elements/screens/site.scss');
  OcsGrammar.assertNoLoops(site, 'elements/screens/site.scss');
});

// Pair mode's line keeps one height in every state, so the row every other layer keeps free for it always fits it,
// as the captions band's does: a card on the stage never runs under it. A warning keeps its mark's room and its tint.
test('a countdown in a screen\'s overlay sits at the bottom end, above the captions, in a row every layer keeps free', () => {
  const countdown = strip(read('_sass/open-coding/elements/timers/countdown.scss'));
  const overlay = block(countdown, /^\.ocs__screen-layer\[data-layer="overlay"\] > \.ocs__countdown\s*\{/m);
  assert.match(overlay, /@include screen-type\(row\);/);
  assert.match(overlay, /order: -1;/);
  assert.match(overlay, /padding-block: 0\.15em;/);
  assert.match(overlay, /border-width: 0\.08em;/, 'an edge in every state, clear until it warns, so its height never changes');
  assert.doesNotMatch(overlay, /\bpadding:|padding-inline|background/, 'a warning keeps its mark\'s room and its tint');
  const calm = block(countdown, /^\.ocs__screen-layer\[data-layer="overlay"\] > \.ocs__countdown:not\(\.ocs__countdown--warn\):not\(\.ocs__countdown--over\)\s*\{/m);
  assert.match(calm, /padding-inline: 0\.6em;/);
  assert.match(calm, /background-color: var\(--panel\);/);
  assert.match(block(countdown, /^\.ocs__screen-layer\[data-layer="overlay"\]:has\(> \.ocs__countdown\) > \.ocs__captions\s*\{/m), /margin-top: 0;/, 'the line rides on the band, one gap apart');
  assert.match(countdown, /\$overlay-countdown-row: nth\(map-get\(\$screen-type, row\), 4\) \+ 2 \* 0\.15 \+ 2 \* 0\.08;/, 'one line, its padding and its edge');
  const row = block(countdown, /^\.ocs__screen:has\(> \.ocs__screen-layer\[data-layer="overlay"\] > \.ocs__countdown\) > \.ocs__screen-layer:not\(\[data-layer="overlay"\]\)::before\s*\{/m);
  assert.match(row, /@include screen-type\(row\);/);
  assert.match(row, /content: "";/);
  assert.match(row, /order: 1;/, 'after the layer\'s own rows and the captions band');
  assert.match(row, /flex: none;/);
  assert.match(row, /height: #\{\$overlay-countdown-row\}em;/);
});

test('the countdown\'s free row compiles to the line\'s own height', (t) => {
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.match(css, /\.ocs__screen-layer:not\(\[data-layer="overlay"\]\)::before\s*\{[^}]*height:\s*1\.66em/);
});

test('a board on a screen keeps its columns side by side, names at row size and cards at meta size', () => {
  assert.match(read('_sass/open-coding/elements/kanban/_main.scss'), /^@import "screen";$/m);
  const board = strip(read('_sass/open-coding/elements/kanban/screen.scss'));
  assert.match(block(board, /^\.ocs__screen \.ocs__kanban-board\s*\{/m), /grid-auto-columns: minmax\(0, 1fr\);\s*overflow: hidden;/);
  assert.match(block(board, /^\.ocs__screen \.ocs__kanban-column\s*\{/m), /> :first-child\s*\{\s*@include screen-type\(row\);/);
  assert.match(block(board, /^\.ocs__screen \.ocs__kanban-name\s*\{/m), /@include screen-type\(meta\);/);
  assert.match(block(board, /^\.ocs__screen \.ocs__kanban-column > \.ocs__text\s*\{/m), /@include screen-type\(meta\);\s*color: var\(--text-muted\);/, 'No cards, quietly');
  OcsGrammar.assertThemeColoursOnly(board, 'elements/kanban/screen.scss');
  assert.ok(OcsGrammar.section('Kanban board').includes('elements/kanban/screen.scss'), 'README Kanban board says so');
});

test('the dock\'s line takes the whole width after the row\'s buttons, which stay whole on a phone', () => {
  const viewer = strip(read('_sass/open-coding/elements/_viewer.scss'));
  assert.match(viewer, /\.ocs__viewer--dock > \.ocs__viewer__actions:has\(\.ocs__viewer__line\)\s*\{\s*flex-wrap: wrap;/);
  const line = block(viewer, /^\.ocs__viewer--dock \.ocs__viewer__line\s*\{/m);
  assert.match(line, /flex: 1 1 100%;/);
  assert.match(line, /order: 1;/);
  const phone = block(viewer, /@media \(max-width: \$breakpoint-mobile\)\s*\{\s*\.ocs__viewer--dock \.ocs__viewer__line \.ocs__btn/);
  assert.match(phone, /min-height: 2\.75rem;/, '44px to tap');
  assert.match(phone, /flex-direction: row;/, 'an ordinary button, not the row\'s icon over its word');
  assert.ok(viewer.lastIndexOf('.ocs__viewer--dock .ocs__viewer__line .ocs__btn') > viewer.lastIndexOf('> .ocs__viewer__actions .ocs__btn'), 'after the dock\'s own phone rule');
  assert.ok(OcsGrammar.section('Viewer dock').includes('`ocs__viewer__line`'), 'README Viewer dock documents it');
});
