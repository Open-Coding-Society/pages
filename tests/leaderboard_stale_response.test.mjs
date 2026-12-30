import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadLeaderboard() {
  const file = '../assets/js/GameEnginev1.1/essentials/Leaderboard.js';
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/^import .*config\.js';$/m, '')
    .replace('export default class Leaderboard', 'class Leaderboard');
  const list = { innerHTML: '', querySelectorAll: () => [] };
  const button = { style: {}, addEventListener() {} };
  const pending = [];
  const context = vm.createContext({
    javaURI: 'https://spring.test', springEnabled: true, fetchOptions: {},
    fetch: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
    window: { location: { hostname: 'example.test' } },
    document: { getElementById: id => (id === 'leaderboard-list' ? list : button) },
    localStorage: { getItem: () => null },
    setInterval: () => 1, clearInterval() {},
    console: { log() {}, error() {} },
  });
  const Leaderboard = vm.runInContext(`${source}\nLeaderboard`, context);
  class TestLeaderboard extends Leaderboard { init() {} }
  return { leaderboard: new TestLeaderboard(), list, pending };
}

const scores = [{ id: 1, payload: { user: 'Ada', score: 50, gameName: 'Basketball' } }];
const settle = () => new Promise(resolve => setImmediate(resolve));

for (const mode of ['dynamic', 'elementary']) {
  for (const outcome of ['success', 'failure']) {
    test(`going back keeps the chooser when a ${mode} request ends in ${outcome}`, async () => {
      const { leaderboard, list, pending } = loadLeaderboard();
      leaderboard.mode = mode;
      if (mode === 'dynamic') leaderboard.setupDynamicMode();
      else leaderboard.setupElementaryMode();

      leaderboard.goBack();
      if (outcome === 'success') pending[0].resolve({ ok: true, json: async () => scores });
      else pending[0].reject(new Error('Failed to fetch'));
      await settle();

      assert.match(list.innerHTML, /Choose Leaderboard Type/);
    });
  }
}

test('a response for the open leaderboard is still shown', async () => {
  const { leaderboard, list, pending } = loadLeaderboard();
  leaderboard.setupDynamicMode();
  pending[0].resolve({ ok: true, json: async () => scores });
  await settle();
  assert.match(list.innerHTML, /Ada/);
});
