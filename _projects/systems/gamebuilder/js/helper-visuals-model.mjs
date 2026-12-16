/**
 * @module helper-visuals-model
 * @description
 * The animated diagrams the Build Helper can show under an answer, and the
 * tag Gemini uses to pick one. Spring's prompt (`GameBuilderChatService.VISUALS`)
 * lists the same names: the AI ends an answer with `[[visual:<name>]]` when a
 * picture helps, and the page draws only names in this list, so an invented
 * name shows nothing. No DOM access, so it is unit-testable in Node.
 *
 * @data
 * New diagrams use the tour's 200 × 120 `VIEW` and normalized 0–1 points.
 * Each entry has `label` (the SVG's accessible description) and `caption`.
 * The barrier names reuse the tour's diagrams (`tutorial-illustration-model.mjs`).
 *
 * @usage
 * `extractVisual(answer)` returns `{ text, visual }`; `build-helper.mjs` shows
 * `text` and draws `visual` with `renderHelperVisual` from `helper-visuals.mjs`.
 */
import { TUTORIAL_ILLUSTRATION_NAMES } from './tutorial-illustration-model.mjs';

export const HELPER_DIAGRAMS = Object.freeze({
  'player-speed': Object.freeze({
    label: 'Two players start together. The one with speed 6 moves three times as far as the one with speed 2 in the same time.',
    caption: 'A bigger speed moves the player farther each frame.',
    lanes: Object.freeze([
      Object.freeze({ speed: 2, y: 0.32 }),
      Object.freeze({ speed: 6, y: 0.72 })
    ]),
    startX: 0.12,
    // How far speed 6 travels in one loop; speed 2 goes a third of that.
    fastDistanceX: 0.66
  }),
  'canvas-position': Object.freeze({
    label: 'The canvas from (0, 0) at the top left to (1, 1) at the bottom right. A player moves between three positions, with guide lines to its x and y.',
    caption: 'x goes 0 → 1 left to right. y goes 0 → 1 top to bottom.',
    stops: Object.freeze([{ x: 0.5, y: 0.8 }, { x: 0.2, y: 0.3 }, { x: 0.8, y: 0.45 }])
  }),
  'push-run': Object.freeze({
    label: 'Three boxes: Panel, Code and Game. A dot travels from Panel to Code labelled Push, then from Code to Game labelled Run.',
    caption: 'Push copies the panel into the code. Run plays the code.',
    boxes: Object.freeze(['Panel', 'Code', 'Game']),
    arrows: Object.freeze(['Push', 'Run'])
  }),
  'npc-dialogue': Object.freeze({
    label: 'A player walks up to an NPC. When they are close, a speech bubble with the greeting appears above the NPC.',
    caption: 'Walk up to an NPC and its greeting pops up.',
    player: Object.freeze({ x: 0.15, y: 0.62 }),
    npc: Object.freeze({ x: 0.72, y: 0.62 }),
    greeting: 'Hi there!'
  })
});

/** Every name the helper can draw: the new diagrams plus the tour's barrier diagrams. */
export const HELPER_VISUAL_NAMES = Object.freeze(new Set([
  ...Object.keys(HELPER_DIAGRAMS),
  ...TUTORIAL_ILLUSTRATION_NAMES
]));

const VISUAL_TAG = /\[\[\s*visual\s*:\s*([a-z0-9-]*)\s*\]\]/gi;

/**
 * Takes the visual tags out of an answer.
 * @param {string} answer the helper's answer as Spring returned it
 * @returns {{text: string, visual: string|null}} the answer without tags, and the
 *   first tagged name the page can draw (unknown names are dropped)
 */
export function extractVisual(answer) {
  const source = typeof answer === 'string' ? answer : '';
  let visual = null;
  const text = source.replace(VISUAL_TAG, (_tag, name) => {
    const normalized = name.toLowerCase();
    if (!visual && HELPER_VISUAL_NAMES.has(normalized)) visual = normalized;
    return '';
  });
  return { text: text.replace(/[ \t]+\n/g, '\n').trim(), visual };
}
