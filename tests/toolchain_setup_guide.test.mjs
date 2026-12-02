import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const macSource = readFileSync(new URL('../_projects/games/cs-pathway/levels/MacSetupCheck.js', import.meta.url), 'utf8');
const systemSource = readFileSync(new URL('../_projects/games/cs-pathway/levels/SystemSetupCheck.js', import.meta.url), 'utf8');

test('Mac setup keeps related commands together in ordered, navigable steps', () => {
  const stepsSource = macSource.slice(macSource.indexOf('const SETUP_STEPS'), macSource.indexOf('const AUTO_REPORT_DETAIL'));
  const commandGroups = [...stepsSource.matchAll(/commands:\s*\[([\s\S]*?)\]/g)]
    .map((match) => [...match[1].matchAll(/'([^']+)'|`([^`]+)`/g)].map((command) => command[1] || command[2]));

  assert.deepEqual(commandGroups, [
    ['source scripts/mac_setup_agent.zsh', 'bash scripts/activate_macos.sh'],
    ['source ~/.zshrc'],
    ['bash scripts/verifyToolsTerminal.sh | tee /dev/tty | pbcopy'],
  ]);
  assert.match(macSource, /replaceChildren\(this\.stepItems\[this\.stepIndex\]\)/);
  assert.match(macSource, /this\.overlay\.querySelector\('\.cs-pathway-mac-check__verification'\)\.hidden = !isLastStep/);
  assert.match(macSource, /this\.stepIndex = nextIndex;\s*this\.renderCurrentStep\(\)/);
});

test('Linux and Windows setup check guides users through running then reviewing the report', () => {
  assert.match(systemSource, /data-step="0"[\s\S]*?Run the setup check[\s\S]*?data-step="1"[\s\S]*?Review the report/);
  assert.match(systemSource, /step\.hidden = index !== this\.stepIndex/);
  assert.match(systemSource, /this\.overlay\.querySelector\('\.cs-pathway-system-check__next'\)\.addEventListener\('click', \(\) => this\.moveStep\(1\)\)/);
  assert.match(systemSource, /this\.command = getReportUploadCommand\(this\.os, uploadUrl\)/);
});
