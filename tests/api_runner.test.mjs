import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { installFakeDom } from '../_projects/systems/messages/tests/fake-dom.mjs';
import { ApiRunner } from '../assets/js/pages/runners/core/ApiRunner.js';

const read = { id: 'read', method: 'GET', local: false, code: 'await fetch(`${pythonURI}/api/items`, fetchOptions);' };
const vote = {
  id: 'vote', method: 'PUT', local: false,
  code: `const response = await fetch(\`\${pythonURI}/api/items/0\`, { ...fetchOptions, method: 'PUT' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    console.log((await response.json()).count);`,
};

function lesson(t, send, pythonURI = 'https://flask.example') {
  const { document } = installFakeDom();
  globalThis.location = new URL(pythonURI);
  const saved = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
    removeItem: key => saved.delete(key),
  } });
  t.mock.method(console, 'warn', () => {}); // The editor uses its textarea fallback without CodeMirror.
  const controls = {};
  const elements = {
    '.editor-textarea': document.createElement('textarea'),
    '.api-data': document.createElement('pre'),
    '.status-text': document.createElement('b'),
  };
  for (const hook of ['request', 'run', 'stop', 'save', 'clear', 'url', 'message']) {
    controls[hook] = document.createElement(hook === 'request' ? 'select' : 'button');
    elements[`[data-hook="${hook}"]`] = controls[hook];
  }
  const container = {
    id: 'api-runner-example',
    dataset: { page: '/lesson/', requests: JSON.stringify([read, vote, { ...vote, id: 'practice', local: true }]) },
    querySelector: selector => elements[selector] ?? null,
  };

  // Execute the actual worker script in a fresh global with a controlled network.
  const workers = [], responses = [], logs = [];
  globalThis.Worker = class {
    constructor(url, { name }) {
      const scope = {
        name, URL, Request, fetch: send,
        console: { log: value => logs.push(value), error() {} },
        postMessage: message => {
          const data = structuredClone(message);
          if (data.type === 'response') responses.push(data);
          this.onmessage({ data });
        },
      };
      scope.self = scope;
      runInNewContext(readFileSync(url, 'utf8'), scope);
      this.postMessage = data => { this.finished = scope.onmessage({ data }); };
      workers.push(this);
    }
    terminate() { this.terminated = true; }
  };
  const config = {
    pythonURI, javaURI: null,
    fetchOptions: { credentials: 'include', mode: 'cors', headers: { 'X-Origin': 'client' } },
  };
  controls.request.selectedIndex = 0;
  const runner = new ApiRunner(container, config);
  t.mock.method(runner, 'flashButton', () => {});
  return {
    runner, controls, saved, workers, responses, logs,
    status: elements['.status-text'], data: elements['.api-data'],
    choose(index) {
      controls.request.selectedIndex = index;
      controls.request.dispatchEvent(new Event('change'));
    },
    run() { controls.run.click(); return workers.at(-1).finished; },
  };
}

test('selecting a request switches drafts without sending; Save and Reset affect only that request', t => {
  const ui = lesson(t, () => assert.fail('selection must not send a request'));
  ui.runner.setValue('read draft');
  ui.choose(1);
  assert.equal(ui.runner.getValue(), vote.code);
  ui.runner.setValue('edited vote');
  ui.controls.save.click();
  ui.choose(0);
  assert.equal(ui.runner.getValue(), 'read draft');
  ui.controls.save.click();
  assert.equal(ui.saved.size, 2);
  ui.choose(1);
  ui.controls.clear.click();
  assert.equal(ui.runner.getValue(), vote.code);
  assert.deepEqual([...ui.saved.values()], ['read draft']);
  ui.choose(2);
  assert.equal(ui.controls.run.disabled, true);
  ui.runner.run();
  assert.equal(ui.workers.length, 0);
});

test('PUT uses browser credentials on both sites and leaves the response readable by student code', async t => {
  for (const host of ['http://localhost:8587', 'https://flask.example']) {
    const send = t.mock.fn(() => Response.json({ count: 4 }, { statusText: 'OK' }));
    const ui = lesson(t, send, host);
    ui.choose(1);
    await ui.run();
    const [request] = send.mock.calls[0].arguments;
    assert.equal(request.url, `${host}/api/items/0`);
    assert.equal(request.method, 'PUT');
    assert.equal(request.credentials, 'include');
    assert.equal(request.headers.get('X-Origin'), 'client');
    assert.equal(request.redirect, 'error');
    assert.deepEqual(ui.logs, [4]);
    assert.equal(ui.status.textContent, '200 OK');
    assert.deepEqual(ui.responses[0].data, { count: 4 });
    assert.deepEqual(JSON.parse(ui.data.textContent), { count: 4 });
  }
});

test('a thrown JavaScript error does not replace the HTTP status or refusal reason', async t => {
  const ui = lesson(t, () => Response.json({ message: 'Sign in' }, { status: 401 }));
  ui.choose(1);
  await ui.run();
  assert.equal(ui.status.textContent, '401');
  assert.equal(JSON.parse(ui.data.textContent).message, 'Sign in');
  assert.equal(ui.controls.message.textContent, 'HTTP 401');
  assert.equal(ui.controls.run.disabled, false);
});

test('Data distinguishes JSON values, literal text and an empty 204 response', async t => {
  const replies = [false, 0, null, ''].map(value => Response.json(value));
  replies.push(new Response('<b>text</b>'), new Response(null, { status: 204 }));
  const ui = lesson(t, () => replies.shift());
  for (const expected of ['false', '0', 'null', '""', '<b>text</b>', '(No response body)']) {
    await ui.run();
    assert.equal(ui.data.textContent, expected);
  }
  assert.equal(ui.status.textContent, '204');
});

test('method, origin and script mistakes surface before sending; a network error stays distinct', async t => {
  const send = t.mock.fn(() => { throw new TypeError('offline'); });
  const ui = lesson(t, send);
  for (const [source, reason] of [
    [vote.code, /PUT/], ["await fetch('https://other.example/')", /configured/],
    ['const = 1', /Unexpected/], ['console.log(1)', /No response/],
  ]) {
    ui.runner.setValue(source);
    await ui.run();
    assert.equal(ui.status.textContent, 'Error');
    assert.match(ui.controls.message.textContent, reason);
  }
  assert.equal(send.mock.callCount(), 0);
  ui.runner.setValue(read.code);
  await ui.run();
  assert.equal(ui.controls.message.textContent, 'offline');
});

test('Stop and changing requests terminate the worker and ignore late messages', async t => {
  const ui = lesson(t, () => Response.json({ old: true }));
  const pending = ui.run();
  ui.controls.stop.click();
  assert.equal(ui.status.textContent, 'Stopped');
  const next = ui.run();
  ui.choose(1);
  await Promise.all([pending, next]);
  assert.ok(ui.workers.every(worker => worker.terminated));
  assert.equal(ui.status.textContent, 'Ready');
  assert.doesNotMatch(ui.data.textContent, /old/);
  assert.equal(ui.controls.url.title, '');
});
