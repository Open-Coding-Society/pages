// The grammar's motion: tokens, mixins, keyframes, state hooks and view-transition base styles
// (MOTION-DIRECTION sections 3, 4 and 7 to 11). These tests read the Sass and the README the way
// tests/ocs_ticker.test.mjs does, and check the compiled CSS with Ruby Sass 3.7.4.
// Run: node --test tests/ocs_motion.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { read, rules, block } = OcsGrammar;
const variables = read('_sass/open-coding/mixins/_variables.scss');
const mixins = read('_sass/open-coding/mixins/_motion.scss');
const motion = OcsGrammar.folder('motion');
const motionRules = rules(motion);
const readme = OcsGrammar.section('Motion');
const toasts = OcsGrammar.section('Toasts');
const mixinsReadme = read('_sass/open-coding/mixins/README.md');

// The element folders this build adds, and the existing files it adds motion to.
const NEW_FOLDERS = ['motion', 'screens', 'boards', 'readouts', 'timers', 'codes', 'banners', 'panes', 'signals',
  'captions', 'pads', 'ink', 'print'];
const EDITED = ['avatars/_main.scss', 'capstone/status-pills.scss', 'trees/_main.scss', 'progress/clock.scss',
  'buttons/press.scss'];
const FILES = [
  ...NEW_FOLDERS.flatMap((name) => OcsGrammar.files(`_sass/open-coding/elements/${name}`)),
  ...EDITED.map((path) => `_sass/open-coding/elements/${path}`),
];
const TV_FOLDERS = ['screens', 'boards', 'readouts', 'panes', 'timers', 'codes', 'banners', 'signals', 'captions', 'ink'];

const TOKENS = {
  '$ease-out': 'cubic-bezier(0.23, 1, 0.32, 1)',
  '$ease-in-out': 'cubic-bezier(0.77, 0, 0.175, 1)',
  '$ease-drawer': 'cubic-bezier(0.32, 0.72, 0, 1)',
  '$ease-settle': 'linear(0, 0.0046 1.2%, 0.0195 2.5%, 0.0459 4%, 0.0841 5.7%, 0.1627 8.5%, 0.3625 15%, 0.4549 18.2%, 0.5474 21.7%, 0.6283 25.2%, 0.6944 28.5%, 0.7531 32%, 0.8038 35.7%, 0.8467 39.5%, 0.8874 44.2%, 0.9197 49.2%, 0.945 54.7%, 0.9644 60.8%, 0.9876 75.5%, 1)',
  '$ease-snap': 'linear(0, 0.0068 1.5%, 0.0255 3%, 0.0574 4.7%, 0.1029 6.5%, 0.1981 9.7%, 0.4277 16.5%, 0.5291 19.7%, 0.626 23%, 0.7109 26.3%, 0.7796 29.5%, 0.837 32.7%, 0.886 36%, 0.9262 39.5%, 0.9602 43.5%, 0.9844 47.7%, 1.0014 52.3%, 1.0112 57.5%, 1.0147 68.5%, 1)',
  '$transition-press': '0.12s',
  '$motion-flap': '0.28s',
  '$motion-shuffle': '0.07s',
  '$motion-land': '0.32s',
  '$motion-swap-out': '0.24s',
  '$motion-swap-in': '0.32s',
  '$motion-travel': '0.42s',
  '$motion-settle': '0.52s',
  '$motion-scene': '0.56s',
  '$motion-scene-out': '0.42s',
  '$motion-reveal': '0.6s',
  '$motion-fresh': '1.2s',
  '$motion-tick': '1s',
  '$motion-stagger': '40ms',
  '$motion-stagger-flap': '30ms',
  '$motion-stagger-scene': '60ms',
  '$motion-rise': '0.25em',
  '$motion-rise-scene': '0.5em',
  '$motion-press-scale': '0.97',
  '$motion-enter-scale': '0.96',
  '$motion-perspective': '12em',
};

// --ocs-* custom property: the token it mirrors.
const PROPERTIES = {
  '--ocs-ease-out': '$ease-out',
  '--ocs-ease-in-out': '$ease-in-out',
  '--ocs-ease-drawer': '$ease-drawer',
  '--ocs-ease-settle': '$ease-settle',
  '--ocs-ease-snap': '$ease-snap',
  '--ocs-duration-press': '$transition-press',
  '--ocs-duration-fast': '$transition-fast',
  '--ocs-duration-base': '$transition-base',
  '--ocs-duration-slow': '$transition-slow',
  '--ocs-duration-flap': '$motion-flap',
  '--ocs-duration-travel': '$motion-travel',
  '--ocs-duration-settle': '$motion-settle',
  '--ocs-duration-scene': '$motion-scene',
  '--ocs-duration-scene-out': '$motion-scene-out',
  '--ocs-stagger': '$motion-stagger',
  '--ocs-rise': '$motion-rise',
  '--ocs-press-scale': '$motion-press-scale',
  '--ocs-enter-scale': '$motion-enter-scale',
};

const KEYFRAMES = ['ocs-flap-in', 'ocs-flap-out', 'ocs-rise-in', 'ocs-fade-in', 'ocs-fade-out', 'ocs-edge-grow',
  'ocs-wipe-down', 'ocs-wipe-up', 'ocs-sweep-down', 'ocs-sweep-up', 'ocs-slide-down', 'ocs-slide-up', 'ocs-pane-in',
  'ocs-pane-out', 'ocs-pane-flip-in', 'ocs-pane-flip-out', 'ocs-land', 'ocs-nudge', 'ocs-dot-fill'];
const MIXINS = ['motion-reduce', 'motion-hover', 'motion-full', 'motion-press', 'motion-enter', 'motion-leave', 'motion-change',
  'motion-stagger', 'motion-flap-cell', 'motion-land'];
const TYPES = ['ocs-pair', 'ocs-golive', 'ocs-pane', 'ocs-swap', 'ocs-edge', 'ocs-consent', 'ocs-admit'];
const HOOKS = ['ocs__flap', 'ocs__flap-cell', 'ocs__sweep', 'ocs__enter', 'data-state', 'data-changed', 'data-fresh',
  'data-leaving', 'data-motion="lite"', 'ocs__screen-layer', 'ocs__board--edge', 'ocs__tree--timeline', 'ocs__toasts',
  'ocs__banner--toast', 'ocs__btn--press', 'ocs__skeleton'];

test('the motion tokens sit beside the transition speeds, with their values', () => {
  const speeds = variables.indexOf('$transition-slow:');
  for (const [name, value] of Object.entries(TOKENS)) {
    const line = new RegExp(`^\\${name}: ${value.replace(/[().%,]/g, '\\$&')};`, 'm');
    assert.match(variables, line, `${name}: ${value}`);
    assert.ok(variables.indexOf(`${name}:`) > speeds, `${name} comes after $transition-slow`);
  }
});

test('the grammar mirrors the tokens as --ocs-* custom properties, interpolated so Ruby Sass evaluates them', () => {
  const root = block(motionRules, /:root\s*\{/);
  for (const [property, token] of Object.entries(PROPERTIES)) {
    assert.match(root, new RegExp(`${property}: #\\{\\${token}\\};`), `${property}: #{${token}}`);
  }
  const reduced = block(root, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(reduced, /--ocs-rise: 0;/);
  assert.match(reduced, /--ocs-press-scale: 1;/);
  assert.match(reduced, /--ocs-enter-scale: 1;/);
});

test('no --ocs-* value in the grammar ships a Sass variable as text', () => {
  for (const path of OcsGrammar.files('_sass/open-coding')) {
    for (const [line] of rules(read(path)).matchAll(/--ocs-[\w-]+\s*:[^;{}]*;/g)) {
      assert.doesNotMatch(line.replace(/#\{[^}]*\}/g, ''), /\$/, `${path}: ${line.trim()}`);
    }
  }
  const css = OcsGrammar.compile();
  if (css) assert.doesNotMatch(css, /--ocs-[\w-]+:\s*[^;]*\$/, 'the compiled CSS has no $ in an --ocs- value');
});

test('the motion mixins are defined, and each does only its own job', () => {
  for (const name of MIXINS) assert.match(mixins, new RegExp(`@mixin ${name}\\b`), `@mixin ${name}`);
  assert.doesNotMatch(mixins, /\/\*/, 'no /* */ comment, which would be written into the CSS once per import');
  const m = rules(mixins);
  assert.match(block(m, /@mixin motion-reduce\b/), /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(block(m, /@mixin motion-hover\b/), /@media \(hover: hover\) and \(pointer: fine\)\s*\{\s*&:hover/);
  assert.match(block(m, /@mixin motion-full\b/), /html:not\(\[data-motion="lite"\]\) &[\s\S]*prefers-reduced-motion: no-preference/);
  const press = block(m, /@mixin motion-press\b/);
  assert.match(press, /transition: scale \$transition-press \$ease-out, background-color \$transition-fast ease,\s*border-color \$transition-fast ease, color \$transition-fast ease;/);
  assert.match(press, /&:active:not\(:disabled\):not\(\[aria-disabled="true"\]\)\s*\{\s*scale: \$scale;/, 'a disabled control, native or aria-disabled, never gives');
  assert.match(press, /@include motion-reduce[\s\S]*opacity: 0\.85/, 'reduced motion dims instead of giving');
  const enter = block(m, /@mixin motion-enter\b/);
  assert.match(enter, /transition: opacity \$duration \$ease-out, translate \$duration \$ease-out;/);
  assert.match(enter, /@starting-style\s*\{\s*opacity: 0;\s*translate: 0 \$rise;/);
  const leave = block(m, /@mixin motion-leave\b/);
  assert.match(leave, /&\[data-leaving\]\s*\{[^}]*opacity: 0;[^}]*scale: 0\.98;[^}]*pointer-events: none;/);
  assert.match(leave, /@include motion-reduce/, 'reduced motion leaves with opacity only');
  const stagger = block(m, /@mixin motion-stagger\b/);
  assert.match(stagger, /@supports \(order: sibling-index\(\)\)/);
  assert.match(stagger, /@supports not \(order: sibling-index\(\)\)[\s\S]*@for \$i from 2 through \$max/);
  assert.match(block(m, /@mixin motion-flap-cell\b/), /transform-origin: 50% 0;[\s\S]*backface-visibility: hidden;/);
  const land = block(m, /@mixin motion-land\b/);
  assert.match(land, /&\[data-fresh\]\s*\{\s*background-color: color-mix\(in srgb, var\(--pref-accent-color\) 12%, var\(--panel\)\);/);
  assert.match(land, /&\[data-fresh="landing"\]/);
  assert.match(land, /@if \$layer\s*\{[\s\S]*&::after\s*\{[^}]*transition: opacity \$settle ease;[\s\S]*&\[data-fresh\]::after\s*\{\s*opacity: 1;/,
    'with $layer the tint is drawn on ::after, so a row whose own colour changes keeps its own timing');
  assert.match(mixinsReadme, /### `@mixin motion-land\(\$duration, \$settle, \$layer\)`[\s\S]*`\$layer`/);
});

test('the motion element names every keyframe the grammar uses, and each moves only cheap properties', () => {
  for (const name of KEYFRAMES) assert.match(motionRules, new RegExp(`@keyframes ${name} \\{`), `@keyframes ${name}`);
  const allowed = /^(transform|translate|scale|rotate|opacity|clip-path|animation-timing-function)$/;
  for (const path of FILES) {
    const source = rules(read(path));
    for (const keyframes of OcsGrammar.blocks(source, /@keyframes [\w-]+\s*\{/)) {
      for (const [, property] of keyframes.matchAll(/([a-z-]+)\s*:(?!\s*[^;{}]*\{)/g)) {
        assert.match(property, allowed, `${path}: ${keyframes.slice(0, 30)} moves ${property}`);
      }
    }
  }
});

test('every transition names cheap properties, and only the <progress> bar moves its width', () => {
  for (const path of FILES) {
    OcsGrammar.assertTransitionsListed(rules(read(path)), path, { width: path.endsWith('progress/clock.scss') });
  }
});

test('curves and long durations come from the tokens', () => {
  for (const path of FILES) {
    const source = rules(read(path));
    assert.doesNotMatch(source, /\bease-in\b(?!-out)/, `${path}: no ease-in`);
    assert.doesNotMatch(source, /scale\(0\)|scale:\s*0\s*[;}]/, `${path}: nothing grows from scale(0)`);
    assert.doesNotMatch(source, /cubic-bezier\(|\blinear\(/, `${path}: curves come from $ease-*`);
    for (const [duration, value, unit] of source.matchAll(/(?<![\w.$-])(\d*\.?\d+)(ms|s)\b/g)) {
      const seconds = unit === 'ms' ? Number(value) / 1000 : Number(value);
      assert.ok(seconds <= 0.3, `${path}: ${duration} is longer than 0.3s; use a $motion-* token`);
    }
  }
});

test('everything that moves has a reduced-motion version', () => {
  for (const path of FILES) OcsGrammar.assertReducedMotion(rules(read(path)), path);
});

test('hover is for fine pointers only, apart from cancelling the old lift', () => {
  for (const path of FILES) {
    const source = rules(read(path));
    const outside = OcsGrammar.blocks(source, /@media \(hover: hover\) and \(pointer: fine\)/)
      .reduce((rest, gated) => rest.replace(gated, ''), source);
    for (const match of outside.matchAll(/:hover[^{]*\{([^}]*)\}/g)) {
      assert.match(match[1].trim(), /^transform: none;$/, `${path}: an ungated :hover only cancels the old lift`);
    }
  }
});

test('view transitions live inside an interpolated @supports, as Ruby Sass needs', () => {
  for (const path of OcsGrammar.files('_sass/open-coding')) {
    assert.doesNotMatch(read(path), /@supports\s+selector\(/, `${path}: no raw @supports selector(`);
  }
  const supports = block(motionRules, /@supports #\{'selector\(:active-view-transition-type\([a-z-]+\)\)'\}/);
  assert.match(supports, /::view-transition\s*\{\s*pointer-events: none;/);
  assert.match(supports, /::view-transition-group\(\*\)\s*\{[^}]*animation-duration: \$motion-settle;[^}]*animation-timing-function: \$ease-out;\s*animation-timing-function: \$ease-settle;/);
  const quiet = block(supports, /html:active-view-transition-type\(ocs-edge, ocs-golive, ocs-consent, ocs-pair, ocs-pane, ocs-swap\)/);
  assert.match(quiet, /&::view-transition-old\(root\),\s*&::view-transition-new\(root\)\s*\{\s*animation: none;/);
  assert.match(block(supports, /html:active-view-transition-type\(ocs-admit\)/), /animation-duration: \$transition-base;/);
  assert.match(block(supports, /html:active-view-transition-type\(ocs-edge\)/), /view-transition-group\(ocs-now-edge\)[^}]*\$motion-travel[^}]*\$ease-in-out/);
  // MOTION 4.5: names follow identity, so only the presenter leaving (an old picture alone) flips
  // out and only the one arriving (a new picture alone) flips in; panes that stay keep their live
  // picture. Reduced motion crossfades the same two and nothing else.
  const swap = block(supports, /html:active-view-transition-type\(ocs-swap\)\s*\{/);
  assert.match(swap, /&::view-transition-old\(\.ocs-pane\):only-child\s*\{[^}]*ocs-pane-flip-out \$motion-swap-out/);
  assert.match(swap, /&::view-transition-new\(\.ocs-pane\):only-child\s*\{[^}]*ocs-pane-flip-in \$motion-swap-in/);
  // MOTION 9.4: on a lite TV, view-transition morphs and flips become 200ms crossfades too.
  const lite = block(supports, /html\[data-motion="lite"\]\s*\{/);
  assert.match(lite, /&::view-transition-group\(\*\)\s*\{\s*animation: none;/);
  assert.match(lite, /&:active-view-transition-type\(ocs-pane, ocs-swap\)\s*\{[\s\S]*&::view-transition-old\(\.ocs-pane\):only-child\s*\{[^}]*ocs-fade-out \$transition-base[\s\S]*&::view-transition-new\(\.ocs-pane\):only-child\s*\{[^}]*ocs-fade-in \$transition-base/);
  assert.doesNotMatch(read('_sass/open-coding/elements/motion/hooks.scss'), /html\[data-motion="lite"\] \.ocs__flap-cell/, 'lite flap cells flip like the rest');
  const reduced = block(supports, /@include motion-reduce\s*\{/);
  assert.match(reduced, /&::view-transition-old\(\.ocs-pane\):only-child\s*\{[^}]*ocs-fade-out \$transition-base/);
  assert.match(reduced, /&::view-transition-new\(\.ocs-pane\):only-child\s*\{[^}]*ocs-fade-in \$transition-base/);
  const panes = block(supports, /html:active-view-transition-type\(ocs-pane, ocs-swap\)\s*\{/);
  assert.match(panes, /&::view-transition-old\(\.ocs-pane\)\s*\{\s*animation: none;\s*opacity: 0;/, 'a pane that stays shows no frozen frame');
  assert.match(panes, /&::view-transition-new\(\.ocs-pane\)\s*\{\s*animation: none;[^}]*block-size: 100%;[^}]*overflow: clip;[^}]*object-fit: cover;/,
    'its live picture fills the frame as the frame changes shape, instead of spilling past it');
  assert.match(supports, /@include motion-reduce|prefers-reduced-motion/, 'reduced motion crossfades instead');
});

test('nothing loops on a screen a room watches', () => {
  for (const name of TV_FOLDERS) OcsGrammar.assertNoLoops(rules(OcsGrammar.folder(name)), `elements/${name}`);
});

test('the press answers only on calls and screen surfaces, and where a button opts in', () => {
  for (const path of OcsGrammar.files('_sass')) {
    if (path.endsWith('buttons/press.scss') || path.endsWith('mixins/_motion.scss')) continue;
    assert.doesNotMatch(rules(read(path)), /@include motion-press\b/, `${path} leaves the press to buttons/press.scss`);
  }
  const press = rules(read('_sass/open-coding/elements/buttons/press.scss'));
  const scoped = block(press, /\[data-call\],\s*\[data-screen\],\s*\.ocs__screen\s*\{/);
  assert.match(scoped, /\.ocs__btn\s*\{\s*@include motion-press;/, 'buttons in a call, on a room display or in a screen');
  assert.match(press, /\.ocs__btn--press\s*\{\s*@include motion-press;/);
  assert.equal((press.match(/@include motion-press\b/g) || []).length, 2, 'two places, and no global one');
  assert.match(read('_sass/open-coding/elements/buttons/_main.scss'), /^@import "press";$/m);
});

test('in the compiled CSS, unscoped buttons keep their transitions and scoped ones press', (t) => {
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  const scopes = /\[data-call\]|\[data-screen\]|\.ocs__screen\b|\.ocs__btn--press/;
  const press = /^scale 0\.12s cubic-bezier\(0\.23, 1, 0\.32, 1\), background-color 0\.15s ease, border-color 0\.15s ease, color 0\.15s ease$/;
  const before = new Set(['all 0.2s', 'opacity 0.15s, background 0.2s, border-color 0.2s', 'none']);
  let scopedSeen = 0;
  for (const rule of OcsGrammar.cssRules(css)) {
    const transition = (rule.body.match(/(?:^|;)\s*transition:\s*([^;]+)/) || [])[1];
    if (!transition) continue;
    for (const selector of rule.selector.split(',').map((s) => s.trim())) {
      // Only the buttons themselves: a spinner inside a pending button is another element.
      const subject = selector.split(/\s*[>+~]\s*|\s+/).pop();
      if (!/\.ocs__btn(?![\w-])/.test(subject) && !/\.ocs__btn--press(?![\w-])/.test(subject)) continue;
      if (scopes.test(selector)) {
        assert.match(transition.trim(), press, `${selector} presses`);
        scopedSeen += 1;
      } else {
        assert.ok(before.has(transition.trim()), `${selector} keeps a transition it had before: ${transition}`);
      }
    }
  }
  assert.ok(scopedSeen >= 4, 'the four scopes are in the CSS');
  const lift = OcsGrammar.cssRules(css).find((rule) => /\[data-call\] \.ocs__btn:hover/.test(rule.selector));
  assert.ok(lift && /transform: none/.test(lift.body), 'the old hover lift is cancelled where buttons press');
});

test('one gradient: the countdown ring\'s conic-gradient, only in timers/', () => {
  for (const path of OcsGrammar.files('_sass')) {
    const source = rules(read(path));
    if (!path.includes('/elements/timers/')) assert.doesNotMatch(source, /conic-gradient/, `${path}: no conic-gradient`);
  }
  for (const name of NEW_FOLDERS) {
    const source = rules(OcsGrammar.folder(name));
    assert.doesNotMatch(source, /(linear|radial|repeating-[a-z]+)-gradient/, `elements/${name}: no other gradient`);
  }
});

test('the state hooks are styled where the README says, and only on grammar elements', () => {
  assert.match(motionRules, /\.ocs__flap\s*\{/);
  assert.match(motionRules, /\.ocs__flap-cell\s*\{[^}]*@include motion-flap-cell/);
  assert.match(motionRules, /\.ocs__sweep\s*\{/);
  assert.match(motionRules, /\.ocs__enter\s*\{\s*@include motion-enter/);
  assert.match(motionRules, /\.ocs__btn\[data-state="pending"\]/);
  assert.match(motionRules, /\.ocs__field\[data-state="failed"\]/);
  // The theme sheet frames every input with !important, so the failed frame must be !important too.
  const sheet = OcsGrammar.read('assets/js/user-preferences.js');
  const inputs = sheet.indexOf('html.user-theme-active input,');
  assert.ok(inputs > 0 && sheet.slice(inputs, inputs + 300).includes('border-color: ${fieldBorder} !important;'));
  assert.match(motionRules, /\.ocs__field\[data-state="failed"\][^]*?> \.ocs__input\s*\{\s*border-color: map-get\(\$status-tones, bad\) !important;/);
  // A timeline is a list in time order, with no index numbers (house rule).
  assert.match(OcsGrammar.read('_sass/open-coding/elements/trees/_main.scss'), /\.ocs__tree--timeline\s*\{[^}]*list-style: none;/);
  assert.match(motionRules, /\[data-leaving\]|@include motion-leave/);
  assert.match(motionRules, /html\[data-motion="lite"\]/);
  // MOTION 7.3: a pending button's new label stays readable, its spinner sits on the label's line.
  assert.match(motionRules, /\.ocs__btn\[data-state="pending"\]\s*\{[^]*?> \.ocs__spinner\s*\{[^}]*margin: 0;/);
  assert.match(motionRules, /\.ocs__btn\[data-state="pending"\]:disabled\s*\{\s*opacity: 1;/);
  assert.match(motionRules, /\.ocs__btn\[data-state="pending"\]\s*\{[^}]*gap: 0\.5em;/,
    'the spinner keeps the gap an icon has from the label, so "Pairing…" never touches it');
  // MOTION 7.6: a flat block, no shimmer, shown only once loading passes 150ms.
  assert.match(motionRules, /\.ocs__skeleton\s*\{[^}]*background-color: var\(--panel\);[^}]*animation: ocs-fade-in \$transition-fast ease \$transition-fast backwards;/);
  assert.match(motionRules, /\.ocs__band--card \.ocs__skeleton[^{]*\{\s*background-color: color-mix\(in srgb, var\(--pref-text-color\) 8%, var\(--panel\)\);/);
  // A bare [data-state] selector would restyle the quiz and game pages that already use it.
  for (const [selector] of motionRules.matchAll(/^[^{}\n]*\[data-state[^{}\n]*\{/gm)) {
    assert.match(selector, /\.ocs__[\w-]+\[data-state/, `"${selector.trim()}" is scoped to a grammar element`);
  }
});

test('a timeline\'s guide line grows only during the kit\'s reveal, so a calm timeline never moves', () => {
  // MOTION 5.8: the line grows at the start of the reveal of fresh entries; older entries never animate
  // and afterwards the timeline is calm. The kit marks the timeline itself data-fresh="landing" for the
  // reveal, so an entry that arrives live lands without the whole line regrowing. A rule that stays on
  // also keeps a finished animation in document.getAnimations(), which MOTION 9.3 wants empty at rest.
  const trees = OcsGrammar.read('_sass/open-coding/elements/trees/_main.scss');
  assert.match(trees, /&\[data-fresh="landing"\]::before\s*\{\s*animation: ocs-edge-grow \$motion-reveal \$ease-out backwards;/);
  const line = trees.match(/\.ocs__tree--timeline\s*\{[\s\S]*?&::before\s*\{([^}]*)\}/)[1];
  assert.doesNotMatch(line, /animation/, 'at rest the line is simply drawn');
  assert.match(trees, /@include motion-reduce\s*\{\s*\.ocs__tree--timeline\[data-fresh="landing"\]::before\s*\{\s*animation: none;/,
    'reduced motion cancels it with a selector as specific as the one that starts it');
  assert.match(OcsGrammar.read('_sass/open-coding/README.md'),
    /`ocs__tree--timeline`[^]*?data-fresh="landing"`\s+on\s+the\s+timeline\s+itself/);
});

test('a moment that ends where its element rests fills backwards only, so once done nothing lingers', (t) => {
  // MOTION 9.3 wants document.getAnimations() empty at rest. A finished animation that fills forwards
  // stays in it for as long as its rule matches, and leaves its last transform or clip on the element
  // (a compositing layer, a clipped focus ring). The exceptions end somewhere else on purpose: a
  // takeover layer's states, which the kit changes once the moment is done, and the view-transition
  // pseudo-elements, which go away with the transition.
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  const resting = /\bocs-(flap-in|rise-in|fade-in|edge-grow|land|dot-fill)\b/;
  const lingering = [];
  for (const { selector, body } of OcsGrammar.cssRules(css)) {
    if (/::view-transition|ocs__screen-layer--takeover\[data-state/.test(selector)) continue;
    for (const [, value] of body.matchAll(/(?:^|;)\s*animation:\s*([^;]+)/g)) {
      for (const one of value.split(/,(?![^(]*\))/)) {
        if (resting.test(one) && /\b(both|forwards)\b/.test(one)) lingering.push(`${selector} { animation: ${one.trim()} }`);
      }
    }
  }
  assert.deepEqual(lingering, []);
});

test('the compiled grammar keeps the newer CSS Ruby Sass passes through', (t) => {
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.match(css, /@starting-style/);
  assert.match(css, /linear\(0, 0\.0046 1\.2%/);
  assert.match(css, /:active-view-transition-type\(/);
  assert.match(css, /::view-transition-group\(\*\)/);
  assert.match(css, /--ocs-ease-out: cubic-bezier\(0\.23, 1, 0\.32, 1\);/);
});

test('the README documents every hook, keyframe, mixin and view-transition type', () => {
  for (const name of HOOKS) assert.ok(readme.includes(name) || toasts.includes(name), `README Motion names ${name}`);
  for (const name of KEYFRAMES) assert.ok(readme.includes(`\`${name}\``), `README Motion names ${name}`);
  for (const name of TYPES) assert.ok(readme.includes(`\`${name}\``), `README Motion names ${name}`);
  for (const name of Object.keys(TOKENS)) assert.ok(readme.includes(`\`${name}\``), `README Motion lists ${name}`);
  for (const name of MIXINS) {
    assert.ok(readme.includes(`\`${name}\``), `README Motion names ${name}`);
    assert.ok(mixinsReadme.includes(`### \`@mixin ${name}`), `mixins README documents ${name}`);
  }
  assert.ok(OcsGrammar.sharedRow('ocs__flap'), 'a Shared pieces row for the motion hooks');
  assert.match(readme, /reduced motion/i);
  assert.match(readme, /lite/);
});

test('entries that land together come in the order the kit numbers them, and one alone lands at once', (t) => {
  // A sibling stagger lost to the landing shorthand in browsers with sibling-index() (it resets the
  // delay) and, in the rest, held a live entry back by its place in a long timeline. The kit numbers
  // what lands together with --ocs-stagger-index instead (records-in-chat's minutes sections).
  const land = block(mixins, /@mixin motion-land\b/);
  assert.match(land, /&\[data-fresh="landing"\]\s*\{\s*animation: ocs-land \$duration \$ease-out backwards;\s*animation-delay: calc\(var\(--ocs-stagger-index, 0\) \* #\{\$motion-stagger\}\);/,
    'the delay comes after the shorthand that would reset it');
  const trees = rules(read('_sass/open-coding/elements/trees/_main.scss'));
  assert.doesNotMatch(block(trees, /> \.ocs__tree-item\s*\{/), /motion-stagger/, 'no sibling stagger on timeline entries');
  assert.match(OcsGrammar.section('Trees'), /--ocs-stagger-index/);
  assert.match(readme, /--ocs-stagger-index/);
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  const entry = OcsGrammar.cssRules(css).filter(({ selector }) => selector.includes('.ocs__tree--timeline > .ocs__tree-item'));
  const landing = entry.find(({ selector, at }) => !at && selector === '.ocs__tree--timeline > .ocs__tree-item[data-fresh="landing"]');
  assert.ok(landing, 'a landing rule for timeline entries');
  assert.match(landing.body, /animation: ocs-land 0\.32s [^;]+ backwards;\s*animation-delay: calc\(var\(--ocs-stagger-index, 0\) \* 40ms\);/);
  assert.equal(entry.filter(({ selector }) => /:nth-child/.test(selector)).length, 0, 'no position-based delay');
  return undefined;
});

test('a changed value can wait for --ocs-delay before its own steps, on a page and on a TV', (t) => {
  const stagger = block(mixins, /@mixin motion-stagger\b/);
  assert.match(stagger, /\$offset: null/);
  assert.match(stagger, /calc\(#\{\$offset\} \+ \(min\(sibling-index\(\), #\{\$max\}\) - 1\) \* #\{\$step\}\)/);
  const change = block(mixins, /@mixin motion-change\b/);
  assert.equal((change.match(/@include motion-stagger\([^)]*var\(--ocs-delay, 0ms\)\)/g) || []).length, 2, 'the rise and the flap both wait');
  assert.match(mixinsReadme, /### `@mixin motion-stagger\(\$step, \$max, \$property, \$offset\)`/);
  assert.match(readme, /`--ocs-delay`/);
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  const cell = OcsGrammar.cssRules(css).filter(({ selector }) => selector.startsWith('.ocs__flap-cell[data-changed]'));
  assert.ok(cell.some(({ at, body }) => /sibling-index\(\)\)/.test(at) && /animation-delay: calc\(var\(--ocs-delay, 0ms\) \+ \(min\(sibling-index\(\), 12\) - 1\) \* 40ms\);/.test(body)));
  // Without sibling-index(), the first cell waits too, and each later one adds its step.
  const fallback = cell.filter(({ at }) => /not \(order: sibling-index\(\)\)/.test(at));
  assert.ok(fallback.some(({ selector, body }) => selector === '.ocs__flap-cell[data-changed]' && /animation-delay: var\(--ocs-delay, 0ms\);/.test(body)));
  assert.ok(fallback.some(({ selector, body }) => selector === '.ocs__flap-cell[data-changed]:nth-child(2)' && /animation-delay: calc\(var\(--ocs-delay, 0ms\) \+ 40ms\);/.test(body)));
  // Values with no delay set start as they did.
  assert.match(css, /\.ocs__board \[data-changed\]:nth-child\(2\)\s*\{\s*animation-delay: calc\(var\(--ocs-delay, 0ms\) \+ 40ms\);/);
  return undefined;
});

test('a fresh timeline entry grows its accent edge as it lands, keeps it with the tint, and stills it when asked', (t) => {
  const trees = rules(read('_sass/open-coding/elements/trees/_main.scss'));
  OcsGrammar.assertThemeColoursOnly(trees, 'elements/trees');
  OcsGrammar.assertTransitionsListed(trees, 'elements/trees');
  const edge = block(trees, /> \.ocs__tree-item::before\s*\{/);
  assert.match(edge, /width: 0\.25em;/);
  assert.match(edge, /background-color: var\(--pref-accent-color\);/);
  assert.match(edge, /opacity: 0;/);
  assert.match(edge, /transform-origin: 50% 0;/);
  assert.match(edge, /transition: opacity \$motion-fresh ease;/, 'it settles with the tint');
  assert.match(block(trees, /> \.ocs__tree-item\[data-fresh\]::before\s*\{/), /opacity: 1;\s*transition: none;/,
    'the edge is there at once: only its fade back is slow');
  assert.match(block(trees, /> \.ocs__tree-item\[data-fresh="landing"\]::before\s*\{/),
    /animation: ocs-edge-grow \$transition-base \$ease-out backwards;\s*animation-delay: calc\(var\(--ocs-stagger-index, 0\) \* #\{\$motion-stagger\}\);/);
  assert.match(trees, /@include motion-reduce\s*\{[\s\S]*\.ocs__tree--timeline > \.ocs__tree-item\[data-fresh="landing"\]::before\s*\{\s*animation: none;/);
  assert.match(OcsGrammar.section('Trees'), /edge grows/);
  const css = OcsGrammar.compile();
  if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
  assert.ok(css.includes('.ocs__tree--timeline > .ocs__tree-item[data-fresh="landing"]::before'));
  return undefined;
});
