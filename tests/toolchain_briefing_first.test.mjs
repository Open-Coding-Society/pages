import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../_projects/games/cs-pathway/levels/StationVerificationTrial.js', import.meta.url), 'utf8');
const levelSource = readFileSync(new URL('../_projects/games/cs-pathway/levels/GameLevelCsPath4Toolchain.js', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../_projects/games/cs-pathway/sass/setup-check.scss', import.meta.url), 'utf8');
const styleEntry = readFileSync(new URL('../_projects/games/cs-pathway/sass/main.scss', import.meta.url), 'utf8');

test('the pairing code is offered only after the Mission Briefing', () => {
  const gate = source.indexOf('id="svt-briefing-gate"');
  const getCode = source.indexOf('id="svt-get-code-step" class="svt-hidden"');
  assert.ok(gate >= 0, 'the briefing gate is missing');
  assert.ok(getCode > gate, 'Get pairing code must start hidden, after the briefing gate');
  assert.match(source, /_moveBriefingStep\(direction\) \{[\s\S]*?this\._showGetCodeStep\(true\)/);
  assert.doesNotMatch(source, /instructions\.map\(\(step\) => `<li>\$\{this\._renderStep\(step\)\}/);
});

test('a first pairing shows the gate; a re-pair with a message goes straight to the code', () => {
  assert.match(source, /_showPairingStart\(message\) \{[\s\S]*?this\._showGetCodeStep\(Boolean\(message\)\);/);
});

test('the briefing shows one complete instruction step at a time', () => {
  assert.match(source, /this\.briefingContentEl\.innerHTML = `[\s\S]*?\$\{this\._renderStep\(step\)\}/);
  assert.match(source, /this\.briefingNextBtn\.onclick = \(\) => this\._moveBriefingStep\(1\)/);
  assert.match(source, /this\.briefingPreviousBtn\.onclick = \(\) => this\._moveBriefingStep\(-1\)/);
  assert.match(source, /STEP \$\{current\} OF \$\{total\}/);
  assert.match(source, /const commands = Array\.isArray\(step\?\.commands\) \? step\.commands\.join\(' '\) : ''/);
  assert.match(source, /return this\._escape\(step\.text\) \+ \(step\.commands \|\| \[\]\)\.map\(\(command\) => this\._commandRow\(command\)\)\.join\(''\)/);
});

test('Toolchain Trail popup styles use the shared setup-check SCSS', () => {
  assert.doesNotMatch(source, /<style>/);
  assert.match(source, /class="cs-pathway-mac-check__progress"/);
  assert.match(source, /class="cs-pathway-mac-check__step"/);
  assert.match(styles, /\.svt-overlay\s*\{/);
  assert.match(styles, /\.cs-pathway-mac-check__progress,/);
  assert.match(styleEntry, /@import "setup-check";/);
});

test('Toolchain Trail level overlays use SCSS classes instead of embedded styles', () => {
  assert.doesNotMatch(levelSource, /style\.cssText|style="/);
  assert.doesNotMatch(levelSource, /_ensureFailureStyles|createElement\('style'\)/);
  for (const className of [
    'tt-os-picker', 'tt-reset-modal', 'tt-modal-card', 'tt-loading-overlay',
    'tt-fail-banner--floating', 'tt-fail-banner--panel', 'tt-preview-banner',
    'tt-lock-overlay', 'tt-barrier-debug',
  ]) {
    assert.match(styles, new RegExp(`\\.${className}\\b`), `${className} needs a SCSS rule`);
  }
});
