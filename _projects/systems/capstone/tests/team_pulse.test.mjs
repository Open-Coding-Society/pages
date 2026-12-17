// Pulse: the team's light for the day (Spring's andon routes). A student on the team or a teacher
// sets it with three signal buttons and a reason only teachers read; a mentor sees it; with calls
// off the section steps aside and asks nothing.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { Poller } from '../../../../assets/js/motion/poller.js';
import { AndonApi, PulseLights, SpringJson, TeamPulse } from '../js/team-pulse.js';
import { GROUP_ID, fakeMotion, fakeTimers, mentor, sectionContext, shown, teacher } from './team_room_fixtures.mjs';

const SPRING = 'http://spring.test';
const FETCH_OPTIONS = Object.freeze({ credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Origin': 'client' } });

const light = (overrides = {}) => ({
  groupId: GROUP_ID, team: 'OCS Comm and Cap', color: null, setAt: null, acknowledged: false,
  acknowledgedBy: null, acknowledgedAt: null, canSet: true, ...overrides,
});
const answer = (team = light(), extra = {}) => ({ serverTime: '2026-12-16T20:00:00Z', refreshSeconds: 15, course: null, canAcknowledge: false, teams: [team], ...extra });

/** Spring as a list of answers by "METHOD path"; every request is kept. */
function fakeSpring(routes = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const path = url.slice(SPRING.length);
    calls.push({ method, path, body: init.body === undefined ? undefined : JSON.parse(init.body), init });
    const route = routes[`${method} ${path}`];
    if (route === 'offline') throw new TypeError('Failed to fetch');
    const { status = 200, body = null } = (typeof route === 'function' ? route(calls.at(-1)) : route) ?? { status: 404, body: { reason: 'NOT_FOUND' } };
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { api: { javaURI: SPRING, fetchOptions: FETCH_OPTIONS, fetch }, calls };
}

function fullMotion(options) {
  const motion = fakeMotion(options);
  motion.calls.failed = [];
  motion.Feedback.failed = (control, { message, field } = {}) => {
    motion.calls.failed.push(message);
    control.setAttribute('data-state', 'failed');
    field?.setAttribute('aria-invalid', 'true');
    return () => control.removeAttribute('data-state');
  };
  motion.calls.nudged = [];
  motion.Feedback.nudge = element => { motion.calls.nudged.push(element); return null; };
  motion.Poller = Poller;
  return motion;
}

async function mount({ routes = { [`GET /api/andon?group=${GROUP_ID}`]: { body: answer() } }, overrides = {} } = {}) {
  installFakeDom();
  const spring = fakeSpring(routes);
  const timers = fakeTimers();
  const slot = document.createElement('div');
  const motion = overrides.motion ?? fullMotion();
  const context = sectionContext('pulse', { api: spring.api, callLink: {}, motion, timers, ...overrides });
  const section = TeamPulse.mount(slot, context);
  await settle();
  return { slot, context, section, spring, motion, timers };
}

const buttons = slot => slot.querySelectorAll('button.ocs__hub-card');
// A grammar class that lays an element out (ocs__field, ocs__stack, ocs__btn) outranks the hidden
// attribute's display: none, so the section hides plain wrappers, or lines with no layout of their own.
const hiddenButLaidOut = root => root.querySelectorAll('[hidden]').filter(node => node.className && node.className !== 'ocs__text');
const pressed = slot => buttons(slot).filter(button => button.getAttribute('aria-pressed') === 'true').map(button => shown(button));
const setButton = slot => slot.querySelectorAll('button').find(button => shown(button) === 'Set our light');
const reasonField = slot => slot.querySelector('textarea');
const status = slot => slot.querySelector('[role="status"]');

test('the lights are three shapes with a word each, and no light reads as an empty ring', () => {
  assert.deepEqual(PulseLights.COLORS, ['GREEN', 'YELLOW', 'RED']);
  assert.deepEqual(['GREEN', 'YELLOW', 'RED', null, 'PURPLE'].map(color => PulseLights.modifier(color)), ['go', 'soon', 'stop', 'off', 'off']);
  const words = { go: 'On track', soon: 'Stuck, can wait', stop: 'Blocked', unset: 'No light set' };
  assert.equal(PulseLights.word('RED', words), 'Blocked');
  assert.equal(PulseLights.word(null, words), 'No light set');
  // Blocked first, then stuck, then teams that set nothing, then on track.
  assert.deepEqual(['GREEN', null, 'RED', 'YELLOW'].sort((a, b) => PulseLights.rank(a) - PulseLights.rank(b)), ['RED', 'YELLOW', null, 'GREEN']);
});

test("a request with a body goes to Spring with the site's options, and a refusal reads as Spring's reason", async () => {
  const spring = fakeSpring({
    'PUT /api/andon/7': { body: light({ color: 'RED' }) },
    'GET /api/andon?group=7': { status: 403, body: { reason: 'NOT_ON_TEAM' } },
    'GET /api/andon?course=CSA': 'offline',
  });
  const saved = await AndonApi.setLight(spring.api, 7, { color: 'RED', reason: 'login broken' });
  assert.equal(saved.ok, true);
  assert.equal(saved.data.color, 'RED');
  const put = spring.calls[0];
  assert.equal(put.method, 'PUT');
  assert.deepEqual(put.body, { color: 'RED', reason: 'login broken' });
  assert.equal(put.init.credentials, 'include');
  assert.equal(put.init.headers['X-Origin'], 'client');
  assert.deepEqual(await AndonApi.read(spring.api, { group: 7 }), { ok: false, status: 403, data: { reason: 'NOT_ON_TEAM' }, reason: 'NOT_ON_TEAM' });
  assert.deepEqual(await AndonApi.read(spring.api, { course: 'CSA' }), { ok: false, status: 0, data: null, reason: '' });
  assert.equal(SpringJson.path('/api/andon', { course: 'C S', group: undefined }), '/api/andon?course=C%20S');
});

test('with calls off the section steps aside and asks Spring nothing', async () => {
  const { context, spring, slot } = await mount({ overrides: { callLink: null } });
  assert.equal(context.hidden, true);
  assert.equal(spring.calls.length, 0);
  assert.equal(shown(slot), '');
});

test("a student sees three signal buttons with their words, a labelled group and no light pressed until one is set", async () => {
  const { slot, spring } = await mount();
  assert.deepEqual(spring.calls.map(call => `${call.method} ${call.path}`), ['GET /api/andon?group=7']);
  const group = slot.querySelector('[role="group"]');
  assert.ok(group.classList.contains('ocs__hub-grid'));
  assert.ok(group.classList.contains('ocs__hub-grid--three'), 'three choices side by side, one column on a phone');
  assert.equal(group.getAttribute('aria-label'), 'Our light today');
  const top = slot.children;
  assert.ok(top.indexOf(status(slot)) < top.indexOf(group.closest('.ocs__field')), 'what the light is comes before changing it');
  const all = buttons(slot);
  assert.deepEqual(all.map(button => shown(button)), ['On track', 'Stuck, can wait', 'Blocked']);
  all.forEach(button => {
    // Real buttons, so Tab reaches each one and Enter or Space presses it.
    assert.equal(button.tagName, 'BUTTON');
    assert.equal(button.getAttribute('type'), 'button');
    assert.equal(button.getAttribute('aria-pressed'), 'false');
  });
  assert.deepEqual(all.map(button => button.querySelector('b').className), [
    'ocs__signal ocs__signal--go', 'ocs__signal ocs__signal--soon', 'ocs__signal ocs__signal--stop',
  ]);
  assert.equal(shown(status(slot)), 'No light set today.');
  assert.equal(setButton(slot).classList.contains('fill'), true);
});

test('the light the team set today is pressed, with when it was set', async () => {
  const { slot } = await mount({ routes: { 'GET /api/andon?group=7': { body: answer(light({ color: 'YELLOW', setAt: '2026-12-16T18:05:00Z' })) } } });
  assert.deepEqual(pressed(slot), ['Stuck, can wait']);
  assert.ok(buttons(slot)[1].classList.contains('ocs__hub-card--selected'));
  assert.equal(shown(status(slot)), 'Stuck, can wait since 10:05 AM.');
});

test('pressing a light answers at once; the reason box is for yellow and red, labelled with its hint', async () => {
  const { slot } = await mount();
  const field = reasonField(slot).closest('.ocs__field');
  const box = field.parentNode;
  assert.equal(box.className, '', 'a plain wrapper: ocs__field lays itself out, so hidden on it would show');
  assert.equal(box.hidden, true, 'nothing picked yet');
  buttons(slot)[2].click();
  assert.deepEqual(pressed(slot), ['Blocked']);
  assert.equal(box.hidden, false);
  const label = field.querySelector('label');
  assert.equal(shown(label), 'Why (only your teacher sees this)');
  assert.equal(label.getAttribute('for'), reasonField(slot).id);
  const hint = field.querySelector('small');
  assert.equal(reasonField(slot).getAttribute('aria-describedby'), hint.id);
  assert.equal(reasonField(slot).getAttribute('maxlength'), '200');
  buttons(slot)[0].click();
  assert.deepEqual(pressed(slot), ['On track']);
  assert.equal(box.hidden, true, 'green keeps no reason');
});

test('nothing the section hides carries a grammar class that would lay it out anyway', async () => {
  const student = await mount();
  assert.deepEqual(hiddenButLaidOut(student.slot), []);
  const watcher = await mount({
    routes: { 'GET /api/andon?group=7': { body: answer(light({ color: 'GREEN', setAt: '2026-12-16T18:05:00Z', canSet: false })) } },
    overrides: { viewer: mentor },
  });
  assert.deepEqual(hiddenButLaidOut(watcher.slot), []);
});

test('Set our light sends the colour and the reason, then says Set and keeps the light pressed', async () => {
  let sent = null;
  const { slot, spring, motion } = await mount({
    routes: {
      'GET /api/andon?group=7': { body: answer() },
      'PUT /api/andon/7': call => {
        sent = call.body;
        return { body: light({ color: 'RED', setAt: '2026-12-16T20:00:00Z' }) };
      },
    },
  });
  buttons(slot)[2].click();
  reasonField(slot).value = '  login broken  ';
  setButton(slot).click();
  assert.deepEqual(motion.calls.pending, ['Setting…'], 'the button waits on Spring');
  await settle();
  assert.deepEqual(sent, { color: 'RED', reason: 'login broken' });
  assert.deepEqual(motion.calls.done, ['Set']);
  assert.deepEqual(pressed(slot), ['Blocked']);
  assert.equal(reasonField(slot).value, '', 'the reason went to the teacher');
  assert.equal(shown(status(slot)), 'Blocked since 12:00 PM.');
  assert.equal(spring.calls.filter(call => call.method === 'PUT').length, 1);
});

test('green is sent without a reason, and Set with nothing picked asks for a light instead of sending', async () => {
  const { slot, spring, motion } = await mount({
    routes: { 'GET /api/andon?group=7': { body: answer() }, 'PUT /api/andon/7': { body: light({ color: 'GREEN' }) } },
  });
  setButton(slot).click();
  await settle();
  assert.equal(spring.calls.filter(call => call.method === 'PUT').length, 0);
  assert.deepEqual(motion.calls.failed, ['Pick a light first.']);
  buttons(slot)[0].click();
  setButton(slot).click();
  await settle();
  assert.deepEqual(spring.calls.find(call => call.method === 'PUT').body, { color: 'GREEN', reason: null });
});

test("when Spring can't set it a banner says so with Try again; the pick and the reason stay", async () => {
  let fails = true;
  const { slot, spring, motion } = await mount({
    routes: {
      'GET /api/andon?group=7': { body: answer() },
      'PUT /api/andon/7': () => (fails ? { status: 503, body: { reason: 'CALLS_UNAVAILABLE' } } : { body: light({ color: 'YELLOW', setAt: '2026-12-16T20:00:00Z' }) }),
    },
  });
  buttons(slot)[1].click();
  reasonField(slot).value = 'waiting on a review';
  setButton(slot).click();
  await settle();
  const banner = slot.querySelector('.ocs__banner--bad');
  assert.equal(banner.getAttribute('role'), 'status', 'a status, never an alert');
  assert.equal(shown(banner.querySelector('.ocs__banner-text')), "Couldn't set your light.");
  assert.deepEqual(motion.calls.failed, [], 'a server failure is not the person\'s input');
  assert.deepEqual(pressed(slot), ['Stuck, can wait']);
  assert.equal(reasonField(slot).value, 'waiting on a review');
  assert.equal(setButton(slot).disabled, false);
  fails = false;
  banner.querySelector('button').click();
  await settle();
  assert.deepEqual(spring.calls.filter(call => call.method === 'PUT').map(call => call.body), [
    { color: 'YELLOW', reason: 'waiting on a review' }, { color: 'YELLOW', reason: 'waiting on a review' },
  ]);
  assert.equal(slot.querySelector('.ocs__banner--bad'), null);
  assert.deepEqual(motion.calls.done, ['Set']);
});

test('a reason Spring finds too long gets its own words on the field', async () => {
  const { slot, motion } = await mount({
    routes: { 'GET /api/andon?group=7': { body: answer() }, 'PUT /api/andon/7': { status: 400, body: { reason: 'REASON_TOO_LONG' } } },
  });
  buttons(slot)[2].click();
  setButton(slot).click();
  await settle();
  assert.deepEqual(motion.calls.failed, ['Keep it under 200 characters.']);
  assert.equal(reasonField(slot).getAttribute('aria-invalid'), 'true');
});

test("a teacher's On my way shows on the team's light when the next read comes in", async () => {
  let current = answer(light({ color: 'RED', setAt: '2026-12-16T19:00:00Z' }));
  const { slot, timers } = await mount({ routes: { 'GET /api/andon?group=7': () => ({ body: current }) } });
  assert.equal(shown(status(slot)), 'Blocked since 11:00 AM.');
  current = answer(light({ color: 'RED', setAt: '2026-12-16T19:00:00Z', acknowledged: true, acknowledgedBy: 'Mr. Mortensen', acknowledgedAt: '2026-12-16T19:02:00Z' }));
  timers.tick(17000); // refreshSeconds (15) and its jitter
  await settle();
  assert.equal(shown(status(slot)), 'Blocked since 11:00 AM. Mr. Mortensen is on the way.');
});

test('a read that comes in while someone is choosing keeps their choice', async () => {
  let current = answer(light({ color: 'GREEN', setAt: '2026-12-16T19:00:00Z' }));
  const { slot, timers } = await mount({ routes: { 'GET /api/andon?group=7': () => ({ body: current }) } });
  buttons(slot)[2].click();
  current = answer(light({ color: 'YELLOW', setAt: '2026-12-16T19:30:00Z' }));
  timers.tick(17000);
  await settle();
  assert.deepEqual(pressed(slot), ['Blocked'], 'the unsent pick stays');
  assert.equal(shown(status(slot)), 'Stuck, can wait since 11:30 AM.', 'the saved light is what the line says');
});

test('a mentor sees the light as a signal and the line, with no buttons and no reason box', async () => {
  const { slot } = await mount({
    routes: { 'GET /api/andon?group=7': { body: answer(light({ color: 'YELLOW', setAt: '2026-12-16T18:05:00Z', canSet: false })) } },
    overrides: { viewer: mentor },
  });
  assert.equal(buttons(slot).length, 0);
  assert.equal(slot.querySelector('textarea'), null);
  const signal = slot.querySelector('p.ocs__signal');
  assert.equal(signal.className, 'ocs__signal ocs__signal--soon');
  assert.equal(shown(signal), 'Stuck, can wait');
  assert.ok(signal.parentNode.classList.contains('ocs__links'), 'in a row, so the signal keeps its own width');
  assert.equal(shown(status(slot)), 'Since 10:05 AM.', 'the signal says which light; the line says since when');
  assert.match(shown(slot), /Only the team's students and teachers set this light\./);
});

test('a teacher in the room reads the reason as text, never as markup', async () => {
  const reason = '<img src=x onerror="alert(1)">login broken';
  const { slot } = await mount({
    routes: { 'GET /api/andon?group=7': { body: answer(light({ color: 'RED', setAt: '2026-12-16T19:00:00Z', reason, setBy: 'Ana Student' }), { canAcknowledge: true }) } },
    overrides: { viewer: teacher },
  });
  assert.equal(slot.querySelector('img'), null);
  assert.match(shown(slot), /Reason: <img src=x onerror="alert\(1\)">login broken/);
});

test("when the light can't be read the section says so with Try again, which reads it again", async () => {
  let fails = true;
  const { slot, spring } = await mount({
    routes: { 'GET /api/andon?group=7': () => (fails ? { status: 500, body: null } : { body: answer(light({ color: 'GREEN', setAt: '2026-12-16T19:00:00Z' })) }) },
  });
  const banner = slot.querySelector('.ocs__banner--bad');
  assert.equal(shown(banner.querySelector('.ocs__banner-text')), "Couldn't load your light.");
  const retry = banner.querySelector('button');
  assert.equal(shown(retry), 'Try again');
  fails = false;
  retry.click();
  await settle();
  assert.equal(spring.calls.filter(call => call.method === 'GET').length, 2);
  assert.deepEqual(pressed(slot), ['On track']);
  assert.equal(slot.querySelector('.ocs__banner--bad'), null);
});

test('destroy stops the reads and empties the slot', async () => {
  const { section, slot, spring, timers } = await mount();
  section.destroy();
  timers.tick(60000);
  await settle();
  assert.equal(spring.calls.length, 1);
  assert.equal(slot.childNodes.length, 0);
});
