import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// /rpg/latest runs code that arrives by postMessage. Any site can open the page
// and post to it, so only messages from this site's own origin may be acted on.
const page = readFileSync(new URL('../navigation/rpg.md', import.meta.url), 'utf8');
const script = page.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/\{\{\s*site\.baseurl\s*\}\}/g, '');

const ORIGIN = 'https://pages.example.test';

async function loadPage() {
  const listeners = [];
  const blocked = [];
  const element = () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {} });
  const document = {
    documentElement: element(),
    getElementById: element,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: element,
    body: element(),
    addEventListener: (type) => blocked.push(type),
    removeEventListener() {},
  };
  const window = {
    location: { origin: ORIGIN, pathname: '/rpg/latest', search: '', href: `${ORIGIN}/rpg/latest` },
    addEventListener: (type, handler) => { if (type === 'message') listeners.push(handler); },
    parent: null,
  };
  const fetches = [];
  const fetch = async (url) => { fetches.push(String(url)); return { ok: false, status: 404, text: async () => '' }; };
  const AsyncFunction = (async () => {}).constructor;
  const run = new AsyncFunction('window', 'document', 'fetch', 'navigator', 'console', script);
  await run(window, document, fetch, { userAgent: 'node' }, { log() {}, warn() {}, error() {}, info() {} });
  return {
    listeners, blocked, fetches,
    async post(origin, data) {
      for (const handler of listeners) await handler({ origin, data, source: null });
    },
  };
}

test('code posted from another site is not run', async () => {
  const pageState = await loadPage();
  assert.ok(pageState.listeners.length >= 2, 'the page listens for messages');
  const before = { blocked: pageState.blocked.length, fetches: pageState.fetches.length };
  await pageState.post('https://evil.example', { type: 'rpg:run-code', code: 'globalThis.pwned = true' });
  assert.equal(pageState.blocked.length, before.blocked, 'no input blockers were installed');
  assert.equal(pageState.fetches.length, before.fetches, 'nothing was loaded for the code');
});

test('code posted from this site still starts loading', async () => {
  const pageState = await loadPage();
  const before = pageState.blocked.length;
  await pageState.post(ORIGIN, { type: 'rpg:run-code', code: 'export const gameLevelClasses = [];' });
  assert.ok(pageState.blocked.length > before, 'same-site code is accepted');
});
