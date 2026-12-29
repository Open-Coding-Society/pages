import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadLeaderboard(fetch) {
  const file = '../assets/js/GameEnginev1.1/essentials/Leaderboard.js';
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/^import .*config\.js';$/m, '')
    .replace('export default class Leaderboard', 'class Leaderboard');
  const list = { innerHTML: '' };
  const context = vm.createContext({
    javaURI: 'https://spring.test', springEnabled: true, fetchOptions: {}, fetch,
    window: { location: { hostname: 'example.test' } },
    document: { getElementById: id => (id === 'leaderboard-list' ? list : null) },
    localStorage: { getItem: () => null },
    console: { log() {}, error() {} },
  });
  const Leaderboard = vm.runInContext(`${source}\nLeaderboard`, context);
  class TestLeaderboard extends Leaderboard { init() {} }
  return { leaderboard: new TestLeaderboard(), list };
}

const saved = { id: 7, payload: { user: 'Ada', score: 50, gameName: 'Basketball' } };
const reply = body => ({ ok: true, status: 200, json: async () => body });

test('a saved score resolves with the entry after the leaderboard is refreshed', async () => {
  const { leaderboard, list } = loadLeaderboard(async (url, options) =>
    reply(options.method === 'POST' ? saved : [saved]));

  assert.equal(await leaderboard.submitScore('Ada', 50, 'Basketball'), saved);
  assert.match(list.innerHTML, /Ada/);
});

test('a saved score still resolves when the refresh fails', async () => {
  const { leaderboard, list } = loadLeaderboard(async (url, options) =>
    (options.method === 'POST' ? reply(saved) : { ok: false, status: 500, statusText: 'down' }));

  assert.equal(await leaderboard.submitScore('Ada', 50, 'Basketball'), saved);
  assert.match(list.innerHTML, /Failed to load leaderboard/);
});
