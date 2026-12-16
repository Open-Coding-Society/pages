/**
 * @module build-helper
 * @description
 * The Build Helper: a chat button fixed to the bottom-right of the GameBuilder
 * workbench that opens a panel where a student asks about the game they are
 * building. Answers come from Gemini through Spring (`chat-api.mjs`), which is
 * told what the student is building through `getWorkbench()` (see
 * `chat-context.mjs`). Modeled on CS Pathway's Station Helper (`ChatHelper.js`).
 *
 * @usage
 * `new BuildHelper({ mountTo, ask, getWorkbench, splitAnswer })` adds the
 * button and panel; `destroy()` removes them. `splitAnswer` turns an answer
 * into text and code parts (CS Pathway's `splitAnswerIntoParts`), so code gets
 * a Copy button. Answers are built from text nodes and never parsed as HTML.
 * An answer may end with `[[visual:<name>]]`; the tag is removed and the named
 * animated diagram (`helper-visuals.mjs`) is drawn under the text.
 * `createRunErrorLog(window)` remembers the last uncaught error, which is how
 * errors thrown while a game is running reach the helper.
 */
import { chatGreeting, recentHistory, MAX_CHAT_QUESTION_LENGTH } from './chat-context.mjs';
import { describeFailure } from './chat-api.mjs';
import { extractVisual } from './helper-visuals-model.mjs';
import { renderHelperVisual } from './helper-visuals.mjs';

const COPIED_LABEL_MS = 1500;

export class BuildHelper {
  #turns = []; // { role: 'student'|'helper', text, visual?, local?, element? }
  #sending = false;
  #greeted = false;

  /**
   * @param {{mountTo: HTMLElement, ask: Function, getWorkbench: () => object,
   *   splitAnswer: (answer: string) => Array<{type: string, text: string}>}} options
   */
  constructor({ mountTo, ask, getWorkbench, splitAnswer }) {
    if (!mountTo || typeof ask !== 'function' || typeof getWorkbench !== 'function' || typeof splitAnswer !== 'function') {
      throw new Error('BuildHelper needs an element to mount in, ask, getWorkbench and splitAnswer functions');
    }
    this.ask = ask;
    this.getWorkbench = getWorkbench;
    this.splitAnswer = splitAnswer;
    this.reduceMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    this.root = document.createElement('div');
    this.root.className = 'ocs__gamebuilder-helper';
    this.root.innerHTML = `
      <section class="ocs__gamebuilder-helper-panel" id="gamebuilder-helper-panel" aria-labelledby="gamebuilder-helper-title" hidden>
        <header class="ocs__gamebuilder-helper-header">
          <h2 class="ocs__gamebuilder-helper-title" id="gamebuilder-helper-title">Build Helper</h2>
          <button type="button" class="ocs__btn small" data-helper-action="close" aria-label="Close the build helper">×</button>
        </header>
        <div class="ocs__gamebuilder-helper-log" role="log" aria-live="polite"></div>
        <form class="ocs__gamebuilder-helper-form">
          <input class="ocs__input" type="text" maxlength="${MAX_CHAT_QUESTION_LENGTH}"
            placeholder="Ask about your game..." aria-label="Your question" autocomplete="off">
          <button type="submit" class="ocs__btn primary">Send</button>
        </form>
        <p class="ocs__gamebuilder-helper-note">AI answers can be wrong. Never paste passwords or keys.</p>
      </section>
      <button type="button" class="ocs__btn primary ocs__gamebuilder-helper-toggle" data-helper-action="toggle"
        aria-expanded="false" aria-controls="gamebuilder-helper-panel">💬 Build Helper</button>`;
    mountTo.appendChild(this.root);

    this.panel = this.root.querySelector('.ocs__gamebuilder-helper-panel');
    this.log = this.root.querySelector('.ocs__gamebuilder-helper-log');
    this.input = this.root.querySelector('input');
    this.sendButton = this.root.querySelector('button[type="submit"]');
    this.toggleButton = this.root.querySelector('[data-helper-action="toggle"]');

    this.toggleButton.addEventListener('click', () => this.setOpen(this.panel.hidden));
    this.root.querySelector('[data-helper-action="close"]').addEventListener('click', () => this.setOpen(false));
    this.root.querySelector('form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.send();
    });
    // A running game listens for keys on document/window (WASD, arrows); keep keys typed here out of it.
    this.root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.setOpen(false);
      event.stopPropagation();
    });
    this.root.addEventListener('keyup', (event) => event.stopPropagation());
  }

  setOpen(open) {
    this.panel.hidden = !open;
    this.toggleButton.setAttribute('aria-expanded', String(open));
    if (!open) {
      this.toggleButton.focus();
      return;
    }
    if (!this.#greeted) {
      this.#greeted = true;
      this.#addTurn({ role: 'helper', text: chatGreeting(this.getWorkbench()), local: true });
    }
    this.input.focus();
  }

  async send() {
    const question = this.input.value.trim();
    if (!question || this.#sending) return;
    const history = recentHistory(this.#turns);
    this.#addTurn({ role: 'student', text: question });
    this.input.value = '';
    this.#setSending(true);
    const thinking = this.#addTurn({ role: 'helper', text: 'Thinking...', local: true });
    try {
      const answer = await this.ask({ question, workbench: this.getWorkbench(), history });
      this.#removeTurn(thinking);
      const { text, visual } = extractVisual(answer);
      this.#addTurn({ role: 'helper', text, visual });
    } catch (error) {
      console.warn('[BuildHelper] question failed:', error);
      this.#removeTurn(thinking);
      this.#addTurn({ role: 'helper', text: describeFailure(error), local: true, tone: 'error' });
    } finally {
      this.#setSending(false);
      this.input.focus();
    }
  }

  destroy() {
    this.root.remove();
  }

  #setSending(sending) {
    this.#sending = sending;
    this.sendButton.disabled = sending;
  }

  #addTurn(turn) {
    this.#turns.push(turn);
    const bubble = document.createElement('div');
    bubble.className = `ocs__gamebuilder-helper-message is-${turn.role}`;
    if (turn.tone) bubble.dataset.tone = turn.tone;
    if (turn.role === 'helper' && !turn.local) {
      this.#renderAnswer(bubble, turn.text);
      if (turn.visual) this.#appendVisual(bubble, turn.visual);
    } else {
      bubble.textContent = turn.text;
    }
    turn.element = bubble;
    this.log.appendChild(bubble);
    this.log.scrollTop = this.log.scrollHeight;
    return turn;
  }

  #removeTurn(turn) {
    this.#turns = this.#turns.filter((other) => other !== turn);
    turn.element?.remove();
  }

  #renderAnswer(bubble, answer) {
    for (const part of this.splitAnswer(answer)) {
      if (part.type === 'text') {
        bubble.append(part.text);
        continue;
      }
      if (part.type === 'inline') {
        const code = document.createElement('code');
        code.textContent = part.text;
        bubble.append(code);
        continue;
      }
      const block = document.createElement('div');
      block.className = 'ocs__gamebuilder-helper-code';
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = part.text;
      pre.append(code);
      block.append(pre, this.#createCopyButton(part.text));
      bubble.append(block);
    }
  }

  /** A diagram that fails to draw only costs the picture, never the answer. */
  #appendVisual(bubble, name) {
    try {
      const figure = renderHelperVisual(name, { reduceMotion: this.reduceMotion });
      figure.classList.add('ocs__gamebuilder-helper-visual');
      bubble.append(figure);
    } catch (error) {
      console.warn(`[BuildHelper] could not draw the "${name}" visual:`, error);
    }
  }

  #createCopyButton(text) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ocs__btn small';
    button.textContent = 'Copy';
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied!';
      } catch (error) {
        // Clipboard access needs https (or localhost) and permission; the code can still be selected.
        console.warn('[BuildHelper] copy failed:', error);
        button.textContent = 'Select it';
      }
      setTimeout(() => { button.textContent = 'Copy'; }, COPIED_LABEL_MS);
    });
    return button;
  }
}

/**
 * Remembers the last uncaught error or rejected promise on the page. Games run in
 * the page itself, so an error thrown inside a level's update loop ends up here.
 */
export function createRunErrorLog(target) {
  let latest = null;
  const onError = (event) => { latest = event.message || event.error?.message || null; };
  const onRejection = (event) => {
    const reason = event.reason;
    latest = reason?.message || (typeof reason === 'string' ? reason : null);
  };
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return {
    latest: () => latest,
    clear: () => { latest = null; },
    destroy: () => {
      target.removeEventListener('error', onError);
      target.removeEventListener('unhandledrejection', onRejection);
    }
  };
}
