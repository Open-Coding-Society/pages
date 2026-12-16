import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Load the real class with its imports replaced, so its rendering and polling run without a browser.
const source = readFileSync(new URL('../_projects/games/cs-pathway/levels/StationVerificationTrial.js', import.meta.url), 'utf8')
  .replace(/^import [\s\S]*?;$/gm, '');
const stubs = `
const verifyStationOutput = null, PASTE_PROMPTS = {}, TOOLCHAIN_TRAIL_SETTINGS = {};
const agentCommands = () => [{ command: 'AGENT' }];
const fixStepsFor = (id) => (id === 'ruby' ? ['Install Ruby.'] : []);
const getToolchainSession = () => globalThis.nextView();
`;
const { default: StationVerificationTrial } = await import(`data:text/javascript,${encodeURIComponent(stubs + source)}`);

const ruby = { id: 'ruby', label: 'Ruby', passed: false, detail: 'General fix', reason: 'Found "ruby 2.6.10"' };
const render = (check) => {
  const target = {};
  new StationVerificationTrial({ station: { id: 'x' } })._renderChecks([check], target);
  return target.innerHTML;
};

test('a failed check shows what was wrong before how to fix it', () => {
  const html = render(ruby);
  assert.ok(html.indexOf('ruby 2.6.10') > 0);
  assert.ok(html.indexOf('ruby 2.6.10') < html.indexOf('Install Ruby.'));
});

test('a reason is escaped, and a server that sends none still works', () => {
  assert.doesNotMatch(render({ ...ruby, reason: '<img src=x>' }), /<img/);
  assert.doesNotMatch(render({ ...ruby, reason: undefined }), /undefined|svt-check-detail/);
});

test('failed results are drawn again only when the agent reported something new', async () => {
  const trial = new StationVerificationTrial({ station: { id: 'x' } });
  let drawn = 0;
  Object.assign(trial, { overlay: {}, session: { sessionId: 's' }, _show() {}, _stopCountdown() {}, _setAgentStatus() {}, _renderChecks() { drawn += 1; } });
  const view = { stationId: 'x', status: 'FAILED', checks: [ruby], updatedAt: 't1' };
  globalThis.nextView = async () => view;
  await trial._pollSession();
  await trial._pollSession();
  assert.equal(drawn, 1);
  view.updatedAt = 't2';
  await trial._pollSession();
  assert.equal(drawn, 2);
});

test('plain text steps show their text, not the built-in String bold method', () => {
  const trial = new StationVerificationTrial({ station: { id: 'x' } });
  assert.equal(trial._renderStep('Open Terminal.'), 'Open Terminal.');
  assert.match(trial._renderStep({ bold: 'Press Cmd' }), /<strong[^>]*>Press Cmd</);
});

test('the station panel is styled from cs-pathway SASS, not an inline style block', () => {
  const sass = (name) => readFileSync(new URL(`../_projects/games/cs-pathway/sass/${name}`, import.meta.url), 'utf8');
  assert.doesNotMatch(source, /<style[\s>]/);
  assert.match(sass('main.scss'), /^@import "station-verification";$/m);
  for (const name of ['svt-overlay', 'svt-check-detail', 'svt-hidden']) assert.match(sass('station-verification.scss'), new RegExp(`\\.${name}\\b`));
});
