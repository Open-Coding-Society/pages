// The ocs__screen grammar element: a page that fills the window, or the whole screen once it asks
// for full screen, such as the calls room display on a classroom TV. These tests read the Sass and
// the README the way tests/ocs_ticker.test.mjs does; the grammar README forbids literal colors.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

const elements = await read('_sass/open-coding/elements/_main.scss');
const readme = await read('_sass/open-coding/README.md');
const screen = (
  await Promise.all(['_main', 'common'].map((name) => read(`_sass/open-coding/elements/screens/${name}.scss`)))
).join('\n');
// Comments explain the rules; only the rules themselves are checked.
const rules = screen.replace(/\/\/[^\n]*/g, '');
const start = readme.indexOf('### Screen');
const section = readme.slice(start, readme.indexOf('\n### ', start + 1));
const example = (section.match(/```html\n([\s\S]*?)```/) || [])[1] || '';

// The declarations inside the first `<selector> { ... }` block whose opening matches.
function block(opening) {
  const at = rules.search(opening);
  assert.notEqual(at, -1, `no block matching ${opening}`);
  return rules.slice(rules.indexOf('{', at) + 1, rules.indexOf('}', at));
}

test('the grammar imports the screen element', () => {
  assert.match(elements, /^@import "screens\/main\.scss";$/m);
});

test('the screen writes no literal colors, so every theme preset recolors it', () => {
  assert.doesNotMatch(rules, /#[0-9a-f]{3,8}\b/i, 'no hex colors');
  assert.doesNotMatch(rules, /\b(rgba?|hsla?)\(/i, 'no rgb() or hsl() colors');
  assert.doesNotMatch(rules, /:\s*(white|black)\b/i, 'no named colors');
});

test('the surface fills the window with the theme\'s page colors, also in full screen', () => {
  // A browser paints a full-screen element black unless it has a background of its own.
  const surface = block(/^\.ocs__screen\s*\{/m);
  assert.match(surface, /min-height:\s*100vh/);
  assert.match(surface, /display:\s*flex/);
  assert.match(surface, /flex-direction:\s*column/);
  assert.match(surface, /background:\s*var\(--pref-bg-color\)/);
  assert.match(surface, /color:\s*var\(--pref-text-color\)/);
  assert.match(rules, /\.ocs__screen:fullscreen\s*\{[^}]*height:\s*100vh/, 'in full screen the column fits the screen');
});

test('the fill part takes the rest of the height and keeps a picture whole', () => {
  const fill = block(/^\.ocs__screen-fill\s*\{/m);
  assert.match(fill, /flex:\s*1 1 0/);
  assert.match(fill, /min-height:\s*0/, 'a tall picture shrinks instead of pushing the page past the screen');
  assert.match(fill, /object-fit:\s*contain/, 'a shared screen is never cropped');
});

test('the README shows the element and names the page that uses it', () => {
  assert.notEqual(start, -1, 'the grammar reference has a Screen section');
  assert.match(example, /class="ocs__screen"/);
  assert.match(example, /class="ocs__screen-fill"/);
  assert.match(section, /\/calls\/display\//);
});
