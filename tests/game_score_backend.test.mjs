import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadClass(file, name) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/^import .*config\.js';$/m, '')
    .replace(`export default class ${name}`, `class ${name}`);
  const calls = [];
  const context = vm.createContext({
    javaURI: 'https://spring.test', springEnabled: false, fetchOptions: {},
    fetch: (...args) => { calls.push(args); throw new Error('unexpected network request'); },
    window: { location: { hostname: 'example.test' } },
    localStorage: { getItem: () => null }, console,
  });
  return { Class: vm.runInContext(`${source}\n${name}`, context), calls };
}

test('Flask-only games do not use Spring for scores or leaderboards', async () => {
  const score = loadClass('../assets/js/GameEnginev1.1/essentials/GameEnvScore.js', 'GameEnvScore');
  class TestScore extends score.Class {
    _createScoreCounter() {}
    _setupAutoUpdate() {}
  }
  const manager = new TestScore({});
  assert.equal(await manager._getLoggedInUser(), null);
  await assert.rejects(manager._saveStatsToServer(), /No backend configured/);
  assert.deepEqual(score.calls, []);

  const leaderboard = loadClass('../assets/js/GameEnginev1.1/essentials/Leaderboard.js', 'Leaderboard');
  class TestLeaderboard extends leaderboard.Class { init() {} }
  assert.equal(new TestLeaderboard().hasBackend, false);
  assert.deepEqual(leaderboard.calls, []);
});
