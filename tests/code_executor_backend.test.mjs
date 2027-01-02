import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CodeExecutor } from '../_projects/systems/runners/js/executors/CodeExecutor.js';

test('a Flask-only runner refuses Java without calling Spring', async (t) => {
  const originalLocation = globalThis.location;
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.location = { hostname: 'example.test' };
  globalThis.fetch = async () => { requests += 1; };
  t.after(() => { globalThis.location = originalLocation; globalThis.fetch = originalFetch; });
  const output = {};
  const runner = new CodeExecutor({
    editor: { getValue: () => 'class Main {}' }, outputElement: output,
    languageSelect: { value: 'java' }, javaURI: 'https://spring.test', springEnabled: false,
  });
  await runner.run();
  assert.equal(requests, 0);
  assert.match(output.textContent, /unavailable/);
});
