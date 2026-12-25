/**
 * @module chat-context
 * @description
 * Describes the student's workbench for the Build Helper chat
 * (`build-helper.mjs`). Spring's `GameBuilderChatService` puts this summary in
 * Gemini's instructions with every question, so answers can name the
 * student's own player, NPCs, barriers, errors and code. Pure functions: no
 * DOM, no network.
 *
 * @data
 * `buildWorkbenchSummary` returns the `workbench` object of
 * `POST /api/gamebuilder/chat`: `gameType`, `gameName`, `setup` (one line per
 * configured piece), `problems`, `lastMessage`, `lastMessageIsError`,
 * `tutorialStep`, `codeState` ("empty" | "generated" | "edited"), `code`
 * (cut to `MAX_CHAT_CODE_LENGTH`) and `runError`.
 *
 * @usage
 * The page calls `buildWorkbenchSummary` each time the student asks, so the
 * helper always sees the current workbench. `chatGreeting` is the helper's
 * first, local-only message; `recentHistory` picks the turns sent to Spring.
 */

export const MAX_CHAT_QUESTION_LENGTH = 500; // same cap as Spring's GameBuilderChatService
export const MAX_CHAT_HISTORY_TURNS = 8; // Spring keeps only the last 8 turns too
export const MAX_CHAT_CODE_LENGTH = 6000; // Spring cuts the code at the same length

const position = ({ x, y } = {}) => `at x ${x}, y ${y}`;

/** One line per piece of an RPG builder document. */
export function summarizeRpgSetup(state) {
  if (!state) return [];
  const lines = [`Background ${state.backgroundKey}`];
  if (state.player) {
    lines.push(`Player ${state.player.name} (${state.player.spriteKey}) ${position(state.player.position)}`);
  }
  for (const npc of state.npcs ?? []) {
    lines.push(`NPC ${npc.name} (${npc.spriteKey}) ${position(npc.position)}, says "${npc.greeting}"`);
  }
  lines.push(...summarizeBarriers(state.barriers));
  return lines;
}

/** One line per section of a data-defined game type (Racing, Platform, Clicker). */
export function summarizeTemplateSetup(template, options = {}) {
  if (!template?.sections) return [];
  const lines = [];
  for (const section of template.sections) {
    if (section.fields) {
      const values = section.fields.map((field) => `${field.label} ${formatValue(options[field.id])}`);
      lines.push(`${section.legend}: ${values.join(', ')}`);
    }
    if (section.list) {
      const items = options[section.list.id] ?? [];
      if (items.length === 0) lines.push(`${section.legend}: none`);
      items.forEach((item, index) => {
        const values = section.list.fields.map((field) => `${field.id} ${formatValue(item[field.id])}`);
        lines.push(`${section.list.itemName} ${index + 1}: ${values.join(', ')}`);
      });
    }
  }
  lines.push(...summarizeBarriers(options.barriers));
  return lines;
}

function summarizeBarriers(barriers = []) {
  return barriers.map((barrier) => {
    const count = barrier.points?.length ?? 0;
    const hidden = barrier.visible === false ? ', hidden' : '';
    return `Spline barrier ${barrier.name}: ${count} ${count === 1 ? 'point' : 'points'}${hidden}`;
  });
}

function formatValue(value) {
  if (value === undefined || value === null || value === '') return '(not set)';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Whether the runner holds nothing, the last Push, or code the student changed. */
export function describeCodeState(code, lastGeneratedCode) {
  if (!code?.trim()) return 'empty';
  return code === lastGeneratedCode ? 'generated' : 'edited';
}

/** Long code keeps its start, where the imports and level class are. */
export function clipCode(code) {
  const text = String(code ?? '');
  return text.length <= MAX_CHAT_CODE_LENGTH ? text : text.slice(0, MAX_CHAT_CODE_LENGTH);
}

/**
 * @param {Object} opts
 * @param {{name: string}} opts.template - the selected game type
 * @param {Object|null} opts.rpgState - the RPG builder document, when RPG is selected
 * @param {Object} [opts.templateOptions] - the selected type's options otherwise
 * @param {Array<{message: string}>} [opts.problems] - validation errors for the settings
 * @param {{text: string, isError: boolean}|null} [opts.status] - the latest status message
 * @param {string|null} [opts.tutorialStep] - the open tour step's title
 * @param {string} opts.code - the GAME_RUNNER source
 * @param {string} [opts.lastGeneratedCode] - the source of the last Push
 * @param {string|null} [opts.runError] - the last error from running the game
 */
export function buildWorkbenchSummary({
  template, rpgState = null, templateOptions = {}, problems = [], status = null,
  tutorialStep = null, code = '', lastGeneratedCode = '', runError = null
}) {
  if (!template) {
    throw new Error('buildWorkbenchSummary needs the selected game type');
  }
  const setup = rpgState ? summarizeRpgSetup(rpgState) : summarizeTemplateSetup(template, templateOptions);
  return {
    gameType: template.name,
    gameName: rpgState ? rpgState.name : (templateOptions.name ?? null),
    setup,
    problems: problems.map((problem) => problem.message).filter(Boolean),
    lastMessage: status?.text || null,
    lastMessageIsError: Boolean(status?.isError),
    tutorialStep: tutorialStep || null,
    codeState: describeCodeState(code, lastGeneratedCode),
    code: clipCode(code),
    runError: runError || null
  };
}

/** The runner shows "Error: ..." in its status when a run fails to start. */
export function runErrorFromStatus(statusText) {
  const text = String(statusText ?? '').trim();
  return text.startsWith('Error:') ? text.slice('Error:'.length).trim() : null;
}

/** The helper's first message, so the student knows it can see their game. */
export function chatGreeting(workbench) {
  const name = workbench.gameName ? `"${workbench.gameName}"` : 'your game';
  if (workbench.runError) {
    return `I can see ${name} (${workbench.gameType}) and its last run error. Ask me what it means.`;
  }
  if (workbench.problems.length > 0) {
    return `I can see ${name} (${workbench.gameType}). The builder found a problem, so ask me about it.`;
  }
  return `I can see ${name} (${workbench.gameType}) and its code. Ask me anything about building it.`;
}

/** The last turns sent with a question; local-only turns (greetings, error notices) are left out. */
export function recentHistory(turns) {
  return turns.filter((turn) => !turn.local).slice(-MAX_CHAT_HISTORY_TURNS)
    .map(({ role, text }) => ({ role, text }));
}
