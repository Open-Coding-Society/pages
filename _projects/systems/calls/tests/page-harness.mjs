// The call page's test harness: the page on the Messages system's fake DOM, a fake Galène, a
// scripted Spring and hand-run timers, with the finders the page tests share.
import assert from 'node:assert/strict';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallPage } from '../js/call-page.js';
import { allowPlayback, createFakeGalene } from './fake-galene.mjs';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';

export const ROOM = Object.freeze({ id: 7, state: 'IDLE', title: 'Team Turing', contextType: 'GROUP', contextKey: '12', purpose: 'meeting', participantCount: 0, paused: false });
export const TOKEN = Object.freeze({ url: 'ws://localhost:8443/ws', group: 'ocs/call-7', token: 'pass', expiresIn: 60, canModerate: false });
export const TEACHER = ['ROLE_TEACHER'];
export const ME = Object.freeze({ 'me-id': { name: 'Me Myself', roles: [], paused: false } });

// Each answer in a list is used once, then the last one repeats.
export function spring(overrides = {}) {
  const queues = Object.fromEntries(Object.entries(overrides).map(([key, value]) => [key, [].concat(value)]));
  return (method, path) => {
    const key = `${method} ${path}`;
    if (queues[key]) {
      const queue = queues[key];
      const next = queue.length > 1 ? queue.shift() : queue[0];
      return typeof next === 'function' ? next() : next;
    }
    if (key === 'POST /api/calls') return answer(200, ROOM);
    if (key === 'GET /api/calls/settings') return answer(200, { media: 'galene', mediaConfigured: true, features: {} });
    if (key === 'POST /api/calls/7/token') return answer(200, TOKEN);
    if (key === 'POST /api/calls/relay') return answer(204);
    if (method === 'POST' && path.startsWith('/api/calls/7/')) return answer(204);
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

export const moderator = (overrides = {}) => spring({ 'POST /api/calls/7/token': answer(200, { ...TOKEN, canModerate: true }), ...overrides });

export function fakeEmbed() {
  const mounts = [];
  const mount = (kind) => async (element, options) => {
    const handle = { kind, element, options, destroyed: false, state: 'ready' };
    handle.destroy = () => { handle.destroyed = true; };
    mounts.push(handle);
    return handle;
  };
  return { mountGroupChat: mount('group'), mountConversation: mount('dm'), mounts };
}

export function manualTimers() {
  const pending = new Map();
  let next = 0;
  return {
    set: (fn, ms) => { next += 1; pending.set(next, { fn, ms }); return next; },
    clear: (id) => { pending.delete(id); },
    pending,
    async runAll() {
      const due = [...pending.entries()];
      pending.clear();
      due.forEach(([, { fn }]) => fn());
      await settle();
      await settle();
    },
  };
}

export async function open({
  search = '?group=12', springEnabled = true, failures, holdDevices = false, holdJoins = false, routes = spring(), canShare = true, embed = fakeEmbed(), strings = readStrings(),
  motion = null, windowTarget = null, deviceList = null, userAgent = '', MutationObserver = null, now = null, teamsUrl = null, upcomingUrl = null,
  registry = readRegistry(), importModule = sourceModule, records = null,
} = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ failures, holdDevices, holdJoins });
  allowPlayback(document, kit.galene);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const timers = manualTimers();
  let loads = 0;
  const mediaDevices = canShare ? { ...kit.devices } : { getUserMedia: kit.devices.getUserMedia };
  if (deviceList) mediaDevices.enumerateDevices = async () => deviceList;
  const page = new CallPage({
    root,
    strings,
    config: { ...CONFIG, springEnabled },
    richText: { renderRichMessage() {}, createRichComposer() {} },
    embed,
    search,
    navigator: { mediaDevices, userAgent },
    loadGalene: async () => { loads += 1; return kit.ServerConnection; },
    MediaStream: kit.MediaStream,
    fetch: scripted.fetch,
    timers,
    registry,
    ...(importModule ? { importModule } : {}),
    motion,
    ...(windowTarget ? { windowTarget } : {}),
    ...(MutationObserver ? { MutationObserver } : {}),
    ...(now ? { now } : {}),
    teamsUrl,
    upcomingUrl,
    records,
  });
  // CallPage.start is `new` and then begin(); a test with held devices needs the page while
  // begin() still waits for them.
  const begun = page.begin();
  if (!holdDevices) await begun;
  await settle();
  const reasons = Object.fromEntries(readRegistry().reasons.map(({ entry }) => [entry.code, entry]));
  return { page, begun, root, galene: kit.galene, calls: scripted.calls, loads: () => loads, embed, timers, t: strings.text, strings, reasons };
}

export const hook = (root, name) => root.querySelector(`[data-call="${name}"]`);

// A registered module's published path (assets/js/projects/calls/x.js) read from its source in js/,
// so other systems' panels in this system's data/ load in page tests the way the site loads them.
export const sourceModule = (url) => {
  const published = /\/assets\/js\/projects\/calls\/([a-z0-9-]+\.js)$/.exec(String(url));
  return import(published ? new URL(`../js/${published[1]}`, import.meta.url).href : url);
};
export const sc = (env) => env.galene.connections.at(-1);
export const cameraUp = (env) => Object.values(sc(env).up).find((c) => c.label === 'camera');

export async function click(element) {
  assert.ok(element, 'the button is on the page');
  element.click();
  await settle();
  await settle();
}

// Join, and Spring names you, as CallDirectory does once Galène lets you in.
export async function joinCall(options = {}) {
  const env = await open(options);
  await click(hook(env.root, 'join'));
  sc(env).list({ ...ME });
  await settle();
  return env;
}

// Each person's tile on the stage: the grammar's pane, named by whose it is.
export const cells = (root) => hook(root, 'cells')?.querySelectorAll('figure.ocs__pane') ?? [];
// A person's cell on the stage (People's buttons carry data-identity too).
export const cellOf = (root, identity) => hook(root, 'cells')?.querySelector(`[data-identity="${identity}"]`) ?? null;
// A pill's words, as read aloud (an icon pill has a space after its icon).
export const pills = (element) => element.querySelectorAll('.ocs__status-pill').map((pill) => pill.textContent.trim());
export const callouts = (root) => root.querySelectorAll('.ocs__callout').map((callout) => callout.textContent);
export const roomWith = (participantCount, paused = false) => answer(200, { ...ROOM, state: 'LIVE', participantCount, paused });
export const tokenAsks = (env) => env.calls.filter((c) => c.path === '/api/calls/7/token').length;
