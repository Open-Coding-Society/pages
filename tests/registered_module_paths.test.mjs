// Every system's call panels, person actions and badges and room TV modules (data/<kind>/*.yml,
// read by the Calls system's CallRegistry) name a module the page can import: a .js file under
// assets/js/projects/<that system>/, which is the system's own js/ folder once published. The
// call page leaves out an entry that doesn't (with a console warning); this test finds it first.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CallRegistry } from '../_projects/systems/calls/js/call-registry.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const KINDS = Object.freeze(['call_panels', 'person_actions', 'person_badges', 'display_modules']);

// Every registry file under _projects/<category>/<system>/data/<kind>/, read through Ruby's YAML
// (this repo has no npm): [{kind, system, folder, id, entry}].
function registryFiles() {
  const script = [
    `kinds = %w[${KINDS.join(' ')}]`,
    'out = Dir.glob(File.join(ARGV[0], "_projects/*/*/data/{#{kinds.join(",")}}/*.yml")).sort.map { |file| parts = file.split("/"); { "kind" => parts[-2], "system" => parts[-4], "folder" => parts[0..-4].join("/"), "id" => File.basename(file, ".yml"), "entry" => YAML.load_file(file) } }',
    'puts JSON.generate(out)',
  ].join('; ');
  return JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', script, ROOT], { encoding: 'utf8' }));
}

// What is wrong with one entry's module, or null.
function problem({ kind, system, folder, id, entry }) {
  const warnings = [];
  const kept = CallRegistry.entry(kind, { system, id, entry }, (words) => warnings.push(words));
  if (!kept) return `${system}'s ${kind}/${id}.yml: ${warnings[0] ?? 'left out'}`;
  const published = entry.module.slice(`assets/js/projects/${system}/`.length);
  if (!existsSync(join(folder, 'js', published))) return `${system}'s ${kind}/${id}.yml: no js/${published} in the system`;
  return null;
}

test('every registered module is a .js file in its own system\'s js folder', () => {
  const problems = registryFiles().map(problem).filter(Boolean);
  assert.deepEqual(problems, []);
});

test('the rule turns away another system\'s module, a path out of the folder, an .mjs and a URL', () => {
  const folder = join(ROOT, '_projects/systems/calls');
  const entry = (module) => ({ kind: 'call_panels', system: 'calls', folder, id: 'x', entry: { id: 'x', slot: 'aside', module, class: 'X' } });
  assert.equal(problem(entry('assets/js/projects/calls/call-page.js')), null);
  [
    'assets/js/projects/messages/thread.js',
    'assets/js/projects/calls/../messages/thread.js',
    'assets/js/projects/calls/call-page.mjs',
    'https://example.com/assets/js/projects/calls/call-page.js',
    'assets/js/projects/calls/not-there.js',
  ].forEach((module) => assert.ok(problem(entry(module)), module));
});
