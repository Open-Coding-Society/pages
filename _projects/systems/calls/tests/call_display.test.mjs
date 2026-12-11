// The room display (/calls/display/, js/call-display.js) on the Messages system's fake DOM, with a
// fake Galène and a scripted Spring: who may open it, the room's Coming up while nothing is picked,
// the share a teacher picks, full screen and sound from one click, and coming back by itself after
// the call ends or the connection drops.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallDisplay } from '../js/call-display.js';
import { createFakeGalene } from './fake-galene.mjs';
import { CONFIG, answer, readStrings, scriptedFetch } from './helpers.mjs';

const ROOM = Object.freeze({ id: 7, state: 'IDLE', title: 'Team Turing', contextType: 'GROUP', contextKey: '12', purpose: 'meeting', participantCount: 0, paused: false });
const PASS = Object.freeze({ url: 'ws://localhost:8443/ws', group: 'ocs/call-7', token: 'watch-pass', expiresIn: 60, canModerate: false });

// Each answer in a list is used once, then the last one repeats.
function spring(overrides = {}) {
  const queues = Object.fromEntries(Object.entries(overrides).map(([key, value]) => [key, [].concat(value)]));
  return (method, path) => {
    const key = `${method} ${path}`;
    if (queues[key]) {
      const queue = queues[key];
      const next = queue.length > 1 ? queue.shift() : queue[0];
      return typeof next === 'function' ? next() : next;
    }
    if (key === 'POST /api/calls') return answer(200, ROOM);
    if (key === 'POST /api/calls/7/display') return answer(200, PASS);
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

function manualTimers() {
  const pending = new Map();
  let next = 0;
  return {
    set: (fn, ms) => { next += 1; pending.set(next, { fn, ms }); return next; },
    clear: (id) => { pending.delete(id); },
    pending,
    async runAll() {
      const due = [...pending.values()];
      pending.clear();
      due.forEach(({ fn }) => fn());
      await settle();
      await settle();
    },
  };
}

async function open({ search = '?group=12', springEnabled = true, routes = spring(), failures } = {}) {
  const { document } = installFakeDom();
  const kit = createFakeGalene({ failures, identity: 'display-id' });
  const root = document.createElement('section');
  const fullscreens = [];
  root.requestFullscreen = async () => { fullscreens.push(root); };
  // The include's Coming up bar, as display.md puts it beside the page: a plain wrapper, hidden.
  const ticker = document.createElement('div');
  ticker.setAttribute('hidden', '');
  ticker.appendChild(document.createElement('div')).setAttribute('data-ocs-calendar-ticker', '');
  document.body.append(root, ticker);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const timers = manualTimers();
  let loads = 0;
  const strings = readStrings();
  const display = new CallDisplay({
    root,
    ticker,
    strings,
    config: { ...CONFIG, springEnabled },
    search,
    loadGalene: async () => { loads += 1; return kit.ServerConnection; },
    fetch: scripted.fetch,
    timers,
    document,
  });
  await display.begin();
  await settle();
  await settle();
  return {
    display, root, ticker, document, galene: kit.galene, calls: scripted.calls, timers, fullscreens, strings, t: strings.text, loads: () => loads,
  };
}

const hook = (root, name) => root.querySelector(`[data-call="${name}"]`);
const sc = (env) => env.galene.connections.at(-1);
const callouts = (root) => root.querySelectorAll('.ocs__callout').map((callout) => callout.textContent);
const asked = (env, path) => env.calls.filter((call) => call.method === 'POST' && call.path === path).length;
const video = (env) => hook(env.root, 'display-video');

// Spring marks whose share is on the display (CallDirectory's onDisplay) and Galène hands it on.
function share(env, identity = 'ada-id', name = 'Ada') {
  const id = sc(env).someoneJoins({ identity, name, camera: false, microphone: false });
  return { id, share: sc(env).offer(id, 'screenshare', ['video', 'audio']) };
}
const pick = (env, identity) => sc(env).list(Object.fromEntries(Object.entries(sc(env).people)
  .map(([who, entry]) => [who, { ...entry, onDisplay: who === identity }])));

test('a Flask-only site sends nothing to Spring and says calls are off', async () => {
  const env = await open({ springEnabled: false });
  assert.equal(env.display.state, 'unavailable');
  assert.equal(env.calls.length, 0);
  assert.equal(env.loads(), 0);
  assert.deepEqual(callouts(env.root), [env.t.turned_off]);
});

test('a link to no group or course, or to a DM, says what a room display is for', async () => {
  for (const search of ['', '?dm=34', '?group=0']) {
    const env = await open({ search });
    assert.equal(env.display.state, 'no-room', search);
    assert.equal(env.calls.length, 0, search);
    assert.deepEqual(callouts(env.root), [env.t.display_no_room], search);
  }
});

test('signed out it says to sign in as a teacher, and never loads Galène', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls': answer(401, {}) }) });
  assert.equal(env.display.state, 'signed-out');
  assert.deepEqual(callouts(env.root), [env.t.display_signed_out]);
  assert.equal(hook(env.root, 'sign-in').getAttribute('href'), '/login');
  assert.equal(env.loads(), 0);
});

test('only a teacher gets a display: anyone else is told so and never joins', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls/7/display': answer(403, { reason: 'NOT_A_MODERATOR' }) }) });
  assert.equal(env.display.state, 'refused');
  assert.deepEqual(callouts(env.root), [env.t.display_teacher_only]);
  assert.equal(env.galene.connections.length, 0);
  assert.equal(env.timers.pending.size, 0, 'it doesn\'t ask again');
});

test('someone outside the group is told only members can join', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls': answer(403, { reason: 'NOT_A_MEMBER' }) }) });
  assert.equal(env.display.state, 'refused');
  assert.deepEqual(callouts(env.root), [env.t.not_a_member]);
});

test('a teacher\'s display opens the group\'s room, joins with the display\'s pass and waits for a pick', async () => {
  const env = await open();
  assert.deepEqual(env.calls[0].body, { contextType: 'GROUP', contextKey: '12' });
  assert.equal(asked(env, '/api/calls/7/display'), 1);
  assert.equal(sc(env).sent[0].token, 'watch-pass');
  assert.equal(env.display.state, 'watching');
  assert.equal(env.root.querySelector('h1').textContent, 'Team Turing');
  assert.deepEqual(callouts(env.root), [env.t.display_idle]);
  assert.equal(video(env).hidden, true);
  assert.ok(env.root.contains(env.ticker), 'the Coming up bar is on the display');
  assert.equal(env.ticker.hidden, false);
  assert.equal(hook(env.root, 'display-idle').hidden, false);
  // [hidden] only hides an element that sets no display of its own, as a plain <div> doesn't.
  assert.equal(hook(env.root, 'display-idle').className, '');
});

test('a course\'s display opens the course\'s room', async () => {
  const env = await open({ search: '?course=csa' });
  assert.deepEqual(env.calls[0].body, { contextType: 'COURSE', contextKey: 'CSA' });
});

test('the share a teacher picks fills the display, with whose it is; taking it off brings back Coming up', async () => {
  const env = await open();
  const { share: ada } = share(env);
  await settle();
  assert.equal(video(env).hidden, true, 'nothing until a teacher picks');
  pick(env, 'ada-id');
  await settle();
  assert.equal(video(env).hidden, false);
  assert.equal(video(env).srcObject, ada.stream);
  assert.equal(video(env).getAttribute('aria-label'), 'Ada’s screen');
  assert.equal(hook(env.root, 'display-showing').textContent, 'Ada’s screen');
  assert.equal(hook(env.root, 'display-idle').hidden, true);

  pick(env, null);
  await settle();
  assert.equal(video(env).hidden, true);
  assert.equal(video(env).srcObject, null);
  assert.equal(hook(env.root, 'display-showing'), null);
  assert.equal(hook(env.root, 'display-idle').hidden, false);
});

test('one click goes full screen and turns on the shared screen\'s sound', async () => {
  const env = await open();
  assert.equal(video(env).muted, true, 'a page may only start a video muted');
  hook(env.root, 'fullscreen').click();
  await settle();
  assert.deepEqual(env.fullscreens, [env.root]);
  assert.equal(video(env).muted, false);
  // The button goes while the display is full screen, and comes back after. It is taken out, not
  // hidden: ocs__btn sets display, which beats the hidden attribute.
  env.document.fullscreenElement = env.root;
  env.document.dispatchEvent({ type: 'fullscreenchange' });
  assert.equal(hook(env.root, 'fullscreen'), null);
  env.document.fullscreenElement = null;
  env.document.dispatchEvent({ type: 'fullscreenchange' });
  assert.ok(hook(env.root, 'fullscreen'));
});

test('a share picked while the display is full screen still shows whose it is', async () => {
  const env = await open();
  hook(env.root, 'fullscreen').click();
  env.document.fullscreenElement = env.root;
  env.document.dispatchEvent({ type: 'fullscreenchange' });
  share(env);
  pick(env, 'ada-id');
  await settle();
  assert.equal(hook(env.root, 'display-showing').textContent, 'Ada’s screen');
  env.document.fullscreenElement = null;
  env.document.dispatchEvent({ type: 'fullscreenchange' });
  const row = hook(env.root, 'fullscreen').parentNode;
  assert.deepEqual(row.childNodes.map((node) => node.dataset.call), ['display-showing', 'fullscreen']);
});

test('when the call ends the display says so, keeps Coming up, and joins the room\'s next call', async () => {
  const env = await open();
  share(env);
  pick(env, 'ada-id');
  await settle();
  sc(env).kick('ENDED');
  await settle();
  assert.equal(env.display.state, 'waiting');
  assert.deepEqual(callouts(env.root), [env.t.display_ended]);
  assert.equal(video(env).hidden, true);
  assert.equal(video(env).srcObject, null);
  assert.equal(hook(env.root, 'display-idle').hidden, false);
  assert.deepEqual([...env.timers.pending.values()].map((timer) => timer.ms), [env.strings.display_retry_seconds * 1000]);
  await env.timers.runAll();
  assert.equal(asked(env, '/api/calls/7/display'), 2);
  assert.equal(env.galene.connections.length, 2);
  assert.equal(env.display.state, 'watching');
  assert.deepEqual(callouts(env.root), [env.t.display_idle]);
});

test('a dropped connection, or Spring asking it to come again, says so and comes back by itself', async () => {
  for (const lose of [(env) => sc(env).drop(), (env) => sc(env).kick('REJOIN')]) {
    const env = await open();
    lose(env);
    await settle();
    assert.deepEqual(callouts(env.root), [env.t.display_lost]);
    await env.timers.runAll();
    assert.equal(env.galene.connections.length, 2);
    assert.equal(env.display.state, 'watching');
  }
});

test('Spring or Galène not answering is tried again later, not given up on', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls/7/display': [answer(503, { reason: 'MEDIA_UNAVAILABLE' }), answer(200, PASS)] }) });
  assert.equal(env.display.state, 'waiting');
  assert.deepEqual(callouts(env.root), [env.t.unavailable]);
  assert.equal(env.galene.connections.length, 0);
  await env.timers.runAll();
  assert.equal(env.display.state, 'watching');

  const refused = await open({ failures: { join: 'not authorised' } });
  assert.equal(refused.display.state, 'waiting');
  assert.deepEqual(callouts(refused.root), [refused.t.unavailable]);
  assert.equal(refused.timers.pending.size, 1);
});

test('a room Spring can\'t open at first is tried again too', async () => {
  const env = await open({ routes: spring({ 'POST /api/calls': [answer(503, {}), answer(200, ROOM)] }) });
  assert.equal(env.display.state, 'waiting');
  assert.deepEqual(callouts(env.root), [env.t.unavailable]);
  await env.timers.runAll();
  assert.equal(env.display.state, 'watching');
  assert.equal(env.root.querySelectorAll('h1').length, 1, 'one page, not two');
});

test('leaving the page lets go of the call and stops asking', async () => {
  const env = await open();
  sc(env).drop();
  await settle();
  env.display.destroy();
  await settle();
  assert.equal(env.timers.pending.size, 0);
  const before = env.calls.length;
  await env.timers.runAll();
  assert.equal(env.calls.length, before);

  const watching = await open();
  watching.display.destroy();
  await settle();
  assert.equal(sc(watching).closes, 1);
  assert.equal(watching.root.childNodes.length, 0);
  assert.equal(watching.document.listeners.filter((l) => l.type === 'fullscreenchange').length, 0);
});

test('CallDisplay.start resolves with the display once it is watching', async () => {
  const { document } = installFakeDom();
  const kit = createFakeGalene();
  const root = document.createElement('section');
  const scripted = scriptedFetch(CONFIG.javaURI, spring());
  const display = await CallDisplay.start({
    root, strings: readStrings(), config: CONFIG, search: '?group=12', loadGalene: async () => kit.ServerConnection, fetch: scripted.fetch, document,
  });
  await settle();
  assert.equal(display.state, 'watching');
  display.destroy();
});
