// The calls system's tests, run with the root suite (node --test tests/*.test.mjs): every
// *.test.mjs in its tests folder, found by listing the folder, so a new test file (the mesh
// suites included) runs here without being added by hand.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const folder = new URL('../_projects/systems/calls/tests/', import.meta.url);
const files = readdirSync(fileURLToPath(folder)).filter((name) => name.endsWith('.test.mjs')).sort();
for (const name of files) await import(new URL(name, folder));
