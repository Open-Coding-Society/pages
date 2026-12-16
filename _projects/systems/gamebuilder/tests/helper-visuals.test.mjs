/**
 * @module helper-visuals-tests
 * @description Which diagram the Build Helper shows for an answer, and how the
 * tag that names it is taken out of the text the student reads.
 * @usage `node --test _projects/systems/gamebuilder/tests/helper-visuals.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { HELPER_DIAGRAMS, HELPER_VISUAL_NAMES, extractVisual } from '../js/helper-visuals-model.mjs';
import { TUTORIAL_ILLUSTRATION_NAMES } from '../js/tutorial-illustration-model.mjs';

// Spring's GameBuilderChatService.VISUALS lists these same names in its prompt;
// change both together (GameBuilderChatServiceTest checks the Spring side).
const NAMES_SPRING_OFFERS = [
  'barrier-curve', 'barrier-hidden', 'barrier-points', 'barrier-wall',
  'canvas-position', 'npc-dialogue', 'player-speed', 'push-run'
];

test('the helper draws exactly the names Spring offers Gemini', () => {
  assert.deepEqual([...HELPER_VISUAL_NAMES].sort(), NAMES_SPRING_OFFERS);
});

test('the tour\'s barrier diagrams are reused, not redrawn', () => {
  for (const name of TUTORIAL_ILLUSTRATION_NAMES) {
    assert.ok(HELPER_VISUAL_NAMES.has(name), name);
    assert.equal(HELPER_DIAGRAMS[name], undefined, name);
  }
});

test('every new diagram has an accessible label and a caption', () => {
  for (const [name, spec] of Object.entries(HELPER_DIAGRAMS)) {
    assert.ok(spec.label.length > 20, `${name} label`);
    assert.ok(spec.caption.length > 10, `${name} caption`);
  }
});

test('a tagged answer shows the text without the tag and names the diagram', () => {
  assert.deepEqual(
    extractVisual('Raise `speed` in `playerData` to 6, then Push and Run.\n[[visual:player-speed]]'),
    { text: 'Raise `speed` in `playerData` to 6, then Push and Run.', visual: 'player-speed' }
  );
});

test('tags are read wherever they are and in any case or spacing', () => {
  assert.equal(extractVisual('[[ Visual : PUSH-RUN ]] Press Push, then Run.').visual, 'push-run');
  assert.equal(extractVisual('[[ Visual : PUSH-RUN ]] Press Push, then Run.').text, 'Press Push, then Run.');
});

test('an unknown name is removed and shows no diagram', () => {
  assert.deepEqual(extractVisual('Try it.\n[[visual:rocket-launch]]'), { text: 'Try it.', visual: null });
});

test('only the first drawable tag is used, and every tag is removed', () => {
  const { text, visual } = extractVisual('Walls stop you. [[visual:nope]] [[visual:barrier-wall]] [[visual:push-run]]');
  assert.equal(visual, 'barrier-wall');
  assert.equal(text, 'Walls stop you.');
});

test('answers without a tag are unchanged', () => {
  assert.deepEqual(extractVisual('Ask your teacher.'), { text: 'Ask your teacher.', visual: null });
  assert.deepEqual(extractVisual(undefined), { text: '', visual: null });
});

test('code in an answer keeps its line breaks', () => {
  const answer = 'Change it here:\n```javascript\nspeed: 6\n```\n[[visual:player-speed]]';
  assert.equal(extractVisual(answer).text, 'Change it here:\n```javascript\nspeed: 6\n```');
});
