// StackChips (js/stack-chips.js): a team repo's top three languages (the kit's repo route) as small chips,
// so a mentor sees which teams use their stack: under the team room's title, and on the lounge's and
// match night's team cards. They take no room until there is a language to show, and a repo the viewer
// can't read shows none.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { GitHubBrief } from '../js/github-brief.js';
import { StackChips } from '../js/stack-chips.js';

const WORDS = { label: 'Languages: {languages}' };

function connectionWith(answers) {
  const asked = [];
  return {
    asked,
    connection: {
      javaURI: `https://stack-${Math.random().toString(36).slice(2)}.example`,
      fetchOptions: {},
      fetch: async url => {
        asked.push(url);
        const path = new URL(url).pathname;
        const [status, body] = answers[path] ?? [404, { reason: 'GITHUB_NOT_FOUND' }];
        return { ok: status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(body) };
      },
    },
  };
}

test('the top three languages show as chips, in GitHub\'s order', () => {
  installFakeDom();
  const row = StackChips.node(['Java', 'JavaScript', 'SCSS', 'HTML'], WORDS);
  const chips = row.querySelectorAll('.ocs__status-pill');
  assert.deepEqual(chips.map(chip => chip.textContent), ['Java', 'JavaScript', 'SCSS']);
  assert.ok(chips.every(chip => chip.tagName === 'B'), 'a <b>, which the theme presets leave alone');
  assert.equal(row.getAttribute('aria-label'), 'Languages: Java, JavaScript, SCSS');
});

test('no languages, or names that are not names, make no chips', () => {
  installFakeDom();
  assert.equal(StackChips.node([], WORDS), null);
  assert.equal(StackChips.node(null, WORDS), null);
  const row = StackChips.node(['<img src=x onerror=alert(1)>', '', 42, 'Go'], WORDS);
  assert.deepEqual(row.querySelectorAll('.ocs__status-pill').map(chip => chip.textContent), ['<img src=x onerror=alert(1)>', 'Go']);
  assert.equal(row.querySelectorAll('img').length, 0);
});

test('the team room section reads the kit\'s repo route once and shows the chips', async () => {
  installFakeDom();
  const { connection, asked } = connectionWith({ '/api/github/repo/12': [200, { repo: 'ocs-demo/comm-and-cap', languages: ['Java', 'JavaScript'] }] });
  const slot = document.createElement('div');
  const hidden = [];
  const section = StackChips.mount(slot, { texts: WORDS, group: { id: 12 }, api: connection, hide: value => hidden.push(value) });
  assert.equal(typeof section.update, 'function');
  await settle();
  await settle();
  assert.deepEqual(slot.querySelectorAll('.ocs__status-pill').map(chip => chip.textContent), ['Java', 'JavaScript']);
  assert.deepEqual(hidden, [true, false], 'hidden until there is something to show');
  assert.equal(asked.length, 1);
  GitHubBrief.forget(connection, 12);
});

test('a team whose repo the viewer can\'t read, or has none, keeps the section hidden', async () => {
  installFakeDom();
  const { connection } = connectionWith({ '/api/github/repo/12': [403, { reason: 'NOT_ON_THE_TEAM' }] });
  const slot = document.createElement('div');
  const hidden = [];
  StackChips.mount(slot, { texts: WORDS, group: { id: 12 }, api: connection, hide: value => hidden.push(value) });
  await settle();
  await settle();
  assert.deepEqual(hidden, [true]);
  assert.equal(slot.querySelectorAll('.ocs__status-pill').length, 0);
});
