import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { stationBlocking } = await import('../_projects/games/cs-pathway/model/stationOrder.js');
const level = readFileSync(
  new URL('../_projects/games/cs-pathway/levels/GameLevelCsPath4Toolchain.js', import.meta.url),
  'utf8',
);

const ORDER = ['terminal', 'compiler', 'editor', 'git', 'boss'];

test('the first station is always open', () => {
  assert.equal(stationBlocking('terminal', ORDER, new Set()), null);
});

test('every station after the first incomplete one is blocked by that station', () => {
  const completed = new Set(['terminal']);
  assert.equal(stationBlocking('compiler', ORDER, completed), null);
  assert.equal(stationBlocking('editor', ORDER, completed), 'compiler');
  assert.equal(stationBlocking('git', ORDER, completed), 'compiler');
  assert.equal(stationBlocking('boss', ORDER, completed), 'compiler');
});

test('a later station passing does not unlock past an earlier one that has not', () => {
  const completed = new Set(['terminal', 'editor']);
  assert.equal(stationBlocking('git', ORDER, completed), 'compiler');
});

test('the last station opens only once every earlier station has passed', () => {
  assert.equal(stationBlocking('boss', ORDER, new Set(['terminal', 'compiler', 'editor'])), 'git');
  assert.equal(stationBlocking('boss', ORDER, new Set(['terminal', 'compiler', 'editor', 'git'])), null);
});

test('a station that is not in the order is never blocked', () => {
  assert.equal(stationBlocking('unknown', ORDER, new Set()), null);
});

test('the level refuses a locked station before opening its panel, naming the station to finish', () => {
  const runStation = level.slice(level.indexOf('this.runStation = async function'), level.indexOf('new StationVerificationTrial'));
  assert.match(runStation, /const blocking = this\._stationById\[this\._blockingStationId\(stationId\)\];\s*if \(blocking\) \{/);
  assert.match(runStation, /Complete \$\{blocking\.icon\} \$\{blocking\.name\} before you can move on/);
  assert.match(runStation, /if \(blocking\) \{[\s\S]*?return;\s*\}/);
});

test('locked stations no longer open in preview-only mode', () => {
  assert.doesNotMatch(level, /previewOnly|_previewNote|PREVIEW ONLY/);
});

test('the station order comes from the level\'s own station list', () => {
  assert.match(level, /this\._completionOrder = \[\s*\.\.\.this\._nonBossOrder,/);
  assert.match(level, /stationBlocking\(stationId, this\._completionOrder, this\.completedStations\)/);
});

test('every order-locked station gets a padlock, not only during a failure', () => {
  assert.match(level, /return this\._blockingStationId\(stationId\) \? 'order' : null;/);
  const update = level.slice(level.indexOf('  update() {'));
  assert.match(update, /^\s*this\._syncLockOverlays\(\);$/m);
});
