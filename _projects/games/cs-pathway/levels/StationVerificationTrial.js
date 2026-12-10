/**
 * Station verification for Toolchain Trail.
 *
 * Main path (one-time device pairing, once per trail): at the first station the
 * page gets a single-use pairing code and the student starts the local agent
 * (scripts/toolchain_agent.py) with it. The agent stays open; at every later
 * station the page just asks the backend to check that station, and the agent
 * runs the real commands and reports them. The backend decides pass/fail; the
 * page polls for the verdict.
 *
 * Fallback: when the backend cannot start a session (signed out, offline), the
 * student can paste output for practice feedback checked in the browser.
 */

import { verifyStationOutput, PASTE_PROMPTS } from '@assets/js/projects/cs-pathway/model/stationVerifiers.js';
import {
  startToolchainSession,
  getToolchainSession,
  requestStationCheck,
  agentCommands,
  usesLocalBackend,
  loadPairedSessionId,
  savePairedSessionId,
  forgetPairedSessionId,
} from '../services/ToolchainApi.js';
import { TOOLCHAIN_TRAIL_SETTINGS } from '../data/toolchainTrailSettings.js';
import { copyToClipboard } from '../services/clipboard.js';
import { fixStepsFor, stuckHelpFor } from '../data/toolchainTrailFixes.js';

const { pollIntervalMs: POLL_INTERVAL_MS, silentAgentHintMs: SILENT_AGENT_HINT_MS } = TOOLCHAIN_TRAIL_SETTINGS;
export default class StationVerificationTrial {
  /**
   * @param {Object} opts
   * @param {Object} opts.station - station descriptor, see GameLevelCsPath2Toolchain.js STATIONS
   * @param {string} opts.station.id
   * @param {string} opts.station.name - in-world display name (e.g. "Terminal Town Gate")
   * @param {string} opts.station.skill - real-world skill label (e.g. "Shell fundamentals and package management")
   * @param {string} opts.station.narrativeHook - 1-2 sentence flavor text shown before the terminal
   * @param {Array<string|{text: string, commands: string[]}|{bold: string, text: string}>} opts.station.instructions - ordered real-world
   *   steps; the briefing presents one step at a time, keeping that step's commands together
   *   with individual Copy buttons. A step with bold shows that text in extra-bold white.
   * @param {RegExp} opts.station.expectedCommandPattern - pattern the mock terminal checks input against
   * @param {string} opts.station.exampleCommand - a valid example command (shown as a hint)
   * @param {string} opts.station.funFact - fun fact shown by the NPC popup on success (level owns the popup, not this trial)
   * @param {Function} [opts.onComplete] - called with { stationId } when verified
   * @param {Function} [opts.onClose] - called when the student closes without completing
   */
   constructor({ station, os, onComplete, onClose } = {}) {
    this.station = station || {};
    this.os = os || 'linux';
    this.onComplete = onComplete || (() => {});
    this.onClose = onClose || (() => {});
    this.overlay = null;
    this.briefingSteps = [];
    this.briefingStepIndex = 0;
    this.verified = false;
    this.session = null;
    this.pollTimer = null;
    this.countdownTimer = null;
    this.checkingSince = null;
  }

  start() {
    this._render();
  }

  _render() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'ocs__modal svt-overlay';

    this.briefingSteps = Array.isArray(this.station.instructions) ? this.station.instructions : [];

    this.overlay.innerHTML = `
      <div class="ocs__modal-card ocs__modal-card--wide svt-modal">
        <div class="ocs__modal-header svt-header">
          <div>
            <div class="svt-title">⚙ ${this._escape(this.station.name || 'Station')}</div>
            <div class="svt-skill">${this._escape(this.station.skill || '')}</div>
            <div class="svt-hook">${this._escape(this.station.narrativeHook || '')}</div>
          </div>
          <button class="ocs__btn small alert-red svt-close" id="svt-close">✕ Close</button>
        </div>

        <div class="ocs__grid ocs__grid--col2 svt-body">
          <div class="ocs__card svt-panel">
            <h4 class="ocs__section-title">MISSION BRIEFING</h4>
            <div class="cs-pathway-mac-check__progress">
              <span id="svt-briefing-count" aria-live="polite"></span>
              <progress id="svt-briefing-progress" class="ocs__progress cs-pathway-mac-check__progress-track" aria-label="Mission briefing progress" max="${Math.max(this.briefingSteps.length, 1)}" value="0"></progress>
            </div>
            <div id="svt-briefing-content" aria-live="polite"></div>
            <div class="cs-pathway-mac-check__navigation">
              <button class="ocs__btn small cs-pathway-mac-check__previous" id="svt-briefing-previous">← Previous</button>
              <button class="ocs__btn small cs-pathway-mac-check__next" id="svt-briefing-next">Next step →</button>
            </div>
            <div class="ocs__callout svt-verify"><strong>FINAL STEP, VERIFY:</strong> the Toolchain agent on your computer runs the real commands and reports them to the server. Start it once; it keeps running in the background for the whole trail.</div>
          </div>

          <div class="ocs__card svt-panel" id="svt-agent-panel">
            <h4 class="ocs__section-title">VERIFY WITH THE TOOLCHAIN AGENT</h4>
            <div id="svt-agent-start" class="hidden">
              <div id="svt-briefing-gate">
                <div class="ocs__callout svt-prompt">Work through the Mission Briefing one step at a time. When you finish, the pairing-code option will appear here.</div>
              </div>
              <div id="svt-get-code-step" class="hidden">
                <div class="ocs__callout svt-prompt">Get a one-time pairing code and paste it into the agent. You only do this once for the whole trail.</div>
                <button class="ocs__btn small accent fill" id="svt-get-code">Get pairing code</button>
              </div>
            </div>
            <div id="svt-agent-pairing" class="hidden">
              <ol class="svt-agent-steps">
                <li>Open a terminal and <code>cd</code> into your pages repository.</li>
                <li>Run the agent:
                  ${agentCommands(this.os).map((item) => `<div class="svt-cmd">${this._escape(item.label)}${this._commandRow(item.command)}</div>`).join('')}
                </li>
                <li>Paste the code below when it asks (it stays hidden while you type).</li>
                <li>The agent then runs in the background until you finish the trail, so keep using the same terminal for your setup commands.</li>
              </ol>
              <div class="svt-code">
                <input class="ocs__input" id="svt-code" type="text" readonly spellcheck="false" aria-label="Pairing code">
                <button class="ocs__btn small" id="svt-copy-code">Copy</button>
              </div>
              <div class="svt-hint" id="svt-code-expiry"></div>
            </div>
            <div class="svt-status" id="svt-agent-status"></div>
            <div class="svt-checks" id="svt-agent-checks"></div>
            <div class="svt-agent-actions">
              <button class="ocs__btn small accent fill hidden" id="svt-check-again">Check again</button>
              <button class="ocs__btn small hidden" id="svt-new-agent">Pair a new agent</button>
            </div>
          </div>

          <div class="ocs__card svt-panel hidden" id="svt-paste-panel">
            <h4 class="ocs__section-title">PRACTICE CHECK (OFFLINE)</h4>
            <div class="ocs__callout svt-prompt">${this._escape(PASTE_PROMPTS[this.station.id] || 'Run the command and paste its output.')}</div>
            <div class="ocs__frame svt-terminal">
              <textarea class="ocs__input svt-paste" id="svt-input" spellcheck="false" placeholder="Paste your terminal output here..."></textarea>
            </div>
            <div class="ocs__callout svt-hint">
              Paste terminal output for practice feedback. This page cannot confirm that a command ran on your computer. Never paste passwords, tokens, or private keys.
            </div>
            <div class="svt-status" id="svt-status"></div>
            <div class="svt-checks" id="svt-checks"></div>
          </div>
        </div>

        <div class="ocs__modal-actions svt-actions">
          <button class="ocs__btn small" id="svt-cancel">Not Now</button>
          <button class="ocs__btn small accent fill hidden" id="svt-run" disabled>Verify Output</button>
        </div>
      </div>
    `;

    document.body.appendChild(this.overlay);

    this.logEl = this.overlay.querySelector('#svt-log');
    this.statusEl = this.overlay.querySelector('#svt-status');
    this.checksEl = this.overlay.querySelector('#svt-checks');
    this.inputEl = this.overlay.querySelector('#svt-input');
    this.runBtn = this.overlay.querySelector('#svt-run');
    this.briefingContentEl = this.overlay.querySelector('#svt-briefing-content');
    this.briefingCountEl = this.overlay.querySelector('#svt-briefing-count');
    this.briefingProgressEl = this.overlay.querySelector('#svt-briefing-progress');
    this.briefingPreviousBtn = this.overlay.querySelector('#svt-briefing-previous');
    this.briefingNextBtn = this.overlay.querySelector('#svt-briefing-next');

    this.overlay.querySelector('#svt-close').onclick = () => this._close();
    this.overlay.querySelector('#svt-cancel').onclick = () => this._close();
    this.runBtn.onclick = () => this._attemptVerify();
    this.briefingPreviousBtn.onclick = () => this._moveBriefingStep(-1);
    this.briefingNextBtn.onclick = () => this._moveBriefingStep(1);
    this._renderBriefingStep();

    this.inputEl.addEventListener('input', () => {
      this.runBtn.disabled = this.inputEl.value.trim().length === 0;
    });

    this.agentStatusEl = this.overlay.querySelector('#svt-agent-status');
    this.agentChecksEl = this.overlay.querySelector('#svt-agent-checks');
    this.getCodeBtn = this.overlay.querySelector('#svt-get-code');
    this.getCodeBtn.onclick = () => this._startAgentSession();
    this.overlay.querySelector('#svt-copy-code').onclick = () => this._copyCode();
    // Every command's Copy button copies the command shown right next to it.
    this.overlay.addEventListener('click', (event) => {
      const copyButton = event.target.closest('.svt-copy');
      if (copyButton) copyToClipboard(copyButton.previousElementSibling.textContent, copyButton);
    });
    this.checkAgainBtn = this.overlay.querySelector('#svt-check-again');
    this.checkAgainBtn.onclick = () => this._askAgentToCheck(this.session.sessionId);
    this.overlay.querySelector('#svt-new-agent').onclick = () => {
      forgetPairedSessionId();
      this._startAgentSession();
    };

    // An agent paired at an earlier station keeps working here: no new code needed.
    const pairedSessionId = loadPairedSessionId();
    if (pairedSessionId) {
      this._askAgentToCheck(pairedSessionId);
    } else {
      this._showPairingStart();
    }
  }

  _renderBriefingStep() {
    const total = this.briefingSteps.length;
    const step = this.briefingSteps[this.briefingStepIndex];
    if (!step) {
      this.briefingCountEl.textContent = total ? '' : 'No steps available';
      this.briefingContentEl.innerHTML = '<div class="svt-prompt">No setup steps are available for this station.</div>';
      this.briefingProgressEl.max = 1;
      this.briefingProgressEl.value = 0;
      this.briefingProgressEl.setAttribute('aria-valuenow', '0');
      this.briefingPreviousBtn.disabled = true;
      this.briefingNextBtn.disabled = true;
      return;
    }

    const { icon, label } = this._briefingVisual(step);
    const current = this.briefingStepIndex + 1;
    const isLastStep = current === total;
    this.briefingCountEl.textContent = `STEP ${current} OF ${total}`;
    this.briefingProgressEl.max = total;
    this.briefingProgressEl.value = current;
    this.briefingProgressEl.setAttribute('aria-valuenow', String(current));
    this.briefingProgressEl.setAttribute('aria-valuetext', `Step ${current} of ${total}`);
    this.briefingContentEl.innerHTML = `
      <div class="ocs__card cs-pathway-mac-check__step">
        <div class="cs-pathway-mac-check__visual" aria-hidden="true">
          <span class="cs-pathway-mac-check__visual-icon">${icon}</span>
          <span class="cs-pathway-mac-check__visual-label">${this._escape(label)}</span>
        </div>
        <div class="cs-pathway-mac-check__step-content">${this._renderStep(step)}</div>
      </div>
    `;
    this.briefingPreviousBtn.disabled = this.briefingStepIndex === 0;
    this.briefingNextBtn.disabled = false;
    this.briefingNextBtn.textContent = isLastStep ? 'Finish briefing ✓' : 'Next step →';
  }

  _briefingVisual(step) {
    const description = typeof step === 'string' ? step : step?.text || '';
    const commands = Array.isArray(step?.commands) ? step.commands.join(' ') : '';
    const content = `${description} ${commands}`.toLowerCase();
    const visuals = [
      { match: /terminal|shell|command prompt|wsl/, icon: '🖥️', label: 'Terminal' },
      { match: /python|pip/, icon: '🐍', label: 'Python tools' },
      { match: /ruby|bundler|bundle|gem/, icon: '💎', label: 'Ruby tools' },
      { match: /java|javac|jdk/, icon: '☕', label: 'Java tools' },
      { match: /git|github|clone|repository|repo/, icon: '📦', label: 'Project tools' },
      { match: /folder|directory|\bcd\b|\bmkdir\b|\bpages\b/, icon: '📁', label: 'Project folder' },
      { match: /install|setup|missing|activate|brew|apt/, icon: '🛠️', label: 'Install tools' },
      { match: /editor|visual studio code|\bcode\b/, icon: '💻', label: 'Code editor' },
      { match: /run|check|confirm|version|verify/, icon: '✅', label: 'Check your setup' },
    ];
    return visuals.find(({ match }) => match.test(content)) || { icon: '🧭', label: 'Setup step' };
  }

  _moveBriefingStep(direction) {
    const nextIndex = this.briefingStepIndex + direction;
    if (nextIndex < 0 || nextIndex >= this.briefingSteps.length) {
      if (direction > 0 && this.briefingStepIndex === this.briefingSteps.length - 1) {
        this._showGetCodeStep(true);
      }
      return;
    }
    this.briefingStepIndex = nextIndex;
    this._renderBriefingStep();
  }

  _show(selector, visible) {
    this.overlay?.querySelector(selector)?.classList.toggle('hidden', !visible);
  }

  /** A first pairing waits until the student says the briefing is done; a re-pair (message) skips that. */
  _showPairingStart(message) {
    this._stopPolling();
    this.session = null;
    this._show('#svt-agent-start', true);
    this._showGetCodeStep(Boolean(message));
    this._show('#svt-agent-pairing', false);
    this._show('#svt-check-again', false);
    this._show('#svt-new-agent', false);
    this.getCodeBtn.disabled = false;
    this._renderChecks([], this.agentChecksEl);
    this._setAgentStatus(message ? 'err' : '', message || '');
  }

  _showGetCodeStep(visible) {
    this._show('#svt-briefing-gate', !visible);
    this._show('#svt-get-code-step', visible);
  }

  /** Points the already-paired agent at this station, then waits for its results. */
  async _askAgentToCheck(sessionId) {
    this._stopPolling();
    this._show('#svt-agent-start', false);
    this._show('#svt-agent-pairing', false);
    this._show('#svt-check-again', false);
    this._renderChecks([], this.agentChecksEl);
    this._setAgentStatus('pending', 'Asking your agent to check this station...');
    try {
      this.session = await requestStationCheck(sessionId, this.station.id);
    } catch (error) {
      if (!this.overlay) return;
      console.warn('[StationVerificationTrial] paired agent unavailable:', error);
      forgetPairedSessionId();
      this._showPairingStart("Your agent isn't connected anymore. Get a new pairing code and run the agent again.");
      return;
    }
    if (!this.overlay) return;
    this._show('#svt-new-agent', true);
    this.checkingSince = Date.now();
    this._setAgentStatus('pending', 'Your agent is running the checks...');
    this.pollTimer = setInterval(() => this._pollSession(), POLL_INTERVAL_MS);
  }

  /** Asks the backend for a single-use pairing code bound to this student; it covers the whole trail. */
  async _startAgentSession() {
    this._stopPolling();
    this._show('#svt-agent-start', true);
    this._showGetCodeStep(true);
    this._show('#svt-check-again', false);
    this._show('#svt-new-agent', false);
    this.getCodeBtn.disabled = true;
    this._setAgentStatus('pending', 'Getting a pairing code...');
    this._renderChecks([], this.agentChecksEl);
    let session;
    try {
      session = await startToolchainSession(this.station.id);
    } catch (error) {
      if (!this.overlay) return;
      console.warn('[StationVerificationTrial] could not start an agent session:', error);
      this.getCodeBtn.disabled = false;
      this._showStuckHelp(stuckHelpFor(error, { localBackend: usesLocalBackend() }));
      this._showPasteFallback();
      return;
    }
    if (!this.overlay) return; // closed while waiting

    this.session = session;
    savePairedSessionId(session.sessionId);
    this.checkingSince = null;
    this._show('#svt-agent-start', false);
    this._show('#svt-agent-pairing', true);
    const codeEl = this.overlay.querySelector('#svt-code');
    codeEl.value = session.pairingCode;
    codeEl.select();
    this._startCountdown(new Date(session.expiresAt).getTime());
    this._setAgentStatus('pending', 'Waiting for the agent to pair...');
    this.pollTimer = setInterval(() => this._pollSession(), POLL_INTERVAL_MS);
  }

  async _pollSession() {
    const session = this.session;
    if (!session || !this.overlay) return;
    let view;
    try {
      view = await getToolchainSession(session.sessionId);
    } catch (error) {
      // Keep polling: one failed check (Wi-Fi blip, server restart) should not end the wait.
      console.warn('[StationVerificationTrial] could not check the station:', error);
      return;
    }
    if (this.session !== session || !this.overlay) return;

    if (view.stationId !== this.station.id) return; // another tab moved the agent elsewhere

    switch (view.status) {
      case 'WAITING_FOR_AGENT':
        break;
      case 'CHECKING':
        if (this.checkingSince === null) {
          // Just paired: the agent is already running this station's checks.
          this.checkingSince = Date.now();
          this._stopCountdown('Code used. The agent is paired and running in the background.');
          this._show('#svt-new-agent', true);
        }
        this._setAgentStatus('pending', Date.now() - this.checkingSince > SILENT_AGENT_HINT_MS
          ? 'No answer from your agent yet. If you stopped it or restarted your computer, use Pair a new agent.'
          : 'Your agent is running the checks...');
        break;
      case 'FAILED': {
        this._stopCountdown('Code used. The agent is paired and running in the background.');
        const checks = view.checks || [];
        const passed = checks.filter((c) => c.passed).length;
        this._renderChecks(checks, this.agentChecksEl);
        this._setAgentStatus('err', `${passed}/${checks.length} checks passed. Fix the ✗ items, then click Check again.`);
        this._show('#svt-check-again', true);
        this._show('#svt-new-agent', true);
        break;
      }
      case 'VERIFIED':
        this._stopPolling();
        this._renderChecks(view.checks || [], this.agentChecksEl);
        this._succeed(this.agentStatusEl);
        break;
      case 'EXPIRED':
        forgetPairedSessionId();
        this.getCodeBtn.textContent = 'Get a new code';
        this._showPairingStart('The pairing code expired before the agent used it. Get a new code.');
        break;
      case 'AGENT_EXPIRED':
        forgetPairedSessionId();
        this._showPairingStart('Your agent pairing has ended. Get a new pairing code and run the agent again.');
        break;
      default:
        break;
    }
  }

  _startCountdown(expiresAtMs) {
    const expiryEl = this.overlay.querySelector('#svt-code-expiry');
    const tick = () => {
      const seconds = Math.max(0, Math.round((expiresAtMs - Date.now()) / 1000));
      expiryEl.textContent = seconds > 0
        ? `Works once. Expires in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.`
        : 'Expired.';
    };
    tick();
    this.countdownTimer = setInterval(tick, 1000);
  }

  _stopCountdown(message) {
    clearInterval(this.countdownTimer);
    this.countdownTimer = null;
    const expiryEl = this.overlay?.querySelector('#svt-code-expiry');
    if (expiryEl && message) expiryEl.textContent = message;
  }

  _stopPolling() {
    clearInterval(this.pollTimer);
    this.pollTimer = null;
    this._stopCountdown();
  }

  async _copyCode() {
    const codeEl = this.overlay?.querySelector('#svt-code');
    if (!codeEl?.value) return;
    const copied = await copyToClipboard(codeEl.value, this.overlay.querySelector('#svt-copy-code'));
    if (!copied) codeEl.select(); // clipboard blocked; leave it selected for Ctrl/Cmd+C
  }

  _showPasteFallback() {
    const pastePanel = this.overlay?.querySelector('#svt-paste-panel');
    if (!pastePanel) return;
    pastePanel.classList.remove('hidden');
    this.runBtn?.classList.remove('hidden');
    // The panel opens below the fold on small windows; bring it into view so the next step is visible.
    pastePanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  _setAgentStatus(kind, text) {
    this._setStatus(kind, text, this.agentStatusEl);
  }

  /** Shared success path for the agent and the practice check. */
  _succeed(statusEl) {
    if (this.verified) return;
    this._setStatus('ok', '✓ Verified! Unlocking next station...', statusEl);
    this.verified = true;
    setTimeout(() => {
      this.onComplete({ stationId: this.station.id });
      this._close(false);
    }, 1200);
  }

  async _attemptVerify() {
    const pasted = this.inputEl.value;
    if (!pasted.trim()) return;

    this._setStatus('pending', 'Checking your output...');
    this._renderChecks([]);
    this.runBtn.disabled = true;
    await new Promise((r) => setTimeout(r, 300));

    const result = verifyStationOutput(this.station.id, pasted, { os: this.os });
    this._renderChecks(result.checks);

    if (result.ok) {
      this._succeed(this.statusEl);
    } else {
      const passed = result.checks.filter((c) => c.passed).length;
      const total = result.checks.length;
      this._setStatus(
        'err',
        total > 0
          ? `${passed}/${total} checks passed. Fix the ✗ items and paste again.`
          : result.summary,
      );
      this.runBtn.disabled = false;
      this.inputEl.focus();
    }
  }
  _renderChecks(checks = [], target = this.checksEl) {
    if (!target) return;
    target.innerHTML = checks.map((c) => {
      // A failed check shows its exact fix commands; the server's one-line hint is the fallback.
      const fixSteps = c.passed ? '' : this._renderFixSteps(c.id);
      const hint = !c.passed && !fixSteps && c.detail ? `<span class="svt-check-detail">${this._escape(c.detail)}</span>` : '';
      return `
      <div class="ocs__callout svt-check ${c.passed ? 'pass' : 'fail'}">
        ${c.passed ? '✓' : '✗'} ${this._escape(c.label)}
        ${hint}${fixSteps}
      </div>`;
    }).join('');
  }

  /** The exact commands that fix a failed check on this student's OS (see data/toolchainTrailFixes.js). */
  _renderFixSteps(checkId) {
    const steps = fixStepsFor(checkId, this.os, agentCommands(this.os)[0].command);
    if (steps.length === 0) return '';
    return `<ol class="svt-fix">${steps.map((step) => `<li>${this._renderStep(step)}</li>`).join('')}</ol>`;
  }

  /** Shows what to do next when no pairing code could be made (see STUCK_HELP). */
  _showStuckHelp(help) {
    const [summary, ...steps] = help;
    this._setAgentStatus('err', summary);
    this.agentChecksEl.innerHTML = `<ol class="svt-fix">${steps.map((step) => `<li>${this._renderStep(step)}</li>`).join('')}</ol>`;
  }

  _appendLog(line) {
    if (!this.logEl) return;
    this.logEl.textContent += `\n${line}`;
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  _setStatus(kind, text, target = this.statusEl) {
    if (!target) return;
    const tone = kind === 'ok' ? 'good' : kind === 'pending' ? 'warn' : 'bad';
    target.className = 'ocs__callout svt-status';
    target.dataset.state = tone;
    target.textContent = text;
  }

  _close(callCallback = true) {
    this._stopPolling();
    this.session = null;
    this.overlay?.remove();
    this.overlay = null;
    if (callCallback && !this.verified) {
      this.onClose?.();
    }
  }

  destroy() {
    this._close(false);
  }

  /**
   * A step is plain text, { text, commands } with a Copy button per command, or
   * { bold } shown extra-bold in bright white (e.g. how to open the terminal).
   */
  _renderStep(step) {
    if (step?.bold) return `<strong class="svt-bold-step">${this._escape(step.bold)}</strong>`;
    if (typeof step === 'string') return this._escape(step);
    return this._escape(step.text) + (step.commands || []).map((command) => this._commandRow(command)).join('');
  }

  _commandRow(command) {
    return `<div class="svt-cmdrow"><code class="ocs__frame">${this._escape(command)}</code>`
      + `<button type="button" class="ocs__btn small svt-copy" aria-label="Copy command">Copy</button></div>`;
  }

  _escape(value = '') {
    return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }
}
