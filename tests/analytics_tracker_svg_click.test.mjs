import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A click on SVG ink (a drawn stroke in a call) has an object for className, so the tracker must read the class attribute.
test('the tracker reads a click target\'s class attribute, which SVG elements share with HTML ones', () => {
  const source = readFileSync(new URL('../assets/js/ocs-analytics-tracker.js', import.meta.url), 'utf8');
  assert.ok(!/target\.className\?*\.includes/.test(source));
  assert.match(source, /getAttribute\?\.\('class'\)\?\.includes\('run'\)/);
});
