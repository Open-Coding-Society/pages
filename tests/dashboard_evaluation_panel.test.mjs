// /dashboard shows its evaluation panel to teachers and admins, the same people the Submissions
// page treats as admins: Spring's user-info route sets isAdmin for ROLE_ADMIN or ROLE_TEACHER.
// These tests run the layout's own script against a fake page and a fake Spring.
// Run: node --test tests/dashboard_evaluation_panel.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const JAVA_URI = 'https://spring.test';
const layout = readFileSync(new URL('../_layouts/dashboard-v2.html', import.meta.url), 'utf8');

const moduleUrl = (code) => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;

// The layout's module script that runs on DOMContentLoaded, with config.js swapped for a stand-in.
function dashboardScript(springEnabled) {
  const config = moduleUrl(`
    export const javaURI = '${JAVA_URI}';
    export const fetchOptions = { credentials: 'include' };
    export const springEnabled = ${springEnabled};`);
  const scripts = layout.split('<script type="module">').slice(1).map((part) => part.slice(0, part.indexOf('</script>')));
  const found = scripts.filter((script) => script.includes("addEventListener('DOMContentLoaded'"));
  assert.equal(found.length, 1, 'one module script runs on DOMContentLoaded');
  const script = found[0]
    .replace(/\{\{\s*site\.baseurl\s*\}\}/g, '') // _config.yml's baseurl is ""
    .replace(/'\/assets\/js\/api\/config\.js'/g, `'${config}'`);
  assert.doesNotMatch(script, /\{\{|\{%/, 'the script should have no other Liquid');
  assert.doesNotMatch(script, /from\s+['"]\//, 'every import should point at a stand-in');
  return script;
}

function reply(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: async () => body,
  };
}

// Answers like Spring: user-info follows AssignmentSubmissionViewController.getUserInfo,
// a signed-out visitor gets 401, and any route Spring doesn't have (like /api/user/info) is a 404.
function fakeSpring(roles) {
  const requests = [];
  const fetch = async (url) => {
    requests.push(url);
    if (!roles) return reply(401, { error: 'Not authenticated' });
    if (url === `${JAVA_URI}/api/assignment-submission-view/user-info`) {
      return reply(200, { isAdmin: roles.includes('ROLE_ADMIN') || roles.includes('ROLE_TEACHER'), username: 'someone' });
    }
    return reply(404, { error: 'Not Found' });
  };
  return { fetch, requests };
}

// Just enough of the page for the tab bar and the hidden evaluation panel.
function fakePage() {
  const panel = { style: { display: 'none' } };
  const box = { getBoundingClientRect: () => ({ left: 0, width: 0 }) };
  const activeTab = { ...box, parentElement: { parentElement: box } };
  const listeners = {};
  globalThis.document = {
    querySelectorAll: () => [],
    querySelector: (selector) => (selector === '.tab-btn.active' ? activeTab : null),
    getElementById: (id) => (id === 'admin-only' ? panel : { style: {} }),
    addEventListener: (type, listener) => { listeners[type] = listener; },
  };
  let peopleLoads = 0;
  globalThis.window = { adminFetchPeople: () => { peopleLoads += 1; } };
  return { panel, listeners, peopleLoads: () => peopleLoads };
}

let runs = 0;
async function openDashboard({ roles, springEnabled = true }) {
  const page = fakePage();
  const spring = fakeSpring(roles);
  globalThis.fetch = spring.fetch;
  // The comment makes each import a new module, so the layout's script runs again.
  await import(moduleUrl(`${dashboardScript(springEnabled)}\n// run ${runs++}`));
  await page.listeners.DOMContentLoaded();
  return { shown: page.panel.style.display === 'block', peopleLoads: page.peopleLoads(), requests: spring.requests };
}

test('a teacher sees the evaluation panel and its people list loads', async () => {
  const dashboard = await openDashboard({ roles: ['ROLE_USER', 'ROLE_TEACHER'] });
  assert.equal(dashboard.shown, true);
  assert.equal(dashboard.peopleLoads, 1);
});

test('an admin sees the evaluation panel', async () => {
  const dashboard = await openDashboard({ roles: ['ROLE_ADMIN'] });
  assert.equal(dashboard.shown, true);
  assert.equal(dashboard.peopleLoads, 1);
});

test('a student does not see the evaluation panel', async () => {
  const dashboard = await openDashboard({ roles: ['ROLE_USER', 'ROLE_STUDENT'] });
  assert.equal(dashboard.shown, false);
  assert.equal(dashboard.peopleLoads, 0);
});

test('a signed-out visitor does not see the evaluation panel', async () => {
  const dashboard = await openDashboard({ roles: null });
  assert.equal(dashboard.shown, false);
  assert.equal(dashboard.peopleLoads, 0);
});

test('the check asks the same Spring route as the Submissions page', async () => {
  const dashboard = await openDashboard({ roles: ['ROLE_TEACHER'] });
  assert.deepEqual(dashboard.requests, [`${JAVA_URI}/api/assignment-submission-view/user-info`]);
});

test('a Flask-only site does not ask Spring', async () => {
  const dashboard = await openDashboard({ roles: ['ROLE_TEACHER'], springEnabled: false });
  assert.deepEqual(dashboard.requests, []);
  assert.equal(dashboard.shown, false);
});
