import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { installFakeDom } from '../_projects/systems/messages/tests/fake-dom.mjs';
import { ApiRunner } from '../_projects/systems/runners/js/core/ApiRunner.js';
import { ApiUiRunner } from '../_projects/systems/runners/js/core/ApiUiRunner.js';

const read = { id: 'read', method: 'GET', label: 'Read items', local: false, code: 'await fetch(`${pythonURI}/api/items`, fetchOptions);' };
const vote = {
  id: 'vote', method: 'PUT', label: 'Vote', local: false,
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
    '.api-log': document.createElement('pre'),
    '.status-text': document.createElement('b'),
  };
  for (const hook of ['request', 'run', 'stop', 'save', 'clear', 'url', 'message', 'log']) {
    controls[hook] = document.createElement({ request: 'select', log: 'div' }[hook] ?? 'button');
    elements[`[data-hook="${hook}"]`] = controls[hook];
  }
  const requests = [read, vote, { ...vote, id: 'practice', local: true }];
  const container = Object.assign(new EventTarget(), {
    id: 'api-runner-example',
    dataset: { storageKey: '/lesson/:api-runner-example', requests: JSON.stringify(requests) },
    querySelector: selector => elements[selector] ?? null,
  });
  document.getElementById = id => (id === container.id ? container : null);

  // Execute the actual worker script in a fresh global with a controlled network.
  const workers = [], responses = [], logs = [];
  const workerStart = { paused: false };
  globalThis.Worker = class {
    constructor(url, { name }) {
      const scope = {
        name, URL, Request, fetch: send,
        console: { log: value => logs.push(value), error() {} },
        postMessage: message => {
          const data = structuredClone(message);
          if (data.type === 'response') responses.push(data);
          // A real worker's messages arrive as later tasks, after the page sets onmessage.
          const deliver = () => this.onmessage({ data });
          if (this.onmessage) deliver(); else queueMicrotask(deliver);
        },
      };
      scope.self = scope;
      const inbox = [];
      this.postMessage = data => inbox.push(data);
      // A debugger can hold a new worker before its script runs; resume() lets it start.
      this.resume = () => {
        runInNewContext(readFileSync(url, 'utf8'), scope);
        this.postMessage = data => { this.finished = scope.onmessage({ data }); };
        inbox.splice(0).forEach(data => this.postMessage(data));
      };
      if (!workerStart.paused) this.resume();
      workers.push(this);
    }
    terminate() { this.terminated = true; }
  };
  const config = {
    pythonURI, javaURI: null,
    fetchOptions: { credentials: 'include', mode: 'cors', headers: { 'X-Origin': 'client' } },
  };
  controls.request.selectedIndex = 0;
  controls.request.value = requests[0].id;
  const runner = new ApiRunner(container, config);
  t.mock.method(runner, 'flashButton', () => {});
  return {
    runner, controls, saved, workers, responses, logs, workerStart,
    status: elements['.status-text'], data: elements['.api-data'], message: controls.message,
    log: elements['.api-log'], logPanel: controls.log,
    choose(index) {
      controls.request.selectedIndex = index;
      controls.request.value = requests[index].id;
      controls.request.dispatchEvent(new Event('change'));
    },
    run() { controls.run.click(); return workers.at(-1).finished; },
    // The API UI include placed after this runner, with one section of drawing code per request.
    pairUi(sections) {
      const uiControls = {};
      const uiElements = {
        '.editor-textarea': document.createElement('textarea'),
        '.api-ui-output': document.createElement('div'),
        '.status-text': document.createElement('b'),
      };
      for (const hook of ['run', 'stop', 'save', 'clear', 'section', 'source', 'message']) {
        uiControls[hook] = document.createElement('button');
        uiElements[`[data-hook="${hook}"]`] = uiControls[hook];
      }
      const ui = new ApiUiRunner(Object.assign(new EventTarget(), {
        id: 'api-ui-example',
        dataset: { api: container.id, storageKey: '/lesson/:api-ui-example', sections: JSON.stringify(sections) },
        querySelector: selector => uiElements[selector] ?? null,
      }));
      t.mock.method(ui, 'flashButton', () => {});
      t.after(() => clearTimeout(ui.freshTimer));
      return {
        runner: ui, controls: uiControls,
        output: uiElements['.api-ui-output'], status: uiElements['.status-text'],
      };
    },
  };
}

const drawCount = "const line = document.createElement('p'); line.textContent = `${response.status}: ${response.data.count}`; outputElement.append(line);";
const uiSections = [
  { id: 'read', method: 'GET', label: 'Read items', code: drawCount },
  { id: 'vote', method: 'PUT', label: 'Vote', code: drawCount },
  { id: 'practice', method: 'PUT', label: 'Vote', code: drawCount },
];

test('selecting a request switches drafts without sending; Save and Reset affect only that request and its submission bundle', t => {
  const ui = lesson(t, () => assert.fail('selection must not send a request'));
  ui.runner.setValue('read draft');
  ui.choose(1);
  assert.equal(ui.runner.getValue(), vote.code);
  ui.runner.setValue('edited vote');
  ui.controls.save.click();
  ui.choose(0);
  assert.equal(ui.runner.getValue(), 'read draft');
  ui.controls.save.click();
  assert.deepEqual(Object.fromEntries(ui.saved), {
    '/lesson/:api-runner-example:read': 'read draft',
    '/lesson/:api-runner-example:vote': 'edited vote',
    '/lesson/:api-runner-example': '// @request GET read: Read items\nread draft\n\n'
      + '// @request PUT vote: Vote\nedited vote',
  });
  ui.choose(1);
  ui.controls.clear.click();
  assert.equal(ui.runner.getValue(), vote.code);
  assert.deepEqual(Object.fromEntries(ui.saved), {
    '/lesson/:api-runner-example:read': 'read draft',
    '/lesson/:api-runner-example': '// @request GET read: Read items\nread draft',
  });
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

test('a team runner lets a dependency define pythonURI, reads anonymously and sends signed-in votes', async t => {
  const send = t.mock.fn(() => Response.json({ count: 5 }));
  const api = lesson(t, send);
  const origin = 'https://team-5.opencodingsociety.com';
  api.runner.config.teamBackend = true;
  api.runner.setValue(`const pythonURI = '${origin}';\n${read.code}`);
  await api.run();
  api.choose(1);
  api.runner.setValue(`const pythonURI = '${origin}';\n${vote.code}`);
  await api.run();
  assert.deepEqual(send.mock.calls.map(({ arguments: [request] }) =>
    [request.url, request.method, request.credentials, request.redirect]), [
    [`${origin}/api/items`, 'GET', 'omit', 'error'],
    [`${origin}/api/items/0`, 'PUT', 'include', 'error'],
  ]);
  assert.deepEqual(api.logs, [5]);
});

test('only opted-in runners can use team hosts, limited to a single HTTPS subdomain', async t => {
  const send = t.mock.fn(() => Response.json({}));
  const api = lesson(t, send, 'http://localhost:8587');
  api.runner.setValue("return fetch('https://team.opencodingsociety.com/api/candy', fetchOptions);");
  await api.run();
  assert.match(api.message.textContent, /configured/);

  api.runner.config.teamBackend = true;
  api.choose(1);
  for (const origin of [
    'http://localhost:8587', 'http://team.opencodingsociety.com', 'https://opencodingsociety.com',
    'https://team.opencodingsociety.com.other.example', 'https://notopencodingsociety.com',
    'https://one.two.opencodingsociety.com', 'https://team.opencodingsociety.com:8443',
  ]) {
    api.runner.setValue(`return fetch('${origin}/api/candy/up/0', { ...fetchOptions, method: 'PUT' });`);
    await api.run();
    assert.match(api.message.textContent, /opencodingsociety\.com/, origin);
  }
  assert.equal(send.mock.callCount(), 0);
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

test('a worker held before its script runs shows why after a wait, and runs normally once it starts', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const api = lesson(t, () => Response.json({ count: 4 }, { statusText: 'OK' }));
  api.workerStart.paused = true;
  api.controls.run.click();
  t.mock.timers.tick(ApiRunner.START_WAIT_MS - 1);
  assert.equal(api.status.textContent, 'Running');
  assert.equal(api.message.hidden, true);
  t.mock.timers.tick(1);
  assert.equal(api.status.textContent, 'Waiting');
  assert.match(api.message.textContent, /regular browser window/);

  api.workers.at(-1).resume();
  assert.equal(api.status.textContent, 'Running');
  assert.equal(api.message.hidden, true);
  await api.workers.at(-1).finished;
  assert.equal(api.status.textContent, '200 OK');

  api.controls.run.click();
  api.controls.stop.click();
  t.mock.timers.tick(ApiRunner.START_WAIT_MS);
  assert.equal(api.status.textContent, 'Stopped');
  assert.match(api.message.textContent, /Stopped waiting/);
});

test('a Run draws its response in the API UI section with the same id, which follows the selected request', async t => {
  const counts = [4, 5];
  const api = lesson(t, () => Response.json({ count: counts.shift() }, { statusText: 'OK' }));
  const ui = api.pairUi(uiSections);
  assert.equal(ui.status.textContent, 'Ready');
  assert.equal(ui.controls.section.textContent, 'Formats GET: Read items');
  await api.run();
  assert.equal(ui.output.textContent, '200: 4');
  assert.equal(ui.status.textContent, 'Drawn');
  assert.equal(ui.controls.source.textContent, 'From GET /api/items · 200 OK');
  assert.equal(ui.output.dataset.fresh, 'landing');
  api.choose(1);
  assert.equal(ui.controls.section.textContent, 'Formats PUT: Vote');
  assert.equal(ui.output.textContent, '');
  await api.run();
  assert.equal(ui.output.textContent, '200: 5');
  assert.equal(ui.controls.source.textContent, 'From PUT /api/items/0 · 200 OK');
});

test('Stop leaves the API UI alone; Play draws the last response with the edited section and follows again', async t => {
  const counts = [1, 2, 3];
  const api = lesson(t, () => Response.json({ count: counts.shift() }, { statusText: 'OK' }));
  const ui = api.pairUi(uiSections);
  ui.controls.run.click();
  assert.match(ui.controls.message.textContent, /No response yet\. Run GET: Read items/);
  await api.run();
  ui.controls.stop.click();
  assert.equal(ui.status.textContent, 'Stopped');
  assert.equal(ui.output.textContent, '');
  await api.run();
  assert.equal(ui.output.textContent, '');
  ui.runner.setValue("outputElement.append('count ' + response.data.count);");
  ui.controls.run.click();
  assert.equal(ui.output.textContent, 'count 2');
  await api.run();
  assert.equal(ui.output.textContent, 'count 3');
});

test('the API UI reports drawing errors and API Runner errors without hiding the raw response', async t => {
  const api = lesson(t, () => Response.json({ message: 'Sign in' }, { status: 401 }));
  const ui = api.pairUi(uiSections);
  ui.runner.setValue("response.data = null; throw new TypeError('no count');");
  await api.run();
  assert.equal(ui.status.textContent, 'Error');
  assert.equal(ui.controls.message.textContent, 'TypeError: no count');
  assert.equal(JSON.parse(api.data.textContent).message, 'Sign in');
  ui.controls.save.click();
  assert.equal(api.saved.get('/lesson/:api-ui-example'), "// @request read\nresponse.data = null; throw new TypeError('no count');\n"
    + '// Last drawing by this saved code:\n// Response: GET /api/items · 401\n// HTML: (nothing drawn)\n// Error: TypeError: no count');
  api.runner.setValue("await fetch('https://other.example/')");
  await api.run();
  assert.match(ui.controls.message.textContent, /^API Runner: .*configured/);
});

test('console output shows in the Log panel and, with the response, under the saved request in the submission', async t => {
  const ui = lesson(t, () => Response.json({ count: 4 }, { statusText: 'OK' }));
  ui.choose(1);
  ui.controls.save.click();
  assert.equal(ui.saved.get('/lesson/:api-runner-example'), `// @request PUT vote: Vote\n${vote.code.trim()}`);
  await ui.run();
  assert.equal(ui.log.textContent, '4');
  assert.equal(ui.logPanel.hidden, false);
  assert.equal(ui.saved.get('/lesson/:api-runner-example'), `// @request PUT vote: Vote\n${vote.code.trim()}\n`
    + '// Last run of this saved code:\n// Request: PUT /api/items/0\n// Status: 200 OK\n// Data: {"count":4}\n// Log: 4');

  // Running a draft keeps the saved code's record; the bundle shows output only for code that is saved.
  ui.runner.setValue(`console.warn('draft', { n: 1 }); ${vote.code}`);
  await ui.run();
  assert.equal(ui.log.textContent, 'warn: draft {"n":1}\n4');
  assert.match(ui.saved.get('/lesson/:api-runner-example'), /\/\/ Log: 4$/);
  ui.controls.save.click();
  assert.match(ui.saved.get('/lesson/:api-runner-example'), /\/\/ Log: warn: draft \{"n":1\}\n\/\/ Log: 4$/);
  ui.choose(0);
  assert.equal(ui.logPanel.hidden, true);
});

test('a failed run records its error with whatever response arrived', async t => {
  const ui = lesson(t, () => Response.json({ message: 'Sign in' }, { status: 401, statusText: 'Unauthorized' }));
  ui.choose(1);
  ui.controls.save.click();
  await ui.run();
  assert.match(ui.saved.get('/lesson/:api-runner-example'),
    /\/\/ Status: 401 Unauthorized\n\/\/ Data: \{"message":"Sign in"\}\n\/\/ Error: HTTP 401$/);
});

test('the API UI records the HTML its saved section drew', async t => {
  const api = lesson(t, () => Response.json({ count: 2 }, { statusText: 'OK' }));
  const ui = api.pairUi(uiSections);
  ui.controls.save.click();
  assert.equal(api.saved.get('/lesson/:api-ui-example'), `// @request read\n${drawCount}`);
  await api.run();
  assert.equal(api.saved.get('/lesson/:api-ui-example'), `// @request read\n${drawCount}\n`
    + '// Last drawing by this saved code:\n// Response: GET /api/items · 200 OK\n// HTML: <p>200: 2</p>');
});
