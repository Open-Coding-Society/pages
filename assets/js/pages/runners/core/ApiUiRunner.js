import { ApiRunner } from './ApiRunner.js';
import { BaseRunner } from './BaseRunner.js';
import { SavedSections } from './SavedSections.js';
import { StorageManager } from './StorageManager.js';

/**
 * The page side of an ApiRunner: one section of JavaScript for each of its requests. The editor
 * follows the request picked in the API Runner, and each response the API Runner shows raw is
 * handed to that request's section to draw as page elements, so a Run lights up both runners.
 *
 * Section code runs on the page like a UI runner, as the body of
 * `function (outputElement, response)`; `response` is
 * `{ method, url, status, statusText, ok, data }`.
 */
export class ApiUiRunner extends BaseRunner {
  /** How long a fresh drawing keeps its accent tint before settling. */
  static FRESH_MS = 1600;

  /** Characters of a drawing's HTML recorded for the submission. */
  static HTML_CHARS = 1000;

  constructor(container) {
    super(container);
    this.sections = JSON.parse(container.dataset.sections);
    this.saved = new SavedSections(container.dataset.storageKey, this.sections.map(({ id }) => ({
      id,
      header: `// @request ${id}`,
    })));
    this.saved.writeBundle();
    this.api = document.getElementById(container.dataset.api);
    this.output = container.querySelector('.api-ui-output');
    this.label = this.getHookElement('section');
    this.source = this.getHookElement('source');
    this.message = this.getHookElement('message');
    this.drafts = new Map();
    this.responses = new Map();
    this.following = true;
    this.drawing = null;
    this.drawCount = 0;

    // The API Runner announced its first selection before this runner existed.
    this.choose(this.api?.querySelector('[data-hook="request"]')?.value);
    this.initializeEditor({
      defaultCode: this.section.code,
      codeMirrorOptions: { mode: 'javascript', theme: 'darcula', lineNumbers: true, indentUnit: 2 },
    });
    this.bindEditorButtons({ saveFeedback: '✔' });
    this.bindButton('', () => this.play(), 'run');
    this.bindShortcut(() => this.play());
    this.bindButton('', () => this.stop(), 'stop');

    if (!this.api) {
      this.status('No API Runner', 'bad');
      this.showMessage('This UI formats an API Runner that is not on this page.');
      return;
    }
    this.listen();
  }

  listen() {
    const on = (name, handler) => this.api.addEventListener(ApiRunner.EVENTS[name], ({ detail }) => handler(detail));
    on('select', ({ id }) => this.choose(id));
    on('run', ({ id }) => {
      this.responses.delete(id);
      if (!this.follows(id)) return;
      this.clearOutput();
      this.status('Waiting', 'warn', 'waiting');
      this.source.textContent = 'Waiting for the API Runner…';
    });
    on('request', ({ id, method, url }) => {
      if (this.follows(id)) this.source.textContent = `${method} ${ApiRunner.pathOf(url)}`;
    });
    on('response', ({ id, method, url, status, statusText, ok, data }) => {
      this.responses.set(id, { method, url, status, statusText, ok, data });
      if (this.follows(id)) this.draw();
    });
    on('error', ({ id, message }) => {
      if (!this.follows(id)) return;
      this.status('Error', 'bad');
      this.showMessage(`API Runner: ${message}`);
    });
  }

  /** True when an event about request `id` should change what this runner shows. */
  follows(id) {
    return this.following && id === this.section.id;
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

  choose(id) {
    const section = this.sections.find((item) => item.id === id) ?? this.sections[0];
    const previous = this.section;
    if (section === previous) return;
    if (previous) this.drafts.set(previous.id, this.getValue());
    this.section = section;
    this.storageKey = this.saved.keyFor(section.id);
    this.storage = new StorageManager(this.storageKey);
    this.defaultCode = section.code;
    this.label.textContent = `Formats ${section.method}: ${section.label}`;
    if (previous) {
      this.dependencies?.cleared();
      try {
        this.setValue(this.drafts.get(section.id) ?? this.getStoredValue(this.defaultCode));
      } catch (error) {
        this.setValue(this.defaultCode);
        this.showMessage(`Could not load saved code: ${error.message}`);
      }
      this.editor?.clearHistory();
    }
    this.idle();
  }

  /** Nothing drawn: say which run fills this space, or that the runner stopped following. */
  idle() {
    this.clearOutput();
    if (this.following) {
      this.status('Ready');
      this.source.textContent = `Run ${this.section.method}: ${this.section.label} in the API Runner to draw its response here.`;
    } else {
      this.status('Stopped');
      this.source.textContent = 'Press Play to draw the last response and follow the API Runner again.';
    }
  }

  /** Follow the API Runner again and redraw its last response with the code in the editor. */
  play() {
    this.following = true;
    if (this.responses.has(this.section.id)) {
      this.draw();
    } else {
      this.idle();
      this.showMessage(`No response yet. Run ${this.section.method}: ${this.section.label} in the API Runner first.`);
    }
  }

  stop() {
    this.following = false;
    this.idle();
  }

  draw() {
    const response = this.responses.get(this.section.id);
    this.clearOutput();
    // clearOutput counts each drawing, so a late result from an older one is ignored.
    const count = this.drawCount;
    const { id } = this.section;
    const code = this.getValue();
    this.source.textContent = `From ${response.method} ${ApiRunner.pathOf(response.url)} · ${response.status} ${response.statusText}`.trim();
    this.status('Drawn', 'good');
    try {
      const drawing = new Function('outputElement', 'response', `'use strict';\n${code}`);
      this.drawing = drawing(this.output, structuredClone(response));
      if (typeof this.drawing?.then === 'function') {
        this.drawing.then(() => {
          if (count === this.drawCount) this.recordDrawing(id, code, response);
        }, (error) => {
          if (count !== this.drawCount) return;
          this.fail(error);
          this.recordDrawing(id, code, response, error);
        });
      }
    } catch (error) {
      this.fail(error);
      this.recordDrawing(id, code, response, error);
      return;
    }
    this.recordDrawing(id, code, response);
    this.land();
  }

  /** Keep what `code` drew for the submission; SavedSections shows it only while that code is saved. */
  recordDrawing(id, code, response, error = null) {
    const html = ApiRunner.clip(this.output.innerHTML ?? '', ApiUiRunner.HTML_CHARS);
    const lines = [
      'Last drawing by this saved code:',
      `Response: ${response.method} ${ApiRunner.pathOf(response.url)} · ${response.status} ${response.statusText}`.trim(),
      `HTML: ${html || '(nothing drawn)'}`,
    ];
    if (error) lines.push(`Error: ${ApiRunner.clip(`${error?.name || 'Error'}: ${error?.message ?? error}`, 200)}`);
    this.saved.recordRun(id, code, lines);
  }

  fail(error) {
    this.status('Error', 'bad');
    this.showMessage(`${error?.name || 'Error'}: ${error?.message ?? error}`);
  }

  /** Light up the drawing with the motion grammar's landing wipe and accent tint. */
  land() {
    clearTimeout(this.freshTimer);
    delete this.output.dataset.fresh;
    // Reading layout ends the previous wipe, so two runs in a row each wipe in.
    void this.output.offsetWidth;
    this.output.dataset.fresh = 'landing';
    this.freshTimer = setTimeout(() => delete this.output.dataset.fresh, ApiUiRunner.FRESH_MS);
  }

  clearOutput() {
    if (typeof this.drawing?.stop === 'function') this.drawing.stop();
    this.drawing = null;
    this.drawCount += 1;
    clearTimeout(this.freshTimer);
    delete this.output.dataset.fresh;
    this.output.replaceChildren();
    this.showMessage('');
  }

  /** Show the status in a pill; `modifiers` are status-pill tones such as 'good' or 'warn', 'waiting'. */
  status(text, ...modifiers) {
    const tones = (modifiers.length ? modifiers : ['neutral']).map((tone) => `ocs__status-pill--${tone}`);
    this.stats.statusElement.className = ['ocs__status-pill', ...tones, 'status-text'].join(' ');
    this.updateStatus(text);
  }

  showMessage(text) {
    this.message.textContent = text;
    this.message.hidden = !text;
  }

}

export default ApiUiRunner;
