// The broadcast words and the modules that say them stay in step: every word a module asks for is
// in its file, and every word in a file is said somewhere. The console reads data/broadcasts.yml;
// the TV takeover and the student station read their registry entries' text.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { readRegistry } from './helpers.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const source = (path) => readFileSync(here(path), 'utf8');
const words = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))', here('../data/broadcasts.yml')], { encoding: 'utf8' }));

// text.word, this.text.word and broadcast_words.text.word, as written in a module or page.
function asked(code) {
  return new Set([...code.matchAll(/(?:\btext|this\.text|words\.text|broadcast_words\.text)\.([a-z_]+)/g)].map((match) => match[1]));
}

// Words a module looks up by name from a table, not as text.word.
function fromTables(code) {
  const tables = [...code.matchAll(/Object\.freeze\((\{[^;]*?\})\);/gs)].map((match) => match[1]);
  const named = new Set();
  tables.forEach((table) => [...table.matchAll(/'([a-z]+_[a-z_]+|[a-z]+)'/g)].forEach((match) => named.add(match[1])));
  [...code.matchAll(/return '([a-z_]+)';/g)].forEach((match) => named.add(match[1]));
  return named;
}

test('every word the console, its approval list and its page ask for is in data/broadcasts.yml', () => {
  const files = ['../js/broadcast-console.js', '../js/broadcast-requests.js', '../js/broadcast-model.js', '../js/broadcast-sources.js', '../pages/broadcasts.md'];
  const missing = files.flatMap((file) => [...asked(source(file))].filter((key) => !(key in words.text)).map((key) => `${file}: ${key}`));
  assert.deepEqual(missing, []);
});

test('every word in data/broadcasts.yml is said by the console, its approval list, its model or its page', () => {
  const code = ['../js/broadcast-console.js', '../js/broadcast-requests.js', '../js/broadcast-model.js', '../js/broadcast-sources.js', '../pages/broadcasts.md'].map(source).join('\n');
  const said = new Set([...asked(code), ...fromTables(code)]);
  // The takeover's preview in the console says the TV's own words (DisplayTakeover.build and .band).
  ['on_air', 'band_teacher', 'band_student'].forEach((key) => said.add(key));
  const unsaid = Object.keys(words.text).filter((key) => !said.has(key));
  assert.deepEqual(unsaid, []);
  assert.deepEqual(Object.keys(words.states).sort(), ['APPROVED', 'CANCELLED', 'DECLINED', 'ENDED', 'LIVE', 'WAITING']);
});

test('the station panel and the TV takeover say only the words their registry entries carry, and all of them', () => {
  const registry = readRegistry();
  const pairs = [
    [registry.call_panels.find((item) => item.id === 'station').entry, '../js/station-request.js', ['states']],
    [registry.display_modules.find((item) => item.id === 'takeover').entry, '../js/display-takeover.js', []],
  ];
  pairs.forEach(([entry, file, nested]) => {
    const code = source(file);
    const model = source('../js/broadcast-model.js');
    const used = new Set([...asked(code), ...nested]);
    const missing = [...used].filter((key) => !(key in entry.text));
    assert.deepEqual(missing, [], `${file} asks for words its entry lacks`);
    // The model says some of them for both (the band, the request lines).
    const said = new Set([...used, ...asked(model), ...fromTables(model)]);
    const unsaid = Object.keys(entry.text).filter((key) => !said.has(key));
    assert.deepEqual(unsaid, [], `${entry.id}'s words nothing says`);
  });
});
