import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textOf } from '../js/registry.js';
import { CodeRunnerBlock } from '../js/blocks-runner.js';
import { createDocument, settle, text } from './fixtures/live/dom.mjs';
import { MODULE_URLS, blocksOf, drawPage, fakeCodeRunner, moduleLoader, pageOf } from './fixtures/live/pages.mjs';
import { loadRegistry, needsRuby } from './helpers.mjs';

const CONFIG = Object.freeze({
  springEnabled: true, javaURI: 'https://spring.opencodingsociety.com', pythonURI: 'https://flask.opencodingsociety.com',
  fetchOptions: { credentials: 'include', headers: { 'X-Origin': 'client' } },
});
const PYTHON_CODE = 'levels = [1.2, 3.4]\nprint(max(levels))';
const JAVA_CODE = 'public class Main {\n  public static void main(String[] args) {\n    System.out.println(7);\n  }\n}';

function setUp(blocks, { springEnabled = true, loadModule } = {}) {
  const registry = loadRegistry();
  const doc = createDocument();
  const page = pageOf([blocks]);
  const root = drawPage(doc, page, registry);
  const fake = fakeCodeRunner();
  const loader = moduleLoader({ codeRunner: fake });
  const mounts = CodeRunnerBlock.mountAll(root, page, {
    registry, doc, config: CONFIG, springEnabled, pageKey: 'page-flood-watch', modules: MODULE_URLS,
    loadModule: loadModule || loader.loadModule,
  });
  const ids = blocksOf(page).map((block) => block.id);
  const part = (id, name) => root.querySelector(`[data-ui-node="${id}"] [data-ui-runner-${name}]`);
  return { registry, root, fake, loader, mounts, ids, part, say: (key, vars) => textOf(registry, key, vars) };
}

test('a published code runner becomes the site runner with the block language, code and its own storage', needsRuby, async () => {
  const { fake, loader, mounts, ids, part, say } = setUp([['code_runner', { title: 'Try it', language: 'python', code: PYTHON_CODE }]]);
  await mounts.ready;
  assert.deepEqual(loader.loaded, ['codeRunner']);
  const mount = part(ids[0], 'mount');
  const container = mount.querySelector('.code-runner-container');
  assert.equal(container.id, `ui-runner-${ids[0]}`);
  // projects/runners/code.html's tools and output, labeled from the registry, with no language picker.
  for (const [hook, key] of [['run', 'runner_run'], ['copy', 'runner_copy'], ['save', 'runner_save'], ['clear', 'runner_reset'], ['copy-output', 'runner_copy_output']]) {
    const button = container.querySelector(`[data-hook="${hook}"]`);
    assert.equal(button.getAttribute('aria-label'), say(`blocks.${key}`), hook);
    assert.match(button.className, /^ocs__btn utility /, hook);
  }
  assert.equal(container.querySelector('.languageSelect'), null);
  assert.equal(container.querySelector('select'), null);
  assert.equal(container.querySelector('textarea.editor-textarea').getAttribute('aria-label'), say('blocks.runner_editor', { language: 'Python' }));
  assert.equal(text(container.querySelector('.output-content')), say('blocks.runner_hint'));
  assert.equal(mount.querySelector('pre'), null, 'the runner replaces the code text');

  const [runner] = fake.runners;
  assert.equal(runner.container, container);
  assert.equal(runner.options.storageKey, `ui-builder-runner:page-flood-watch:${ids[0]}`);
  assert.equal(runner.editorOptions.defaultCode, PYTHON_CODE);
  assert.equal(runner.editorOptions.codeMirrorOptions.mode, 'python');
  assert.equal(runner.editorButtons.resetValue, PYTHON_CODE);

  const [executor] = fake.executors;
  assert.equal(executor.options.languageSelect.value, 'python');
  assert.equal(executor.options.pythonURI, CONFIG.pythonURI);
  assert.equal(executor.options.javaURI, CONFIG.javaURI);
  assert.equal(executor.options.fetchOptions, CONFIG.fetchOptions);
  assert.equal(executor.options.outputElement, container.querySelector('.output-content'));
  assert.equal(executor.copyOutput, container.querySelector('[data-hook="copy-output"]'));
  // The executor reads the runner, so a visitor's edits are what Run sends.
  runner.value = 'print(1)';
  assert.equal(executor.options.editor.getValue(), 'print(1)');

  assert.equal(fake.runs, 0, 'nothing runs until Run is pressed');
  runner.buttons.run.handler();
  runner.shortcut();
  assert.equal(fake.runs, 2);
  assert.equal(part(ids[0], 'status').hidden, true);
});

test('Java needs Spring: without it the code stays text, the card says why and nothing loads', needsRuby, async () => {
  const { loader, mounts, ids, part, say } = setUp([['code_runner', { language: 'java', code: JAVA_CODE }]], { springEnabled: false });
  await mounts.ready;
  assert.deepEqual(loader.loaded, []);
  assert.equal(part(ids[0], 'mount').querySelector('pre code').textContent, JAVA_CODE);
  assert.equal(text(part(ids[0], 'status')), say('blocks.runner_needs_spring'));
});

test('with Spring, Java uses the Java editor mode; one module load serves every runner on the page', needsRuby, async () => {
  const { fake, loader, mounts } = setUp([
    ['code_runner', { language: 'java', code: JAVA_CODE }],
    ['code_runner', { language: 'python', code: PYTHON_CODE }],
  ]);
  await mounts.ready;
  assert.deepEqual(loader.loaded, ['codeRunner']);
  assert.deepEqual(fake.runners.map((runner) => runner.editorOptions.codeMirrorOptions.mode), ['text/x-java', 'python']);
  assert.deepEqual(fake.executors.map((executor) => executor.options.languageSelect.value), ['java', 'python']);
});

test('a language the registry does not offer is never sent: the block uses the default', needsRuby, async () => {
  const { fake, mounts } = setUp([['code_runner', { language: 'javascript', code: 'alert(1)' }]]);
  await mounts.ready;
  assert.equal(fake.executors[0].options.languageSelect.value, 'python');
});

test('a runner that cannot load keeps its code as text and says so', needsRuby, async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { mounts, ids, part, say } = setUp([['code_runner', { language: 'python', code: PYTHON_CODE }]], {
    loadModule: async () => { throw new Error('offline'); },
  });
  await mounts.ready;
  assert.equal(part(ids[0], 'mount').querySelector('pre code').textContent, PYTHON_CODE);
  assert.equal(text(part(ids[0], 'status')), say('blocks.runner_failed'));
});

test('destroy stops a runner still loading, and puts a built runner back to text', needsRuby, async () => {
  let release;
  const fake = fakeCodeRunner();
  const waiting = setUp([['code_runner', { language: 'python', code: PYTHON_CODE }]], {
    loadModule: () => new Promise((resolve) => { release = () => resolve(fake); }),
  });
  await settle();
  waiting.mounts.destroy();
  release();
  await waiting.mounts.ready;
  assert.equal(fake.runners.length, 0);
  assert.equal(waiting.part(waiting.ids[0], 'mount').querySelector('pre code').textContent, PYTHON_CODE);

  const built = setUp([['code_runner', { language: 'python', code: PYTHON_CODE }]]);
  await built.mounts.ready;
  built.mounts.destroy();
  const mount = built.part(built.ids[0], 'mount');
  assert.equal(mount.querySelector('.code-runner-container'), null);
  assert.equal(mount.querySelector('pre code').textContent, PYTHON_CODE);
});

test('only cards of code runner blocks start; a card claiming another block is left alone', needsRuby, async () => {
  const { root, loader, mounts, ids } = setUp([['code', { language: 'python', code: PYTHON_CODE }]]);
  const wrapper = root.querySelector(`[data-ui-node="${ids[0]}"]`);
  const fakeCard = wrapper.ownerDocument.createElement('section');
  fakeCard.setAttribute('data-ui-runner', 'python');
  wrapper.appendChild(fakeCard);
  await mounts.ready;
  const again = CodeRunnerBlock.mountAll(root, pageOf([[['code', { language: 'python', code: PYTHON_CODE }]]]), {
    registry: loadRegistry(), doc: wrapper.ownerDocument, config: CONFIG, springEnabled: true, pageKey: 'x', modules: MODULE_URLS, loadModule: loader.loadModule,
  });
  await again.ready;
  assert.deepEqual(loader.loaded, []);
});
