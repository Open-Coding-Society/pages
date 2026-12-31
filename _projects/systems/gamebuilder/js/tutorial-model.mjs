/**
 * @module tutorial-model
 * @description
 * Pure helpers for the GameBuilder tutorial: sequence validation, progress
 * counting, the remembered "do you want the tour?" answer, and popover
 * placement. No DOM access, so every rule is unit-testable in Node.
 *
 * @data
 * The remembered answer is one of `TUTORIAL_CHOICES` stored under
 * `TUTORIAL_STORAGE_KEY` in a Storage-like object (`getItem`/`setItem`).
 *
 * @usage
 * Used by `tutorial.mjs`; tested by `tests/tutorial-model.test.mjs`.
 */
import { TUTORIAL_ILLUSTRATION_NAMES } from './tutorial-illustration-model.mjs';

export const TUTORIAL_STORAGE_KEY = 'ocs-gamebuilder-tutorial';
export const TUTORIAL_CHOICES = Object.freeze(['declined', 'completed']);

const KINDS = new Set(['step', 'checkpoint']);
const TUTORIAL_GAMES = new Set(['snake']);

/** Throws on malformed sequences so a broken tour fails at load, not mid-tour. */
export function validateTutorialSequence(sequence) {
  if (!Array.isArray(sequence) || sequence.length === 0) {
    throw new TypeError('Tutorial sequence must be a non-empty array');
  }
  const ids = new Set();
  sequence.forEach((entry, index) => {
    if (!entry || typeof entry.id !== 'string' || !entry.id) {
      throw new TypeError(`Tutorial entry ${index} needs an id`);
    }
    if (ids.has(entry.id)) throw new Error(`Duplicate tutorial id "${entry.id}"`);
    ids.add(entry.id);
    if (!KINDS.has(entry.kind)) throw new Error(`Tutorial entry "${entry.id}" has unknown kind "${entry.kind}"`);
    if (!entry.title || !entry.body) throw new Error(`Tutorial entry "${entry.id}" needs a title and body`);
    if (entry.illustration !== undefined
      && (entry.kind !== 'step' || !TUTORIAL_ILLUSTRATION_NAMES.has(entry.illustration))) {
      throw new Error(`Tutorial entry "${entry.id}" has unknown illustration "${entry.illustration}"`);
    }
    if (entry.game !== undefined) {
      if (entry.kind !== 'checkpoint' || !TUTORIAL_GAMES.has(entry.game)) {
        throw new Error(`Tutorial entry "${entry.id}" has unsupported game "${entry.game}"`);
      }
      if (!Number.isInteger(entry.goal) || entry.goal < 1) {
        throw new Error(`Tutorial game "${entry.id}" needs a positive whole-number goal`);
      }
    }
  });
  return sequence;
}

/** "Step 3 of 15" counts guided steps only; checkpoints are rests between them. */
export function tutorialProgress(sequence, index) {
  const steps = sequence.filter((entry) => entry.kind === 'step');
  const current = sequence.slice(0, index + 1).filter((entry) => entry.kind === 'step').length;
  return { current, total: steps.length };
}

/** Missing storage (private mode, blocked site data) behaves like "never asked". */
export function readTutorialChoice(storage) {
  try {
    const value = storage?.getItem(TUTORIAL_STORAGE_KEY);
    return TUTORIAL_CHOICES.includes(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveTutorialChoice(storage, choice) {
  if (!TUTORIAL_CHOICES.includes(choice)) {
    throw new Error(`Unknown tutorial choice "${choice}"`);
  }
  try {
    storage?.setItem(TUTORIAL_STORAGE_KEY, choice);
    return true;
  } catch {
    return false;
  }
}

export function shouldOfferTutorial(storage) {
  return readTutorialChoice(storage) === null;
}

/**
 * Whether this tab is on the site tour (`_projects/systems/tour`), which shows
 * GameBuilder too: the first-visit prompt waits for the next visit then.
 */
export function isOnSiteTour(page) {
  try {
    return page.sessionStorage.getItem('ocs-tour-stop') !== null;
  } catch {
    return false;
  }
}

/**
 * Places a popover beside a target rect, trying below, above, right, then
 * left; if none fits (a phone, or a very tall target) it pins to the viewport
 * bottom. Positions are clamped to the gutter. Rects use viewport coordinates
 * (`getBoundingClientRect`).
 */
export function placePopover(target, popover, viewport, gap = 12, gutter = 16) {
  const clampLeft = (left) => Math.min(
    Math.max(left, gutter),
    Math.max(gutter, viewport.width - popover.width - gutter)
  );
  if (!target) {
    return {
      top: Math.max(gutter, (viewport.height - popover.height) / 2),
      left: clampLeft((viewport.width - popover.width) / 2),
      side: 'center'
    };
  }
  const left = clampLeft(target.left + target.width / 2 - popover.width / 2);
  const below = target.top + target.height + gap;
  if (below + popover.height <= viewport.height - gutter) {
    return { top: below, left, side: 'below' };
  }
  const above = target.top - gap - popover.height;
  if (above >= gutter) {
    return { top: above, left, side: 'above' };
  }
  const sideTop = Math.min(
    Math.max(target.top + target.height / 2 - popover.height / 2, gutter),
    Math.max(gutter, viewport.height - popover.height - gutter)
  );
  const right = target.left + target.width + gap;
  if (right + popover.width <= viewport.width - gutter) {
    return { top: sideTop, left: right, side: 'right' };
  }
  const leftSide = target.left - gap - popover.width;
  if (leftSide >= gutter) {
    return { top: sideTop, left: leftSide, side: 'left' };
  }
  return { top: Math.max(gutter, viewport.height - popover.height - gutter), left, side: 'overlay' };
}
