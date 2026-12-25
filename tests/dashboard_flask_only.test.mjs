// /dashboard on a Flask-only site (spring: false) sends nothing to Spring. The page's startup reads
// springEnabled from config.js and passes it on: the shared opencsplus layout skips its mentor
// check, Preferences treat the visitor as a guest and stay in this browser, and the controls that
// only talk to Spring (the Create with AI tab, Save and Load Calibration) are left out. With
// Spring on, the page asks Spring the same things as before.
// These tests run the two layouts' own scripts and the real dashboard modules on a fake page.
// Run: node --test tests/dashboard_flask_only.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';

const JAVA_URI = 'https://spring.test';
const FETCH_OPTIONS = { credentials: 'include' };
const PERSON = `GET ${JAVA_URI}/api/person/get`;
const PREFERENCES = `GET ${JAVA_URI}/api/user/preferences`;

const moduleUrl = (code) => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const repoUrl = (path) => new URL(`../${path}`, import.meta.url).href;

// The browser storage both layouts and the dashboard modules use.
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};
// preferences.js reads window while it loads, so it's imported after this stub.
globalThis.window = {};
const { PreferencesAPI, PreferencesStore, NodCursorController, NodCursorCalibrationManager } =
  await import('../assets/js/pages/dashboard/preferences.js');

beforeEach(() => {
  storage.clear();
  // The modules keep what they learned in static fields, so each test starts from a fresh load.
  PreferencesStore.cachedPrefs = null;
  PreferencesAPI.isLoggedIn = false;
  PreferencesAPI.backendPrefsExist = false;
  NodCursorController.cursorEl = null;
});

// One module script of a layout, with config.js swapped for a stand-in and the site's other
// modules loaded from this checkout.
function layoutScript(path, marker, springEnabled) {
  const config = moduleUrl(`
    export const javaURI = '${JAVA_URI}';
    export const fetchOptions = ${JSON.stringify(FETCH_OPTIONS)};
    export const springEnabled = ${springEnabled};`);
  const layout = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const scripts = layout.split('<script type="module">').slice(1).map((part) => part.slice(0, part.indexOf('</script>')));
  const found = scripts.filter((script) => script.includes(marker));
  assert.equal(found.length, 1, `${path} has one module script with ${marker}`);
  const script = found[0]
    .replace(/\{\{\s*site\.baseurl\s*\}\}/g, '') // _config.yml's baseurl is ""
    .replace(/'\/assets\/js\/([^']+)'/g, (_, file) => `'${file === 'api/config.js' ? config : repoUrl(`assets/js/${file}`)}'`);
  assert.doesNotMatch(script, /\{\{|\{%/, 'the script should have no other Liquid');
  assert.doesNotMatch(script, /from\s+['"]\//, 'every import should point at this checkout or a stand-in');
  return script;
}

function reply(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

// Answers like Spring: a signed-out visitor gets 401 from every route. Each request is kept as
// "METHOD url", so a test can say exactly what the page asked.
function fakeSpring(person) {
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push(`${options.method || 'GET'} ${url}`);
    if (!person) return reply(401, { error: 'Not authenticated' });
    if (url === `${JAVA_URI}/api/person/get`) return reply(200, person);
    if (url === `${JAVA_URI}/api/user/preferences`) {
      return reply(200, { id: 1, backgroundColor: '#0b1220', textColor: '#e6eef8', accentColor: '#3b82f6' });
    }
    return reply(503, { error: 'Not in this fake Spring' });
  };
  return requests;
}

// The dashboard page: every element by id is made on first use, and remove() takes it off the page.
// The status line is left out, so its 2.5-second clearing timer doesn't keep the test running.
function fakePage() {
  const elements = new Map([['preferences-status', null]]);
  const listeners = {};
  let loaded;
  const prefsLoaded = new Promise((resolve) => { loaded = resolve; });

  function element(id) {
    const el = {
      id, value: '', checked: false, hidden: false, removed: false, textContent: '', innerHTML: '',
      dataset: {}, children: [], listeners: {},
      style: { setProperty() {} },
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      addEventListener(type, listener) { el.listeners[type] = listener; },
      setAttribute() {},
      removeAttribute() {},
      appendChild(child) { el.children.push(child); return child; },
      append(...nodes) { el.children.push(...nodes); },
      replaceChildren(...nodes) { el.children = nodes; },
      querySelector: () => null,
      querySelectorAll: () => [],
      focus() {},
      remove() {
        el.removed = true;
        if (id) elements.set(id, null);
      },
    };
    return el;
  }
  const byId = (id) => {
    if (!elements.has(id)) elements.set(id, element(id));
    return elements.get(id);
  };

  // The theme source tab for Create with AI has no id of its own.
  const aiTab = element();
  // The layout renders the sidebar twice (side column and phone Menu), in a default and a mentor copy.
  const sidebars = ['default', 'mentor', 'default', 'mentor'].map((role) => ({ dataset: { sidebarRole: role }, hidden: role === 'mentor' }));

  globalThis.document = {
    readyState: 'interactive',
    body: element('body'),
    getElementById: byId,
    createElement: () => element(),
    querySelector: (selector) => (selector === '.ocs__prefs-segment[data-source="ai"]' && !aiTab.removed ? aiTab : null),
    querySelectorAll: (selector) => (selector === '[data-sidebar-role]' ? sidebars : []),
    addEventListener: (type, listener) => { (listeners[type] ||= []).push(listener); },
    dispatchEvent: (event) => {
      if (event.type === 'prefs:loaded') loaded();
      (listeners[event.type] || []).forEach((listener) => listener(event));
    },
  };
  globalThis.window = { SitePreferences: { applyPreferences() {} }, addEventListener() {} };
  return { byId, aiTab, sidebars, prefsLoaded };
}

let runs = 0;
// Opens /dashboard: the layout's Preferences startup script, then the shared opencsplus layout's
// script, then the same window.loadPreferences() call the dashboard makes on DOMContentLoaded.
// The dashboard's other scripts (the tabs and the evaluation panel) aren't run here.
async function openDashboard({ springEnabled, person = null }) {
  const page = fakePage();
  // Ids made before the scripts run, so a test can check them after a removal.
  const controls = Object.fromEntries(['ai-theme-panel', 'ai-theme-form', 'ai-theme-prompt', 'head-calibration-save', 'head-calibration-load', 'head-calibration-reset', 'role-bar']
    .map((id) => [id, page.byId(id)]));
  // As if this browser last showed the mentor sidebar.
  controls['role-bar'].hidden = false;
  storage.set('ocsMentorSidebar', 'mentor');
  storage.set('sitePreferences', JSON.stringify({ bg: '#f4ecd8', text: '#3b2f2f', accent: '#b45309' }));
  const requests = fakeSpring(person);

  // The comment makes each import a new module, so the layout's script runs again.
  await import(moduleUrl(`${layoutScript('_layouts/dashboard-v2.html', 'initializePreferences(', springEnabled)}\n// run ${runs++}`));
  await page.prefsLoaded;
  await import(moduleUrl(`${layoutScript('_layouts/opencsplus.html', '/api/person/get', springEnabled)}\n// run ${runs++}`));
  const preferences = await window.loadPreferences();
  return { page, controls, requests, preferences };
}

const count = (requests) => requests.reduce((counts, request) => ({ ...counts, [request]: (counts[request] || 0) + 1 }), {});
const MENTOR = { id: 7, uid: 'mentor', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_MENTOR' }] };

test('a Flask-only site opens the dashboard without asking Spring anything', async () => {
  // Even with an account Spring would answer for, nothing is sent.
  const { requests, preferences } = await openDashboard({ springEnabled: false, person: MENTOR });
  assert.deepEqual(requests, []);
  assert.deepEqual(preferences, { bg: '#f4ecd8', text: '#3b2f2f', accent: '#b45309' }, 'preferences come from this browser');
  assert.equal(PreferencesAPI.isLoggedIn, false, 'the visitor counts as a guest');
});

test('a Flask-only site shows the default sidebar and no mentor bar', async () => {
  const { page, controls } = await openDashboard({ springEnabled: false, person: MENTOR });
  assert.deepEqual(page.sidebars.map((sidebar) => sidebar.hidden), [false, true, false, true]);
  assert.equal(controls['role-bar'].hidden, true);
  assert.equal(storage.has('ocsMentorSidebar'), false, 'the old mentor sidebar choice is cleared');
});

test('with Spring, a signed-out visitor gets the same three checks as before', async () => {
  const { requests, page, controls } = await openDashboard({ springEnabled: true });
  assert.deepEqual(count(requests), { [PERSON]: 3 });
  assert.deepEqual(page.sidebars.map((sidebar) => sidebar.hidden), [false, true, false, true]);
  assert.equal(controls['role-bar'].hidden, true);
});

test('with Spring, a signed-in mentor still gets synced preferences and the mentor sidebar', async () => {
  const { requests, page, controls, preferences } = await openDashboard({ springEnabled: true, person: MENTOR });
  assert.deepEqual(count(requests), { [PERSON]: 3, [PREFERENCES]: 2 });
  assert.equal(preferences.bg, '#0b1220', 'preferences come from Spring');
  assert.equal(PreferencesAPI.isLoggedIn, true);
  assert.deepEqual(page.sidebars.map((sidebar) => sidebar.hidden), [true, false, true, false]);
  assert.equal(controls['role-bar'].hidden, false);
});

test('a Flask-only site leaves out the controls that only talk to Spring', async () => {
  const { page, controls, requests } = await openDashboard({ springEnabled: false });
  assert.equal(page.aiTab.removed, true, 'no Create with AI tab');
  assert.equal(controls['ai-theme-panel'].removed, true, 'no Create with AI panel');
  assert.equal(controls['head-calibration-save'].removed, true, 'no Save Calibration');
  assert.equal(controls['head-calibration-load'].removed, true, 'no Load Calibration');
  assert.equal(controls['head-calibration-reset'].removed, false, 'Reset Calibration stays');
  // Nothing else reaches Spring either: saving, and the calibration calls themselves.
  await PreferencesStore.set({ bg: '#121212', text: '#f0f0f0', accent: '#4cafef' });
  await NodCursorCalibrationManager.saveToBackend();
  await NodCursorCalibrationManager.loadFromBackend();
  assert.deepEqual(requests, []);
  assert.equal(JSON.parse(storage.get('sitePreferences')).bg, '#121212', 'saved in this browser');
});

test('with Spring, Create with AI and the calibration buttons stay and still ask Spring', async () => {
  const { page, controls, requests } = await openDashboard({ springEnabled: true, person: MENTOR });
  assert.equal(page.aiTab.removed, false);
  assert.equal(controls['ai-theme-panel'].removed, false);
  assert.equal(controls['head-calibration-save'].removed, false);
  assert.equal(controls['head-calibration-load'].removed, false);
  requests.length = 0;

  controls['ai-theme-prompt'].value = 'cozy rainy library';
  controls['ai-theme-form'].listeners.submit({ preventDefault() {} });
  await controls['head-calibration-save'].listeners.click();
  await PreferencesStore.set({ bg: '#121212', text: '#f0f0f0', accent: '#4cafef' });
  assert.deepEqual(requests, [
    `POST ${JAVA_URI}/api/user/ai-theme`,
    PERSON,
    `POST ${JAVA_URI}/api/content/HEAD_CALIBRATION`,
    `PUT ${JAVA_URI}/api/user/preferences`,
  ]);
});
