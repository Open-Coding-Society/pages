// How the calls system is put together: where its files publish, that its modules only import
// each other, that every string they show is in data/calls.yml (and nothing there is unused),
// and that Galène's client loads only from its vendored copy, unchanged from the 1.2.2 release.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { readStrings } from './helpers.mjs';

const system = new URL('../', import.meta.url);
const root = new URL('../../../../', import.meta.url);
const read = (relative) => readFileSync(new URL(relative, system), 'utf8');
const modules = readdirSync(new URL('js/', system)).filter((name) => name.endsWith('.js'));
const sources = Object.fromEntries(modules.map((name) => [name, read(`js/${name}`)]));
// The code without its comments, which name config.js and ServerConnection to explain them.
const code = (name) => sources[name].replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('the system publishes its page, data, scripts, include, layout and plugin to the generic project roots', () => {
  const { files } = JSON.parse(read('distribution.json'));
  assert.deepEqual(files, [
    { source: 'pages', destination: 'navigation/projects/calls' },
    { source: 'data', destination: '_data/projects/calls' },
    { source: 'js', destination: 'assets/js/projects/calls' },
    { source: '_includes', destination: '_includes/projects/calls' },
    { source: 'layouts', destination: '_layouts/projects/calls' },
    { source: 'plugins', destination: '_plugins/projects/calls' },
  ]);
  files.forEach(({ source }) => assert.ok(existsSync(new URL(source, system)), `missing ${source}`));
});

// An export of the tree (git archive) has no .git to ask.
const inGitCheckout = (() => {
  try {
    execFileSync('git', ['-C', fileURLToPath(root), 'rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

test('every published copy is git-ignored, so copies are never committed', { skip: inGitCheckout ? false : 'not in a git checkout' }, () => {
  const paths = [
    'navigation/projects/calls/calls.md', '_data/projects/calls/calls.yml', 'assets/js/projects/calls/call-page.js',
    '_includes/projects/calls/registry.html', '_layouts/projects/calls/screen.html', '_plugins/projects/calls/calls_sidebar.rb',
  ];
  const ignored = execFileSync('git', ['-C', fileURLToPath(root), 'check-ignore', ...paths], { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(ignored, paths);
});

test('the system is registered, built in make dev because /dm loads call-link.js', () => {
  const lines = readFileSync(new URL('_projects/.makeprojects', root), 'utf8').split('\n').map((line) => line.trim());
  // Tags after the colon are comma-separated and in any order (systems/calls:dev,business).
  const entry = lines.find((line) => line.split(':')[0] === 'systems/calls');
  assert.ok(entry?.split(':')[1]?.split(',').includes('dev'), `systems/calls is tagged dev: ${entry}`);
});

test('modules import only ./ files that publish beside them', () => {
  for (const [name, code] of Object.entries(sources)) {
    const specifiers = [...code.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((match) => match[1]);
    for (const specifier of specifiers) {
      assert.ok(specifier.startsWith('./') && !specifier.includes('/', 2), `${name} imports ${specifier}`);
      assert.ok(modules.includes(specifier.slice(2)), `${name} imports ${specifier}, which isn't in js/`);
    }
  }
});

test('no module writes its own visible text or imports config.js', () => {
  for (const name of modules) {
    assert.doesNotMatch(code(name), /\b(?:from|import)\s*\(?\s*['"][^'"]*config\.js['"]/, `${name} imports config.js`);
    assert.doesNotMatch(code(name), /\.textContent\s*=\s*['"`][A-Za-z]/, `${name} sets literal text`);
    assert.doesNotMatch(code(name), /innerHTML/, `${name} writes HTML`);
  }
});

// Keys read through a variable, listed by hand from the code that builds them.
const DYNAMIC = [
  // CallPage's ENDINGS
  'left', 'disconnected', 'removed', 'ended',
  // CallPeople's Pause or Resume
  'pause', 'resume',
  // CallModel's REASON_KEYS and its fallback
  'waiting_supervisor', 'waiting_second_adult', 'paused_by_teacher', 'not_a_member', 'not_found', 'unavailable', 'not_a_moderator',
  'participant_gone', 'refused',
];

test('every string the modules ask for is in data/calls.yml, and every one there is used', () => {
  const { text } = readStrings();
  const used = new Set(DYNAMIC);
  Object.values(sources).forEach((code) => {
    for (const match of code.matchAll(/\b(?:this\.)?t\.([a-z_]+)\b/g)) used.add(match[1]);
    for (const match of code.matchAll(/strings\.text\.([a-z_]+)/g)) used.add(match[1]);
  });
  read('pages/calls.md').replace(/calls_strings\.text\.([a-z_]+)/g, (_, key) => used.add(key));
  const missing = [...used].filter((key) => !Object.hasOwn(text, key));
  assert.deepEqual(missing, [], 'used but not in data/calls.yml');
  const unused = Object.keys(text).filter((key) => !used.has(key));
  assert.deepEqual(unused, [], 'in data/calls.yml but never used');
  // A word, or a small map of words looked up by a value (ordinal forms, reactions, shortcuts).
  Object.entries(text).forEach(([key, value]) => {
    const words = typeof value === 'string' ? [value] : Object.values(value ?? {});
    assert.ok(words.length > 0 && words.every((word) => typeof word === 'string'), `${key} is not a word or a map of words`);
  });
});

test('the purposes in data/calls.yml are the ones Spring allows by default', () => {
  const { purposes } = readStrings();
  assert.deepEqual(Object.keys(purposes), ['meeting', 'standup', 'board']);
});

// sha256 of static/protocol.js and LICENCE at Galène's galene-1.2.2 tag.
const PROTOCOL_SHA256 = 'cf3103ca7028d54d7245bac87672ce8baf2b2b51e2be187132dead35860c0ae7';
const LICENSE_SHA256 = '581f8dbfdd3b2a95ac6d3751e9ba2a13c67602abd86b78cc41728937e99519fb';
const sha256 = (relative) => createHash('sha256').update(readFileSync(new URL(relative, root))).digest('hex');

test('Galène\'s client is its 1.2.2 protocol.js, unchanged, with its license beside it', () => {
  assert.equal(sha256('assets/js/vendor/galene-protocol.js'), PROTOCOL_SHA256);
  assert.equal(sha256('assets/js/vendor/galene-LICENSE'), LICENSE_SHA256);
  const notes = readFileSync(new URL('assets/js/vendor/README.md', root), 'utf8');
  assert.match(notes, /## Galène[\s\S]*\*\*1\.2\.2\*\*[\s\S]*galene-protocol\.js[\s\S]*galene-LICENSE/);
});

test('Galène\'s client loads from the vendored copy, only in galene-script.js', () => {
  const loader = sources['galene-script.js'];
  assert.match(loader, /static PATH = '\/assets\/js\/vendor\/galene-protocol\.js';/);
  modules.filter((name) => name !== 'galene-script.js')
    .forEach((name) => assert.doesNotMatch(code(name), /galene-protocol|window\.ServerConnection|cdnjs/, `${name} loads Galène itself`));
});
