// Code by link: a GitHub file link (pasted in Share code, or opened anywhere in the call) is read by Spring at its
// commit (GET /api/github/file) and shared as text with its real line numbers and its source: a chip like
// "comm-and-cap · src/Login.java · L10–40 · a1b2c3d" and Open on GitHub at that commit, on laptops and the TV. Too big
// or not text says so, with Open on GitHub. Nothing runs it, and a file's lines are text, never HTML.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { GitHubLinks } from '../../messages/js/github-links.js';
import { CallCode } from '../js/call-code.js';
import { CallCodeLink } from '../js/call-code-link.js';
import { CallGitHub } from '../js/call-github.js';
import { DisplayCode } from '../js/display-code.js';
import { answer } from './helpers.mjs';
import { clockTimers, memoryStorage, recordingMotion } from './room-tv-harness.mjs';

const SHA = '4f1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c';
const LINK = 'https://github.com/ocs-demo/comm-and-cap/blob/main/src/Login.java#L10-L40';
const LINES = Array.from({ length: 60 }, (_, index) => `line ${index + 1}`);
const FILE = {
  repo: 'ocs-demo/comm-and-cap', ref: 'main', sha: SHA, path: 'src/Login.java', startLine: 10, endLine: 40, firstLine: 1,
  lines: LINES, totalLines: 60, language: 'java', permalink: `https://github.com/ocs-demo/comm-and-cap/blob/${SHA}/src/Login.java#L10-L40`,
};
const CHIP = { chip: '{repo} · {path} · {lines} · {sha}', lines_one: 'L{start}', lines_range: 'L{start}–{end}' };
const TEXT = {
  title: 'Code', share: 'Share code', paste_label: 'Your code', language_label: 'Language', languages: { java: 'Java', python: 'Python', javascript: 'JavaScript', text: 'Plain text' },
  start: 'Share with the call', stop: 'Stop sharing', sharing: 'Sharing', viewing: '{name} is sharing code', someone: 'Someone', too_large: 'Too long', not_run: 'Shared code is text. Nothing runs it.',
  idle: 'Nobody is sharing code.', link_label: 'Or a GitHub link to a file', link_share: 'Share from GitHub', link_reading: 'Reading it from GitHub…', open_github: 'Open on GitHub', ...CHIP,
};

test('a file from Spring becomes a snapshot with its real first line and its source', () => {
  assert.deepEqual(CallCodeLink.snapshot(FILE), {
    language: 'java', title: 'Login.java', line: 10, first: 1, text: LINES.join('\n'),
    source: { repo: 'ocs-demo/comm-and-cap', path: 'src/Login.java', sha: SHA, startLine: 10, endLine: 40 },
  });
  assert.equal(CallCodeLink.snapshot({ ...FILE, startLine: null, endLine: null, firstLine: 301, lines: ['x'] }).line, 301);
});

test('the chip names the repo (never its owner), the path, the lines and a short sha', () => {
  assert.equal(CallCodeLink.chip({ repo: 'ocs-demo/comm-and-cap', path: 'src/Login.java', sha: SHA, startLine: 10, endLine: 40 }, CHIP), 'comm-and-cap · src/Login.java · L10–40 · 4f1c2d3');
  assert.equal(CallCodeLink.chip({ repo: 'comm-and-cap', path: 'a.py', sha: '4f1c2d3', startLine: 7, endLine: 7 }, CHIP), 'comm-and-cap · a.py · L7 · 4f1c2d3');
  assert.equal(CallCodeLink.chip({ repo: 'comm-and-cap', path: 'a.py', sha: SHA, startLine: null, endLine: null }, CHIP), 'comm-and-cap · a.py · 4f1c2d3');
  assert.equal(CallCodeLink.permalink({ repo: 'ocs-demo/comm-and-cap', path: 'src/Login.java', sha: SHA, startLine: 10, endLine: 40 }), FILE.permalink);
});

async function mountPanel({ reply = () => answer(200, FILE), identity = 'id-ada' } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const sent = [];
  const reads = [];
  const timers = clockTimers(Date.parse('2026-12-17T18:00:00Z'));
  const api = {
    javaURI: 'http://localhost:8585', fetchOptions: { headers: {} },
    send: async (url) => { reads.push(url); return reply(url); },
    request: async () => null,
  };
  const handle = CallCode.mount(slot, {
    text: TEXT, room: { id: 41, canModerate: false, media: 'galene' }, api, timers, now: () => timers.now(), storage: memoryStorage(), motion: recordingMotion(),
    relay: { send: async (channel, payload) => { sent.push({ channel, payload }); }, on: () => () => {} },
    self: { identity, roles: [] }, settings: { value: (key) => ({ github: true, 'code.max-bytes': 16384 })[key] ?? null },
    people: { snapshot: () => ({ people: [{ identity: 'id-ada', name: 'Ada' }] }) }, state: { section: () => null, get: () => ({}) },
    records: { GitHubLinks }, reason: (code) => (code.startsWith('GITHUB_FILE') ? { action: { id: 'open-on-github', label: 'Open on GitHub' }, tone: 'warn', text: `words for ${code}` } : null),
    reasonWords: (code) => `words for ${code}`,
  });
  await settle();
  return { document, slot, handle, sent, reads };
}

test('a GitHub link in Share code is read at its commit and shared with its chip and real line numbers', async () => {
  const panel = await mountPanel();
  panel.slot.querySelector('[data-call="code-share"]').click();
  panel.slot.querySelector('[data-call="code-link"]').value = LINK;
  panel.slot.querySelector('[data-call="code-link-share"]').click();
  await settle();
  await settle();
  assert.match(panel.reads[0], /\/api\/github\/file\?call=41&url=/);
  assert.equal(panel.sent.length, 1);
  assert.equal(panel.sent[0].channel, 'code');
  assert.equal(panel.sent[0].payload.first, 1);
  assert.equal(panel.sent[0].payload.source.sha, SHA);
  const list = panel.slot.querySelector('.ocs__listing');
  assert.equal(list.getAttribute('start'), '1');
  assert.equal(panel.slot.querySelector('.ocs__listing-line--now').textContent, 'line 10');
  assert.match(panel.slot.textContent, /comm-and-cap · src\/Login.java · L10–40 · 4f1c2d3/);
  assert.equal(panel.slot.querySelector('[data-call="code-open-github"]').getAttribute('href'), FILE.permalink);
});

test('a file too big or not text says so, with Open on GitHub, and shares nothing', async () => {
  for (const reason of ['GITHUB_FILE_TOO_BIG', 'GITHUB_FILE_BINARY']) {
    const panel = await mountPanel({ reply: () => answer(422, { reason }) });
    panel.slot.querySelector('[data-call="code-share"]').click();
    panel.slot.querySelector('[data-call="code-link"]').value = LINK;
    panel.slot.querySelector('[data-call="code-link-share"]').click();
    await settle();
    await settle();
    assert.equal(panel.sent.length, 0);
    assert.match(panel.slot.textContent, new RegExp(`words for ${reason}`));
    assert.ok(panel.slot.querySelector('[data-call="code-open-github"]'));
  }
});

test('while Spring reads the file the button says so, keeps the link and can’t be pressed twice', async () => {
  let release = null;
  const panel = await mountPanel({ reply: () => new Promise((resolve) => { release = () => resolve(answer(200, FILE)); }) });
  panel.slot.querySelector('[data-call="code-share"]').click();
  const box = panel.slot.querySelector('[data-call="code-link"]');
  box.value = LINK;
  box.dispatchEvent(new Event('input'));
  panel.slot.querySelector('[data-call="code-link-share"]').click();
  await settle();
  const busy = panel.slot.querySelector('[data-call="code-link-share"]');
  assert.equal(busy.disabled, true);
  assert.equal(busy.getAttribute('aria-busy'), 'true');
  assert.match(busy.textContent, /Reading it from GitHub…/);
  assert.equal(panel.slot.querySelector('[data-call="code-link"]').value, LINK, 'the link stays in its box');
  busy.click();
  await settle();
  assert.equal(panel.reads.length, 1);
  release();
  await settle();
  await settle();
  assert.equal(panel.sent.length, 1);
});

test('the GitHub link box is the grammar’s input', async () => {
  const panel = await mountPanel();
  panel.slot.querySelector('[data-call="code-share"]').click();
  assert.ok(panel.slot.querySelector('[data-call="code-link"]').className.split(' ').includes('ocs__input'));
});

test('a file link opened anywhere in the call shares it the same way', async () => {
  const panel = await mountPanel();
  const result = await CallGitHub.open(LINK, { records: { GitHubLinks } });
  await settle();
  assert.equal(result.opened, true);
  assert.equal(panel.sent.length, 1);
  panel.handle.destroy();
  assert.equal((await CallGitHub.open(LINK, { records: { GitHubLinks } })).opened, false);
});

test('the TV numbers a linked file’s window from its real first line and shows the chip', () => {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const tv = DisplayCode.mount(layer, { text: { title: 'Shared code', shared_by: 'Shared by a {role}', more: 'and {count} more lines', one_more: 'and 1 more line', roles: { student: 'student' }, ...CHIP }, document });
  tv.update({ sections: { code: { lines: ['a', 'b'], first: 301, line: 302, total: 400, language: 'java', title: 'Login.java', role: 'student', source: { repo: 'comm-and-cap', path: 'src/Login.java', startLine: 302, endLine: 302, sha: '4f1c2d3' } } } });
  assert.equal(layer.querySelector('.ocs__listing').getAttribute('start'), '301');
  assert.match(layer.textContent, /comm-and-cap · src\/Login.java · L302 · 4f1c2d3/);
  assert.deepEqual(DisplayCode.window('a\nb\nc', 302, 301).first, 301);
  assert.equal(DisplayCode.window('a\nb\nc', 302, 301).line, 302);
});

test('a file’s lines and path are text', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const panel = await mountPanel({ reply: () => answer(200, { ...FILE, path: `src/${evil}.java`, lines: [evil] }) });
  panel.slot.querySelector('[data-call="code-share"]').click();
  panel.slot.querySelector('[data-call="code-link"]').value = LINK;
  panel.slot.querySelector('[data-call="code-link-share"]').click();
  await settle();
  await settle();
  assert.equal(panel.slot.querySelectorAll('img').length, 0);
});
