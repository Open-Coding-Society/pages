import { MazeWalker, SIGNS } from './wayfinding-maze.js';

export default class WayfindingWorldGate {
  constructor(env) {
    const { challenge, save, counter, errorMessage } = env.game.environment.wayfindingSignpostGate;
    this.gameControl = env.gameControl;
    this.save = save;
    this.counter = counter;
    this.errorMessage = errorMessage;
    this.progress = { id: 'wayfinding-signpost-gate', challengeId: challenge.id, current: 0, goal: SIGNS.length };
    this.showScore();
    this.classes = [{ class: MazeWalker, data: { id: 'wayfinding-walker', gate: this } }];
  }

  showScore() {
    this.counter.textContent = `Signposts: ${this.progress.current} / ${this.progress.goal}`;
  }

  // The next signpost counts, a collected one is ignored, and a later one resets the score.
  visitSign(number) {
    if (this.isComplete() || number <= this.progress.current) return;
    this.progress.current = number === this.progress.current + 1 ? number : 0;
    this.showScore();
    this.gameControl.reportProgress();
  }

  getProgress() {
    return this.progress;
  }

  isComplete() {
    return this.progress.current >= this.progress.goal;
  }

  onComplete() {
    this.errorMessage.textContent = '';
    return this.save();
  }

  onCompletionError(error) {
    this.errorMessage.textContent = `Unlock could not be saved: ${error.message}`;
  }
}
