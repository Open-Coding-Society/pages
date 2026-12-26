// The grammar's shared pieces: the surface, accent-tint and kicker mixins in mixins/_panel.scss,
// and the elements built from them. These rules keep every stylesheet compiling (Ruby Sass
// itself runs only in the Jekyll build) and keep repeated comments out of the site's CSS.
// Run: node --test tests/grammar_surfaces.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const MIXINS = ['surface', 'accent-tint', 'kicker'];

test('_panel.scss defines the shared mixins and writes no CSS comments', () => {
  const panel = read('_sass/open-coding/mixins/_panel.scss');
  MIXINS.forEach((name) => assert.match(panel, new RegExp(`@mixin ${name}\\(`), `@mixin ${name}`));
  // It is imported in many files, and a /* */ comment would be written into the CSS once per import.
  assert.doesNotMatch(panel, /\/\*/);
  assert.match(read('_sass/open-coding/mixins/_variables.scss'), /^\$radius-pill: 999px;/m);
});

test('the site stylesheet imports the mixins right after the variables, before anything uses them', () => {
  const lines = read('_sass/open-coding/_main.scss').split('\n');
  const at = (start) => lines.findIndex((line) => line.startsWith(start));
  assert.equal(at('@import "mixins/panel"'), at('@import "mixins/variables"') + 1);
  assert.ok(at('@import "mixins/panel"') < at('@import "projects/all"'));
});

test('_grid.scss imports panel itself, since a project stylesheet compiles it without the site stylesheet', () => {
  assert.match(read('_sass/open-coding/mixins/_grid.scss'), /^@import "panel";$/m);
});

test('the new elements are imported and built from the shared pieces', () => {
  const elements = read('_sass/open-coding/elements/_main.scss');
  const uses = {
    files: ['@include surface', '@include accent-tint', '@extend .ocs__truncate'],
    menus: ['@include surface', '@include accent-tint', '@include kicker', '@extend .ocs__truncate'],
    progress: ['$radius-pill'],
    ratings: ['@include surface', '@include accent-tint', '$radius-pill'],
  };
  for (const [name, pieces] of Object.entries(uses)) {
    assert.match(elements, new RegExp(`@import "${name}/main.scss";`), `${name} is imported`);
    const source = read(`_sass/open-coding/elements/${name}/_main.scss`);
    pieces.forEach((piece) => assert.ok(source.includes(piece), `${name} uses ${piece}`));
  }
  const cards = read('_sass/open-coding/elements/capstone/_main.scss');
  ['.ocs__card {\n  @include surface', '.ocs__nav-card {\n  @include surface', '.ocs__nav-card--compact {'].forEach((rule) => assert.ok(cards.includes(rule), rule));
});

test('the READMEs say what each element reuses and document the mixins', () => {
  const readme = read('_sass/open-coding/README.md');
  const shared = readme.slice(readme.indexOf('### Shared pieces'), readme.indexOf('### Buttons and links'));
  ['ocs__card', 'ocs__nav-card', 'ocs__nav-card--compact', 'ocs__file', 'ocs__menu', 'ocs__progress', 'ocs__rating'].forEach((name) => {
    assert.ok(shared.includes(`\`${name}\``), `Shared pieces lists ${name}`);
  });
  const mixins = read('_sass/open-coding/mixins/README.md');
  MIXINS.forEach((name) => assert.ok(mixins.includes(`### \`@mixin ${name}(`), `mixins README documents ${name}`));
});

// The room and TV grammar and the motion grammar (UI-DIRECTION 4-5, MOTION-DIRECTION 3-4).
const NEW_ELEMENTS = ['motion', 'screens', 'boards', 'readouts', 'timers', 'codes', 'banners', 'panes', 'signals',
  'captions', 'pads', 'ink', 'print', 'listings'];

test('the screen and motion mixins load right after panel, before anything uses them', () => {
  const lines = read('_sass/open-coding/_main.scss').split('\n');
  const at = (start) => lines.findIndex((line) => line.startsWith(start));
  assert.equal(at('@import "mixins/screen"'), at('@import "mixins/panel"') + 1, 'screen right after panel');
  assert.equal(at('@import "mixins/motion"'), at('@import "mixins/screen"') + 1, 'motion right after screen');
  assert.ok(at('@import "mixins/motion"') < at('@import "projects/all"'), 'before the project stylesheets');
  assert.ok(at('@import "mixins/motion"') < at('@import "elements/main.scss"'), 'before the elements');
  for (const name of ['_screen', '_motion']) {
    assert.doesNotMatch(read(`_sass/open-coding/mixins/${name}.scss`), /\/\*/, `${name}.scss writes no CSS comments`);
  }
});

test('the screen tokens and the status tones are registered with the other variables', () => {
  const screen = read('_sass/open-coding/mixins/_screen.scss');
  assert.match(screen, /\$screen-type: \(/);
  assert.match(screen, /@mixin screen-type\(\$role\)/);
  assert.match(screen, /@mixin screen-focus\b/);
  const variables = read('_sass/open-coding/mixins/_variables.scss');
  assert.match(variables, /^\$status-tones: \(/m);
  ['live', 'warn', 'bad', 'go'].forEach((tone) => assert.match(variables, new RegExp(`^  ${tone}: var\\(`, 'm'), `${tone} tone`));
});

test('the new elements are imported after ratings, motion first so the rest can use its keyframes', () => {
  const elements = read('_sass/open-coding/elements/_main.scss').split('\n');
  const at = (name) => elements.indexOf(`@import "${name}/main.scss";`);
  let previous = at('ratings');
  for (const name of NEW_ELEMENTS) {
    assert.ok(at(name) > previous, `${name} is imported after ${NEW_ELEMENTS[NEW_ELEMENTS.indexOf(name) - 1] || 'ratings'}`);
    previous = at(name);
  }
});

test('the README lists what each new element reuses, and the mixins README documents the new mixins', () => {
  const readme = read('_sass/open-coding/README.md');
  const shared = readme.slice(readme.indexOf('### Shared pieces'), readme.indexOf('### Buttons and links'));
  ['ocs__screen', 'ocs__takeover', 'ocs__board', 'ocs__readout', 'ocs__countdown', 'ocs__code', 'ocs__banner',
    'ocs__toasts', 'ocs__panes', 'ocs__signal', 'ocs__captions', 'ocs__pad', 'ocs__ink', 'ocs__listing', 'ocs__print', 'ocs__flap']
    .forEach((name) => assert.ok(shared.includes(`\`${name}\``), `Shared pieces lists ${name}`));
  const mixins = read('_sass/open-coding/mixins/README.md');
  ['screen-type', 'screen-type-preview', 'screen-focus', 'motion-reduce', 'motion-hover', 'motion-full', 'motion-press', 'motion-enter',
    'motion-leave', 'motion-change', 'motion-stagger', 'motion-flap-cell', 'motion-land', 'status-mark']
    .forEach((name) => assert.ok(mixins.includes(`### \`@mixin ${name}`), `mixins README documents ${name}`));
});

test('the overlay layer has no background and lets the pointer through, so a notice in it never blanks a TV', async () => {
  const { OcsGrammar } = await import('./support/ocs_grammar.mjs');
  const layers = OcsGrammar.rules(read('_sass/open-coding/elements/screens/layers.scss'));
  const overlay = OcsGrammar.block(layers, /\.ocs__screen-layer\[data-layer="overlay"\]\s*\{/);
  assert.match(overlay, /background: none;\s*pointer-events: none;/);
  assert.match(overlay, />\s*\*\s*\{\s*pointer-events: auto;/, 'what it holds still takes the pointer');
  const css = OcsGrammar.compile();
  if (css) assert.match(css, /\.ocs__screen-layer\[data-layer="overlay"\] \{[^}]*background: none;/);
});

test('a status pill that changes in place crosses only its tint and ring, and the README documents the screen corner', () => {
  const pill = read('_sass/open-coding/elements/capstone/status-pills.scss');
  const base = pill.slice(pill.indexOf('.ocs__status-pill {'), pill.indexOf('}', pill.indexOf('.ocs__status-pill {')));
  assert.match(base, /transition: background-color \$transition-base \$ease-out, border-color \$transition-base \$ease-out;/);
  assert.doesNotMatch(base, /transition:[^;]*\ball\b/, 'never all');
  const screen = read('_sass/open-coding/elements/screens/screen.scss');
  assert.match(screen, /\.ocs__screen-corner \{\s*display: flex;[^}]*justify-content: flex-end;[^}]*margin-top: auto;/);
  const readme = read('_sass/open-coding/README.md');
  assert.match(readme, /- `ocs__screen-corner`: the bottom end of a screen/);
  assert.match(readme, /`ocs__screen-layer\[data-layer="overlay"\]`: the layer the call kit always shows/);
});

test('a hub grid can hold three cards across, and a phone still gets one column', () => {
  const cards = read('_sass/open-coding/elements/capstone/_main.scss');
  const three = cards.indexOf('.ocs__hub-grid--three { grid-template-columns: repeat(3, minmax(0, 1fr)); }');
  assert.ok(three > cards.indexOf('@media (max-width: 900px)'), 'after the 900px rule, so it stays three across there');
  const phone = cards.slice(cards.lastIndexOf('@media (max-width: 600px)'));
  assert.match(phone, /\.ocs__hub-grid,\s*\.ocs__hub-grid--three,\s*\.ocs__pager \{ grid-template-columns: 1fr; \}/);
  assert.ok(cards.lastIndexOf('@media (max-width: 600px)') > three, 'the phone rule comes after it');
  assert.match(read('_sass/open-coding/README.md'), /`ocs__hub-grid--three` puts three cards/);
});

test('screen reader text takes no room and is still read out', async () => {
  const { OcsGrammar } = await import('./support/ocs_grammar.mjs');
  const hidden = OcsGrammar.block(OcsGrammar.rules(OcsGrammar.folder('typography')), /^\.ocs__sr-only\s*\{/m);
  assert.match(hidden, /position: absolute;/);
  assert.match(hidden, /width: 1px;\s*height: 1px;/);
  assert.match(hidden, /clip-path: inset\(50%\);/);
  assert.doesNotMatch(hidden, /display: none|visibility: hidden/, 'either would silence it');
  assert.match(OcsGrammar.section('Screen reader text'), /`ocs__sr-only`/);
  const css = OcsGrammar.compile();
  if (css) assert.ok(css.includes('.ocs__sr-only {'));
});

test('a page title can be the h1, which the site\'s bare h1 rules would hide and make glow', async () => {
  const { OcsGrammar } = await import('./support/ocs_grammar.mjs');
  const cards = OcsGrammar.rules(read('_sass/open-coding/elements/capstone/_main.scss'));
  const title = OcsGrammar.block(cards, /^h1\.ocs__section-title--page\s*\{/m);
  assert.match(title, /display: block;/);
  assert.match(title, /text-shadow: none;/);
  assert.match(OcsGrammar.section('Capstone document elements'), /<h1 class="ocs__section-title ocs__section-title--page">/);
  const css = OcsGrammar.compile();
  if (css) assert.ok(css.includes('h1.ocs__section-title--page {'));
});

test('a fitting grid goes by its own width, and an open card doesn\'t stretch the one beside it', async () => {
  const { OcsGrammar } = await import('./support/ocs_grammar.mjs');
  const fit = OcsGrammar.block(OcsGrammar.rules(OcsGrammar.folder('grids')), /^\.ocs__grid--fit\s*\{/m);
  assert.doesNotMatch(fit, /@media/, 'by the grid\'s room, not the window\'s');
  assert.match(fit, /&:has\(details\[open\]\)\s*\{\s*align-items: start;/);
  assert.match(OcsGrammar.section('Layout and containers'), /`ocs__grid--fit`/);
  const css = OcsGrammar.compile();
  if (!css) return;
  assert.match(css, /\.ocs__grid--fit \{[^}]*minmax\(min\(14rem, 100%\), 1fr\)/, 'a column never outgrows a phone');
  assert.match(css, /\.ocs__grid--fit\.cols-2 \{[^}]*minmax\(min\(100%, max\(18rem, calc\(50% - 15px\)\)\), 1fr\)/);
});

test('a cover picture fills its frame on a phone too', () => {
  const images = read('_sass/open-coding/elements/images/_main.scss');
  const phone = images.slice(images.indexOf('@media (max-width: $breakpoint-mobile)'));
  const cover = phone.search(/\.ocs__image-frame--cover \{\s*padding: 0;\s*\}/);
  assert.ok(cover > phone.search(/\.ocs__image-frame \{\s*padding: \$spacing-xxs;/), 'after the plain frame\'s phone padding');
});
