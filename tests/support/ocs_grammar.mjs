// Reading and checking the ocs__ grammar for the element tests (tests/ocs_<name>.test.mjs), in the
// style of tests/ocs_ticker.test.mjs: read the Sass and the README, drop the // comments, find a
// block, and compile the whole grammar with Ruby Sass 3.7.4, the compiler the site build uses.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ELEMENTS = '_sass/open-coding/elements';

// The theme variables a grammar colour may come from (UI-DIRECTION 3), the legacy colours the
// status pills fall back to when the theme engine hasn't run, and the grammar's own --ocs-* ones.
const THEME_VARIABLES = new Set([
  '--pref-bg-color', '--pref-text-color', '--pref-accent-color', '--pref-font-family', '--pref-font-size',
  '--panel', '--panel-mid', '--ui-bg', '--ui-border', '--text-muted', '--field-border',
  '--priority-p0', '--priority-p1', '--priority-p2', '--priority-p3', '--warn', '--red', '--green',
]);

const NAMED_COLOURS = /(^|[\s,(:])(white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|silver|navy|teal|maroon|lime|aqua|fuchsia|olive)(?=$|[\s,);!])/im;

let compiled = null;

export class OcsGrammar {
  static ROOT = ROOT;

  // A missing file reads as empty, so a test fails on what it expected rather than crashing.
  static read(path) {
    return existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), 'utf8') : '';
  }

  // Every .scss file in a folder under elements/, in name order, joined.
  static folder(name) {
    return OcsGrammar.files(`${ELEMENTS}/${name}`).map((path) => OcsGrammar.read(path)).join('\n');
  }

  static listDirectory(dir) {
    return readdirSync(join(ROOT, dir), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  }

  static files(dir) {
    const out = [];
    if (!existsSync(join(ROOT, dir))) return out;
    for (const entry of readdirSync(join(ROOT, dir)).sort()) {
      const path = `${dir}/${entry}`;
      if (statSync(join(ROOT, path)).isDirectory()) out.push(...OcsGrammar.files(path));
      else if (entry.endsWith('.scss')) out.push(path);
    }
    return out;
  }

  // Comments explain the rules; only the rules themselves are checked.
  static rules(source) {
    return source.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  }

  // The Sass inside the first `<selector or @-rule> { ... }` block whose opening matches.
  static block(source, opening) {
    const start = source.search(opening);
    assert.notEqual(start, -1, `no block matching ${opening}`);
    let depth = 0;
    // The block opens at the first brace that isn't a Sass interpolation's #{.
    let open = source.indexOf('{', start);
    while (open > 0 && source[open - 1] === '#') open = source.indexOf('{', open + 1);
    for (let i = open; i < source.length; i += 1) {
      if (source[i] === '{') depth += 1;
      if (source[i] === '}') depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
    throw new Error(`unclosed block matching ${opening}`);
  }

  // Every block whose opening matches, in order.
  static blocks(source, opening) {
    const found = [];
    const pattern = new RegExp(opening.source, opening.flags.includes('g') ? opening.flags : `${opening.flags}g`);
    for (const match of source.matchAll(pattern)) {
      found.push(OcsGrammar.block(source.slice(match.index), new RegExp(opening.source, opening.flags.replace('g', ''))));
    }
    return found;
  }

  // The README section that starts with `### <heading>`, up to the next heading of its level or above.
  static section(heading, path = '_sass/open-coding/README.md') {
    const readme = OcsGrammar.read(path);
    const start = readme.indexOf(`\n### ${heading}\n`);
    if (start === -1) return '';
    const rest = readme.slice(start + 1);
    const end = rest.slice(4).search(/\n##+ /);
    return end === -1 ? rest : rest.slice(0, end + 4);
  }

  // The first ```html example in a README section.
  static example(section) {
    return (section.match(/```html\n([\s\S]*?)```/) || [])[1] || '';
  }

  // The Shared pieces table row that names a class.
  static sharedRow(name) {
    const readme = OcsGrammar.read('_sass/open-coding/README.md');
    const table = readme.slice(readme.indexOf('### Shared pieces'), readme.indexOf('### Buttons and links'));
    return table.split('\n').find((line) => line.startsWith('|') && line.includes(`\`${name}\``)) || '';
  }

  // The classes an element's header comment lists under "Public grammar:".
  static publicClasses(source) {
    const header = source.slice(source.indexOf('Public grammar:'));
    const lines = header.split('\n');
    const end = lines.findIndex((line, i) => i > 0 && !line.startsWith('//'));
    return [...new Set(lines.slice(0, end === -1 ? undefined : end).join('\n').match(/\.ocs__[a-z0-9_-]+/g) || [])];
  }

  static assertImported(name) {
    const elements = OcsGrammar.read(`${ELEMENTS}/_main.scss`);
    assert.match(elements, new RegExp(`^@import "${name}/main.scss";$`, 'm'), `elements/_main.scss imports ${name}/main.scss`);
  }

  // No literal colours: no hex, no rgb() or hsl() (rgba(0, 0, 0, x) only in the shared shadow
  // tokens), no named colours, and every var() is a theme variable or the grammar's own --ocs-*.
  static assertThemeColoursOnly(rules, what) {
    assert.doesNotMatch(rules, /#[0-9a-f]{3,8}\b/i, `${what}: no hex colours`);
    assert.doesNotMatch(rules, /\b(rgba?|hsla?)\(/i, `${what}: no rgb() or hsl() colours`);
    assert.doesNotMatch(rules, /\brgba?\(\s*\d+\s+\d+\s+\d+\s*\//, `${what}: no rgb(a b c / x), which Ruby Sass can't compile`);
    const named = rules.split('\n').find((line) => /:/.test(line) && !/^\s*[@.&#[:]/.test(line.trim()) && NAMED_COLOURS.test(line));
    assert.equal(named, undefined, `${what}: no named colours (${named && named.trim()})`);
    for (const [, name] of rules.matchAll(/var\((--[a-z0-9-]+)/g)) {
      assert.ok(THEME_VARIABLES.has(name) || name.startsWith('--ocs-'), `${what}: ${name} is a theme variable or the grammar's own`);
    }
  }

  // Anything that travels has a reduced-motion version. Colours and opacity may stay as they are:
  // reduced motion asks for less movement, not for no change (MOTION-DIRECTION 8).
  static assertReducedMotion(rules, what) {
    const travels = /\banimation(-name)?\s*:\s*(?!none\b)|@starting-style|@include motion-(press|enter|leave|land|change)\b/.test(rules)
      || [...rules.matchAll(/(?:^|[\s;{])transition\s*:\s*([^;{}]+);/g)]
        .some(([, value]) => /(^|,)\s*(transform|translate|scale|rotate|clip-path)\b/.test(value));
    if (travels) {
      assert.match(rules, /prefers-reduced-motion|@include motion-(reduce|full|press|enter|leave|change)\b/, `${what}: a reduced-motion branch`);
    }
  }

  // Nothing loops on a screen a room watches.
  static assertNoLoops(rules, what) {
    assert.doesNotMatch(rules, /\binfinite\b/, `${what}: nothing infinite`);
  }

  // Transitions name their properties, and only properties that are cheap to move.
  static assertTransitionsListed(rules, what, { width = false } = {}) {
    const allowed = new Set(['transform', 'translate', 'scale', 'rotate', 'opacity', 'clip-path', 'background-color',
      'border-color', 'color', 'display', 'overlay', ...(width ? ['width'] : [])]);
    for (const [, value] of rules.matchAll(/(?:^|[\s;{])transition\s*:\s*([^;{}]+);/g)) {
      if (/^\s*none\s*$/.test(value)) continue;
      for (const part of value.split(/,(?![^(]*\))/)) {
        const property = part.trim().split(/\s+/)[0];
        assert.ok(allowed.has(property), `${what}: transition "${part.trim()}" moves only cheap, named properties`);
      }
    }
    for (const [, value] of rules.matchAll(/transition-property\s*:\s*([^;{}]+);/g)) {
      for (const property of value.split(',').map((p) => p.trim())) {
        assert.ok(allowed.has(property), `${what}: transition-property ${property}`);
      }
    }
  }

  // The whole grammar compiled by Ruby Sass 3.7.4, once per test file. Null when the compiler
  // isn't installed (bundle install brings it), so a test can say why it skipped.
  static compile() {
    if (compiled !== null) return compiled;
    const scratch = mkdtempSync(join(tmpdir(), 'ocs-grammar-'));
    try {
      const result = spawnSync('ruby', ['-E', 'UTF-8:UTF-8', join(ROOT, 'tests/support/compile_grammar.rb'), ROOT, scratch], {
        encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' },
      });
      if (result.error || /cannot load such file -- sass/.test(result.stderr || '')) {
        compiled = '';
        return compiled;
      }
      assert.equal(result.status, 0, `Ruby Sass 3.7.4 compiles the grammar:\n${result.stderr}`);
      compiled = result.stdout;
      return compiled;
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }

  // The compiled rules as { at, selector, body } (at: the enclosing @-rules, joined).
  static cssRules(css) {
    const rules = [];
    const stack = [];
    let i = 0;
    while (i < css.length) {
      const open = css.indexOf('{', i);
      const close = css.indexOf('}', i);
      if (open === -1 && close === -1) break;
      if (close !== -1 && (open === -1 || close < open)) {
        stack.pop();
        i = close + 1;
        continue;
      }
      // A statement such as @charset "UTF-8"; ends before the selector.
      const head = css.slice(i, open).split(';').pop().trim();
      const nextOpen = css.indexOf('{', open + 1);
      const nextClose = css.indexOf('}', open + 1);
      if (head.startsWith('@') && (nextOpen !== -1 && nextOpen < nextClose)) {
        stack.push(head);
        i = open + 1;
        continue;
      }
      rules.push({ at: stack.join(' | '), selector: head, body: css.slice(open + 1, nextClose).trim() });
      i = nextClose + 1;
    }
    return rules;
  }

  // The checks every element test starts with (the spec's Tests list): the element is imported,
  // its README section documents every public class, Shared pieces has its rows, it writes only
  // theme colours (`except` strips blocks allowed a literal, such as the QR code's white tile),
  // names what it moves, has a reduced-motion branch, loops nowhere a room watches, and compiles.
  static registerBasics(test, { folder, heading, shared = [], compiled = [], except = null, loops = false }) {
    const source = () => OcsGrammar.folder(folder);
    test(`the grammar imports ${folder}/ and the README documents it`, () => {
      OcsGrammar.assertImported(folder);
      const section = OcsGrammar.section(heading);
      assert.ok(section, `the README has a "### ${heading}" section`);
      const classes = OcsGrammar.publicClasses(source());
      assert.ok(classes.length, `elements/${folder} lists its classes under "Public grammar:"`);
      for (const name of classes) assert.ok(section.includes(`\`${name.slice(1)}\``), `README ${heading} documents ${name}`);
      for (const name of shared) assert.ok(OcsGrammar.sharedRow(name), `Shared pieces has a row for ${name}`);
    });
    test(`${folder}/ writes only theme colours and moves only cheap, named properties, gently when asked`, () => {
      let rules = OcsGrammar.rules(source());
      assert.ok(rules.trim(), `elements/${folder} has rules`);
      if (except) rules = rules.replace(except, '');
      OcsGrammar.assertThemeColoursOnly(rules, `elements/${folder}`);
      OcsGrammar.assertTransitionsListed(rules, `elements/${folder}`);
      OcsGrammar.assertReducedMotion(rules, `elements/${folder}`);
      if (!loops) OcsGrammar.assertNoLoops(rules, `elements/${folder}`);
    });
    test(`${folder}/ compiles with Ruby Sass 3.7.4`, (t) => {
      const css = OcsGrammar.compile();
      if (!css) return t.skip('Ruby Sass 3.7.4 is not installed here (bundle install brings it)');
      for (const selector of compiled) assert.ok(css.includes(selector), `the compiled grammar has ${selector}`);
    });
  }

  static relative(path) {
    return relative(ROOT, path);
  }
}
