// The pair mode panel: Start (a moderator's asks Who drives?, for "Mentor can drive"), the turn's countdown, Pause and
// Resume, Next driver and End, one button in the toolbar's row when idle and a line of its own when running;
// PAIR_NEEDS_TWO in words; and when the turn comes to this person: "Your turn to drive", Show my screen (the page's
// own Share button) and Pull first with git pull to copy, a sound cue only when sounds are on, and a haptic tap.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallPair } from '../js/call-pair.js';
import { clockTimers, recordingMotion } from './room-tv-harness.mjs';

const TEXT = {
  title: 'Pair mode', idle: 'Take turns at the keyboard.', start: 'Start pair mode', choose: 'Who drives?',
  start_students: 'Students', start_with_mentor: 'Students and the mentor', cancel: 'Cancel',
  driving: '{name} drives · {time} left', paused: 'Paused · {time} left', over: 'Time to switch drivers', up_next: 'Up next: {name}',
  pause: 'Pause', resume: 'Resume', next: 'Next driver', end: 'End pair mode', your_turn: 'Your turn to drive', show_screen: 'Show my screen',
  pull_first: 'Pull first, so you have the last driver’s work:', pull_command: 'git pull', copy: 'Copy', copied: 'Copied', someone: 'Someone',
  turn_over: 'Your turn is over. Stop showing your screen when you’re ready.', stop_screen: 'Stop showing my screen',
};
const NOW = Date.parse('2026-12-17T18:00:00Z');
const PAIR = { order: ['id-ada', 'id-niko'], minutes: 7, turnStartedAt: '2026-12-17T17:57:00Z', turnEndsAt: '2026-12-17T18:04:12Z', driver: 'id-ada', paused: false, remainingMs: null, mentorCanDrive: false, seq: 1 };

async function mount({ identity = 'id-niko', canModerate = false, pair = null, fail = null, sounds = false, sharing = false, hold = null } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  const share = document.createElement('button');
  share.setAttribute('data-call', 'share');
  share.setAttribute('aria-pressed', sharing ? 'true' : 'false');
  let shared = 0;
  share.addEventListener('click', () => { shared += 1; });
  document.body.append(slot, share);
  const requests = [];
  const copied = [];
  const sections = { pair };
  const timers = clockTimers(NOW);
  const motion = recordingMotion();
  const played = [];
  motion.SoundCues = { enabled: sounds, play: (name) => played.push(name) };
  const api = {
    request: async (method, path, body) => {
      requests.push({ method, path, body });
      if (hold) await hold;
      if (fail) throw Object.assign(new Error(fail), { reason: fail });
      return null;
    },
  };
  const state = { section: (name) => sections[name] ?? null, get: () => ({ sections }) };
  const handle = CallPair.mount(slot, {
    text: TEXT, room: { id: 41, canModerate, media: 'galene' }, api, timers, now: () => timers.now(), motion, state,
    self: { identity, roles: [] }, clipboard: { writeText: async (text) => copied.push(text) },
    reasonWords: (code) => `words for ${code}`,
    people: { snapshot: () => ({ people: [{ identity: 'id-ada', name: 'Ada', roles: ['ROLE_STUDENT'] }, { identity: 'id-niko', name: 'Niko', roles: ['ROLE_STUDENT'] }] }) },
  });
  handle.update(state);
  await settle();
  const set = async (value) => { sections.pair = value; handle.update(state); await settle(); };
  return { slot, handle, requests, timers, motion, set, copied, played, shared: () => shared };
}

test('Start starts pair mode with the students driving; a moderator first picks whether the mentor drives too', async () => {
  const student = await mount();
  student.slot.querySelector('[data-call="pair-start"]').click();
  await settle();
  assert.deepEqual(student.requests, [{ method: 'PUT', path: '/41/pair', body: { action: 'start', mentorCanDrive: false } }]);

  const teacher = await mount({ canModerate: true });
  const start = teacher.slot.querySelector('[data-call="pair-start"]');
  start.click();
  await settle();
  assert.deepEqual(teacher.requests, [], 'a moderator’s Start opens the choice');
  assert.equal(teacher.slot.querySelector('[data-call="pair-start"]').getAttribute('aria-expanded'), 'true');
  assert.match(teacher.slot.textContent, /Who drives\?/);
  teacher.slot.querySelector('[data-call="pair-start-mentor"]').click();
  await settle();
  assert.deepEqual(teacher.requests, [{ method: 'PUT', path: '/41/pair', body: { action: 'start', mentorCanDrive: true } }]);
});

test('a moderator’s choice closes with Cancel or Start again, and Students starts without the mentor', async () => {
  const teacher = await mount({ canModerate: true });
  const open = () => teacher.slot.querySelector('[data-call="pair-start"]').click();
  open();
  teacher.slot.querySelector('[data-call="pair-choice-cancel"]').click();
  assert.ok(teacher.slot.querySelector('[data-call="pair-start-students"]') === null);
  assert.equal(teacher.slot.querySelector('[data-call="pair-start"]').getAttribute('aria-expanded'), 'false');
  open();
  open();
  assert.ok(teacher.slot.querySelector('[data-call="pair-start-students"]') === null, 'Start again closes it');
  open();
  teacher.slot.querySelector('[data-call="pair-start-students"]').click();
  await settle();
  assert.deepEqual(teacher.requests, [{ method: 'PUT', path: '/41/pair', body: { action: 'start', mentorCanDrive: false } }]);
});

test('fewer than two drivers says so in words', async () => {
  const panel = await mount({ fail: 'PAIR_NEEDS_TWO' });
  panel.slot.querySelector('[data-call="pair-start"]').click();
  await settle();
  assert.match(panel.slot.textContent, /words for PAIR_NEEDS_TWO/);
});

test('the turn counts down with the driver’s name on laptops, and who is up next', async () => {
  const panel = await mount({ pair: PAIR, identity: 'id-teacher' });
  assert.match(panel.slot.textContent, /Ada drives · 4:12 left/);
  assert.match(panel.slot.textContent, /Up next: Niko/);
  await panel.timers.advance(12000);
  assert.match(panel.slot.textContent, /Ada drives · 4:00 left/);
  await panel.timers.advance(250000);
  assert.match(panel.slot.textContent, /Time to switch drivers/);
});

test('Pause, Resume, Next driver and End go to Spring', async () => {
  const panel = await mount({ pair: PAIR });
  panel.slot.querySelector('[data-call="pair-pause"]').click();
  await settle();
  await panel.set({ ...PAIR, paused: true, remainingMs: 61000, turnEndsAt: null, seq: 2 });
  assert.match(panel.slot.textContent, /Paused · 1:01 left/);
  panel.slot.querySelector('[data-call="pair-resume"]').click();
  panel.slot.querySelector('[data-call="pair-next"]').click();
  panel.slot.querySelector('[data-call="pair-end"]').click();
  await settle();
  assert.deepEqual(panel.requests.map(({ method, body }) => [method, body?.action ?? null]), [['PUT', 'pause'], ['PUT', 'resume'], ['PUT', 'next'], ['DELETE', null]]);
});

test('when the turn comes to you: your turn, Show my screen and Pull first, a tap, and the cue only with sounds on', async () => {
  const panel = await mount({ pair: PAIR, identity: 'id-niko', sounds: true });
  assert.ok(panel.slot.querySelector('[data-call="pair-your-turn"]') === null);
  await panel.set({ ...PAIR, driver: 'id-niko', turnStartedAt: '2026-12-17T18:04:12Z', turnEndsAt: '2026-12-17T18:11:12Z', seq: 2 });
  assert.match(panel.slot.querySelector('[data-call="pair-your-turn"]').textContent, /Your turn to drive/);
  assert.equal(panel.motion.haptics.length, 1);
  assert.deepEqual(panel.played, ['knock']);
  panel.slot.querySelector('[data-call="pair-show-screen"]').click();
  assert.equal(panel.shared(), 1, 'the page’s own Share button');
  assert.equal(panel.slot.querySelector('[data-call="pair-pull"]').textContent, 'git pull');
  panel.slot.querySelector('[data-call="pair-pull-copy"]').click();
  await settle();
  assert.deepEqual(panel.copied, ['git pull']);
  const quiet = await mount({ pair: PAIR, identity: 'id-niko', sounds: false });
  await quiet.set({ ...PAIR, driver: 'id-niko', turnStartedAt: '2026-12-17T18:04:12Z', seq: 2 });
  assert.deepEqual(quiet.played, [], 'no sound unless sounds are on');
});

test('the end of pair mode clears the panel back to Start', async () => {
  const panel = await mount({ pair: PAIR });
  await panel.set(null);
  assert.ok(panel.slot.querySelector('[data-call="pair-start"]'));
});

test('when the turn passes on, the last driver stops showing their screen only when they say so', async () => {
  const panel = await mount({ pair: { ...PAIR, driver: 'id-niko' }, identity: 'id-niko', sharing: true });
  await panel.set({ ...PAIR, driver: 'id-ada', turnStartedAt: '2026-12-17T18:04:12Z', seq: 2 });
  const card = panel.slot.querySelector('[data-call="pair-turn-over"]');
  assert.match(card.textContent, /Your turn is over/);
  assert.equal(panel.shared(), 0, 'nothing stops by itself');
  panel.slot.querySelector('[data-call="pair-stop-screen"]').click();
  assert.equal(panel.shared(), 1);
  await settle();
  assert.ok(panel.slot.querySelector('[data-call="pair-turn-over"]') === null);
  const quiet = await mount({ pair: { ...PAIR, driver: 'id-niko' }, identity: 'id-niko', sharing: false });
  await quiet.set({ ...PAIR, driver: 'id-ada', turnStartedAt: '2026-12-17T18:04:12Z', seq: 2 });
  assert.ok(quiet.slot.querySelector('[data-call="pair-turn-over"]') === null, 'nothing to stop when not showing a screen');
});

test('a pair button says it’s working until Spring answers, so it isn’t pressed twice', async () => {
  let release = null;
  const panel = await mount({ hold: new Promise((resolve) => { release = resolve; }) });
  panel.slot.querySelector('[data-call="pair-start"]').click();
  await settle();
  const busy = panel.slot.querySelector('[data-call="pair-start"]');
  assert.equal(busy.disabled, true);
  assert.equal(busy.getAttribute('aria-busy'), 'true');
  busy.click();
  await settle();
  assert.equal(panel.requests.length, 1);
  release();
  await settle();
  await settle();
  assert.equal(panel.slot.querySelector('[data-call="pair-start"]').disabled, false);
});

test('in the toolbar, idle pair mode is one button in the row; running or choosing, it takes a line of its own', async () => {
  const line = (panel) => panel.slot.classList.contains('ocs__viewer__line');
  for (const canModerate of [false, true]) {
    const idle = await mount({ canModerate });
    assert.ok(idle.slot.querySelector('h3') === null, 'a toolbar row has no section heading');
    assert.equal(idle.slot.querySelectorAll('button').length, 1);
    assert.equal(idle.slot.querySelector('[data-call="pair-start"]').getAttribute('title'), TEXT.idle, 'what it does, on the button');
    assert.equal(idle.slot.children.length, 1, 'nothing under the row until there is a prompt, so the toolbar keeps its height');
    assert.equal(line(idle), false, 'the one button joins the toolbar’s row');
  }
  const choosing = await mount({ canModerate: true });
  choosing.slot.querySelector('[data-call="pair-start"]').click();
  assert.equal(line(choosing), true);
  const running = await mount({ pair: PAIR });
  assert.equal(line(running), true);
  assert.equal(running.slot.querySelector('[role="group"]').getAttribute('aria-label'), TEXT.title, 'the row is named for screen readers');
  await running.set(null);
  assert.equal(line(running), false, 'ended, it goes back to one button in the row');
});
