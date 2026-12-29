// "Sync to Calendar" while the server can't be reached: the student is told to check the
// connection. A failed fetch used to count as an expired session and sent them to /login.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (name) => readFile(new URL(`../js/${name}`, import.meta.url), 'utf8');
const [api, orchestrator] = await Promise.all([read('CalendarApi.js'), read('calendar.js')]);

function load(fetch) {
  const seen = { alerts: [], visited: [], closed: 0, toasts: [] };
  const button = {};
  const run = new Function('fetch', 'seen', 'button', `
    const SITE_BASEURL = '';
    const window = { location: { set href(url) { seen.visited.push(url); } } };
    const document = { getElementById: () => button, querySelector: () => null };
    const alert = (text) => seen.alerts.push(text);
    const currentSyncModalData = { sprintKey: 'Sprint1', course: 'csa' };
    const getSelectedItems = () => [{ weekNum: 1, type: 'formative', title: 'Loops', url: '', priority: 'P2', customDate: '2026-08-17' }];
    const closeSelectiveSyncModal = () => { seen.closed += 1; };
    const showToastNotification = (text) => seen.toasts.push(text);
    const showDateStatus = () => {};
    const console = { log() {}, error() {} };
    ${api}
    ${orchestrator}
    loadApiConfig = async () => ({ javaURI: 'https://spring.test', fetchOptions: {} });
    return executeSelectiveSync;
  `)(fetch, seen, button);
  return { run, seen };
}

test('a server that cannot be reached is a connection problem, not a sign-out', async () => {
  const { run, seen } = load(async () => { throw new TypeError('Failed to fetch'); });
  await run();
  assert.deepEqual(seen.alerts, ['Cannot reach the server. Check your connection.']);
  assert.deepEqual(seen.visited, []);
  assert.equal(seen.closed, 0, 'the selection stays open to try again');
});

test('an expired session still goes to the login page', async () => {
  const { run, seen } = load(async () => ({ ok: false, status: 401 }));
  await run();
  assert.deepEqual(seen.visited, ['/login']);
});

test('a sync that works closes the modal', async () => {
  const { run, seen } = load(async () => ({ ok: true, status: 200 }));
  await run();
  assert.equal(seen.closed, 1);
  assert.deepEqual(seen.alerts, []);
});
