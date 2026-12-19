// Banners and toasts (UI-DIRECTION 5.6, MOTION-DIRECTION 7.4): one line that says what is happening
// across the top of a page or a room screen, and the brief notes a page raises after an action.
// Run: node --test tests/ocs_banner.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block } = OcsGrammar;
const rules = OcsGrammar.rules(OcsGrammar.folder('banners'));

OcsGrammar.registerBasics(test, {
  folder: 'banners', heading: 'Banner', shared: ['ocs__banner', 'ocs__toasts'],
  compiled: ['.ocs__banner--toast', '.ocs__toasts'],
});

test('a banner is one wrapping row on the callout\'s quiet surface, with no border', () => {
  const banner = block(rules, /^\.ocs__banner\s*\{/m);
  assert.match(banner, /display: flex/);
  assert.match(banner, /flex-wrap: wrap/);
  assert.match(banner, /justify-content: space-between/);
  assert.match(banner, /border-radius: \$radius-lg/);
  assert.match(banner, /color-mix\(in srgb, var\(--pref-text-color\) 5%, var\(--panel\)\)/, 'the callout\'s surface');
  assert.match(banner, /\bborder: 0;/, 'no border: a banner is a tone, not a box');
});

test('live, warn and bad banners tint the page with a status tone; live carries the now edge', () => {
  for (const [modifier, tone] of [['live', 'live'], ['warn', 'warn'], ['bad', 'bad']]) {
    const tinted = block(rules, new RegExp(`^\\.ocs__banner--${modifier}\\s*\\{`, 'm'));
    assert.match(tinted, new RegExp(`map-get\\(\\$status-tones, ${tone}\\)`), modifier);
    assert.match(tinted, /12%, var\(--pref-bg-color\)\)/, `${modifier} tints the page colour`);
  }
  assert.match(block(rules, /^\.ocs__banner--live\s*\{/m), /border-inline-start: 0\.25em solid/);
});

test('the parts: a headline, an action and a close button', () => {
  assert.match(rules, /\.ocs__banner-text\s*\{/);
  assert.match(rules, /\.ocs__banner-action\s*\{/);
  assert.match(rules, /\.ocs__banner-close\s*\{/);
  assert.match(rules, /\.ocs__screen \.ocs__banner\s*\{\s*@include screen-type\(row\)/);
});

test('a moment that just happened: the edge grows down as the banner drops in and its number flaps once, when motion is welcome', () => {
  const edge = block(rules, /^\.ocs__banner--edge\s*\{/m);
  assert.match(edge, /border-inline-start-color: transparent/, 'the edge is a layer over the border, so it can grow');
  assert.match(edge, /transform-origin: 50% 0/);
  assert.match(edge, /@include motion-full/);
  assert.match(edge, /animation: ocs-edge-grow \$transition-base \$ease-out 80ms backwards/);
  assert.match(edge, /\.ocs__flap-cell\[data-changed\]\s*\{\s*@include motion-flap-cell;\s*animation: ocs-flap-in \$motion-flap \$ease-snap backwards/);
  const screen = block(rules, /^\.ocs__screen \.ocs__banner--edge\s*\{/m);
  assert.match(screen, /@include screen-type\(title\)/);
  assert.match(screen, /min-height: 1\.15lh/, 'it covers the title row it lies over, descenders too');
  assert.match(screen, /> \*\s*\{\s*@include screen-type\(row\)/, 'its words stay at row size');
});

test('a banner drops in and fades out; under reduced motion it only fades', () => {
  const banner = block(rules, /^\.ocs__banner\s*\{/m);
  assert.match(banner, /@starting-style\s*\{\s*opacity: 0;\s*translate: 0 calc\(-1 \* var\(--ocs-rise\)\);/);
  assert.match(banner, /@include motion-leave/);
});

test('toasts gather in one region, bottom centre on phones and bottom end from tablet width, never on a TV', () => {
  const region = block(rules, /^\.ocs__toasts\s*\{/m);
  assert.match(region, /position: fixed/);
  assert.match(region, /inset-block-end: max\(#\{\$spacing-md\}, env\(safe-area-inset-bottom\)\)/);
  assert.match(region, /@media \(min-width: \$breakpoint-mobile\)/);
  assert.match(region, /transition-behavior: allow-discrete/, 'the region hides with display and overlay');
  assert.match(rules, /\.ocs__screen \.ocs__toasts,\s*\[data-screen\] \.ocs__toasts\s*\{\s*display: none/);
  const toast = block(rules, /^\.ocs__banner--toast\s*\{/m);
  assert.match(toast, /background-color: var\(--panel-mid\)/);
  assert.match(toast, /box-shadow: \$shadow-sm/, 'a toast floats, so it is the one banner with a shadow');
  assert.match(toast, /translate: 0 100%/);
  assert.match(toast, /\$ease-drawer/);
});

test('the README shows the region with a status list and an alert list, and a Reconnecting banner', () => {
  const toasts = OcsGrammar.section('Toasts');
  const example = OcsGrammar.example(toasts);
  assert.match(example, /class="ocs__toasts"/);
  assert.match(example, /popover="manual"/);
  assert.match(example, /role="status"/);
  assert.match(example, /role="alert"/);
  assert.match(OcsGrammar.section('Banner'), /Reconnecting/);
  assert.match(OcsGrammar.section('Banner'), /ocs__callout/, 'the reuse note');
});
