import GameEnvBackground from '@assets/js/GameEnginev1.1/essentials/GameEnvBackground.js';
import Player from '@assets/js/GameEnginev1.1/essentials/Player.js';
import Npc from '@assets/js/GameEnginev1.1/essentials/Npc.js';

export const KEEPER_NAME = 'Journey Keeper';

/**
 * True when a key press belongs to a form field, not the game. The check-in
 * answers are typed below the game, and the engine still moves the player and
 * triggers NPCs on those key presses.
 */
export function isTypingTarget(target) {
  return Boolean(target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName || ''));
}

/** What the Keeper says once the journey record has loaded (or failed to). */
export function keeperLine(totals) {
  if (!totals) return 'I could not read your journey. The message under the game says why.';
  const { passed, total } = totals;
  if (passed >= total) return `You passed all ${total} steps of your journey. Answer the two questions under the game, then submit it for grading.`;
  return `You have passed ${passed} of ${total} steps so far. Steps marked "Not yet" are fine: answer the two questions under the game and submit when you are ready.`;
}

/** The player, ignoring keys typed into the check-in answers. */
export class CheckinPlayer extends Player {
  handleKeyDown(event) {
    if (isTypingTarget(event.target)) return;
    super.handleKeyDown(event);
  }
}

/** The Keeper NPC, ignoring E typed into the check-in answers. */
export class JourneyKeeper extends Npc {
  handleKeyDown(event) {
    if (isTypingTarget(event.target)) return;
    super.handleKeyDown(event);
  }
}

/**
 * Check-in Hall: the student walks to the Journey Keeper and presses E. The
 * Keeper opens the Journey Check-in panel under the game (provided on
 * game.environment.journeyCheckin) and says how far the journey has come.
 */
export default class JourneyCheckinLevel {
  constructor(gameEnv) {
    const checkin = gameEnv.game?.environment?.journeyCheckin;
    if (!checkin) throw new Error('The Journey Check-in panel was not provided to the Check-in Hall.');
    this.checkin = checkin;
    const { innerWidth: width, innerHeight: height, path } = gameEnv;
    const level = this;
    const scale = 5;

    const background = {
      id: 'journey-checkin-hall',
      name: 'Check-in Hall',
      src: `${path}/images/projects/cs-pathway/bg3/assessment-observatory-fantasy.png`,
    };
    const player = {
      id: 'Checkin_Player',
      greeting: 'Time to check in on my journey.',
      src: `${path}/images/projects/cs-pathway/player/minimalist.png`,
      SCALE_FACTOR: scale,
      STEP_FACTOR: 1000,
      ANIMATION_RATE: 50,
      INIT_POSITION: { x: 0, y: height - height / scale },
      pixels: { height: 1024, width: 1024 },
      orientation: { rows: 2, columns: 2 },
      down: { row: 0, start: 0, columns: 1 },
      left: { row: 1, start: 0, columns: 1, mirror: true },
      right: { row: 1, start: 0, columns: 1 },
      up: { row: 0, start: 1, columns: 1 },
      hitbox: { widthPercentage: 0.4, heightPercentage: 0.4 },
      keypress: { up: 87, left: 65, down: 83, right: 68 },
    };
    const keeper = {
      id: KEEPER_NAME,
      greeting: 'Press E to check in on your journey.',
      src: `${path}/images/projects/cs-pathway/npc/gatekeeper2.png`,
      SCALE_FACTOR: scale,
      ANIMATION_RATE: 50,
      INIT_POSITION: { x: width / 2 - width / scale / 2, y: height / 2 - height / scale / 2 },
      pixels: { height: 1024, width: 1024 },
      orientation: { rows: 2, columns: 2 },
      down: { row: 0, start: 0, columns: 1, wiggle: 0.005 },
      up: { row: 0, start: 1, columns: 1 },
      left: { row: 1, start: 0, columns: 1 },
      right: { row: 1, start: 1, columns: 1 },
      hitbox: { widthPercentage: 0.4, heightPercentage: 0.4 },
      dialogues: ['Press E to check in on your journey.'],
      interact() {
        level.greet(this);
      },
    };

    this.classes = [
      { class: GameEnvBackground, data: background },
      { class: CheckinPlayer, data: player },
      { class: JourneyKeeper, data: keeper },
    ];
  }

  /** Open the panel, then have the Keeper summarize the record it loaded. */
  async greet(keeper) {
    const dialogue = keeper.dialogueSystem;
    dialogue.showDialogue('Let me look at your journey...', KEEPER_NAME);
    const totals = await this.checkin.open();
    dialogue.showDialogue(keeperLine(totals), KEEPER_NAME);
    dialogue.addButtons([{ text: 'Answer below the game', primary: true, action: () => dialogue.closeDialogue() }]);
  }
}
