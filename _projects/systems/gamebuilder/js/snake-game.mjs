/**
 * @module snake-game
 * @description
 * Runs the "Snack break" GameEngine level (`snake-level.mjs`) inside a
 * tutorial card. It loads the engine, hands the level to the engine's own
 * `GameControl`, and adds the page around the canvas: a cookie counter and
 * on-screen arrow buttons for phones.
 *
 * @data
 * `ENGINE_VERSION` names the GameEngine folder under `/assets/js/`; change it
 * there to move the tutorial to a newer engine. The engine host passed to
 * `GameControl` is the minimal object `GameCore` would provide (path,
 * container, fixed size), so no pause menu, backend login or page Escape
 * handler is installed: Escape stays with the tutorial.
 *
 * @usage
 * `const game = mountSnakeGame(container, { baseUrl, goal, onWin, onError })`;
 * call `game.destroy()` when the card closes. Loading is asynchronous;
 * destroying before it finishes cancels the start.
 */
import { defineSnakeLevel } from './snake-level.mjs';

export const ENGINE_VERSION = 'GameEnginev1.1';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

async function loadEngine(baseUrl) {
  const essentials = `${baseUrl}/assets/js/${ENGINE_VERSION}/essentials`;
  const [control, object, background] = await Promise.all([
    import(`${essentials}/GameControl.js`),
    import(`${essentials}/GameObject.js`),
    import(`${essentials}/GameEnvBackground.js`)
  ]);
  return {
    GameControl: control.default,
    GameObject: object.default,
    GameEnvBackground: background.default
  };
}

function describe(state, started) {
  if (!state) return 'Loading the game…';
  if (state.won) return `All ${state.goal} cookies eaten! Continue is unlocked.`;
  const count = `Cookies: ${state.eaten} / ${state.goal}`;
  if (!started) return `${count}. Press an arrow key or W A S D to start.`;
  return state.crashes > 0 ? `${count}. Bonk! The snake restarted, but your cookies still count.` : count;
}

export function mountSnakeGame(container, { baseUrl = '', goal = 3, onWin, onError } = {}) {
  let control = null;
  let snake = null;
  let destroyed = false;

  const wrapper = element('div', 'ocs__gamebuilder-snake');
  // The engine absolutely positions its canvas at the top-left of this box.
  const stage = element('div', 'ocs__gamebuilder-snake-stage');
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', 'Snake game built with GameEngine');
  const score = element('p', 'ocs__gamebuilder-snake-score', describe(null));
  score.setAttribute('role', 'status');
  score.setAttribute('aria-live', 'polite');

  // Buttons hold their arrow text directly so theme presets cannot recolor a span.
  const pad = element('div', 'ocs__gamebuilder-snake-pad');
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', 'Snake direction');
  for (const [direction, label, symbol] of [['up', 'Up', '↑'], ['left', 'Left', '←'], ['down', 'Down', '↓'], ['right', 'Right', '→']]) {
    const button = element('button', `ocs__btn small ocs__gamebuilder-snake-${direction}`, symbol);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => snake?.turn(direction));
    pad.append(button);
  }
  wrapper.append(stage, score, pad);
  container.append(wrapper);

  const bridge = {
    onReady: (object) => { snake = object; },
    onProgress: (state, started) => { score.textContent = describe(state, started); },
    onWin: (state) => {
      score.textContent = describe(state, true);
      onWin?.(state);
    }
  };

  // GameLevel's resize handler re-creates the canvas without removing the old
  // one; keep only the newest so stale frames never pile up under the game.
  function pruneCanvases() {
    const canvases = stage.querySelectorAll('canvas');
    for (let index = 0; index < canvases.length - 1; index += 1) canvases[index].remove();
  }
  window.addEventListener('resize', pruneCanvases);

  async function start() {
    try {
      const engine = await loadEngine(baseUrl);
      if (destroyed) return;
      const { GameLevelSnackBreak } = defineSnakeLevel(engine, { goal });
      const width = stage.clientWidth || 320;
      const host = {
        path: baseUrl,
        gameContainer: stage,
        gameCanvas: null,
        environment: { innerWidth: width, innerHeight: Math.round(width * 0.75) },
        snakeBridge: bridge
      };
      control = new engine.GameControl(host, [GameLevelSnackBreak]);
      control.gameOver = () => {}; // one level only: never advance past it
      control.start();
      control.removeExitKeyListener(); // Escape closes the tutorial, not an engine pause
      score.textContent = describe(snake?.game, false);
    } catch (error) {
      console.error('GameBuilder tutorial: the snake game could not start', error);
      score.textContent = 'The game could not load. Use Skip game to keep going.';
      onError?.(error);
    }
  }
  start();

  return {
    get snake() {
      return snake;
    },
    destroy() {
      destroyed = true;
      window.removeEventListener('resize', pruneCanvases);
      if (control) {
        // Same teardown Game.returnHome uses; a null level also stops the loop.
        control.cleanupInteractionHandlers();
        control.removeExitKeyListener();
        control.currentLevel?.destroy();
        control.currentLevel = null;
        control = null;
      }
      snake = null;
      wrapper.remove();
    }
  };
}
