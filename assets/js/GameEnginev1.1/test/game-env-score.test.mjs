import test from 'node:test';
import assert from 'node:assert/strict';
import GameEnv from '../essentials/GameEnv.js';

// Stands in for GameEnvScore.js, which imports the Jekyll-rendered config.js.
// GameEnv appends the module's path, so it ends up in the trailing comment.
const scoreModule = 'data:text/javascript,export default class { destroy() { this.stopped = true; } }//';

test('destroying a level stops its score display timer', async (context) => {
  context.mock.method(console, 'log', () => {});
  const env = new GameEnv();
  env.path = scoreModule;
  const manager = await env.initScoreManager();
  assert.ok(manager);

  env.destroy();
  assert.equal(manager.stopped, true);
  assert.equal(env.scoreManager, manager, 'the final score can still be saved');
});

test('a level that ends while the score manager loads does not leave a timer running', async (context) => {
  context.mock.method(console, 'log', () => {});
  const env = new GameEnv();
  env.path = scoreModule;
  const loading = env.initScoreManager();
  env.destroy();

  assert.equal((await loading).stopped, true);
});
