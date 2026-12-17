// The in-call tools' grammar: ink strokes in a person's tone, the caption band, a shared element's
// stacking context and the code listing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('ink strokes keep their drawer’s tone, and a dot takes the same tone', () => {
  const ink = read('_sass/open-coding/elements/ink/_main.scss');
  assert.match(ink, /\.ocs__ink--draw \{[^}]*touch-action: none/);
  assert.match(ink, /\.ocs__ink-stroke \{[^}]*vector-effect: non-scaling-stroke/);
  for (const tone of ['go', 'warn', 'text']) {
    assert.match(ink, new RegExp(`\\.ocs__ink-stroke\\[data-tone="${tone}"\\]`));
    assert.match(ink, new RegExp(`\\.ocs__ink-dot\\[data-tone="${tone}"\\]::before`));
  }
});

test('a screen keeps the caption band’s room while captions show, and an empty box shows nothing', () => {
  const captions = read('_sass/open-coding/elements/captions/_main.scss');
  assert.match(captions, /\.ocs__screen:has\(> \.ocs__screen-layer\[data-layer="overlay"\] > \.ocs__captions\)/);
  assert.match(captions, /\.ocs__captions:empty \{\s*visibility: hidden;/);
});

test('a shared element is its own stacking context, and a pane holds what lies over it', () => {
  const pane = read('_sass/open-coding/elements/panes/pane.scss');
  assert.match(pane, /\.ocs__capture \{\s*isolation: isolate;/);
  assert.match(pane, /\.ocs__pane \{[^}]*position: relative;/);
});

test('the listing is imported, hangs a wrapped line under its code and clips on a screen', () => {
  assert.match(read('_sass/open-coding/elements/_main.scss'), /@import "listings\/main.scss";/);
  const listing = read('_sass/open-coding/elements/listings/_main.scss');
  assert.match(listing, /var\(--ocs-listing-indent, 0\)/);
  assert.match(listing, /\.ocs__screen \.ocs__listing \{[^}]*overflow: hidden;/);
  assert.match(listing, /\.ocs__listing code \{[^}]*background-color: transparent !important;/);
});
