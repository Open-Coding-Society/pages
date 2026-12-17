// StationRequest: the student TV station in a group's call (UI-DIRECTION 6.14). A student asks a
// teacher to put a card or their screen on the school's TVs and sees the request's state; nothing goes
// on without a teacher's approval, and a screen goes only when the student presses Share my screen.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallRegistry } from '../js/call-registry.js';
import { CallRoom } from '../js/call-room.js';
import { CallsApi } from '../js/calls-api.js';
import { StationRequest } from '../js/station-request.js';
import { createFakeGalene, mediaError } from './fake-galene.mjs';
import { answer, CONFIG, readRegistry, scriptedFetch } from './helpers.mjs';

const entry = readRegistry().call_panels.find((item) => item.id === 'station').entry;
const say = entry.text;
const T0 = Date.parse('2026-12-16T18:00:00Z');
const iso = (ms) => new Date(T0 + ms).toISOString();
const ID = 'RRRRRRRRRRRRRRRR';

function request(overrides = {}) {
  return {
    id: ID, kind: 'CARD', title: 'Bake sale', card: { title: 'Bake sale', body: 'Friday at lunch' }, minutes: 2, screens: 'SCHOOL', state: 'WAITING',
    groupId: 12, group: 'Team Vega', requester: 'Ada', courses: ['CSA'], createdAt: iso(0), broadcastId: null, startsAt: null, ...overrides,
  };
}

function fakeMotion() {
  const pollers = [];
  class Poller {
    constructor(fn, options) {
      this.fn = fn;
      this.options = options;
      pollers.push(this);
    }

    start() { this.running = true; this.fn(); }

    stop() { this.running = false; }

    at() {}
  }
  return {
    pollers,
    Poller,
    Motion: { reduced: false, transition: (update) => { update(); return Promise.resolve(); } },
    Feedback: {
      pending(button, label) {
        const before = button.textContent;
        button.textContent = label;
        button.disabled = true;
        return () => { button.textContent = before; button.disabled = false; };
      },
    },
  };
}

async function mount({ media = 'galene', mine = [], routes = {}, failures = {} } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const kit = createFakeGalene({ failures });
  const state = { mine };
  const scripted = scriptedFetch(CONFIG.javaURI, (method, path, call) => {
    const key = `${method} ${path}`;
    if (routes[key]) return routes[key](call, state);
    if (key === 'GET /api/calls/broadcasts/requests/mine') return answer(200, { serverTime: iso(0), requests: state.mine });
    return answer(404, { reason: 'BROADCAST_NOT_FOUND' });
  });
  const motion = fakeMotion();
  // The call page's share-only connection (CallSession.panelContext): on Galène, a second CallRoom
  // that joins with the pass it is given and sends only the screen.
  const openShareOnly = async (stream, pass) => {
    const share = new CallRoom({ ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: null, onChange: () => {}, share: stream });
    await share.connect(pass.url, pass.group, pass.token);
    return share;
  };
  const settings = { value: (key) => ({ 'broadcasts.station-enabled': true, 'broadcasts.title-length': 40, 'broadcasts.card-length': 90, 'broadcasts.station-max-minutes': 10 })[key] ?? null };
  const handle = StationRequest.mount(slot, {
    baseurl: '', api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }),
    room: { id: 41, canModerate: false, media, purpose: 'meeting', contextType: 'GROUP', contextKey: '12', title: 'Team Vega' },
    settings, entry, text: say, motion, navigator: { mediaDevices: kit.devices }, MediaStream: kit.MediaStream, openShareOnly,
  });
  await settle();
  await settle();
  return { slot, handle, kit, calls: scripted.calls, state, motion };
}

const hook = (root, name) => root.querySelector(`[data-station="${name}"]`);
const posts = (calls, path) => calls.filter((call) => call.method === 'POST' && call.path === path);
function type(field, value) {
  field.value = value;
  field.dispatchEvent(new Event('input'));
}
function choose(field, value) {
  field.value = value;
  field.dispatchEvent(new Event('change'));
}
async function click(element) {
  element.click();
  await settle();
  await settle();
}

test('the registry shows the station to students in a group\'s call when the station is on', () => {
  const registry = CallRegistry.from({ call_panels: readRegistry().call_panels });
  const on = { value: (key) => key === 'broadcasts.station-enabled' };
  const who = (over) => ({ canModerate: false, roles: ['ROLE_STUDENT'], media: 'mesh', settings: on, purpose: 'meeting', contextType: 'GROUP', ...over });
  const shown = (over) => registry.for('call_panels', who(over)).some((item) => item.id === 'station');
  assert.equal(shown({}), true, 'a card works under mesh too');
  assert.equal(shown({ contextType: 'COURSE' }), false, 'only a group\'s call');
  assert.equal(shown({ roles: ['ROLE_MENTOR'] }), false, 'never a mentor');
  assert.equal(shown({ settings: { value: () => false } }), false, 'only with the station on');
});

test('the form asks what to show, its title, how long and where, and stays off until it has a title', async () => {
  const { slot } = await mount();
  assert.equal(slot.querySelector('h3').textContent, say.station_title);
  assert.equal(hook(slot, 'kind-CARD').getAttribute('aria-pressed'), 'true');
  assert.equal(hook(slot, 'send').disabled, true);
  assert.equal(hook(slot, 'why').textContent, say.station_why_title);
  type(hook(slot, 'title'), 'Bake sale');
  assert.equal(hook(slot, 'title-count').textContent, '9/40');
  assert.equal(hook(slot, 'send').disabled, false);
  assert.equal(hook(slot, 'body').getAttribute('rows'), '3', 'a whole line shows in the call\'s narrow aside');
  type(hook(slot, 'body'), 'x'.repeat(91));
  assert.equal(hook(slot, 'send').disabled, true);
  assert.equal(hook(slot, 'why').textContent, say.station_why_long);
});

test('asking sends the segment for this group, then shows it waiting with Take it back', async () => {
  const { slot, calls, state } = await mount({
    routes: { 'POST /api/calls/broadcasts/requests': (call, current) => { current.mine = [request()]; return answer(200, { serverTime: iso(0), request: request(), broadcast: null }); } },
  });
  type(hook(slot, 'title'), 'Bake sale');
  type(hook(slot, 'body'), 'Friday at lunch');
  choose(hook(slot, 'minutes'), '5');
  choose(hook(slot, 'where'), 'COURSE');
  await click(hook(slot, 'send'));
  assert.deepEqual(posts(calls, '/api/calls/broadcasts/requests')[0].body, {
    groupId: 12, kind: 'CARD', title: 'Bake sale', card: { title: 'Bake sale', body: 'Friday at lunch' }, minutes: 5, screens: 'COURSE',
  });
  assert.equal(hook(slot, 'state').textContent, say.states.WAITING);
  assert.equal(hook(slot, 'line').textContent, say.station_waiting);
  assert.ok(hook(slot, 'take-back'));
  assert.equal(state.mine.length, 1);
});

test('the request\'s state follows Spring: approved, on air, then off the TVs, and Ask for another goes back to the form', async () => {
  const env = await mount({ mine: [request()] });
  const poll = async (over) => {
    env.state.mine = [request(over)];
    await env.motion.pollers.at(-1).fn();
    await settle();
  };
  assert.equal(hook(env.slot, 'line').textContent, say.station_waiting, 'a waiting request from before is picked up');
  await poll({ state: 'APPROVED', broadcastId: 'BBBBBBBBBBBBBBBB', startsAt: iso(6500) });
  assert.equal(hook(env.slot, 'line').textContent, say.station_approved);
  await poll({ state: 'LIVE', broadcastId: 'BBBBBBBBBBBBBBBB', startsAt: iso(6500) });
  assert.equal(hook(env.slot, 'line').textContent, say.station_live);
  assert.ok(hook(env.slot, 'state').classList.contains('ocs__status-pill--good'));
  await poll({ state: 'ENDED', broadcastId: 'BBBBBBBBBBBBBBBB' });
  assert.equal(hook(env.slot, 'line').textContent, say.station_ended);
  assert.equal(env.motion.pollers.at(-1).running, false, 'nothing more to follow');
  await click(hook(env.slot, 'again'));
  assert.ok(hook(env.slot, 'send'));
});

test('a declined request says so', async () => {
  const env = await mount({ mine: [request()] });
  env.state.mine = [request({ state: 'DECLINED' })];
  await env.motion.pollers.at(-1).fn();
  await settle();
  assert.equal(hook(env.slot, 'line').textContent, say.station_declined);
  assert.ok(hook(env.slot, 'state').classList.contains('ocs__status-pill--bad'));
});

test('Take it back cancels the request', async () => {
  const { slot, calls } = await mount({
    mine: [request()],
    routes: { [`POST /api/calls/broadcasts/requests/${ID}/cancel`]: () => answer(200, { serverTime: iso(0), request: request({ state: 'CANCELLED' }), broadcast: null }) },
  });
  await click(hook(slot, 'take-back'));
  assert.equal(posts(calls, `/api/calls/broadcasts/requests/${ID}/cancel`).length, 1);
  assert.equal(hook(slot, 'line').textContent, say.station_cancelled);
});

test('an old request that is over doesn\'t greet the student: the form does', async () => {
  const { slot } = await mount({ mine: [request({ state: 'ENDED' })] });
  assert.ok(hook(slot, 'send'));
});

test('under mesh, the screen choice says it needs the media server and can\'t be picked', async () => {
  const { slot } = await mount({ media: 'mesh' });
  const screen = hook(slot, 'kind-SCREEN');
  assert.equal(screen.getAttribute('aria-disabled'), 'true');
  assert.ok(screen.textContent.includes(say.needs_media_server));
  await click(screen);
  assert.equal(hook(slot, 'kind-SCREEN').getAttribute('aria-pressed'), 'false');
  assert.equal(hook(slot, 'kind-CARD').getAttribute('aria-pressed'), 'true');
});

test('a screen segment still waiting for a teacher offers no Share: nothing goes out before approval', async () => {
  const waiting = request({ kind: 'SCREEN', card: null, title: 'Robot arm demo' });
  const { slot, kit } = await mount({ mine: [waiting] });
  assert.equal(hook(slot, 'share'), null);
  assert.equal(hook(slot, 'line').textContent, say.station_waiting);
  assert.equal(kit.galene.connections.length, 0);
});

test('when the segment ends, the shared screen stops and the connection closes', async () => {
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-BBBBBBBBBBBBBBBB', token: 'segment-token', expiresIn: 60 };
  const live = request({ kind: 'SCREEN', card: null, state: 'LIVE', broadcastId: 'BBBBBBBBBBBBBBBB', startsAt: iso(6500) });
  const env = await mount({ mine: [live], routes: { [`POST /api/calls/broadcasts/requests/${ID}/pass`]: () => answer(200, pass) } });
  await click(hook(env.slot, 'share'));
  await settle();
  assert.equal(env.motion.pollers.at(-1).options.document, null, 'it keeps asking in a hidden tab while the screen is on');
  env.state.mine = [request({ ...live, state: 'ENDED' })];
  await env.motion.pollers.at(-1).fn();
  await settle();
  assert.equal(env.kit.galene.connections[0].socket, null);
  assert.equal(env.kit.galene.screens[0].stopped, true);
  assert.equal(hook(env.slot, 'line').textContent, say.station_ended);
});

test('the browser\'s Stop sharing takes the segment back', async () => {
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-BBBBBBBBBBBBBBBB', token: 'segment-token', expiresIn: 60 };
  const live = request({ kind: 'SCREEN', card: null, state: 'LIVE', broadcastId: 'BBBBBBBBBBBBBBBB', startsAt: iso(6500) });
  const { slot, calls, kit } = await mount({
    mine: [live],
    routes: {
      [`POST /api/calls/broadcasts/requests/${ID}/pass`]: () => answer(200, pass),
      [`POST /api/calls/broadcasts/requests/${ID}/cancel`]: () => answer(200, { serverTime: iso(0), request: request({ ...live, state: 'ENDED' }), broadcast: null }),
    },
  });
  await click(hook(slot, 'share'));
  await settle();
  kit.galene.screens[0].end();
  await settle();
  await settle();
  assert.equal(posts(calls, `/api/calls/broadcasts/requests/${ID}/cancel`).length, 1);
  assert.equal(hook(slot, 'line').textContent, say.station_ended);
});

test('an approved screen segment waits for the student\'s Share, then sends their screen with the segment\'s pass', async () => {
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-BBBBBBBBBBBBBBBB', token: 'segment-token', expiresIn: 60, canModerate: false, media: 'galene' };
  const approved = request({ kind: 'SCREEN', card: null, title: 'Robot arm demo', state: 'APPROVED', broadcastId: 'BBBBBBBBBBBBBBBB', startsAt: iso(6500) });
  const { slot, calls, kit } = await mount({ mine: [approved], routes: { [`POST /api/calls/broadcasts/requests/${ID}/pass`]: () => answer(200, pass) } });
  assert.equal(hook(slot, 'line').textContent, say.station_approved_screen);
  assert.equal(kit.galene.connections.length, 0, 'nothing is shared before the student says so');
  await click(hook(slot, 'share'));
  await settle();
  assert.equal(posts(calls, `/api/calls/broadcasts/requests/${ID}/pass`).length, 1);
  const sc = kit.galene.connections[0];
  assert.equal(sc.sent.find((message) => message.type === 'join').token, 'segment-token');
  assert.equal(Object.values(sc.up)[0].label, 'screenshare');
  assert.equal(hook(slot, 'line').textContent, say.station_sharing);
});

test('a share the browser refuses says so and offers the button again', async () => {
  const approved = request({ kind: 'SCREEN', card: null, state: 'APPROVED', broadcastId: 'BBBBBBBBBBBBBBBB', startsAt: iso(6500) });
  const { slot, calls } = await mount({ mine: [approved], failures: { screen: mediaError('NotAllowedError') } });
  await click(hook(slot, 'share'));
  assert.equal(hook(slot, 'line').textContent, say.station_share_blocked);
  assert.ok(hook(slot, 'share'));
  assert.equal(posts(calls, `/api/calls/broadcasts/requests/${ID}/pass`).length, 0);
});

test('a title stays text', async () => {
  const sneaky = '<img src=x onerror=alert(1)>';
  const { slot } = await mount({ mine: [request({ title: sneaky, card: { title: sneaky, body: sneaky } })] });
  assert.equal(slot.querySelectorAll('img').length, 0);
  assert.ok(slot.textContent.includes(sneaky));
});

test('a refusal says why under the button, in the station\'s own words for the reasons a student can meet', async () => {
  const cases = [
    [400, 'BAD_BROADCAST', say.station_refused_bad],
    [403, 'NOT_ALLOWED', say.station_refused_member],
    [404, 'BROADCASTS_OFF', say.station_off],
    [503, 'UNAVAILABLE', say.station_failed],
  ];
  for (const [status, reason, words] of cases) {
    const { slot } = await mount({ routes: { 'POST /api/calls/broadcasts/requests': () => answer(status, { reason }) } });
    type(hook(slot, 'title'), 'Bake sale');
    await click(hook(slot, 'send'));
    assert.equal(hook(slot, 'why').textContent, words, reason);
    assert.equal(hook(slot, 'send').disabled, false);
  }
});

test('a screen segment on air with no screen from this page (not shared yet, or the page was reloaded) asks for it', async () => {
  const live = request({ kind: 'SCREEN', card: null, title: 'Robot arm demo', state: 'LIVE', broadcastId: 'BBBBBBBBBBBBBBBB', startsAt: iso(-30000) });
  const { slot } = await mount({ mine: [live] });
  assert.equal(hook(slot, 'line').textContent, say.station_share_now);
  assert.ok(hook(slot, 'share'), 'Share my screen puts it back');
});

test('destroy stops following the request and lets go of a shared screen', async () => {
  const pass = { url: 'wss://galene.test/ws', group: 'ocs/tv-BBBBBBBBBBBBBBBB', token: 'segment-token', expiresIn: 60 };
  const approved = request({ kind: 'SCREEN', card: null, state: 'APPROVED', broadcastId: 'BBBBBBBBBBBBBBBB', startsAt: iso(6500) });
  const { slot, handle, kit, motion } = await mount({ mine: [approved], routes: { [`POST /api/calls/broadcasts/requests/${ID}/pass`]: () => answer(200, pass) } });
  await click(hook(slot, 'share'));
  await settle();
  handle.destroy();
  assert.equal(motion.pollers.every((poller) => !poller.running), true);
  assert.equal(kit.galene.connections[0].socket, null, 'the share-only connection closed');
  assert.equal(kit.galene.screens[0].stopped, true);
});
