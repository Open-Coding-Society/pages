import { BaseRunner } from './BaseRunner.js';
import { SavedSections } from './SavedSections.js';
import { StorageManager } from './StorageManager.js';

/**
 * One browser editor, with a separate draft and saved source for each request.
 * The container announces what happens (ApiRunner.EVENTS) so a paired ApiUiRunner can follow.
 */
export class ApiRunner extends BaseRunner {
  static EVENTS = Object.freeze({
    select: 'api-runner:select',
    run: 'api-runner:run',
    request: 'api-runner:request',
    response: 'api-runner:response',
    error: 'api-runner:error',
  });

  /** A worker normally sends ready within milliseconds; after this, say why nothing is happening. */
  static START_WAIT_MS = 4000;

  constructor(container, config) {
    super(container);
    this.config = config;
    this.requests = JSON.parse(container.dataset.requests);
    this.drafts = new Map();
    this.saved = new SavedSections(container.dataset.storageKey, this.requests.map((request) => ({
      id: request.id,
      header: `// @request ${request.method} ${request.id}${request.local ? ' [local]' : ''}: ${request.label}`,
    })));
    // Saves from before the bundle existed reach the submission without another Save.
    this.saved.writeBundle();
    this.select = this.getHookElement('request');
    this.runButton = this.getHookElement('run');
    this.stopButton = this.getHookElement('stop');
    this.url = this.getHookElement('url');
    this.message = this.getHookElement('message');
    this.data = container.querySelector('.api-data');

    this.choose();
    this.initializeEditor({
      defaultCode: this.request.code,
      codeMirrorOptions: { mode: 'javascript', theme: 'darcula', lineNumbers: true, indentUnit: 2 },
    });
    this.select.addEventListener('change', () => this.choose());
    this.bindEditorButtons({ onClear: () => this.resetOutput(), saveFeedback: '✔' });
    this.bindButton('', () => this.run(), 'run');
    this.bindShortcut(() => this.run());
    this.bindButton('', () => {
      this.stop();
      this.status('Stopped');
      this.showMessage('Stopped waiting. A request already sent cannot be undone.');
      this.announce('error', { message: 'The API Runner stopped waiting for a response.' });
    }, 'stop');
  }

  saveToStorage(value) {
    const saved = super.saveToStorage(value);
    this.saved.writeBundle();
    return saved;
  }

  clearStorage() {
    super.clearStorage();
    this.saved.writeBundle();
  }

  /** Tell listeners about the selected request; the detail always names it by id and method. */
  announce(name, detail = {}) {
    const { id, method, label } = this.request;
    this.container.dispatchEvent(new CustomEvent(ApiRunner.EVENTS[name], {
      bubbles: true,
      detail: { id, method, label, ...detail },
    }));
  }

  choose() {
    const previous = this.request;
    if (previous) this.drafts.set(previous.id, this.getValue());
    this.request = this.requests[this.select.selectedIndex];
    this.storageKey = this.saved.keyFor(this.request.id);
    this.storage = new StorageManager(this.storageKey);
    this.defaultCode = this.request.code;
    this.localOnly = this.request.local && !['localhost', '127.0.0.1'].includes(location.hostname);
    this.resetOutput();
    if (previous) {
      this.dependencies?.cleared();
      try {
        this.setValue(this.drafts.get(this.request.id) ?? this.getStoredValue(this.defaultCode));
      } catch (error) {
        this.setValue(this.defaultCode);
        this.showMessage(`Could not load saved code: ${error.message}`);
      }
      this.editor?.clearHistory();
    }
    this.announce('select');
  }

  status(text, tone = 'neutral') {
    this.stats.statusElement.className = `ocs__status-pill ocs__status-pill--${tone} status-text`;
    this.updateStatus(text);
  }

  showMessage(text) {
    this.message.textContent = text;
    this.message.hidden = !text;
  }

  clearResponse() {
    this.hasResponse = false;
    this.url.textContent = this.url.title = '';
    this.data.textContent = '';
    this.showMessage('');
  }

  resetOutput() {
    this.stop();
    this.clearResponse();
    this.status(this.localOnly ? 'Local only' : 'Ready');
    this.data.textContent = 'Run a request to see the response body.';
    if (this.localOnly) this.showMessage('View the code here. Run this example on localhost with your own backend.');
  }

  showResponse({ status, statusText, ok, data, json }) {
    this.hasResponse = true;
    this.status(`${status} ${statusText}`.trim(), ok ? 'good' : 'bad');
    const text = json ? JSON.stringify(data, null, 2) : data;
    this.data.textContent = text ?? '(No response body)';
    this.announce('response', { url: this.lastUrl, status, statusText, ok, data, json: Boolean(json) });
  }

  stop() {
    clearTimeout(this.startTimer);
    this.startTimer = null;
    this.startDelayed = false;
    this.worker?.terminate();
    this.worker = null;
    this.runButton.disabled = this.localOnly;
    this.stopButton.disabled = true;
  }

  run() {
    if (this.localOnly || this.worker) return;
    this.clearResponse();
    this.lastUrl = '';
    this.announce('run');
    this.status('Running');
    this.runButton.disabled = true;
    this.stopButton.disabled = false;
    const { id, method, local } = this.request;
    try {
      const worker = new Worker(new URL('../executors/ApiExecutor.js', import.meta.url), {
        name: `${this.containerId}-${id}`,
      });
      this.worker = worker;
      // A debugger or automation tool attached to the browser can hold a new worker before its
      // script runs, which would otherwise leave Running on screen with nothing happening.
      this.startTimer = setTimeout(() => this.showStartDelay(), ApiRunner.START_WAIT_MS);
      worker.onmessage = ({ data }) => {
        if (this.worker !== worker) return;
        this.workerStarted();
        if (data.type === 'ready') return;
        if (data.type === 'request') {
          this.lastUrl = data.url;
          this.url.textContent = this.url.title = `${method} ${data.url}`;
          this.announce('request', { url: data.url });
        } else if (data.type === 'response') {
          this.showResponse(data);
        } else if (data.type === 'error') {
          this.fail(data.message);
        } else if (data.type === 'done') {
          if (!this.hasResponse) this.fail('No response. Return your fetch(...) chain or use await.');
          else this.stop();
        }
      };
      worker.onerror = (event) => {
        if (this.worker === worker) this.fail(event.message || 'The API worker could not start.');
      };
      worker.postMessage({ ...this.config, method, local, code: this.getValue() });
    } catch (error) {
      this.fail(error.message);
    }
  }

  /** Any message from the worker means its script runs; a delay notice, if showing, no longer applies. */
  workerStarted() {
    clearTimeout(this.startTimer);
    this.startTimer = null;
    if (!this.startDelayed) return;
    this.startDelayed = false;
    this.status('Running');
    this.showMessage('');
  }

  showStartDelay() {
    this.startTimer = null;
    this.startDelayed = true;
    this.status('Waiting', 'warn');
    this.showMessage('The API worker has not started. A debugger or automation tool controlling this browser '
      + 'can hold it paused: open the page in a regular browser window, or press Stop.');
  }

  fail(message) {
    this.stop();
    if (!this.hasResponse) this.status('Error', 'bad');
    this.showMessage(message);
    this.announce('error', { message });
  }
}
