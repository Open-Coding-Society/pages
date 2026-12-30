/**
 * @module tutorial-tests
 * @description
 * Behavior tests for the optional GameBuilder tour: the step sequence is valid
 * and points at real workbench markup, checkpoints sit between step groups,
 * the first-visit answer is remembered safely, and cards stay on screen.
 *
 * @usage
 * `node --test _projects/systems/gamebuilder/tests/tutorial.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TUTORIAL_SEQUENCE } from '../js/tutorial-steps.mjs';
import {
  TUTORIAL_STORAGE_KEY,
  placePopover,
  readTutorialChoice,
  saveTutorialChoice,
  isOnSiteTour,
  shouldOfferTutorial,
  tutorialProgress,
  validateTutorialSequence
} from '../js/tutorial-model.mjs';

const pageMarkup = [
  readFileSync(new URL('../index.md', import.meta.url), 'utf8'),
  readFileSync(new URL('../../../../_includes/runners/game.html', import.meta.url), 'utf8'),
  readFileSync(new URL('../../../../_includes/runners/fragments/editor-container.html', import.meta.url), 'utf8'),
  readFileSync(new URL('../../../../_includes/runners/fragments/workspace-actions.html', import.meta.url), 'utf8')
].join('\n');

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value))
  };
}

const throwingStorage = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); }
};

test('the shipped sequence is valid and starts with a step, ends with a checkpoint', () => {
  validateTutorialSequence(TUTORIAL_SEQUENCE);
  assert.equal(TUTORIAL_SEQUENCE[0].kind, 'step');
  assert.equal(TUTORIAL_SEQUENCE.at(-1).kind, 'checkpoint');
});

test('checkpoints separate groups of steps and reserve an empty reward', () => {
  const checkpoints = TUTORIAL_SEQUENCE.filter((entry) => entry.kind === 'checkpoint');
  assert.ok(checkpoints.length >= 3);
  for (const checkpoint of checkpoints) assert.equal(checkpoint.reward, null);
  TUTORIAL_SEQUENCE.forEach((entry, index) => {
    if (entry.kind === 'checkpoint' && index > 0) {
      assert.equal(TUTORIAL_SEQUENCE[index - 1].kind, 'step', `${entry.id} follows another checkpoint`);
    }
  });
});

test('every step target exists in the workbench or runner markup', () => {
  const hooks = [...pageMarkup.matchAll(/(data-[a-z-]+)="([^"{]+)"|class="([^"{]+)"|name="([^"{]+)"/g)];
  const known = new Set();
  for (const [, attr, value, classes, name] of hooks) {
    if (attr) known.add(`[${attr}="${value}"]`);
    if (classes) classes.split(/\s+/).forEach((cls) => known.add(`.${cls}`));
    if (name) known.add(name);
  }
  for (const entry of TUTORIAL_SEQUENCE.filter((step) => step.selector)) {
    const nameMatch = entry.selector.match(/\[name="([^"]+)"\]/);
    const key = nameMatch ? nameMatch[1] : entry.selector;
    assert.ok(known.has(key), `${entry.id}: ${entry.selector} is not in the page markup`);
  }
});

test('descriptions stay concise', () => {
  for (const entry of TUTORIAL_SEQUENCE) {
    assert.ok(entry.body.length <= 160, `${entry.id} body is ${entry.body.length} characters`);
  }
});

test('rejects duplicate ids, unknown kinds and empty sequences', () => {
  assert.throws(() => validateTutorialSequence([]), /non-empty/);
  const step = { id: 'a', kind: 'step', title: 'A', body: 'a' };
  assert.throws(() => validateTutorialSequence([step, step]), /Duplicate/);
  assert.throws(() => validateTutorialSequence([{ ...step, kind: 'quiz' }]), /unknown kind/);
  assert.throws(() => validateTutorialSequence([{ ...step, body: '' }]), /title and body/);
});

test('every checkpoint is a 3-cookie snake game for now', () => {
  const checkpoints = TUTORIAL_SEQUENCE.filter((entry) => entry.kind === 'checkpoint');
  for (const checkpoint of checkpoints) {
    assert.equal(checkpoint.game, 'snake', checkpoint.id);
    assert.equal(checkpoint.goal, 3, checkpoint.id);
    assert.match(checkpoint.body, /skip the game/, `${checkpoint.id} tells students they can skip`);
  }
  const step = { id: 'a', kind: 'step', title: 'A', body: 'a' };
  assert.throws(() => validateTutorialSequence([{ ...step, game: 'snake', goal: 3 }]), /unsupported game/);
  assert.throws(() => validateTutorialSequence([{ ...step, kind: 'checkpoint', game: 'pong', goal: 3 }]), /unsupported game/);
  assert.throws(() => validateTutorialSequence([{ ...step, kind: 'checkpoint', game: 'snake', goal: 0 }]), /goal/);
});

test('every game card offers Skip game alongside a locked Continue', () => {
  const source = readFileSync(new URL('../js/tutorial.mjs', import.meta.url), 'utf8');
  assert.match(source, /button\('Skip game'/);
  assert.match(source, /next\.disabled = true/);
});

test('progress counts guided steps only', () => {
  const sequence = [
    { id: 'a', kind: 'step' }, { id: 'c', kind: 'checkpoint' }, { id: 'b', kind: 'step' }
  ];
  assert.deepEqual(tutorialProgress(sequence, 0), { current: 1, total: 2 });
  assert.deepEqual(tutorialProgress(sequence, 1), { current: 1, total: 2 });
  assert.deepEqual(tutorialProgress(sequence, 2), { current: 2, total: 2 });
});

test('offers the tour until the student answers, then remembers the answer', () => {
  const storage = memoryStorage();
  assert.equal(shouldOfferTutorial(storage), true);
  assert.equal(saveTutorialChoice(storage, 'declined'), true);
  assert.equal(shouldOfferTutorial(storage), false);
  saveTutorialChoice(storage, 'completed');
  assert.equal(readTutorialChoice(storage), 'completed');
});

test('ignores unknown stored values and rejects unknown choices', () => {
  assert.equal(readTutorialChoice(memoryStorage({ [TUTORIAL_STORAGE_KEY]: 'maybe' })), null);
  assert.throws(() => saveTutorialChoice(memoryStorage(), 'later'), /Unknown tutorial choice/);
});

test('waits while the site tour is running in this tab', () => {
  const page = (stop) => ({ sessionStorage: { getItem: (key) => (key === 'ocs-tour-stop' ? stop : null) } });
  assert.equal(isOnSiteTour(page('gamebuilder')), true);
  assert.equal(isOnSiteTour(page(null)), false);
  assert.equal(isOnSiteTour({ get sessionStorage() { throw new Error('blocked'); } }), false);
});

test('blocked or missing storage still offers the tour without throwing', () => {
  assert.equal(shouldOfferTutorial(throwingStorage), true);
  assert.equal(saveTutorialChoice(throwingStorage, 'declined'), false);
  assert.equal(shouldOfferTutorial(null), true);
});

test('places the card below, above, beside, or pinned, and clamps it to a phone width', () => {
  const viewport = { width: 375, height: 700 };
  const card = { width: 343, height: 200 };
  const below = placePopover({ top: 50, left: 20, width: 100, height: 40 }, card, viewport);
  assert.equal(below.side, 'below');
  assert.equal(below.top, 102);
  assert.equal(below.left, 16);

  const above = placePopover({ top: 600, left: 20, width: 100, height: 40 }, card, viewport);
  assert.equal(above.side, 'above');
  assert.equal(above.top, 388);

  const tall = placePopover({ top: 100, left: 0, width: 375, height: 500 }, card, viewport);
  assert.equal(tall.side, 'overlay');
  assert.equal(tall.top, 484);

  const desktop = { width: 1280, height: 800 };
  const beside = placePopover({ top: 200, left: 40, width: 266, height: 400 }, card, desktop);
  assert.equal(beside.side, 'right');
  assert.equal(beside.left, 318);
  assert.equal(beside.top, 300);

  const besideLeft = placePopover({ top: 200, left: 900, width: 360, height: 400 }, card, desktop);
  assert.equal(besideLeft.side, 'left');
  assert.equal(besideLeft.left, 545);

  const centered = placePopover(null, card, viewport);
  assert.equal(centered.side, 'center');
  assert.equal(centered.left, 16);
});
