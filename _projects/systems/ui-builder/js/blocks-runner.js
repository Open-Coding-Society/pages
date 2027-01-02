// The code runner block on a published page. blocks-content.js codeRunner draws a card with the
// code as text; CodeRunnerBlock swaps that text for the site's code runner: the same BaseRunner
// and CodeExecutor (assets/js/projects/runners) that projects/runners/code.html wires up in lessons, with the
// same markup, so the runner's existing .code-runner-container styles draw it and the page adds
// no CSS. Nothing runs until a visitor presses Run; then CodeExecutor sends the code to Flask
// (Python) or Spring (Java) and shows what it prints. The language is the block's own, with no
// picker, so a visitor can never send the author's code to another language. The runner module
// is loaded by URL from ctx.modules.codeRunner, like the live blocks' modules (blocks-live.js).
//
// ctx: {registry, doc, config: {pythonURI, javaURI, fetchOptions}, springEnabled, pageKey,
//   modules: {codeRunner}, loadModule?(url)}.
import { findNode } from './page-model.js';
import { defOf, textOf } from './registry.js';
import { ownValue, runnerLanguage, textValue } from './blocks-content.js';
import { element, showStatus } from './blocks-project.js';

// CodeMirror modes for the languages the block offers (the site loads both with codemirror: true).
const MODES = Object.freeze({ python: 'python', java: 'text/x-java' });
const BLOCK_ID = /^b-[a-z0-9]{6,12}$/;

export class CodeRunnerBlock {
  constructor(card, block, ctx, loadRunner) {
    this.card = card;
    this.block = block;
    this.ctx = ctx;
    this.loadRunner = loadRunner;
    this.language = runnerLanguage(block.settings, ctx);
    this.code = textValue(ownValue(block.settings, 'code'));
    this.status = card.querySelector('[data-ui-runner-status]');
    this.mount = card.querySelector('[data-ui-runner-mount]');
    // The code as text, put back if the runner can't load or the page stops it.
    this.text = this.mount ? Array.from(this.mount.childNodes) : [];
    this.runner = null;
    this.stopped = false;
  }

  say(key, vars) {
    return textOf(this.ctx.registry, key, vars);
  }

  // Finds each code runner card under root, matches it to its block in the page by its wrapper's
  // data-ui-node, and starts them all at once. Returns {ready, destroy()} straight away, so a page
  // leaving can stop them even while the runner module is still loading.
  static mountAll(root, page, ctx) {
    const load = typeof ctx.loadModule === 'function' ? ctx.loadModule : (url) => import(url);
    const url = ownValue(ctx.modules, 'codeRunner');
    let loading = null;
    const loadRunner = () => {
      if (typeof url !== 'string' || !url) return Promise.reject(new Error('UI Builder: the page gave no address for the code runner module'));
      if (!loading) loading = Promise.resolve().then(() => load(url));
      return loading;
    };
    const blocks = [];
    const seen = new Set();
    for (const card of root.querySelectorAll('[data-ui-runner]')) {
      const wrapper = card.closest('[data-ui-node]');
      const id = wrapper ? wrapper.getAttribute('data-ui-node') : '';
      const found = id && !seen.has(id) ? findNode(page, id) : null;
      if (!found || found.kind !== 'block' || found.node.type !== 'code_runner') continue;
      seen.add(id);
      blocks.push(new CodeRunnerBlock(card, found.node, ctx, loadRunner));
    }
    return {
      ready: Promise.all(blocks.map((block) => block.start())).then(() => undefined),
      destroy() {
        blocks.forEach((block) => block.destroy());
      },
    };
  }

  // Never throws: a runner that can't load leaves its code as text and says why.
  async start() {
    if (!this.status || !this.mount || !Object.prototype.hasOwnProperty.call(MODES, this.language) || !this.code.trim()) return;
    if (this.language === 'java' && !this.ctx.springEnabled) {
      showStatus(this.status, this.say('blocks.runner_needs_spring'));
      return;
    }
    try {
      const runners = await this.loadRunner();
      if (this.stopped) return;
      this.build(runners);
    } catch (error) {
      console.warn('UI Builder: the code runner could not load', error);
      if (this.stopped) return;
      this.mount.replaceChildren(...this.text);
      this.runner = null;
      showStatus(this.status, this.say('blocks.runner_failed'));
    }
  }

  // projects/runners/code.html's markup, without its language and font pickers.
  build({ BaseRunner, CodeExecutor }) {
    const doc = this.ctx.doc;
    const config = this.ctx.config || {};
    const languageLabel = this.optionLabel();
    const tool = (hook, className, key) => {
      const label = this.say(key);
      return element(doc, 'button', { className: `ocs__btn utility ${className}`, attrs: { type: 'button', 'data-hook': hook, title: label, 'aria-label': label } });
    };

    const top = element(doc, 'div', { className: 'control-panel' });
    top.append(tool('run', 'run', 'blocks.runner_run'), tool('copy', 'copy', 'blocks.runner_copy'),
      tool('save', 'save', 'blocks.runner_save'), tool('clear', 'clear', 'blocks.runner_reset'),
      element(doc, 'span', { text: languageLabel }));
    const textarea = element(doc, 'textarea', { className: 'editor-textarea', attrs: { 'aria-label': this.say('blocks.runner_editor', { language: languageLabel }) } });
    const stats = element(doc, 'div', { className: 'control-panel' });
    stats.append(element(doc, 'span', { className: 'lineCount' }), element(doc, 'span', { className: 'charCount' }));
    const editor = element(doc, 'div', { className: 'editor-container' });
    editor.append(top, textarea, stats);

    const copyOutput = tool('copy-output', 'copyOutput', 'blocks.runner_copy_output');
    const outputTop = element(doc, 'div', { className: 'control-panel' });
    outputTop.append(element(doc, 'span', { text: this.say('blocks.runner_output') }), copyOutput);
    const output = element(doc, 'div', { className: 'output-content', attrs: { role: 'status' }, text: this.say('blocks.runner_hint') });
    const execTime = element(doc, 'span', { className: 'execTime' });
    const outputBottom = element(doc, 'div', { className: 'control-panel' });
    outputBottom.append(execTime);
    const outputBox = element(doc, 'div', { className: 'output-container' });
    outputBox.append(outputTop, output, outputBottom);

    const container = element(doc, 'div', { className: 'code-runner-container', attrs: { id: `ui-runner-${this.block.id}` } });
    container.append(editor, outputBox);
    this.mount.replaceChildren(container);
    showStatus(this.status, '');

    const runner = new BaseRunner(container, { storageKey: this.storageKey() });
    this.runner = runner;
    runner.initializeEditor({
      defaultCode: this.code,
      codeMirrorOptions: { lineNumbers: true, mode: MODES[this.language], theme: 'darcula', indentUnit: 4, tabSize: 4 },
    });
    // The runner reads CodeMirror when the site loaded it and the plain textarea when it didn't.
    const executor = new CodeExecutor({
      editor: { getValue: () => runner.getValue() },
      outputElement: output,
      execTimeElement: execTime,
      languageSelect: { value: this.language },
      pythonURI: config.pythonURI,
      javaURI: config.javaURI,
      fetchOptions: config.fetchOptions,
    });
    runner.bindEditorButtons({
      resetValue: this.code,
      onClear: () => {
        output.textContent = this.say('blocks.runner_reset_done');
        execTime.textContent = '';
      },
    });
    executor.bindCopyOutput(copyOutput);
    const run = () => executor.run();
    runner.bindButton('', run, 'run');
    runner.bindShortcut(run);
  }

  optionLabel() {
    const def = defOf(this.ctx.registry, 'block', 'code_runner');
    const field = def && Array.isArray(def.fields) ? def.fields.find((f) => f && f.id === 'language') : null;
    const option = field && Array.isArray(field.options) ? field.options.find((o) => o && o.value === this.language) : null;
    return option && typeof option.label === 'string' ? option.label : this.language;
  }

  // A visitor's saved code is kept per page and per block, in this browser only.
  storageKey() {
    const page = typeof this.ctx.pageKey === 'string' ? this.ctx.pageKey : '';
    const id = BLOCK_ID.test(this.block.id) ? this.block.id : '';
    return `ui-builder-runner:${page}:${id}`;
  }

  destroy() {
    this.stopped = true;
    if (!this.runner) return;
    if (this.runner.dependencies && typeof this.runner.dependencies.destroy === 'function') this.runner.dependencies.destroy();
    this.runner = null;
    this.mount.replaceChildren(...this.text);
  }
}
