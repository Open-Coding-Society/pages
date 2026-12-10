// The /dashboard evaluation window: a teacher clicks a person's card, the window loads that
// person's saved scores and self-evaluation from Spring, and Update saves the sliders.
// These tests run the layout's own module on a small fake page and a fake Spring.
// Run: node --test tests/dashboard_evaluation_modal.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const JAVA_URI = 'https://spring.test';
const layout = readFileSync(new URL('../_layouts/dashboard-v2.html', import.meta.url), 'utf8');

const moduleUrl = (code) => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const CONFIG = moduleUrl(`
  export const javaURI = '${JAVA_URI}';
  export const fetchOptions = { credentials: 'include' };
  export const springEnabled = true;`);

// The layout's evaluation module, with config.js swapped for the stand-in above.
function evaluationScript() {
  const scripts = layout.split('<script type="module">').slice(1).map((part) => part.slice(0, part.indexOf('</script>')));
  const found = scripts.filter((script) => /window\.adminFetchPeople\s*=\s*fetchPeople/.test(script));
  assert.equal(found.length, 1, 'one module script runs the evaluation window');
  const script = found[0]
    .replace(/\{\{\s*site\.baseurl\s*\}\}/g, '') // _config.yml's baseurl is ""
    .replace(/'\/assets\/js\/api\/config\.js'/g, `'${CONFIG}'`);
  assert.doesNotMatch(script, /\{\{|\{%/, 'the script should have no other Liquid');
  assert.doesNotMatch(script, /from\s+['"]\//, 'every import should point at a stand-in');
  return script;
}

// The panel's own markup from the layout: <div id="admin-only"> up to its closing tag.
function panelMarkup() {
  const start = layout.indexOf('<div id="admin-only"');
  assert.notEqual(start, -1, 'the layout has the evaluation panel');
  const divs = /<div\b|<\/div>/g;
  divs.lastIndex = start;
  let depth = 0;
  for (let match = divs.exec(layout); match; match = divs.exec(layout)) {
    depth += match[0] === '</div>' ? -1 : 1;
    if (depth === 0) {
      const markup = layout.slice(start, divs.lastIndex);
      assert.doesNotMatch(markup, /\{\{|\{%/, 'the panel markup should have no Liquid');
      return markup;
    }
  }
  throw new Error('the evaluation panel has no closing tag');
}

// ── A small fake page ───────────────────────────────────────────
// Node has no DOM and this repo has no npm, so this reads the simple markup the module and the
// panel use: tags with quoted or bare attributes, text, comments and void tags like <input>.

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input']);
const TAG = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s"'=<>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
const ATTRIBUTE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const ENTITIES = { lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' };
const decode = (text) => text.replace(/&(lt|gt|quot|#39|amp);/g, (_, name) => ENTITIES[name]);
const escapeText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttribute = (text) => escapeText(text).replace(/"/g, '&quot;');

function readAttributes(text) {
  const attributes = {};
  for (const [, name, double, single, bare] of text.matchAll(ATTRIBUTE)) {
    attributes[name.toLowerCase()] = decode(double ?? single ?? bare ?? '');
  }
  return attributes;
}

function parseHtml(html) {
  const root = new FakeElement('template');
  const source = html.replace(/<!--[\s\S]*?-->/g, '');
  let open = root;
  let last = 0;
  for (const match of source.matchAll(TAG)) {
    if (match.index > last) open.appendChild(new FakeText(decode(source.slice(last, match.index))));
    last = match.index + match[0].length;
    const [, closing, name, attributes, selfClosing] = match;
    if (closing) {
      // Close the nearest open element with this name; a stray end tag is ignored.
      for (let element = open; element !== root; element = element.parentNode) {
        if (element.tagName === name.toUpperCase()) {
          open = element.parentNode;
          break;
        }
      }
      continue;
    }
    const element = open.appendChild(new FakeElement(name, readAttributes(attributes)));
    if (!selfClosing && !VOID_TAGS.has(name.toLowerCase())) open = element;
  }
  if (last < source.length) open.appendChild(new FakeText(decode(source.slice(last))));
  return [...root.childNodes];
}

class FakeText {
  constructor(text) {
    this.nodeType = 3;
    this.textContent = text;
    this.parentNode = null;
  }

  get outerHTML() { return escapeText(this.textContent); }
}

class FakeElement {
  constructor(name, attributes = {}) {
    this.nodeType = 1;
    this.tagName = name.toUpperCase();
    this.attributes = new Map(Object.entries(attributes));
    this.childNodes = [];
    this.parentNode = null;
    this.listeners = [];
    this.onclick = null;
    this.disabled = false;
    this.value = this.attributes.get('value') ?? '';
  }

  get id() { return this.attributes.get('id') ?? ''; }

  get className() { return this.attributes.get('class') ?? ''; }

  set className(value) { this.attributes.set('class', String(value)); }

  get classList() {
    const names = () => this.className.split(/\s+/).filter(Boolean);
    return {
      add: (...added) => { this.className = [...new Set([...names(), ...added])].join(' '); },
      remove: (...removed) => { this.className = names().filter((name) => !removed.includes(name)).join(' '); },
      contains: (name) => names().includes(name),
    };
  }

  get children() { return this.childNodes.filter((node) => node.nodeType === 1); }

  get textContent() { return this.childNodes.map((node) => node.textContent).join(''); }

  set textContent(text) { this.replaceChildren(new FakeText(String(text))); }

  get innerHTML() { return this.childNodes.map((node) => node.outerHTML).join(''); }

  set innerHTML(html) { this.replaceChildren(...parseHtml(String(html))); }

  get outerHTML() {
    const name = this.tagName.toLowerCase();
    const attributes = [...this.attributes].map(([key, value]) => ` ${key}="${escapeAttribute(value)}"`).join('');
    return VOID_TAGS.has(name) ? `<${name}${attributes}>` : `<${name}${attributes}>${this.innerHTML}</${name}>`;
  }

  appendChild(node) {
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }

  replaceChildren(...nodes) {
    this.childNodes = [];
    nodes.forEach((node) => this.appendChild(node));
  }

  addEventListener(type, listener) { this.listeners.push({ type, listener }); }

  // Runs the onclick property and the click listeners, as a click does in the browser. The
  // promise lets a test wait for the async ones.
  click() {
    const event = { type: 'click', target: this };
    const listeners = this.listeners.filter((entry) => entry.type === 'click').map((entry) => entry.listener);
    return Promise.all([this.onclick, ...listeners].filter(Boolean).map((handler) => handler(event)));
  }

  // One tag, class or id is all the module and these tests look for; anything else throws.
  querySelectorAll(selector) {
    if (!/^[.#]?[\w-]+$/.test(selector)) throw new Error(`The fake page can't read the selector ${selector}`);
    const matches = selector.startsWith('#') ? (element) => element.id === selector.slice(1)
      : selector.startsWith('.') ? (element) => element.classList.contains(selector.slice(1))
        : (element) => element.tagName === selector.toUpperCase();
    const found = [];
    const visit = (element) => element.children.forEach((child) => {
      if (matches(child)) found.push(child);
      visit(child);
    });
    visit(this);
    return found;
  }

  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}

// ── A fake Spring ───────────────────────────────────────────────

// Spring's scores: AdminEvaluation and StudentEvaluation store each one as a Double under these
// camelCase names, and the post and update routes read the snake_case names (AdminEvaluationRequest).
const SCORE_FIELDS = ['attendance', 'workHabits', 'behavior', 'timeliness', 'techSense', 'techTalk',
  'techGrowth', 'advocacy', 'communication', 'integrity', 'organization'];
const REQUEST_FIELDS = ['attendance', 'work_habits', 'behavior', 'timeliness', 'tech_sense', 'tech_talk',
  'tech_growth', 'advocacy', 'communication', 'integrity', 'organization'];
const scores = (value) => Object.fromEntries(SCORE_FIELDS.map((field) => [field, value]));
const everyField = (value) => Object.fromEntries(REQUEST_FIELDS.map((field) => [field, value]));

function reply(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

// Answers like AdminEvaluationController and StudentEvaluationController: 200 with the evaluation
// when there is one, 404 when there isn't. A path listed in `slow` waits until the test releases it.
function fakeSpring({ people, evaluations = {}, selfEvaluations = {}, slow = [] }) {
  const requests = [];
  const waiting = new Map();
  const found = (saved, id) => (saved[id]
    ? [200, { evaluation: { id: 1, userId: Number(id), ...saved[id], createdAt: 0 } }]
    : [404, { error: 'Evaluation not found' }]);
  const answer = (method, path) => {
    if (method === 'GET' && path === '/api/people') return [200, people];
    let match = path.match(/^\/api\/admin-evaluation\/get\/(\d+)$/);
    if (method === 'GET' && match) return found(evaluations, match[1]);
    match = path.match(/^\/api\/student-evaluation\/get\/(\d+)$/);
    if (method === 'GET' && match) return found(selfEvaluations, match[1]);
    if (method === 'POST' && path === '/api/admin-evaluation/post') return [200, { message: 'Created' }];
    match = path.match(/^\/api\/admin-evaluation\/update\/(\d+)$/);
    if (method === 'PUT' && match) return found(evaluations, match[1]);
    return [404, { error: 'Not Found' }];
  };
  const fetch = (url, options = {}) => {
    const method = options.method ?? 'GET';
    const path = url.slice(JAVA_URI.length);
    requests.push({ method, url, body: options.body === undefined ? undefined : JSON.parse(options.body) });
    const [status, body] = answer(method, path);
    if (!slow.includes(path)) return Promise.resolve(reply(status, body));
    return new Promise((resolve) => { waiting.set(path, () => resolve(reply(status, body))); });
  };
  return { fetch, requests, release: (path) => waiting.get(path)() };
}

// ── Opening the panel ───────────────────────────────────────────

const AVERY = { id: 4, name: 'Avery Lin', uid: 'alin' };
const JORDAN = { id: 6, name: 'Jordan Patel', uid: 'jpatel' };

const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });

let runs = 0;
async function openPanel(spring) {
  const body = new FakeElement('body');
  body.replaceChildren(...parseHtml(panelMarkup()));
  const byId = (id) => body.querySelector(`#${id}`);
  globalThis.document = { getElementById: byId, createElement: (name) => new FakeElement(name) };
  globalThis.window = {};
  const backend = fakeSpring({ people: [AVERY, JORDAN], ...spring });
  globalThis.fetch = backend.fetch;
  // The comment makes each import a new module, so the layout's script runs again.
  await import(moduleUrl(`${evaluationScript()}\n// run ${runs++}`));
  await window.adminFetchPeople();

  const form = byId('admin-eval-form');
  const sliders = () => form.querySelectorAll('input');
  const byField = (read) => Object.fromEntries(sliders().map((slider) => [slider.attributes.get('name'), read(slider)]));
  return {
    form,
    card: (name) => byId('admin-people-list').children.find((card) => card.children[0].textContent === name),
    release: backend.release,
    modalShown: () => !byId('admin-eval-modal').classList.contains('hidden'),
    title: () => byId('admin-eval-modal-title').textContent,
    sliders: () => byField((slider) => slider.value),
    teacherScores: () => byField((slider) => byId(`admin-val-${slider.attributes.get('name')}`).textContent),
    studentScores: () => byField((slider) => slider.parentNode.textContent.match(/Student:\s*(\S+)/)?.[1]),
    update: () => byId('admin-eval-update-btn').click(),
    close: () => byId('admin-eval-modal-close').click(),
    status: () => byId('admin-eval-status').textContent,
    saves: () => backend.requests.filter((request) => request.method !== 'GET'),
  };
}

// A teacher clicks Avery's card, then Jordan's before Avery's evaluation has arrived, so
// Jordan's answers come first and Avery's come last.
const SLOW_AVERY = '/api/admin-evaluation/get/4';
async function clickBothQuickly(spring) {
  const page = await openPanel({ ...spring, slow: [SLOW_AVERY] });
  page.card('Avery Lin').click();
  page.card('Jordan Patel').click();
  await settle();
  page.release(SLOW_AVERY);
  await settle();
  return page;
}

test("one click shows the person's saved scores and their own scores", async () => {
  const page = await openPanel({ evaluations: { 4: scores(2) }, selfEvaluations: { 4: scores(3) } });
  await page.card('Avery Lin').click();
  assert.equal(page.modalShown(), true);
  assert.match(page.title(), /Avery Lin/);
  assert.deepEqual(page.sliders(), everyField('2'));
  assert.deepEqual(page.teacherScores(), everyField('2'));
  assert.deepEqual(page.studentScores(), everyField('3'));
});

test("two quick clicks show the second person's scores when the first answer comes last", async () => {
  const page = await clickBothQuickly({
    evaluations: { 4: scores(2), 6: scores(5) },
    selfEvaluations: { 4: scores(1), 6: scores(3) },
  });
  assert.equal(page.modalShown(), true);
  assert.match(page.title(), /Jordan Patel/);
  assert.doesNotMatch(page.title(), /Avery/);
  assert.deepEqual(page.sliders(), everyField('5'));
  assert.deepEqual(page.teacherScores(), everyField('5'));
  assert.deepEqual(page.studentScores(), everyField('3'));
});

test("a second click shows the second person's scores when the first self-evaluation comes last", async () => {
  const slow = '/api/student-evaluation/get/4';
  const page = await openPanel({
    evaluations: { 4: scores(2), 6: scores(5) },
    selfEvaluations: { 4: scores(1), 6: scores(3) },
    slow: [slow],
  });
  page.card('Avery Lin').click();
  await settle(); // Avery's saved scores are in, and her self-evaluation is still on its way
  page.card('Jordan Patel').click();
  await settle();
  page.release(slow);
  await settle();
  assert.match(page.title(), /Jordan Patel/);
  assert.deepEqual(page.sliders(), everyField('5'));
  assert.deepEqual(page.studentScores(), everyField('3'));
});

test("Update after two quick clicks saves the second person's scores to them", async () => {
  const page = await clickBothQuickly({ evaluations: { 4: scores(2), 6: scores(5) } });
  await page.update();
  assert.deepEqual(page.saves(), [{
    method: 'PUT',
    url: `${JAVA_URI}/api/admin-evaluation/update/6`,
    body: { user_id: 6, ...everyField(5) },
  }]);
});

test('Update after two quick clicks creates an evaluation when only the first person had one', async () => {
  const page = await clickBothQuickly({ evaluations: { 4: scores(2) } });
  await page.update();
  assert.deepEqual(page.saves(), [{
    method: 'POST',
    url: `${JAVA_URI}/api/admin-evaluation/post`,
    body: { user_id: 6, ...everyField(4) },
  }]);
});

// The teacher saves Avery's scores, closes her window before Spring answers and opens Jordan's,
// who has no evaluation yet. Avery's answer then arrives while Jordan's window is open.
test("a save that lands after another card opened leaves that card's window alone", async () => {
  const slow = '/api/admin-evaluation/update/4';
  const page = await openPanel({ evaluations: { 4: scores(2) }, slow: [slow] });
  await page.card('Avery Lin').click();
  page.update();
  page.close();
  await page.card('Jordan Patel').click();
  page.release(slow);
  await settle();
  assert.equal(page.status(), '');
  await page.update();
  assert.deepEqual(page.saves(), [
    { method: 'PUT', url: `${JAVA_URI}/api/admin-evaluation/update/4`, body: { user_id: 4, ...everyField(2) } },
    { method: 'POST', url: `${JAVA_URI}/api/admin-evaluation/post`, body: { user_id: 6, ...everyField(4) } },
  ]);
});

// Spring stores every score as a Double, so this can't come from Spring today; the window still
// writes a score into its HTML only as a number. A self-evaluation score missing under its
// camelCase name is read under its snake_case name, so work_habits covers that path.
test('a score that is not a number adds no markup to the window', async () => {
  const page = await openPanel({
    evaluations: { 4: { ...scores(2), attendance: '<img src=x onerror=alert(1)>' } },
    selfEvaluations: {
      4: { ...scores(3), behavior: '<img src=x onerror=alert(2)>', workHabits: null, work_habits: '<img src=x onerror=alert(3)>' },
    },
  });
  await page.card('Avery Lin').click();
  assert.equal(page.form.querySelectorAll('img').length, 0);
});
