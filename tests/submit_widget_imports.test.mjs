import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A fork is published under /<repo>/, where /assets/... does not exist.
test('the submit widget and everything it imports load from a site in a subfolder', () => {
  const seen = new Set();
  const visit = url => {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    // Follow browser URLs, but read the project source even on a clean checkout.
    const file = new URL(url.href.replace('/assets/js/projects/runners/', '/_projects/systems/runners/js/'));
    const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, specifier] of source.matchAll(/^(?:import|export)\b[^'"]*?from\s*['"]([^'"]+)['"]/gm)) {
      assert.match(specifier, /^\.\.?\//, `${url.pathname.split('/assets/')[1]} imports ${specifier}`);
      visit(new URL(specifier, url));
    }
  };
  visit(new URL('../assets/js/gist-export-button.js', import.meta.url));
  assert.ok(seen.size > 4, 'the imports were followed');
});
