import { BaseRunner } from './BaseRunner.js';
import { StorageManager } from './StorageManager.js';

/** One browser editor, with a separate draft and saved source for each request. */
export class ApiRunner extends BaseRunner {
  constructor(container, config) {
    super(container);
    this.config = config;
    this.requests = JSON.parse(container.dataset.requests);
    this.drafts = new Map();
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
    }, 'stop');
  }

  choose() {
    const previous = this.request;
    if (previous) this.drafts.set(previous.id, this.getValue());
    this.request = this.requests[this.select.selectedIndex];
    this.storageKey = `${this.container.dataset.page}:${this.containerId}:${this.request.id}`;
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
  }

  stop() {
    this.worker?.terminate();
    this.worker = null;
    this.runButton.disabled = this.localOnly;
    this.stopButton.disabled = true;
  }

  run() {
    if (this.localOnly || this.worker) return;
    this.clearResponse();
    this.status('Running');
    this.runButton.disabled = true;
    this.stopButton.disabled = false;
    const { id, method, local } = this.request;
    try {
      const worker = new Worker(new URL('../executors/ApiExecutor.js', import.meta.url), {
        name: `${this.containerId}-${id}`,
      });
      this.worker = worker;
      worker.onmessage = ({ data }) => {
        if (this.worker !== worker) return;
        if (data.type === 'request') {
          this.url.textContent = this.url.title = `${method} ${data.url}`;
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

  fail(message) {
    this.stop();
    if (!this.hasResponse) this.status('Error', 'bad');
    this.showMessage(message);
  }
}
