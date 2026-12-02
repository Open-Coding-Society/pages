/**
 * @module tutorial-steps
 * @description
 * The ordered GameBuilder tutorial: guided steps that spotlight one area of the
 * workbench, separated by checkpoint placeholders reserved for gamification.
 *
 * @data
 * Each entry is `{ id, kind, title, body, ... }`.
 * - `kind: 'step'` may name a `selector` (queried inside the workbench root) and
 *   an optional `highlight` ancestor selector so a whole labelled field glows,
 *   not just its input. A step without `selector` is shown centered.
 *   `needsBuilder: true` expands a hidden builder panel before showing.
 * - `illustration` (steps only) names an animated diagram from
 *   `tutorial-illustration-model.mjs` shown under the text.
 * - `kind: 'checkpoint'` marks a gamification slot. `reward` is intentionally
 *   `null` until XP/badges exist; the UI shows a placeholder meanwhile.
 *   `game: 'snake'` with a whole-number `goal` replaces the placeholder with
 *   the GameEngine snake level; Continue stays locked until `goal` cookies
 *   are eaten, and Skip game moves on without playing. For now every
 *   checkpoint is a snake game.
 *
 * @usage
 * Imported by `tutorial.mjs`. Keep bodies to one or two short sentences.
 */
export const TUTORIAL_SEQUENCE = Object.freeze([
  {
    id: 'welcome',
    kind: 'step',
    title: 'Welcome to GameBuilder',
    body: 'You will build a level with forms on the left, then play it in the runner on the right. This tour takes about two minutes.'
  },
  {
    id: 'builder-panel',
    kind: 'step',
    selector: '[data-role="builder-panel"]',
    needsBuilder: true,
    title: 'Level setup',
    body: 'This panel describes your level. Every change here can be turned into game code.'
  },
  {
    id: 'game-name',
    kind: 'step',
    selector: 'input[name="game-name"]',
    highlight: 'label',
    needsBuilder: true,
    title: 'Name your game',
    body: 'The name becomes the class name of your generated level.'
  },
  {
    id: 'environment',
    kind: 'step',
    selector: 'select[name="background"]',
    highlight: 'fieldset',
    needsBuilder: true,
    title: 'Pick a background',
    body: 'Choose the scenery that fills the game canvas.'
  },
  {
    id: 'checkpoint-setting',
    kind: 'checkpoint',
    title: 'World set',
    body: 'You know where your level takes place. Snack break: steer the snake with the arrow keys or W A S D and eat 3 cookies, or skip the game.',
    game: 'snake',
    goal: 3,
    reward: null
  },
  {
    id: 'player',
    kind: 'step',
    selector: 'input[name="player-name"]',
    highlight: 'fieldset',
    needsBuilder: true,
    title: 'Create the player',
    body: 'Pick a sprite and a starting spot. X and Y are fractions of the canvas: 0 is the left/top edge, 1 is the right/bottom.'
  },
  {
    id: 'npcs',
    kind: 'step',
    selector: '[data-role="npcs-fieldset"]',
    needsBuilder: true,
    title: 'Add NPCs',
    body: 'Non-player characters stand in your level and greet the player. Add as many as you like.'
  },
  {
    id: 'barriers',
    kind: 'step',
    illustration: 'barrier-wall',
    selector: '[data-role="barriers-fieldset"]',
    needsBuilder: true,
    title: 'Spline barriers',
    body: 'A spline barrier is a wall the player cannot walk through. You place a few points and the engine draws a smooth curve through them.'
  },
  {
    id: 'barrier-add',
    kind: 'step',
    selector: '[data-action="add-barrier"]',
    needsBuilder: true,
    title: 'Start a barrier',
    body: 'Click Add spline barrier to start one. Its card shows Undo point, Finish barrier and Cancel while you draw.'
  },
  {
    id: 'barrier-points',
    kind: 'step',
    illustration: 'barrier-points',
    selector: '.game-output',
    needsBuilder: true,
    title: 'Place the points',
    body: 'Click the game preview to drop points in order. Undo point removes the last one; Finish needs at least two points.'
  },
  {
    id: 'barrier-curve',
    kind: 'step',
    illustration: 'barrier-curve',
    selector: '[data-role="barriers-fieldset"]',
    needsBuilder: true,
    title: 'How the curve works',
    body: 'Points are saved as 0–1 fractions of the canvas, so the barrier scales with the game. The curve bends smoothly through every point, end to end.'
  },
  {
    id: 'barrier-cards',
    kind: 'step',
    illustration: 'barrier-hidden',
    selector: '[data-role="barriers-fieldset"]',
    needsBuilder: true,
    title: 'Edit, hide or remove',
    body: 'Each card lists its points. Edit reopens a barrier; Hide makes it invisible but it still blocks the player. Finish every barrier before Push.'
  },
  {
    id: 'checkpoint-cast',
    kind: 'checkpoint',
    title: 'Snack break',
    body: 'Your cast is assembled! Steer the snake with the arrow keys or W A S D and eat 3 cookies, or skip the game.',
    game: 'snake',
    goal: 3,
    reward: null
  },
  {
    id: 'push',
    kind: 'step',
    selector: '[data-action="generate"]',
    needsBuilder: true,
    title: 'Push → code',
    body: 'Push turns the panel into JavaScript and sends it to the code editor.'
  },
  {
    id: 'pull',
    kind: 'step',
    selector: '[data-action="pull"]',
    needsBuilder: true,
    title: '← Pull from code',
    body: 'Edited the code by hand? Pull reads supported settings back into the panel without changing the code.'
  },
  {
    id: 'clear-builder',
    kind: 'step',
    selector: '[data-action="clear-builder"]',
    needsBuilder: true,
    title: 'Start over',
    body: 'Clear Builder resets the panel to starter settings. Your code and saved workspace stay.'
  },
  {
    id: 'editor',
    kind: 'step',
    selector: '.editor-container',
    title: 'The code editor',
    body: 'This is real GameEngine code. Read it, change it, and learn how the panel maps to classes and objects.'
  },
  {
    id: 'checkpoint-code',
    kind: 'checkpoint',
    title: 'Coder',
    body: 'You can move a level between the panel and the code. Eat 3 cookies to celebrate, or skip the game.',
    game: 'snake',
    goal: 3,
    reward: null
  },
  {
    id: 'run',
    kind: 'step',
    selector: '[data-hook="run"]',
    title: 'Run your game',
    body: 'Start the game here. Pause and Stop sit right beside it.'
  },
  {
    id: 'preview',
    kind: 'step',
    selector: '.game-output',
    title: 'Play and preview',
    body: 'Your level runs here. Move the player with W, A, S and D.'
  },
  {
    id: 'save',
    kind: 'step',
    selector: '[data-hook="save"]',
    title: 'Save your work',
    body: 'Save stores the panel and code in this browser. Drafts also save automatically as you type.'
  },
  {
    id: 'export',
    kind: 'step',
    selector: '[data-workspace-action="export"]',
    title: 'Back it up',
    body: 'Export a workspace file to keep your game when you switch computers. Import brings it back.'
  },
  {
    id: 'toggle-builder',
    kind: 'step',
    selector: '[data-action="toggle-builder"]',
    title: 'More room',
    body: 'Hide the builder to give the code and game the full width.'
  },
  {
    id: 'checkpoint-finish',
    kind: 'checkpoint',
    title: 'Tour complete',
    body: 'One last snack: eat 3 cookies or skip the game. Replay this tour any time from the Tutorial button.',
    game: 'snake',
    goal: 3,
    reward: null
  }
]);
