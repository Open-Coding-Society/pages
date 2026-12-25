import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../../assets/js/GameEnginev1.1/test/register-assets.mjs';

const {
  default: JourneyCheckinLevel, CheckinPlayer, JourneyKeeper, KEEPER_NAME, isTypingTarget, keeperLine,
} = await import('../js/journey-checkin-level.js');

function levelWith(checkin) {
  return new JourneyCheckinLevel({
    innerWidth: 1000, innerHeight: 500, path: '/pages',
    game: { environment: { journeyCheckin: checkin } },
  });
}

function fakeDialogue() {
  const shown = [];
  const dialogue = {
    shown, buttons: [], closed: false,
    showDialogue: (text, speaker) => shown.push({ text, speaker }),
    addButtons: buttons => { dialogue.buttons = buttons; },
    closeDialogue: () => { dialogue.closed = true; },
  };
  return dialogue;
}

test('the hall has a background, the player and the Journey Keeper', () => {
  const level = levelWith({ open: async () => null });
  assert.deepEqual(level.classes.map(entry => entry.class.name), ['GameEnvBackground', 'CheckinPlayer', 'JourneyKeeper']);
  const [background, player, keeper] = level.classes.map(entry => entry.data);
  assert.equal(background.src, '/pages/images/projects/cs-pathway/bg3/assessment-observatory-fantasy.png');
  assert.equal(player.src, '/pages/images/projects/cs-pathway/player/minimalist.png');
  assert.equal(keeper.id, KEEPER_NAME);
  assert.equal(typeof keeper.interact, 'function');
});

test('the hall needs the check-in panel', () => {
  assert.throws(() => new JourneyCheckinLevel({ innerWidth: 1, innerHeight: 1, path: '', game: { environment: {} } }), /panel was not provided/);
});

test('pressing E at the Keeper opens the panel and reports the totals', async () => {
  let opened = 0;
  const level = levelWith({ open: async () => { opened++; return { passed: 4, total: 13 }; } });
  const dialogue = fakeDialogue();
  await level.greet({ dialogueSystem: dialogue });

  assert.equal(opened, 1);
  assert.equal(dialogue.shown.at(-1).speaker, KEEPER_NAME);
  assert.match(dialogue.shown.at(-1).text, /passed 4 of 13/);
  assert.equal(dialogue.buttons.length, 1);
  dialogue.buttons[0].action();
  assert.equal(dialogue.closed, true);
});

test('the Keeper says when everything passed or the record could not load', () => {
  assert.match(keeperLine({ passed: 13, total: 13 }), /all 13 steps/);
  assert.match(keeperLine({ passed: 0, total: 13 }), /0 of 13/);
  assert.match(keeperLine(null), /could not read your journey/);
});

test('keys typed into the answers do not move the player or trigger the Keeper', () => {
  const textarea = { tagName: 'TEXTAREA' };
  const canvas = { tagName: 'CANVAS' };
  assert.equal(isTypingTarget(textarea), true);
  assert.equal(isTypingTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isTypingTarget(canvas), false);
  assert.equal(isTypingTarget(null), false);

  const player = { pressedKeys: {}, keypress: { up: 87, left: 65, down: 83, right: 68 }, updateVelocity() {}, updateDirection() {} };
  CheckinPlayer.prototype.handleKeyDown.call(player, { keyCode: 87, target: textarea });
  assert.deepEqual(player.pressedKeys, {});
  CheckinPlayer.prototype.handleKeyDown.call(player, { keyCode: 87, target: canvas });
  assert.deepEqual(player.pressedKeys, { 87: true });

  let interactions = 0;
  const keeper = { handleKeyInteract: () => { interactions++; } };
  JourneyKeeper.prototype.handleKeyDown.call(keeper, { key: 'e', target: textarea });
  assert.equal(interactions, 0);
  JourneyKeeper.prototype.handleKeyDown.call(keeper, { key: 'e', target: canvas });
  assert.equal(interactions, 1);
});
