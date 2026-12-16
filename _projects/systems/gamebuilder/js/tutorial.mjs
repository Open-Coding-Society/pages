/**
 * @module tutorial
 * @description
 * Optional guided tour of the GameBuilder workbench. On a first visit it asks
 * whether the student wants the tour; a Tutorial button replays it any time.
 * Each step dims the page, outlines one area and explains it in a short card.
 * A step with `illustration` adds a small animated diagram under its text
 * (`tutorial-illustrations.mjs`).
 * Checkpoints between groups of steps are placeholders for gamification; a
 * checkpoint with `game: 'snake'` instead runs the GameEngine snake level
 * (`snake-game.mjs`). Continue unlocks once its goal is met; Skip game moves
 * on without playing, and Skip tour still ends the tour.
 *
 * @data
 * Steps come from `tutorial-steps.mjs`; the remembered answer and placement
 * rules from `tutorial-model.mjs`. Each checkpoint renders an empty
 * `[data-gamification-slot="<id>"]` element and dispatches
 * `ocs:gamebuilder-tutorial-checkpoint` on `window` with `{ id, reward }`, so a
 * future XP/badge system can fill the slot without editing the tour.
 *
 * @usage
 * `createGameBuilderTutorial({ root, sequence, storage, showBuilder })`
 * returns `{ offer, start, stop, currentStep }`. Call `offer()` once after the
 * page is ready; wire a button to `start()`. `currentStep()` is the open step's
 * entry, or null when the tour is closed (the Build Helper reads its title).
 */
import {
  placePopover,
  saveTutorialChoice,
  shouldOfferTutorial,
  tutorialProgress,
  validateTutorialSequence
} from './tutorial-model.mjs';
import { mountSnakeGame } from './snake-game.mjs';
import { renderTutorialIllustration } from './tutorial-illustrations.mjs';

export const CHECKPOINT_EVENT = 'ocs:gamebuilder-tutorial-checkpoint';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(label, className, onClick) {
  const node = element('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

export function createGameBuilderTutorial({ root, sequence, storage, showBuilder }) {
  validateTutorialSequence(sequence);
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  let index = -1;
  let target = null;
  let layer = null;
  let frame = 0;
  let returnFocus = null;
  let declineOffer = null;
  let activeGame = null;

  function endGame() {
    activeGame?.destroy();
    activeGame = null;
  }

  function closeLayer() {
    endGame();
    window.cancelAnimationFrame(frame);
    window.removeEventListener('scroll', schedulePosition, true);
    window.removeEventListener('resize', schedulePosition);
    document.removeEventListener('keydown', handleKeydown);
    layer?.remove();
    layer = null;
    target = null;
    declineOffer = null;
  }

  // ---- First-visit prompt -------------------------------------------------

  function offer() {
    if (!shouldOfferTutorial(storage)) return;
    returnFocus = document.activeElement;
    const titleId = 'gamebuilder-tutorial-offer-title';
    layer = element('div', 'ocs__modal ocs__gamebuilder-tutorial-offer');
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    layer.setAttribute('aria-labelledby', titleId);

    const card = element('div', 'ocs__card ocs__modal-card');
    const title = element('h2', 'ocs__section-title', 'New to GameBuilder?');
    title.id = titleId;
    const text = element('p', '', 'Take a quick guided tour of the workbench. It highlights each area and explains what it does. You can skip it any time and replay it from the Tutorial button.');
    const actions = element('div', 'ocs__gamebuilder-tutorial-actions');
    const accept = button('Start tour', 'ocs__btn accent fill', () => {
      closeLayer();
      start();
    });
    declineOffer = () => {
      saveTutorialChoice(storage, 'declined');
      closeLayer();
      returnFocus?.focus?.();
    };
    const decline = button('No thanks', 'ocs__btn', declineOffer);
    actions.append(decline, accept);
    card.append(title, text, actions);
    layer.append(card);
    document.body.append(layer);
    document.addEventListener('keydown', handleKeydown);
    accept.focus();
  }

  // ---- Tour ---------------------------------------------------------------

  function start() {
    closeLayer();
    returnFocus = returnFocus || document.activeElement;
    index = -1;
    layer = element('div', 'ocs__gamebuilder-tutorial');
    layer.append(element('div', 'ocs__gamebuilder-tutorial-spotlight'));
    const card = element('section', 'ocs__card ocs__gamebuilder-tutorial-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'false');
    card.setAttribute('aria-labelledby', 'gamebuilder-tutorial-title');
    card.setAttribute('aria-describedby', 'gamebuilder-tutorial-body');
    layer.append(card);
    document.body.append(layer);
    window.addEventListener('scroll', schedulePosition, true);
    window.addEventListener('resize', schedulePosition);
    document.addEventListener('keydown', handleKeydown);
    go(1);
  }

  function stop(choice = 'declined') {
    if (index >= 0) saveTutorialChoice(storage, choice);
    index = -1;
    closeLayer();
    returnFocus?.focus?.();
    returnFocus = null;
  }

  /** Moves by `direction`, skipping steps whose target is absent on this page. */
  function go(direction) {
    let next = index + direction;
    while (next >= 0 && next < sequence.length) {
      const entry = sequence[next];
      if (entry.kind !== 'step' || !entry.selector) break;
      if (entry.needsBuilder) showBuilder?.();
      if (root.querySelector(entry.selector)) break;
      console.warn(`GameBuilder tutorial: skipped "${entry.id}" because ${entry.selector} is not on the page`);
      next += direction;
    }
    if (next >= sequence.length) {
      stop('completed');
      return;
    }
    if (next < 0) return;
    index = next;
    render(sequence[index]);
  }

  function resolveTarget(entry) {
    if (entry.kind !== 'step' || !entry.selector) return null;
    const found = root.querySelector(entry.selector);
    return (entry.highlight && found?.closest(entry.highlight)) || found;
  }

  function render(entry) {
    const card = layer.querySelector('.ocs__gamebuilder-tutorial-card');
    const isCheckpoint = entry.kind === 'checkpoint';
    const isLast = index === sequence.length - 1;
    const { current, total } = tutorialProgress(sequence, index);
    const hasGame = isCheckpoint && Boolean(entry.game);
    card.classList.toggle('is-checkpoint', isCheckpoint);
    card.classList.toggle('is-game', hasGame);
    card.classList.toggle('is-illustrated', Boolean(entry.illustration));
    endGame();

    const progress = element('p', 'ocs__gamebuilder-tutorial-progress',
      isCheckpoint ? 'Checkpoint' : `Step ${current} of ${total}`);
    const title = element('h2', 'ocs__gamebuilder-tutorial-title', entry.title);
    title.id = 'gamebuilder-tutorial-title';
    const body = element('p', 'ocs__gamebuilder-tutorial-body', entry.body);
    body.id = 'gamebuilder-tutorial-body';
    const parts = [progress, title, body];
    if (entry.illustration) parts.push(renderTutorialIllustration(entry.illustration, { reduceMotion }));
    const gameArea = hasGame ? element('div', 'ocs__gamebuilder-tutorial-game') : null;
    if (gameArea) parts.push(gameArea);
    else if (isCheckpoint) parts.push(renderRewardSlot(entry));

    const actions = element('div', 'ocs__gamebuilder-tutorial-actions');
    const skip = button(isLast ? 'Close' : 'Skip tour', 'ocs__btn small', () => stop(isLast ? 'completed' : 'declined'));
    const back = button('Back', 'ocs__btn small', () => go(-1));
    back.disabled = index === 0;
    const next = button(isLast ? 'Finish' : isCheckpoint ? 'Continue' : 'Next', 'ocs__btn small accent fill', () => go(1));
    // Every game can be skipped; it then moves on exactly as Continue would.
    const skipGame = gameArea ? button('Skip game', 'ocs__btn small', () => go(1)) : null;
    actions.append(...[skip, back, skipGame, next].filter(Boolean));
    parts.push(actions);
    card.replaceChildren(...parts);
    if (gameArea) {
      next.disabled = true;
      const unlock = () => {
        next.disabled = false;
        next.focus({ preventScroll: true });
        schedulePosition();
      };
      activeGame = mountSnakeGame(gameArea, {
        baseUrl: root.dataset.baseUrl || '',
        goal: entry.goal,
        onWin: unlock,
        onError: unlock
      });
    }

    target = resolveTarget(entry);
    layer.classList.toggle('has-target', Boolean(target));
    target?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    position();
    (next.disabled ? skipGame : next).focus({ preventScroll: true });

    if (isCheckpoint) {
      window.dispatchEvent(new CustomEvent(CHECKPOINT_EVENT, { detail: { id: entry.id, reward: entry.reward } }));
    }
  }

  // Placeholder only: a future gamification system finds this slot by id.
  function renderRewardSlot(entry) {
    const slot = element('div', 'ocs__gamebuilder-tutorial-reward');
    slot.dataset.gamificationSlot = entry.id;
    slot.append(
      element('p', 'ocs__gamebuilder-tutorial-reward-badge', '★'),
      element('p', 'ocs__gamebuilder-tutorial-reward-text', 'Reward slot: XP and badges coming soon')
    );
    return slot;
  }

  function schedulePosition() {
    window.cancelAnimationFrame(frame);
    frame = window.requestAnimationFrame(position);
  }

  function position() {
    if (!layer) return;
    const spotlight = layer.querySelector('.ocs__gamebuilder-tutorial-spotlight');
    const card = layer.querySelector('.ocs__gamebuilder-tutorial-card');
    const pad = 6;
    const rect = target?.getBoundingClientRect() ?? null;
    if (rect) {
      Object.assign(spotlight.style, {
        top: `${rect.top - pad}px`,
        left: `${rect.left - pad}px`,
        width: `${rect.width + pad * 2}px`,
        height: `${rect.height + pad * 2}px`
      });
    }
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const box = card.getBoundingClientRect();
    const padded = rect && {
      top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2
    };
    const place = placePopover(padded, { width: box.width, height: box.height }, viewport);
    card.style.top = `${place.top}px`;
    card.style.left = `${place.left}px`;
    card.dataset.side = place.side;
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (index >= 0) {
        stop('declined');
      } else {
        declineOffer?.();
      }
      return;
    }
    // While a mini-game runs, arrow keys steer the snake instead of paging.
    if (index < 0 || activeGame || event.target.closest?.('input, select, textarea, [contenteditable="true"], .CodeMirror')) return;
    if (event.key === 'ArrowRight') go(1);
    if (event.key === 'ArrowLeft' && index > 0) go(-1);
  }

  function currentStep() {
    return index >= 0 ? sequence[index] : null;
  }

  return { offer, start, stop, currentStep };
}
