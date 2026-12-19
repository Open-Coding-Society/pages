// The grammar guard: the calls, capstone, events, calendar and help-desk systems style themselves
// only through the ocs__ grammar in _sass/open-coding/, so a new look becomes reusable grammar
// instead of per-page or per-feature CSS. Compared with the baseline (upstream main's state,
// tests/fixtures/ocs_grammar_guard_baseline.json), the test fails when one of those systems gains or
// changes Sass, a style attribute, a colour written from JavaScript or a .style property other than
// an --ocs-* custom property; when a gradient appears outside the timers' ring; or when a new
// .scss file under _sass/open-coding/ is never imported.
//
// After a reviewed change that should be allowed (a team's capstone Sass edit, say), record the new
// state: UPDATE_GUARD_BASELINE=1 node --test tests/ocs_grammar_guard.test.mjs
// Run: node --test tests/ocs_grammar_guard.test.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import test from 'node:test';
import { OcsGrammar } from './support/ocs_grammar.mjs';

const { read } = OcsGrammar;
const SYSTEMS = ['calls', 'capstone', 'events', 'calendar', 'help-desk'];
const BASELINE = 'tests/fixtures/ocs_grammar_guard_baseline.json';
const UPDATE = 'UPDATE_GUARD_BASELINE=1 node --test tests/ocs_grammar_guard.test.mjs';
const NEW_FOLDERS = ['motion', 'screens', 'boards', 'readouts', 'timers', 'codes', 'banners', 'panes', 'signals',
  'captions', 'pads', 'ink', 'print', 'listings'];
const COLOUR = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(|['"`](white|black|red|green|blue|yellow|orange|purple|pink|gray|grey)['"`]/i;

// Every file under a folder, skipping what never ships: docs, READMEs and tests.
function shipped(dir) {
  const out = [];
  const walk = (path) => {
    for (const entry of listing(path)) {
      const child = `${path}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!['docs', 'tests', 'node_modules'].includes(entry.name)) walk(child);
      } else if (!/^README/i.test(entry.name)) {
        out.push(child);
      }
    }
  };
  walk(dir);
  return out.sort();
}

function listing(path) {
  try {
    return OcsGrammar.listDirectory(path);
  } catch {
    return [];
  }
}

const count = (text, pattern) => text.split('\n').filter((line) => pattern.test(line)).length;

// Lines of JavaScript that set an element's look directly, other than an --ocs-* custom property.
const STYLE_WRITE = /\.style\.(?!setProperty\(\s*['"`]--ocs-)(?!removeProperty)[a-zA-Z]+\s*(=(?!=)|\()|\.style\[[^\]]+\]\s*=(?!=)|\.style\.cssText|Object\.assign\([^)]*\.style\b|setAttribute\(\s*['"`]style['"`]/;
const COLOUR_WRITE = new RegExp(`(style|fill|stroke)[^\\n]*(${COLOUR.source})`, 'i');

function systemState() {
  const state = { sass: {}, styleAttributes: {}, colourWrites: {}, styleWrites: {} };
  for (const system of SYSTEMS) {
    for (const path of shipped(`_projects/systems/${system}`)) {
      const text = read(path);
      if (path.endsWith('.scss') || path.includes('/sass/')) {
        state.sass[path] = createHash('sha256').update(text).digest('hex');
      }
      if (/\.(html|md|liquid)$/.test(path)) {
        const found = count(text, /\sstyle\s*=\s*["'{]/);
        if (found) state.styleAttributes[path] = found;
      }
      if (/\.(m?js|html)$/.test(path)) {
        const colours = count(text, COLOUR_WRITE);
        if (colours) state.colourWrites[path] = colours;
        const writes = count(text, STYLE_WRITE);
        if (writes) state.styleWrites[path] = writes;
      }
    }
  }
  return state;
}

// The .scss files under _sass/open-coding/ that no @import chain from a _main.scss (or the site's
// stylesheets) reaches.
function unreachableSass() {
  const all = OcsGrammar.files('_sass').filter((path) => path.startsWith('_sass/open-coding/'));
  const roots = OcsGrammar.files('_sass').filter((path) => !path.startsWith('_sass/open-coding/'))
    .concat(['_sass/open-coding/_main.scss', 'assets/css/style.scss']);
  const seen = new Set();
  const visit = (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    const text = OcsGrammar.rules(read(path));
    for (const [, list] of text.matchAll(/@import\s+([^;]+);/g)) {
      for (const raw of list.split(',')) {
        const name = raw.trim().replace(/^['"]|['"]$/g, '');
        if (!name || /^url\(|\.css$|^http/.test(name)) continue;
        const target = resolveImport(dirname(path), name);
        if (target) visit(target);
      }
    }
  };
  roots.forEach(visit);
  return all.filter((path) => !seen.has(path)).sort();
}

function resolveImport(from, name) {
  const candidates = [];
  for (const base of [posix.join(from, name), posix.join('_sass', name)]) {
    const dir = posix.dirname(base);
    const file = posix.basename(base);
    candidates.push(`${dir}/${file}`, `${dir}/${file}.scss`, `${dir}/_${file}.scss`, `${dir}/_${file}`,
      `${base}/_main.scss`, `${base}/main.scss`);
  }
  return candidates.find((path) => /\.scss$/.test(path) && read(path) !== '') || null;
}

function gradients() {
  const found = [];
  for (const path of OcsGrammar.files('_sass').concat(OcsGrammar.files('_projects'))) {
    const text = OcsGrammar.rules(read(path));
    if (/conic-gradient/.test(text) && !path.startsWith('_sass/open-coding/elements/timers/')) found.push(`${path}: conic-gradient`);
    const folder = (path.match(/^_sass\/open-coding\/elements\/([^/]+)\//) || [])[1];
    if (NEW_FOLDERS.includes(folder) && /(linear|radial|repeating-[a-z]+)-gradient/.test(text)) found.push(`${path}: gradient`);
  }
  return found;
}

const current = { ...systemState(), unreachableSass: unreachableSass() };
if (process.env.UPDATE_GUARD_BASELINE === '1') {
  writeFileSync(join(OcsGrammar.ROOT, BASELINE), `${JSON.stringify(current, null, 2)}\n`);
}
const baseline = JSON.parse(read(BASELINE) || '{}');

// New entries, or entries whose number went up (or whose hash changed).
function grew(name) {
  const before = baseline[name] || {};
  return Object.entries(current[name]).filter(([path, value]) => (
    typeof value === 'number' ? value > (before[path] || 0) : value !== before[path]
  )).map(([path, value]) => `${path} (${typeof value === 'number' ? `${before[path] || 0} -> ${value}` : value})`);
}

test('the baseline exists, recorded from upstream main', () => {
  assert.ok(baseline.sass, `${BASELINE} is missing; record it with ${UPDATE}`);
});

test('the guarded systems gain no Sass and their existing Sass is unchanged', () => {
  assert.deepEqual(grew('sass'), [], `styles go in the ocs__ grammar (_sass/open-coding/); after review, ${UPDATE}`);
});

test('their pages and includes gain no style attributes', () => {
  assert.deepEqual(grew('styleAttributes'), [], 'use grammar classes, not style attributes');
});

test('their JavaScript writes no colours into style, fill or stroke', () => {
  assert.deepEqual(grew('colourWrites'), [], 'colours come from theme variables in the grammar');
});

test('their JavaScript sets no .style property other than an --ocs-* custom property', () => {
  assert.deepEqual(grew('styleWrites'), [], "use classes, data attributes or style.setProperty('--ocs-…')");
});

test('conic-gradient lives only in the timers\' ring, and the new element folders draw no other gradient', () => {
  assert.deepEqual(gradients(), []);
});

test('every .scss file under _sass/open-coding/ is imported somewhere', () => {
  const known = new Set(baseline.unreachableSass || []);
  assert.deepEqual(current.unreachableSass.filter((path) => !known.has(path)), [], 'import it from its _main.scss');
});
