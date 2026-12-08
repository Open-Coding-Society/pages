import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../_projects/games/cs-pathway/levels/GameLevelCsPath4Toolchain.js', import.meta.url), 'utf8');

const stationBlock = (id, nextId) => {
  const start = source.indexOf(`id: '${id}'`);
  const end = nextId ? source.indexOf(`id: '${nextId}'`, start) : source.length;
  assert.ok(start >= 0 && end > start, `could not find ${id}`);
  return source.slice(start, end);
};

test('macOS stations 1-4 teach the exact commands required by the practice checks', () => {
  const terminal = stationBlock('terminal-town-gate', 'compiler-canyon-forge');
  assert.match(terminal, /mkdir -p opencs/);
  assert.match(terminal, /git clone https:\/\/github\.com\/Open-Coding-Society\/pages\.git/);
  assert.doesNotMatch(terminal, /toolchain-trail/);

  const runtime = stationBlock('compiler-canyon-forge', 'editor-isle-tower');
  assert.match(runtime, /python3 --version/);
  assert.match(runtime, /python3 -m pip --version/);
  assert.match(runtime, /bash scripts\/activate_macos\.sh/);

  const editor = stationBlock('editor-isle-tower', 'git-village-hall');
  assert.match(editor, /code --version/);
  assert.match(editor, /code \./);

  const git = stationBlock('git-village-hall', 'github-gateway-arch');
  assert.match(git, /git --version/);
  assert.match(git, /git config --global --get user\.name/);
  assert.match(git, /git config --global --get user\.email/);
  assert.match(git, /\[redacted\]/);
});

test('the last station only checks the setup and never asks for a commit or a push', () => {
  const summit = stationBlock('integration-summit');
  assert.doesNotMatch(summit, /git commit|git push|git add/);
  assert.match(summit, /You do not commit or push anything/);
});


test('Linux students update their system before anything else at the first station', () => {
  const terminal = stationBlock('terminal-town-gate', 'compiler-canyon-forge');
  const linux = terminal.slice(terminal.indexOf('linux: ['));
  const update = linux.indexOf('sudo apt update');
  const upgrade = linux.indexOf('sudo apt upgrade -y');
  assert.ok(update > 0 && upgrade > update, 'Linux briefing has no sudo apt update then sudo apt upgrade -y');
  // Right after opening the terminal: before the first cd, mkdir or git clone
  for (const later of ['cd ~', 'mkdir -p opencs', 'git clone']) {
    assert.ok(update < linux.indexOf(later), `the update comes after ${later}`);
  }
});
