// The Pointer panel: point at a shared screen (fast frames at most calls.pointer.per-second, each at
// most 64 bytes, and a coalesced copy for the room TV four a second); draw on it (one stroke per
// press, sent the same two ways, the TV's copy marked tv); undo your own last stroke (button or
// Ctrl/Cmd+Z); Esc stops drawing; Clear and Mute for moderators; receivers draw everyone else's
// pointers and strokes by name, ignore the TV's copies, a Clear from anyone who isn't a moderator,
// and anything a non-moderator sends while pointers are muted.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallInk } from '../js/call-ink.js';
import { CallPointer } from '../js/call-pointer.js';
import { clockTimers } from './room-tv-harness.mjs';

const SCREEN = 'ScreenOwnerIdentity012'; // 22 characters, like Spring's identities
const TEXT = {
  title: 'Pointer', hint: 'Point or draw on a shared screen. Ink fades on its own.', point: 'Point', draw: 'Draw', undo: 'Undo', clear: 'Clear',
  mute: 'Turn pointers off', unmute: 'Turn pointers on', muted: 'A teacher turned pointers off.', no_screen: 'Nobody is sharing a screen.', someone: 'Someone',
};
const bytes = (payload) => new TextEncoder().encode(JSON.stringify(payload)).length;

function mount({ identity = 'MentorIdentity00000000', canModerate = false, muted = false } = {}) {
  const { document } = installFakeDom();
  document.createElementNS = (namespace, tag) => document.createElement(tag);
  const figure = document.createElement('figure');
  figure.className = 'ocs__pane';
  figure.dataset.screenOf = SCREEN;
  const video = document.createElement('video');
  video.className = 'ocs__pane-media';
  Object.assign(video, { videoWidth: 1600, videoHeight: 1000, clientWidth: 1600, clientHeight: 1000 });
  video.getBoundingClientRect = () => ({ left: 100, top: 50, width: 1600, height: 1000, right: 1700, bottom: 1050 });
  figure.appendChild(video);
  document.body.appendChild(figure);
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const fast = [];
  const sent = [];
  const requests = [];
  const listeners = new Map();
  const timers = clockTimers(Date.parse('2026-12-17T18:00:00Z'));
  let section = muted ? { muted: true } : null;
  const state = { section: (name) => (name === 'pointer' ? section : null) };
  const people = [
    { identity, name: 'Ms. Ito', roles: canModerate ? ['ROLE_TEACHER'] : ['ROLE_MENTOR'], isSelf: true },
    { identity: 'NikoIdentity0000000000', name: 'Niko', roles: ['ROLE_STUDENT'] },
    { identity: 'TeacherIdentity0000000', name: 'Mr. Lee', roles: ['ROLE_TEACHER'] },
  ];
  const handle = CallPointer.mount(slot, {
    text: TEXT, document, timers, now: () => timers.now(), reducedMotion: () => true,
    room: { id: 41, canModerate, media: 'galene' }, self: { identity }, state,
    settings: { value: (key) => ({ 'pointer.per-second': 20, 'pointer.ink-seconds': 4, 'pointer.ink-max-strokes': 24 })[key] },
    people: { snapshot: () => ({ people }) },
    relay: {
      fast: async (channel, payload) => { fast.push({ channel, payload }); },
      send: async (channel, payload) => { sent.push({ channel, payload }); },
      on: (channel, fn) => { listeners.set(channel, fn); return () => listeners.delete(channel); },
    },
    api: { request: async (method, path) => { requests.push([method, path]); return { muted: path.endsWith('/mute') }; } },
    motion: { Motion: { leave: (element) => { element.remove(); return Promise.resolve(); } } },
  });
  const fire = (type, props) => document.dispatchEvent(fakeEvent(type, { target: video, pointerId: 1, button: 0, ...props }));
  return { document, slot, figure, video, handle, fast, sent, requests, listeners, timers, fire, setMuted: (value) => { section = value ? { muted: true } : null; handle.update(state); } };
}

test('pointing sends fast frames of at most 64 bytes, twenty a second, and a coalesced TV copy four a second', async () => {
  const page = mount();
  page.slot.querySelector('[data-call="pointer-point"]').click();
  for (let i = 0; i < 40; i += 1) {
    page.fire('pointermove', { clientX: 100 + i * 40, clientY: 550 });
    await page.timers.advance(10);
  }
  await page.timers.advance(300);
  const frames = page.fast.filter((each) => each.channel === 'pointer');
  assert.ok(frames.length <= Math.ceil(700 / 50) + 1, `at most twenty a second: ${frames.length}`);
  frames.forEach(({ payload }) => assert.ok(bytes(payload) <= 64, JSON.stringify(payload)));
  assert.equal(frames[0].payload.o, SCREEN);
  assert.equal(frames[0].payload.y, CallInk.quantize(0.5));
  const copies = page.sent.filter((each) => each.channel === 'pointer');
  assert.ok(copies.length <= 4, `four a second: ${copies.length}`);
  copies.forEach(({ payload }) => assert.equal(payload.tv, 1));
  assert.equal(copies.at(-1).payload.x, CallInk.quantize(39 * 40 / 1600), 'the copy carries the newest spot');
});

test('someone else’s pointer shows by name over the screen they point at; the TV’s copies are ignored', () => {
  const page = mount();
  page.listeners.get('pointer')({ channel: 'pointer', from: 'NikoIdentity0000000000', data: { o: SCREEN, x: 2048, y: 1024 }, fast: true });
  const dot = page.figure.querySelector('.ocs__ink-dot');
  assert.equal(dot.textContent, 'Niko');
  page.listeners.get('pointer')({ channel: 'pointer', from: 'TeacherIdentity0000000', data: { o: SCREEN, x: 1, y: 1, tv: 1, role: 'teacher' }, fast: false });
  assert.equal(page.figure.querySelectorAll('.ocs__ink-dot').length, 1);
});

test('drawing makes one stroke per press, sent in 64-byte frames and as a TV copy that ends with the pen', async () => {
  const page = mount();
  page.slot.querySelector('[data-call="pointer-draw"]').click();
  assert.ok(page.figure.querySelector('.ocs__ink').classList.contains('ocs__ink--draw'));
  page.fire('pointerdown', { clientX: 100, clientY: 50 });
  for (let i = 1; i <= 30; i += 1) {
    page.fire('pointermove', { clientX: 100 + i * 30, clientY: 50 + i * 20 });
    await page.timers.advance(16);
  }
  page.fire('pointerup', { clientX: 1000, clientY: 650 });
  await page.timers.advance(1000);
  assert.equal(page.figure.querySelectorAll('polyline').length, 1, 'your own stroke shows at once');
  const frames = page.fast.filter((each) => each.channel === 'ink').map((each) => each.payload);
  frames.forEach((frame) => assert.ok(bytes(frame) <= 64, JSON.stringify(frame)));
  assert.equal(frames.at(-1).e, 1);
  const copies = page.sent.filter((each) => each.channel === 'ink').map((each) => each.payload);
  assert.ok(copies.length >= 1);
  copies.forEach((copy) => assert.equal(copy.tv, 1));
  assert.equal(copies.at(-1).e, 1);
  const tvPoints = copies.flatMap((copy) => CallInk.decode(copy.p ?? ''));
  const fastPoints = frames.flatMap((frame) => CallInk.decode(frame.p ?? ''));
  assert.ok(tvPoints.length <= fastPoints.length, 'the TV copy is simplified');
});

test('undo takes back your own last stroke still showing, by button or Ctrl/Cmd+Z; Esc stops drawing', async () => {
  const page = mount();
  page.slot.querySelector('[data-call="pointer-draw"]').click();
  page.fire('pointerdown', { clientX: 200, clientY: 200 });
  page.fire('pointermove', { clientX: 400, clientY: 300 });
  page.fire('pointerup', { clientX: 400, clientY: 300 });
  await page.timers.advance(300);
  page.document.dispatchEvent(fakeEvent('keydown', { key: 'z', ctrlKey: true }));
  await page.timers.advance(300);
  assert.equal(page.figure.querySelectorAll('polyline').length, 0);
  assert.ok(page.fast.some((each) => each.channel === 'ink' && each.payload.undo === 1));
  page.document.dispatchEvent(fakeEvent('keydown', { key: 'Escape' }));
  assert.equal(page.figure.querySelector('.ocs__ink').classList.contains('ocs__ink--draw'), false);
  assert.equal(page.slot.querySelector('[data-call="pointer-draw"]').getAttribute('aria-pressed'), 'false');
});

test('Clear is a moderator’s: their button clears every stroke, and receivers ignore anyone else’s', async () => {
  const student = mount();
  assert.equal(student.slot.querySelector('[data-call="pointer-clear"]'), null);
  const draw = (page, from, s) => {
    page.listeners.get('ink')({ channel: 'ink', from, data: { o: SCREEN, s, p: CallInk.encode([[10, 10], [500, 500]]) }, fast: true });
  };
  draw(student, 'NikoIdentity0000000000', 1);
  student.listeners.get('ink')({ channel: 'ink', from: 'NikoIdentity0000000000', data: { o: SCREEN, clear: true }, fast: true });
  assert.equal(student.figure.querySelectorAll('polyline').length, 1, 'a student’s Clear does nothing');
  student.listeners.get('ink')({ channel: 'ink', from: 'TeacherIdentity0000000', data: { o: SCREEN, clear: true }, fast: true });
  assert.equal(student.figure.querySelectorAll('polyline').length, 0, 'a teacher’s Clear works');

  const teacher = mount({ identity: 'TeacherIdentity0000000', canModerate: true });
  draw(teacher, 'NikoIdentity0000000000', 1);
  teacher.slot.querySelector('[data-call="pointer-clear"]').click();
  await settle();
  assert.equal(teacher.figure.querySelectorAll('polyline').length, 0);
  assert.deepEqual(teacher.fast.at(-1), { channel: 'ink', payload: { o: SCREEN, clear: true } });
  assert.deepEqual(teacher.sent.at(-1), { channel: 'ink', payload: { o: SCREEN, clear: true, tv: 1 } });
});

test('muted: a moderator’s switch, and then nobody else may point, and their frames are ignored', async () => {
  const teacher = mount({ identity: 'TeacherIdentity0000000', canModerate: true });
  teacher.slot.querySelector('[data-call="pointer-mute"]').click();
  await settle();
  assert.deepEqual(teacher.requests.at(-1), ['POST', '/41/pointer/mute']);

  const mentor = mount({ muted: true });
  assert.equal(mentor.slot.querySelector('[data-call="pointer-point"]').disabled, true);
  assert.equal(mentor.slot.querySelector('[data-call="pointer-draw"]').disabled, true);
  assert.match(mentor.slot.textContent, /A teacher turned pointers off/);
  mentor.listeners.get('pointer')({ channel: 'pointer', from: 'NikoIdentity0000000000', data: { o: SCREEN, x: 5, y: 5 }, fast: true });
  assert.equal(mentor.figure.querySelectorAll('.ocs__ink-dot').length, 0);
  mentor.listeners.get('pointer')({ channel: 'pointer', from: 'TeacherIdentity0000000', data: { o: SCREEN, x: 5, y: 5 }, fast: true });
  assert.equal(mentor.figure.querySelectorAll('.ocs__ink-dot').length, 1, 'a moderator still may');
  mentor.setMuted(false);
  assert.equal(mentor.slot.querySelector('[data-call="pointer-point"]').disabled, false);
});

test('a name over the screen is text', () => {
  const page = mount();
  page.handle.context.people.snapshot = () => ({ people: [{ identity: 'X', name: '<img src=x onerror=alert(1)>', roles: [] }] });
  page.listeners.get('pointer')({ channel: 'pointer', from: 'X', data: { o: SCREEN, x: 5, y: 5 }, fast: true });
  assert.equal(page.figure.querySelectorAll('img').length, 0);
});

test('a second stroke started right after the first is drawn and sent too, each whole and in order', async () => {
  const page = mount();
  page.slot.querySelector('[data-call="pointer-draw"]').click();
  page.fire('pointerdown', { clientX: 200, clientY: 200 });
  page.fire('pointermove', { clientX: 500, clientY: 300 });
  page.fire('pointerup', { clientX: 500, clientY: 300 });
  await page.timers.advance(10);
  page.fire('pointerdown', { clientX: 900, clientY: 700 });
  page.fire('pointermove', { clientX: 1200, clientY: 800 });
  page.fire('pointerup', { clientX: 1200, clientY: 800 });
  await page.timers.advance(2000);
  assert.equal(page.figure.querySelectorAll('polyline').length, 2, 'both strokes show');
  const strokes = (frames) => [...new Set(frames.filter((frame) => Number.isInteger(frame.s)).map((frame) => frame.s))];
  const fast = page.fast.filter((each) => each.channel === 'ink').map((each) => each.payload);
  const copies = page.sent.filter((each) => each.channel === 'ink').map((each) => each.payload);
  assert.deepEqual(strokes(fast), [1, 2]);
  assert.deepEqual(strokes(copies), [1, 2]);
  [1, 2].forEach((s) => {
    assert.equal(fast.filter((frame) => frame.s === s && frame.e === 1).length, 1, `stroke ${s} ends once on the call`);
    assert.equal(copies.filter((frame) => frame.s === s && frame.e === 1).length, 1, `stroke ${s} ends once on the TV`);
  });
});

test('Ctrl+Z in a text box is the text box’s own undo', async () => {
  const page = mount();
  page.slot.querySelector('[data-call="pointer-draw"]').click();
  page.fire('pointerdown', { clientX: 200, clientY: 200 });
  page.fire('pointerup', { clientX: 300, clientY: 300 });
  await page.timers.advance(300);
  const box = page.document.createElement('textarea');
  let prevented = false;
  page.document.dispatchEvent(fakeEvent('keydown', { key: 'z', ctrlKey: true, target: box, preventDefault: () => { prevented = true; } }));
  assert.equal(prevented, false);
  assert.equal(page.figure.querySelectorAll('polyline').length, 1);
});
