/**
 * @module build-helper-tests
 * @description What the Build Helper tells Spring about the student's
 * workbench, how it calls `/api/gamebuilder/chat`, and how it remembers errors
 * thrown by a running game.
 * @usage `node --test _projects/systems/gamebuilder/tests/build-helper.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDefaultBuilderState, createNpcState } from '../js/builder-state.mjs';
import {
  MAX_CHAT_CODE_LENGTH,
  MAX_CHAT_HISTORY_TURNS,
  buildWorkbenchSummary,
  chatGreeting,
  describeCodeState,
  recentHistory,
  runErrorFromStatus,
  summarizeTemplateSetup
} from '../js/chat-context.mjs';
import { BuildHelperError, createBuildHelperApi, describeFailure } from '../js/chat-api.mjs';
import { createRunErrorLog } from '../js/build-helper.mjs';

const templates = JSON.parse(readFileSync(new URL('../js/game-templates.json', import.meta.url), 'utf8'));
const rpg = templates.find((template) => template.id === 'rpg');
const racing = templates.find((template) => template.id === 'racing');

function rpgState() {
  const state = createDefaultBuilderState('alien_planet', 'chill_guy');
  state.name = 'Space Quest';
  state.npcs = [{ ...createNpcState(0, 'chill_guy'), name: 'Bob', greeting: 'Hi there' }];
  state.barriers = [{ id: 'barrier-1', name: 'Wall', visible: false, points: [{ x: 0.1, y: 0.2 }] }];
  return state;
}

test('an RPG summary names the player, each NPC and each barrier', () => {
  const workbench = buildWorkbenchSummary({
    template: rpg,
    rpgState: rpgState(),
    problems: [{ field: 'npcs.0.x', message: 'NPC x must be between 0 and 1.' }],
    status: { text: 'Push blocked', isError: true },
    tutorialStep: 'Pick a background',
    code: 'const level = 1;',
    lastGeneratedCode: 'const level = 1;'
  });

  assert.equal(workbench.gameType, 'RPG');
  assert.equal(workbench.gameName, 'Space Quest');
  assert.deepEqual(workbench.setup, [
    'Background alien_planet',
    'Player Player (chill_guy) at x 0.5, y 0.8',
    'NPC Bob (chill_guy) at x 0.15, y 0.65, says "Hi there"',
    'Spline barrier Wall: 1 point, hidden'
  ]);
  assert.deepEqual(workbench.problems, ['NPC x must be between 0 and 1.']);
  assert.equal(workbench.lastMessage, 'Push blocked');
  assert.equal(workbench.lastMessageIsError, true);
  assert.equal(workbench.tutorialStep, 'Pick a background');
  assert.equal(workbench.codeState, 'generated');
  assert.equal(workbench.runError, null);
});

test('other game types are summarized from their template sections', () => {
  const lines = summarizeTemplateSetup(racing, {
    name: 'Fast', backgroundKey: 'night_city', laps: 3, obstacles: [{ id: 'o1', spriteKey: 'cone', x: 0.2, y: 0.4 }]
  });

  assert.ok(lines.includes('Game: Game name Fast'));
  assert.ok(lines.some((line) => line.startsWith('Track: Track background night_city, Laps to win 3')));
  assert.ok(lines.includes('Obstacle 1: spriteKey cone, x 0.2, y 0.4'));
  assert.ok(lines.some((line) => line.includes('Top speed (not set)')));
  assert.equal(buildWorkbenchSummary({ template: racing, templateOptions: { name: 'Fast' } }).gameName, 'Fast');
});

test('code state tells generated code from code the student changed', () => {
  assert.equal(describeCodeState('  ', ''), 'empty');
  assert.equal(describeCodeState('a', 'a'), 'generated');
  assert.equal(describeCodeState('a // mine', 'a'), 'edited');
});

test('long code is cut to the length Spring accepts', () => {
  const workbench = buildWorkbenchSummary({ template: rpg, rpgState: rpgState(), code: 'x'.repeat(MAX_CHAT_CODE_LENGTH + 10) });
  assert.equal(workbench.code.length, MAX_CHAT_CODE_LENGTH);
  assert.equal(workbench.codeState, 'edited');
});

test('a summary needs the selected game type', () => {
  assert.throws(() => buildWorkbenchSummary({ rpgState: rpgState() }), /game type/);
});

test('a failed run is read from the runner status', () => {
  assert.equal(runErrorFromStatus('Error: Npc is not defined'), 'Npc is not defined');
  assert.equal(runErrorFromStatus('Running'), null);
  assert.equal(runErrorFromStatus(undefined), null);
});

test('the greeting points at the run error or builder problem first', () => {
  const base = { gameName: 'Space Quest', gameType: 'RPG', problems: [], runError: null };
  assert.match(chatGreeting({ ...base, runError: 'boom' }), /last run error/);
  assert.match(chatGreeting({ ...base, problems: ['bad x'] }), /found a problem/);
  assert.match(chatGreeting(base), /"Space Quest" \(RPG\)/);
});

test('history leaves out local turns and keeps only the last turns', () => {
  const turns = [{ role: 'helper', text: 'Hi', local: true }];
  for (let index = 0; index < MAX_CHAT_HISTORY_TURNS + 2; index++) {
    turns.push({ role: index % 2 ? 'helper' : 'student', text: `turn ${index}`, element: {} });
  }
  const history = recentHistory(turns);
  assert.equal(history.length, MAX_CHAT_HISTORY_TURNS);
  assert.deepEqual(Object.keys(history[0]), ['role', 'text']);
  assert.equal(history.at(-1).text, `turn ${MAX_CHAT_HISTORY_TURNS + 1}`);
});

test('the API posts the question with the workbench and returns the answer', async () => {
  const calls = [];
  const ask = createBuildHelperApi({
    javaURI: 'http://spring.test',
    fetchOptions: { credentials: 'include', headers: { 'X-Origin': 'client' } },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return { ok: true, json: async () => ({ answer: 'Move Bob left.' }) };
    }
  });

  const answer = await ask({ question: 'Where is Bob?', workbench: { gameType: 'RPG' }, history: [] });

  assert.equal(answer, 'Move Bob left.');
  assert.equal(calls[0].url, 'http://spring.test/api/gamebuilder/chat');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.credentials, 'include');
  assert.deepEqual(JSON.parse(calls[0].options.body), { question: 'Where is Bob?', workbench: { gameType: 'RPG' }, history: [] });
});

test('API failures keep the status and Spring message', async () => {
  const ask = createBuildHelperApi({
    javaURI: 'http://spring.test',
    fetchOptions: {},
    fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({ error: 'You can ask again in 2 seconds.' }) })
  });
  const error = await ask({ question: 'q', workbench: {}, history: [] }).catch((caught) => caught);
  assert.ok(error instanceof BuildHelperError);
  assert.equal(error.status, 429);
  assert.equal(describeFailure(error), 'You can ask again in 2 seconds.');
  assert.equal(describeFailure(new BuildHelperError('x', 401)), 'Sign in so the helper can answer.');
  assert.match(describeFailure(new BuildHelperError('The build helper failed (HTTP 502)', 502)), /teacher/);
  assert.throws(() => createBuildHelperApi({ fetchOptions: {} }), /javaURI/);
});

test('the run error log remembers the last uncaught error until cleared', () => {
  const target = new EventTarget();
  const log = createRunErrorLog(target);

  const error = new Event('error');
  error.message = 'Npc is not defined';
  target.dispatchEvent(error);
  assert.equal(log.latest(), 'Npc is not defined');

  const rejection = new Event('unhandledrejection');
  rejection.reason = new Error('image failed to load');
  target.dispatchEvent(rejection);
  assert.equal(log.latest(), 'image failed to load');

  log.clear();
  assert.equal(log.latest(), null);
  log.destroy();
  target.dispatchEvent(error);
  assert.equal(log.latest(), null);
});
