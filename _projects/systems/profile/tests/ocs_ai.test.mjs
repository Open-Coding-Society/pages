import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeFailure, initOcsAi, setupSnippet } from '../js/ocs-ai.js';

// The OCS AI card on small stand-in elements, with a fake OCS AI service in place of the network.
const AI = 'https://ai.test';
const KEY = { key: 'sk-abc', created_at: '2026-12-07T18:00:00+00:00', base_url: 'https://ai.test/v1',
  chat_url: 'https://ai.test/', models: ['bonsai2.5:27b', 'qwen3.8:27b'] };

function element(extra = {}) {
  const listeners = {};
  return {
    textContent: '', className: '', value: '', type: 'password', disabled: false, href: '',
    addEventListener(type, handler) { listeners[type] = handler; },
    click() { return listeners.click?.(); },
    ...extra,
  };
}

function card() {
  const parts = {};
  for (const name of ['state', 'key', 'reveal', 'copy', 'regenerate', 'base', 'models', 'snippet', 'message', 'chat']) {
    parts[name] = element();
  }
  return { parts, root: { querySelector: (selector) => parts[selector.match(/data-ocs-ai-([a-z]+)/)[1]] } };
}

function service(answers) {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, ...options });
    const answer = answers[`${options.method} ${url}`];
    if (answer instanceof Error) throw answer;
    return { ok: answer.status === 200, status: answer.status, json: async () => answer.body };
  };
  return { calls, request };
}

test('loads the key with the OCS cookie and shows it hidden, with base URL, models and setup', async () => {
  const { parts, root } = card();
  const { calls, request } = service({ [`GET ${AI}/ocs/key`]: { status: 200, body: KEY } });
  await initOcsAi(root, { request, aiURI: `${AI}/` });
  assert.equal(calls[0].url, `${AI}/ocs/key`);
  assert.equal(calls[0].credentials, 'include');
  assert.equal(calls[0].cache, 'no-store');
  assert.equal(parts.key.value, 'sk-abc');
  assert.equal(parts.key.type, 'password');
  assert.equal(parts.base.value, 'https://ai.test/v1');
  assert.equal(parts.chat.href, 'https://ai.test/');
  assert.equal(parts.models.textContent, 'Models: bonsai2.5:27b, qwen3.8:27b');
  assert.ok(!parts.snippet.textContent.includes('sk-abc'));
  assert.match(parts.state.className, /--good$/);
  assert.equal(parts.copy.disabled, false);
  assert.equal(parts.regenerate.disabled, false);
});

test('Show reveals the key and Copy puts it on the clipboard', async () => {
  const { parts, root } = card();
  const copied = [];
  const { request } = service({ [`GET ${AI}/ocs/key`]: { status: 200, body: KEY } });
  await initOcsAi(root, { request, aiURI: AI, clipboard: { writeText: async (text) => copied.push(text) } });
  parts.reveal.click();
  assert.equal(parts.key.type, 'text');
  assert.equal(parts.reveal.textContent, 'Hide');
  await parts.copy.click();
  assert.deepEqual(copied, ['sk-abc']);
  assert.equal(parts.message.textContent, 'Key copied.');
});

test('Make a new key asks first, then shows the new key', async () => {
  const { parts, root } = card();
  const { calls, request } = service({
    [`GET ${AI}/ocs/key`]: { status: 200, body: KEY },
    [`POST ${AI}/ocs/key/regenerate`]: { status: 200, body: { ...KEY, key: 'sk-new' } },
  });
  let answer = false;
  await initOcsAi(root, { request, aiURI: AI, confirm: () => answer });
  await parts.regenerate.click();
  assert.equal(calls.length, 1, 'declining sends nothing');
  answer = true;
  await parts.regenerate.click();
  assert.equal(calls[1].method, 'POST');
  assert.equal(parts.key.value, 'sk-new');
  assert.match(parts.message.textContent, /old one no longer works/);
});

test('signed-out, guest and unreachable answers say what to do and leave the key controls off', async () => {
  for (const [answer, text, tone] of [
    [{ status: 401, body: { error: 'x' } }, describeFailure(401), 'bad'],
    [{ status: 403, body: { error: 'x' } }, describeFailure(403), 'neutral'],
    [new TypeError('Failed to fetch'), describeFailure(502), 'bad'],
  ]) {
    const { parts, root } = card();
    const { request } = service({ [`GET ${AI}/ocs/key`]: answer });
    await initOcsAi(root, { request, aiURI: AI });
    assert.equal(parts.message.textContent, text);
    assert.match(parts.state.className, new RegExp(`--${tone}$`));
    assert.equal(parts.copy.disabled, true);
    assert.equal(parts.regenerate.disabled, true);
  }
});

test('the setup snippet names the base URL and a placeholder, never a key', () => {
  assert.equal(setupSnippet('https://ai.test/v1'), 'export OPENAI_BASE_URL=https://ai.test/v1\nexport OPENAI_API_KEY=<your key from above>');
});
