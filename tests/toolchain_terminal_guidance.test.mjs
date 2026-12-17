import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const panel = read('_projects/games/cs-pathway/levels/StationVerificationTrial.js');
const api = read('_projects/games/cs-pathway/services/ToolchainApi.js');
const agent = read('scripts/toolchain_agent.py');

test('the game tells students how to recognise and reopen the connected terminal', () => {
  assert.match(panel, /status bar at the bottom/);
  assert.match(panel, /id="svt-reopen"[\s\S]*?_commandRow\(REOPEN_TERMINAL_COMMAND\)/);
});

test('the reopen command uses an option the agent has', () => {
  const option = api.match(/REOPEN_TERMINAL_COMMAND = `\$\{LAUNCHER\} (--[a-z]+)`/)[1];
  assert.ok(agent.includes(`"${option}"`));
});
