// The team modules (js/team-*.js: the team chat and the Team Room) export classes, the way Java
// keeps Math.random on Math: helpers are static methods (TeamDates.dayLabel), anything with state or
// UI is made with `new` or a static mount. They import only their own folder (./), because the page
// passes in config, the motion kit and other systems' modules.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';

installFakeDom();

const JS = new URL('../js/', import.meta.url);
const TEAM = readdirSync(JS).filter(name => /^team-[a-z-]+\.js$/.test(name)).sort();
const isClass = value => typeof value === 'function' && /^class\b/.test(Function.prototype.toString.call(value));

test('every team module exports only classes', async () => {
  assert.ok(TEAM.includes('team-room.js') && TEAM.length >= 10, `found ${TEAM.join(', ')}`);
  for (const name of TEAM) {
    const exported = Object.entries(await import(new URL(name, JS)));
    assert.ok(exported.length > 0, `${name} exports nothing`);
    const loose = exported.filter(([, value]) => !isClass(value)).map(([key]) => key);
    assert.deepEqual(loose, [], `${name} exports ${loose.join(', ')} outside a class`);
  }
});

test('every team module imports only its own folder', () => {
  for (const name of TEAM) {
    const source = readFileSync(new URL(name, JS), 'utf8');
    const imports = [...source.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)].map(match => match[1]);
    assert.deepEqual(imports.filter(path => !/^\.\/[a-z-]+\.js$/.test(path)), [], name);
  }
});
