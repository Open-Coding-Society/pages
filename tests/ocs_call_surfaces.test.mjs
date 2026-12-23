// The grammar a call page asks for (handoffs/calls-kit-pages.md): tiles and Speaker view's large tile, the
// strip, the dock, the meter, a hub card that can't open, a page's own title, a hidden screen layer and a call's
// tabs under a theme preset. These read the Sass and the README the way tests/ocs_board.test.mjs does.
// Run: node --test tests/ocs_call_surfaces.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { block } = OcsGrammar;
const folder = (name) => OcsGrammar.rules(OcsGrammar.folder(name));
const file = (path) => OcsGrammar.rules(OcsGrammar.read(`_sass/open-coding/${path}`));

test('a tile keeps a camera\'s shape, fades the speaker\'s ring in, and shrinks its label with the tile', () => {
  const panes = folder('panes');
  OcsGrammar.assertThemeColoursOnly(panes, 'elements/panes');
  const tile = block(panes, /^\.ocs__pane--tile\s*\{/m);
  assert.match(tile, /container-type: inline-size;/);
  assert.match(tile, /aspect-ratio: 16 \/ 10;/);
  assert.doesNotMatch(tile, /transition:[^;]*\ball\b/, 'never transition: all');
  // The ring changes many times a minute: it lies over the edge and only fades (MOTION-DIRECTION).
  const ring = block(panes, /^\.ocs__pane--tile::after\s*\{/m);
  assert.match(ring, /border: 3px solid var\(--pref-accent-color\);/);
  assert.match(ring, /opacity: 0;/);
  assert.match(ring, /transition: opacity \$transition-fast ease;/);
  assert.match(block(panes, /^\.ocs__pane--tile\.ocs__pane--speaking::after\s*\{/m), /opacity: 1;/);
  assert.match(panes, /\.ocs__pane--tile > \.ocs__pane-label\s*\{\s*font-size: clamp\(/);
  assert.match(block(panes, /^\.ocs__pane--tile > \.ocs__pane-label > b\s*\{/m), /text-overflow: ellipsis;/);
  assert.match(OcsGrammar.section('Panes'), /ocs__pane--tile/);
});

test('Speaker view\'s large tile fits a laptop screen with the strip and toolbar under it, the camera whole', () => {
  const panes = folder('panes');
  const spot = block(panes, /^\.ocs__pane--tile\.ocs__pane--spotlight\s*\{/m);
  assert.match(spot, /max-height: 60vh;/);
  assert.match(spot, /margin-inline: auto;/);
  assert.match(block(panes, /^\.ocs__pane--tile\.ocs__pane--spotlight > \.ocs__pane-media\s*\{/m), /object-fit: contain;/);
  assert.match(OcsGrammar.section('Panes'), /ocs__pane--spotlight/);
});

test('a strip is one row that scrolls sideways and doesn\'t snap', () => {
  const strip = block(folder('grids'), /^\.ocs__grid--strip\s*\{/m);
  assert.match(strip, /grid-auto-flow: column;/);
  assert.match(strip, /overflow-x: auto;/);
  assert.doesNotMatch(strip, /scroll-snap/, 'a snapping row scrolls itself to the tile it last stopped on');
  assert.match(OcsGrammar.section('Layout and containers'), /ocs__grid--strip/);
});

test('a dock is the viewer bar at the foot of what it controls, every button on one row on a phone', () => {
  const viewer = file('elements/_viewer.scss');
  OcsGrammar.assertThemeColoursOnly(viewer, 'elements/_viewer.scss');
  const dock = block(viewer, /^\.ocs__viewer--dock\s*\{/m);
  assert.match(dock, /bottom: 0;/);
  assert.match(dock, /env\(safe-area-inset-bottom/);
  assert.match(dock, /flex-wrap: nowrap;/);
  assert.match(OcsGrammar.section('Viewer dock'), /ocs__viewer--dock/);
});

test('the viewer, dock and all, still compiles on its own, as the capstone viewer test reads it', (t) => {
  const script = 'require "sass"; print Sass::Engine.new(File.read(ARGV[0]), syntax: :scss, load_paths: [ARGV[1]]).render';
  const result = spawnSync('ruby', ['-E', 'UTF-8:UTF-8', '-e', script,
    join(ROOT, '_sass/open-coding/elements/_viewer.scss'), join(ROOT, '_sass')], {
    encoding: 'utf8', env: { ...process.env, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' },
  });
  if (result.error || /cannot load such file -- sass/.test(result.stderr || '')) {
    return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  }
  assert.equal(result.status, 0, `the viewer compiles on its own:\n${result.stderr}`);
  assert.match(result.stdout, /\.ocs__viewer--dock \{/);
  return undefined;
});

test('a meter is a native <meter> on the progress track, the level in the accent', () => {
  const progress = folder('progress');
  OcsGrammar.assertThemeColoursOnly(progress, 'elements/progress');
  const meter = block(progress, /^meter\.ocs__meter\s*\{/m);
  assert.match(meter, /appearance: none;/);
  assert.match(meter, /&::-webkit-meter-optimum-value\s*\{[^}]*var\(--pref-accent-color\)/);
  assert.match(meter, /&::-moz-meter-bar\s*\{/);
  assert.match(OcsGrammar.section('Progress'), /ocs__meter/);
});

test('a hub card that can\'t open dashes its edge and doesn\'t lift', () => {
  const capstone = file('elements/capstone/_main.scss');
  assert.match(block(capstone, /^\.ocs__hub-card\[aria-disabled="true"\]\s*\{/m), /border-style: dashed;/);
  assert.match(block(capstone, /^\.ocs__hub-card\[aria-disabled="true"\]:hover\s*\{/m), /transform: none;/);
});

test('a page\'s own title is a section title in sentence case at the largest page size', () => {
  const capstone = file('elements/capstone/_main.scss');
  const title = block(capstone, /^\.ocs__section-title--page,/m);
  assert.match(title, /font-size: \$text-xxl;/);
  assert.match(title, /text-transform: none;/);
  assert.ok(capstone.indexOf('.ocs__container > h2.ocs__section-title--page') > capstone.indexOf('.ocs__container > h2.ocs__section-title {'),
    'after the container rule it ties with');
});

test('a screen layer the kit isn\'t showing stays hidden', () => {
  assert.match(folder('screens'), /\.ocs__screen-layer\[hidden\]\s*\{\s*display: none;\s*\}/);
});

test('a call\'s tabs, and any tab made of a button, keep their underline under a theme preset\'s rule for plain buttons', () => {
  const tabs = folder('tabs');
  assert.match(block(tabs, /^\[data-call\] \.ocs__tabs-btn,\nbutton\.ocs__tabs-btn\s*\{/m), /border: none;/);
  assert.match(block(tabs, /^\[data-call\] \.ocs__tabs-btn\[aria-selected="true"\],\nbutton\.ocs__tabs-btn\[aria-selected="true"\]\s*\{/m), /border-bottom-color: var\(--pref-accent-color\);/);
  // The preset's rule weighs (0,1,1); button.ocs__tabs-btn weighs the same and comes after it, so a page's own
  // (0,2,0) tab rules, such as card tabs' corners or a selected quick tab's tint, still win.
  assert.doesNotMatch(tabs, /^\.ocs__tabs-list \.ocs__tabs-btn/m, 'no (0,2,0) rule that would beat a page\'s own tab rules');
});

test('the grammar still compiles with Ruby Sass 3.7.4 and carries every piece', (t) => {
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass is not installed (bundle install brings it)');
  for (const selector of ['.ocs__pane--tile', '.ocs__pane--spotlight', '.ocs__grid--strip', '.ocs__viewer--dock', 'meter.ocs__meter',
    '.ocs__hub-card[aria-disabled="true"]', '.ocs__section-title--page', '.ocs__screen-layer[hidden]', '[data-call] .ocs__tabs-btn', 'button.ocs__tabs-btn']) {
    assert.ok(css.includes(selector), `${selector} is in the compiled grammar`);
  }
  return undefined;
});
