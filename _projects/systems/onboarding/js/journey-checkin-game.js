import Level from './journey-checkin-level.js';
import { journeyCheckinPanel } from './journey-checkin-start.js';
import { createOnboardingGame } from './onboarding-game.js';

/**
 * The Check-in Hall, with the Journey Check-in panel under the game handed to
 * the level through game.environment so the level itself makes no requests.
 */
export function createGame() {
  const game = createOnboardingGame(Level);
  class GameControl extends game.GameControl {
    constructor(engineGame, levels) {
      engineGame.environment.journeyCheckin = journeyCheckinPanel();
      super(engineGame, levels);
    }
  }
  return { ...game, GameControl };
}
