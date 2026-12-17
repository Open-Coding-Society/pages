// No new HTML sinks in the systems the calls work touches. innerHTML, outerHTML,
// insertAdjacentHTML and document.write put markup, and so any user text in it, into the page.
// The calls, capstone, events, help-desk and calendar scripts and the motion kit may hold no more
// of them than tests/fixtures/html_sinks_baseline.json lists (the calendar and the old capstone
// page had them before); a file that drops one drops it from the baseline too.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = Object.freeze([
  '_projects/systems/calls', '_projects/systems/capstone', '_projects/systems/events',
  '_projects/systems/help-desk', '_projects/systems/calendar', 'assets/js/motion',
]);
const CLEAN = Object.freeze(['_projects/systems/calls', 'assets/js/motion']);
const SINK = /\b(innerHTML|outerHTML|insertAdjacentHTML)\b|\b(document\.writeln|document\.write)\b/g;

// Every script under a folder, tests left out.
function scripts(folder) {
  const start = join(ROOT, folder);
  if (!existsSync(start)) return [];
  const found = [];
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'tests' && entry.name !== 'node_modules') walk(path);
    } else if (/\.m?js$/.test(entry.name)) {
      found.push(path);
    }
  });
  walk(start);
  return found.sort();
}

// {file: {sink: count}} for every scanned script that has one.
function sinks() {
  const counts = {};
  FOLDERS.flatMap(scripts).forEach((path) => {
    const file = relative(ROOT, path);
    for (const match of readFileSync(path, 'utf8').matchAll(SINK)) {
      const sink = match[1] ?? match[2];
      counts[file] ??= {};
      counts[file][sink] = (counts[file][sink] ?? 0) + 1;
    }
  });
  return counts;
}

const baseline = () => JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/html_sinks_baseline.json'), 'utf8'));

test('no scanned script has more HTML sinks than the baseline lists', () => {
  const allowed = baseline();
  const over = Object.entries(sinks()).flatMap(([file, found]) => Object.entries(found)
    .filter(([sink, count]) => count > (allowed[file]?.[sink] ?? 0))
    .map(([sink, count]) => `${file}: ${count} ${sink} (the baseline allows ${allowed[file]?.[sink] ?? 0})`));
  assert.deepEqual(over, [], 'build the markup with createElement and textContent instead');
});

test('the baseline lists only sinks that are still there', () => {
  const found = sinks();
  const stale = Object.entries(baseline()).flatMap(([file, allowed]) => Object.entries(allowed)
    .filter(([sink, count]) => (found[file]?.[sink] ?? 0) < count)
    .map(([sink, count]) => `${file}: ${sink} ${found[file]?.[sink] ?? 0} of ${count}`));
  assert.deepEqual(stale, [], 'lower these in tests/fixtures/html_sinks_baseline.json');
});

test('the calls system and the motion kit have none at all', () => {
  const found = Object.keys(sinks()).filter((file) => CLEAN.some((folder) => file.startsWith(`${folder}/`)));
  assert.deepEqual(found, []);
});
