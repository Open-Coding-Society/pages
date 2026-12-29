import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('the batch sent while the page closes outlives the page', async () => {
  const listeners = {};
  const listen = { addEventListener: (type, listener) => { listeners[type] = listener; } };
  const sent = [];
  const source = readFileSync(new URL('../assets/js/ocs-analytics-tracker.js', import.meta.url), 'utf8');
  vm.runInNewContext(source, {
    window: { javaURI: 'https://spring.test', location: { href: 'https://example.test/', pathname: '/' }, ...listen },
    document: {
      title: 'Lesson', referrer: '', readyState: 'complete', ...listen,
      getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    },
    navigator: { userAgent: '' }, performance: {}, setInterval() {}, console,
    fetch: async (url, options) => { sent.push(options); return { ok: true }; },
  });

  listeners.keydown({ key: 'a' });
  listeners.beforeunload();

  assert.equal(sent.length, 1);
  assert.equal(sent[0].keepalive, true);
});
