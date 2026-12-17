// Countdowns and clocks (UI-DIRECTION 5.4, MOTION-DIRECTION 6.3): tabular digits that warn, then
// say when time is over, as a pill or a ring. The ring is the grammar's only gradient, a data mark.
// Run: node --test tests/ocs_timers.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { block, read } = OcsGrammar;
const source = OcsGrammar.folder('timers');
const rules = OcsGrammar.rules(source);
const clock = OcsGrammar.rules(read('_sass/open-coding/elements/progress/clock.scss'));

OcsGrammar.registerBasics(test, {
  folder: 'timers', heading: 'Timers', shared: ['ocs__countdown', 'ocs__clock'],
  compiled: ['.ocs__countdown--ring::before', 'conic-gradient(', '.ocs__progress--clock'],
});

test('digits are bold, tabular and never wrap, so a ticking time keeps its width', () => {
  const digits = block(rules, /\.ocs__countdown,\s*\.ocs__clock\s*\{/);
  assert.match(digits, /font-variant-numeric: tabular-nums/);
  assert.match(digits, /font-weight: 700/);
  assert.match(digits, /white-space: nowrap/);
});

test('warn and over take a status tone tint and a mark whose shape tells them apart without colour', () => {
  assert.match(block(rules, /^\.ocs__countdown\s*\{/m), /transition: background-color \$transition-slow ease, border-color \$transition-slow ease/);
  const warn = block(rules, /^\.ocs__countdown--warn\s*\{/m);
  assert.match(warn, /map-get\(\$status-tones, warn\)/);
  assert.match(warn, /@include status-mark\(triangle, /, 'warn shows the soon triangle');
  const over = block(rules, /^\.ocs__countdown--over\s*\{/m);
  assert.match(over, /map-get\(\$status-tones, bad\)/);
  assert.match(over, /@include status-mark\(square, /, 'over shows the stop square');
  for (const state of [warn, over]) assert.match(state, /color-mix\(in srgb, [^;]+ 12%, var\(--panel\)\)/);
  assert.match(rules, /border-radius: \$radius-pill/);
});

test('the ring draws time left as a conic arc over a quiet track, edged in the text colour', () => {
  const ring = block(rules, /^\.ocs__countdown--ring\s*\{/m);
  assert.match(ring, /--ocs-countdown-tone: var\(--pref-accent-color\)/);
  assert.match(ring, /aspect-ratio: 1/);
  assert.match(ring, /conic-gradient\(var\(--ocs-countdown-tone\) calc\(var\(--ocs-countdown-left, 1\) \* 1turn\), \$countdown-track 0\)/,
    'the kit sets --ocs-countdown-left from 1 down to 0');
  assert.match(ring, /outline: [^;]*solid var\(--pref-text-color\)/, 'the ring\'s shape meets 3:1 by itself in every theme');
  assert.match(rules, /\$countdown-track: color-mix\(in srgb, var\(--pref-text-color\) 15%, var\(--pref-bg-color\)\);/);
  assert.match(block(rules, /^\.ocs__countdown--warn\s*\{/m), /--ocs-countdown-tone: #\{map-get\(\$status-tones, warn\)\};/);
  assert.match(block(rules, /^\.ocs__countdown--over\s*\{/m), /--ocs-countdown-tone: #\{map-get\(\$status-tones, bad\)\};/);
  assert.match(rules, /\.ocs__countdown--ring\.ocs__countdown--over::before\s*\{[^}]*background: var\(--ocs-countdown-tone\)/, 'over: the whole ring takes the tone');
  assert.match(rules, /\.ocs__countdown--ring\.ocs__countdown--warn::after/, 'a warning ring tints its middle');
});

test('a ring keeps one size whatever it says; words such as "over" sit small under the time', () => {
  const ring = block(rules, /^\.ocs__countdown--ring\s*\{/m);
  assert.match(ring, /inline-size: 4\.5em;/);
  assert.match(ring, /font-size: \$text-xl;/, 'on a page the digits read at 18px in an 81px ring');
  assert.doesNotMatch(ring, /min-inline-size|padding: 0\.75em/, 'its size never follows its text');
  assert.match(ring, /> small\s*\{[^}]*font-size: max\(#\{\$text-sm\}, 0\.36em\);/, '12px on a page, meta size (32px) on a TV ring');
  assert.match(OcsGrammar.section('Timers'), /0:12<small>over<\/small>/);
});

test('conic-gradient appears only in timers/, the one data mark the grammar draws with a gradient', () => {
  for (const path of OcsGrammar.files('_sass')) {
    if (path.includes('/elements/timers/')) continue;
    assert.doesNotMatch(OcsGrammar.rules(read(path)), /conic-gradient/, path);
  }
});

test('in a screen a countdown reads at figure size, and the clock progress bar ticks linearly', () => {
  assert.match(rules, /\.ocs__screen \.ocs__countdown--ring\s*\{\s*@include screen-type\(title\)/, 'a ring 4.5 title-sizes wide, about 40% of a TV\'s height');
  assert.match(rules, /\.ocs__screen > \.ocs__card-header:has\(> \.ocs__section-title\) \.ocs__countdown\s*\{\s*@include screen-type\(title\)/);
  assert.match(rules, /\.ocs__screen--compact > \.ocs__card-header:has\(> \.ocs__section-title\) \.ocs__countdown\s*\{\s*@include screen-type\(row\)/, 'a compact header keeps its countdown at row size');
  assert.doesNotMatch(rules, /\.ocs__screen(--compact)? > \.ocs__card-header \.ocs__countdown/, 'a countdown in another row keeps the row size');
  assert.match(clock, /\.ocs__progress--clock/);
  assert.match(clock, /transition: width \$motion-tick linear/);
  assert.match(clock, /html\[data-motion="lite"\][^{]*\{[^}]*transition: none/);
  OcsGrammar.assertTransitionsListed(clock, 'progress/clock.scss', { width: true });
  OcsGrammar.assertNoLoops(clock, 'progress/clock.scss');
});

test('the README shows a pill and a ring countdown and says over must say so in words', () => {
  const section = OcsGrammar.section('Timers');
  assert.match(section, /ocs__countdown--ring/);
  assert.match(section, /ocs__countdown--over/);
  assert.match(section, /--ocs-countdown-left/);
  assert.match(section, /in words/);
  assert.match(OcsGrammar.section('Progress'), /ocs__progress--clock/);
});
