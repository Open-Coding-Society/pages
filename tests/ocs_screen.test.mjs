// The ocs__screen grammar element: a page that fills the window, or the whole screen once it asks
// for full screen, such as the calls room display on a classroom TV. Inside it, type takes the room
// scale (mixins/_screen.scss), and broadcast layers wipe in over each other (MOTION-DIRECTION 5.3).
// These tests read the Sass and the README the way tests/ocs_ticker.test.mjs does.
// Run: node --test tests/ocs_screen.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { read, rules: strip, block } = OcsGrammar;
const source = OcsGrammar.folder('screens');
const rules = strip(source);
const mixin = strip(read('_sass/open-coding/mixins/_screen.scss'));
const section = OcsGrammar.section('Screen');
const example = OcsGrammar.example(section);
const ROLES = ['figure', 'title', 'lead', 'caption', 'row', 'meta'];

test('the grammar imports the screen element', () => {
  OcsGrammar.assertImported('screens');
});

test('the screen writes no literal colors, so every theme preset recolors it', () => {
  OcsGrammar.assertThemeColoursOnly(rules, 'elements/screens');
  OcsGrammar.assertThemeColoursOnly(mixin, 'mixins/_screen.scss');
});

test('the room scale has six roles, largest first, sized for a 1080p TV', () => {
  const map = block(mixin, /\$screen-type:\s*\(/);
  const sizes = ROLES.map((role) => {
    const row = map.match(new RegExp(`${role}:\\s*\\(([^)]*)\\)`));
    assert.ok(row, `the ${role} role`);
    return Number(row[1].split(',')[1].trim().replace('px', ''));
  });
  assert.deepEqual(sizes, [192, 88, 64, 56, 48, 32], 'figure 192, title 88, lead 64, caption 56, row 48, meta 32');
  assert.match(mixin, /\$screen-reference-width: 1600px;/);
  assert.match(mixin, /\$screen-reference-height: 900px;/);
});

test('a role grows with the window between a phone floor and a TV ceiling that follow the preference', () => {
  const role = block(mixin, /@mixin screen-type\(\$role\)/);
  // Inside clamp() Ruby Sass runs min() as its own function, so the window term is a string.
  assert.match(role, /\$window: "min\(#\{\$tv \/ \$screen-reference-height \* 100\}vh, #\{\$tv \/ \$screen-reference-width \* 100\}vw\)";/);
  assert.match(role, /font-size: clamp\(calc\(#\{\$floor \/ \$text-md\} \* var\(--pref-font-size, #\{\$text-md\}\)\), #\{\$window\}, calc\(#\{\$tv \/ \$text-md\} \* var\(--pref-font-size, #\{\$text-md\}\)\)\);/);
  ['font-weight: nth($type, 3)', 'line-height: nth($type, 4)', 'letter-spacing: nth($type, 5)']
    .forEach((line) => assert.ok(role.includes(line), line));
});

test('the surface fills the window with the theme\'s page colors and font, also in full screen', () => {
  const surface = block(rules, /^\.ocs__screen\s*\{/m);
  assert.match(surface, /@include screen-type\(row\)/, 'everything inside inherits the row size');
  assert.match(surface, /min-height:\s*100vh/);
  assert.match(surface, /display:\s*flex/);
  assert.match(surface, /flex-direction:\s*column/);
  assert.match(surface, /background:\s*var\(--pref-bg-color\)/);
  assert.match(surface, /color:\s*var\(--pref-text-color\)/);
  assert.match(surface, /font-family:\s*var\(--pref-font-family\)/);
  assert.match(rules, /\.ocs__screen:fullscreen\s*\{[^}]*height:\s*100vh/, 'in full screen the column fits the screen');
});

test('from tablet width up, a screen keeps out of the strip a TV may crop', () => {
  const safe = block(block(rules, /^\.ocs__screen\s*\{/m), /@media \(min-width: \$breakpoint-tablet\)/);
  assert.match(safe, /padding: max\(#\{\$spacing-md\}, 5vh\) max\(#\{\$spacing-md\}, 5vw\);/);
});

test('the header title is the room\'s name as typed, at title size, wrapping however long it is', () => {
  // Three classes: the capstone primitives load after the elements.
  const title = block(rules, /\.ocs__screen > \.ocs__card-header > \.ocs__section-title\s*\{/);
  assert.match(title, /@include screen-type\(title\)/);
  assert.match(title, /text-transform: none/, 'a kicker\'s capitals at 88px would shout');
  assert.match(title, /text-wrap: balance/);
  assert.match(title, /overflow-wrap: anywhere/, 'documentation.scss makes every h2 flex');
  // The header row is the card header that holds the room's name; another row (a footer) keeps
  // the screen's row size.
  assert.match(rules, /\.ocs__screen > \.ocs__card-header:has\(> \.ocs__section-title\) \.ocs__clock\s*\{\s*@include screen-type\(title\)/);
  assert.doesNotMatch(rules, /\.ocs__screen(--compact)? > \.ocs__card-header \.ocs__(clock|countdown)/, 'only the header row');
  const compact = block(rules, /\.ocs__screen--compact > \.ocs__card-header > \.ocs__section-title/);
  assert.match(compact, /@include screen-type\(row\)/, 'a compact header gives the fill the height');
  assert.match(rules, /\.ocs__screen--compact > \.ocs__card-header:has\(> \.ocs__section-title\) \.ocs__clock\s*\{\s*@include screen-type\(row\)/, 'and its clock matches it (UI-DIRECTION 6.3)');
});

test('a heading inside a screen, such as "Pair this screen", reads at lead size', () => {
  const heading = block(rules, /^\.ocs__screen h3\s*\{/m);
  assert.match(heading, /@include screen-type\(lead\)/);
  assert.match(heading, /margin: 0/);
  assert.match(OcsGrammar.section('Screen'), /`<h3>`[^]*`lead`/);
});

test('a cover screen owns the window, below native dialogs', () => {
  const cover = block(rules, /^\.ocs__screen--cover\s*\{/m);
  assert.match(cover, /position: fixed/);
  assert.match(cover, /inset: 0/);
  assert.match(cover, /z-index: \$z-modal-backdrop - 1/);
  assert.match(cover, /overflow: auto/);
});

test('the fill part takes the rest of the height and keeps a picture whole', () => {
  const fill = block(rules, /^\.ocs__screen-fill\s*\{/m);
  assert.match(fill, /flex:\s*1 1 0/);
  assert.match(fill, /min-height:\s*0/, 'a tall picture shrinks instead of pushing the page past the screen');
  assert.match(fill, /object-fit:\s*contain/, 'a shared screen is never cropped');
});

test('inside a screen, the grammar\'s small parts take room sizes and a focus ring a couch can see', () => {
  const inside = block(rules, /^\.ocs__screen\s*\{[^}]*\.ocs__status-pill/m);
  assert.match(inside, /\.ocs__status-pill\s*\{\s*@include screen-type\(meta\)/);
  assert.match(inside, /\.ocs__btn\s*\{[^}]*@include screen-type\(meta\)[^}]*height: auto[^}]*padding: 0\.3em 0\.8em/);
  assert.match(inside, /\.ocs__avatar\s*\{[^}]*width: 2\.5em/);
  assert.match(inside, /\.ocs__progress\s*\{[^}]*height: 0\.25em/);
  assert.match(inside, /\.ocs__callout\s*\{[^}]*font-size: inherit/);
  assert.match(inside, /\.ocs__ticker-label[\s\S]*@include screen-type\(row\)/);
  assert.match(inside, /:focus-visible\s*\{\s*@include screen-focus/);
  assert.match(inside, /\.ocs__split\s*\{[^}]*gap: 1em;[^}]*margin-top: 0;/, 'columns keep a room-sized gap (a code beside its QR)');
  assert.match(inside, /@media \(min-width: \$breakpoint-mobile \+ 1\)\s*\{\s*\.ocs__split--aside-end\s*\{\s*grid-template-columns: minmax\(0, 1fr\) min-content;/,
    'the narrow end column takes the QR\'s width (its caption wraps under it), so the code beside it stays on one line; a phone still stacks');
  assert.match(mixin, /@mixin screen-focus\s*\{\s*outline: max\(2px, 0\.12em\) solid var\(--pref-accent-color\);\s*outline-offset: 0\.12em;/);
});

test('layers stack inside a screen, and the takeover layer is a size container that stays rendered when shut', () => {
  assert.match(block(rules, /^\.ocs__screen-layer\s*\{/m), /position: absolute;[\s\S]*inset: 0/);
  const takeover = block(rules, /^\.ocs__screen-layer--takeover\s*\{/m);
  assert.match(takeover, /container-type: size/, '100cqh is the layer\'s height, for the sweep');
  assert.match(takeover, /clip-path: inset\(0 0 100% 0\)/, 'closed: clipped shut, so its video can start before the wipe');
  assert.match(rules, /\.ocs__screen-layer--takeover\[data-state="opening"\]\s*\{\s*animation: ocs-wipe-down \$motion-scene \$ease-in-out both;/);
  assert.match(rules, /\.ocs__screen-layer--takeover\[data-state="open"\]\s*\{[^}]*clip-path: none/, 'no clip at rest');
  assert.match(rules, /\.ocs__screen-layer--takeover\[data-state="closing"\]\s*\{\s*animation: ocs-wipe-up \$motion-scene-out \$ease-in-out both;/);
  // MOTION 5.3: the sweep rides the edge, then fades at the bottom (150ms) or, leaving, near the top.
  assert.match(rules, /\[data-state="opening"\] > \.ocs__sweep\s*\{\s*animation: ocs-sweep-down \$motion-scene \$ease-in-out both, ocs-fade-out \$transition-fast \$ease-out \$motion-scene both;/);
  assert.match(rules, /\[data-state="closing"\] > \.ocs__sweep\s*\{\s*animation: ocs-sweep-up \$motion-scene-out \$ease-in-out both, ocs-fade-out 0\.12s \$ease-out \(\$motion-scene-out - 0\.12s\) both;/);
  // The "On air" dot fills as the wipe reveals the band.
  assert.match(rules, /\[data-state="opening"\] \.ocs__takeover--live \.ocs__takeover-bar::before\s*\{\s*animation: ocs-dot-fill 0\.24s \$ease-out 0\.16s both;/);
});

test('lite TVs slide the layer instead of wiping it, and reduced motion crossfades with no sweep', () => {
  const lite = block(rules, /html\[data-motion="lite"\] \.ocs__screen-layer--takeover\s*\{/);
  assert.match(lite, /ocs-slide-down \$motion-scene \$ease-in-out/);
  assert.match(lite, /ocs-slide-up \$motion-scene-out \$ease-in-out/);
  assert.match(lite, /> \.ocs__sweep\s*\{[^}]*animation: none/, 'the sweep rides the layer\'s bottom edge');
  assert.match(lite, /&\[data-state="opening"\] > \.ocs__sweep\s*\{\s*animation: ocs-fade-out \$transition-fast \$ease-out \$motion-scene both;/, 'and fades at the bottom, as in the full wipe');
  const reduced = block(rules, /@include motion-reduce\s*\{[^}]*\.ocs__screen-layer--takeover/);
  assert.match(reduced, /ocs-fade-in \$transition-slow/, 'in over 300ms');
  assert.match(reduced, /ocs-fade-out \$transition-base/, 'out over 200ms');
  assert.match(reduced, /\.ocs__sweep\s*\{\s*display: none/);
  OcsGrammar.assertReducedMotion(rules, 'elements/screens');
  OcsGrammar.assertNoLoops(rules, 'elements/screens');
});

test('a takeover shows a picture whole or an announcement card at room scale, under its band', () => {
  assert.match(block(rules, /^\.ocs__takeover\s*\{/m), /grid-template-rows: auto minmax\(0, 1fr\)/);
  assert.match(block(rules, /^\.ocs__takeover-media\s*\{/m), /object-fit: contain/);
  assert.match(block(rules, /^\.ocs__takeover-bar\s*\{/m), /@include screen-type\(row\)/);
  assert.match(rules, /\.ocs__takeover-card > h2\s*\{\s*@include screen-type\(title\)/);
  assert.match(rules, /\.ocs__takeover-card > p\s*\{\s*@include screen-type\(lead\)/);
  assert.match(rules, /\.ocs__takeover--live\b/);
  assert.match(rules, /\.ocs__takeover--card\b/);
});

test('the README shows a cover screen, its layers and a takeover, and names the page that uses it', () => {
  assert.match(example, /class="ocs__screen ocs__screen--cover"/);
  assert.match(example, /class="ocs__screen-fill"/);
  assert.match(section, /\/calls\/display\//);
  for (const name of OcsGrammar.publicClasses(source)) assert.ok(section.includes(`\`${name.slice(1)}\``), `README documents ${name}`);
  assert.match(section, /`data-state`/);
  for (const role of ROLES) assert.ok(section.includes(`\`${role}\``), `README names the ${role} role`);
  assert.ok(OcsGrammar.sharedRow('ocs__screen'), 'a Shared pieces row');
  assert.ok(OcsGrammar.sharedRow('ocs__takeover'), 'a Shared pieces row for the takeover');
});

test('the screen compiles with Ruby Sass 3.7.4, clamp and min strings intact', (t) => {
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.match(css, /\.ocs__screen \{[^}]*font-size: clamp\(calc\(1\.1428571429 \* var\(--pref-font-size, 14px\)\), min\(5\.3333333333vh, 3vw\), calc\(3\.4285714286 \* var\(--pref-font-size, 14px\)\)\);/);
  assert.match(css, /\.ocs__screen > \.ocs__card-header > \.ocs__section-title \{[^}]*min\(9\.7777777778vh, 5\.5vw\)/);
  assert.match(css, /padding: max\(15px, 5vh\) max\(15px, 5vw\);/);
});

test('a preview draws what a TV will show at 16:9 inside a page, its type measured on the preview', () => {
  assert.match(block(rules, /^\.ocs__screen-preview\s*\{/m), /container-type: inline-size/);
  const screen = block(rules, /^\.ocs__screen\.ocs__screen--preview\s*\{/m);
  assert.match(screen, /@include screen-type-preview\(row\)/);
  assert.match(screen, /aspect-ratio: 16 \/ 9/);
  assert.match(screen, /overflow: hidden/);
  assert.match(rules, /\.ocs__screen--preview \.ocs__takeover-card > h2\s*\{\s*@include screen-type-preview\(title\)/);
  assert.match(rules, /\.ocs__screen--preview \.ocs__takeover-card > p\s*\{\s*@include screen-type-preview\(lead\)/);
  const role = block(mixin, /@mixin screen-type-preview\(\$role\)/);
  assert.match(role, /font-size: #\{nth\(\$type, 2\) \/ \$screen-reference-width \* 100\}cqw;/, 'a TV size over the TV\'s width');
});

test('a preview edges in the accent while counting and on air, and its now edge grows on air', () => {
  assert.match(rules, /\.ocs__screen--preview\[data-state="counting"\],\s*\.ocs__screen--preview\[data-state="live"\]\s*\{\s*border-color: var\(--pref-accent-color\)/);
  assert.match(block(rules, /^\.ocs__screen--preview::before\s*\{/m), /transform: scaleY\(0\)/);
  assert.match(rules, /\.ocs__screen--preview\[data-state="live"\]::before\s*\{\s*transform: scaleY\(1\)/);
});

test('a TV that reaches a takeover late fades it in, with no sweep and no dot fill', () => {
  assert.match(rules, /\.ocs__screen-layer--takeover\[data-state="opening"\]\[data-late\],\s*html\[data-motion="lite"\] \.ocs__screen-layer--takeover\[data-state="opening"\]\[data-late\]\s*\{\s*clip-path: none;\s*animation: ocs-fade-in \$transition-base ease both;/);
  assert.match(rules, /\.ocs__screen-layer--takeover\[data-late\] > \.ocs__sweep\s*\{\s*display: none/);
});

test('the preview compiles to TV sizes over the TV\'s width', (t) => {
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.match(css, /\.ocs__screen\.ocs__screen--preview \{[^}]*font-size: 3cqw;/, 'row: 48px of 1600px');
  assert.match(css, /\.ocs__screen--preview \.ocs__takeover-card > h2 \{[^}]*font-size: 5\.5cqw;/, 'title: 88px of 1600px');
});
