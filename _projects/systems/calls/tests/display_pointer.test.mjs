// Pointers and ink on the room TV: only the relay's TV copies (tv: 1), drawn over the shown pane of
// the screen they point at (or the only pane), labelled with the role Spring put in, never a name;
// the dot jumps with no trail and rests after 1.5 s; strokes leave ink-seconds after the pen lifts;
// a Clear counts only from a teacher; undo takes a stroke back.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallInk } from '../js/call-ink.js';
import { DisplayPointer } from '../js/display-pointer.js';
import { clockTimers } from './room-tv-harness.mjs';

const OWNER = 'ScreenOwnerIdentity012';
const TEXT = { roles: { teacher: 'Teacher', mentor: 'Mentor', student: 'Student' } };

function mount({ tagged = true } = {}) {
  const { document } = installFakeDom();
  document.createElementNS = (namespace, tag) => document.createElement(tag);
  const root = document.createElement('main');
  const stage = document.createElement('section');
  const figure = document.createElement('figure');
  figure.className = 'ocs__pane';
  if (tagged) figure.dataset.screenOf = OWNER;
  figure.appendChild(document.createElement('video'));
  stage.appendChild(figure);
  root.append(stage);
  document.body.appendChild(root);
  const timers = clockTimers(Date.parse('2026-12-17T18:00:00Z'));
  const listeners = new Map();
  // The stage layer holds the shown screens; the module draws over them and adds no layer of its own.
  const handle = DisplayPointer.mount(stage, {
    text: TEXT, document, timers, reducedMotion: () => true,
    settings: { value: (key) => ({ 'pointer.ink-seconds': 4, 'pointer.ink-max-strokes': 24 })[key] },
    relay: { on: (channel, fn) => { listeners.set(channel, fn); return () => listeners.delete(channel); } },
  });
  return { figure, stage, handle, timers, send: (channel, from, data) => listeners.get(channel)({ channel, from, data, fast: false }) };
}

test('a pointer’s TV copy shows over its pane with the role, and other frames are ignored', async () => {
  const tv = mount();
  assert.equal(tv.handle.wants(), false, 'it never makes the stage show by itself');
  assert.deepEqual(tv.stage.children.map((child) => child.tagName), ['FIGURE'], 'nothing of its own until there is ink');
  tv.send('pointer', 'MentorIdentity00000000', { o: OWNER, x: 100, y: 200 });
  assert.equal(tv.figure.querySelector('.ocs__ink-dot'), null, 'not a TV copy');
  tv.send('pointer', 'MentorIdentity00000000', { o: OWNER, x: 100, y: 200, tv: 1, role: 'mentor' });
  const dot = tv.figure.querySelector('.ocs__ink-dot');
  assert.equal(dot.textContent, 'Mentor');
  tv.send('pointer', 'MentorIdentity00000000', { o: OWNER, x: 4000, y: 4000, tv: 1, role: 'mentor' });
  assert.equal(tv.figure.querySelectorAll('.ocs__ink-dot').length, 1, 'it jumps: one dot, no trail');
  assert.equal(dot.style.getPropertyValue('--ocs-ink-x'), String(4000 / 4095));
  await tv.timers.advance(1500);
  assert.equal(dot.hasAttribute('data-idle'), true);
});

test('with one pane shown and no tag, the ink goes on that pane', () => {
  const tv = mount({ tagged: false });
  tv.send('pointer', 'M', { o: OWNER, x: 1, y: 1, tv: 1, role: 'teacher' });
  assert.equal(tv.figure.querySelector('.ocs__ink-dot').textContent, 'Teacher');
});

test('a stroke draws with the role, leaves ink-seconds after the pen lifts, and only a teacher’s Clear counts', async () => {
  const tv = mount();
  tv.send('ink', 'MentorIdentity00000000', { o: OWNER, s: 1, p: CallInk.encode([[0, 0], [2000, 2000]]), tv: 1, role: 'mentor' });
  assert.equal(tv.figure.querySelector('polyline').getAttribute('points'), '0,0 2000,2000');
  assert.equal(tv.figure.querySelector('.ocs__ink-dot').textContent, 'Mentor');
  tv.send('ink', 'StudentIdentity0000000', { o: OWNER, clear: true, tv: 1, role: 'student' });
  assert.equal(tv.figure.querySelectorAll('polyline').length, 1);
  tv.send('ink', 'MentorIdentity00000000', { o: OWNER, s: 1, p: CallInk.encode([[3000, 1000]]), e: 1, tv: 1, role: 'mentor' });
  await tv.timers.advance(4000);
  assert.equal(tv.figure.querySelectorAll('polyline').length, 0);
  tv.send('ink', 'MentorIdentity00000000', { o: OWNER, s: 2, p: CallInk.encode([[1, 1]]), tv: 1, role: 'mentor' });
  tv.send('ink', 'TeacherIdentity0000000', { o: OWNER, clear: true, tv: 1, role: 'teacher' });
  assert.equal(tv.figure.querySelectorAll('polyline').length, 0);
  tv.send('ink', 'MentorIdentity00000000', { o: OWNER, s: 3, p: CallInk.encode([[1, 1]]), tv: 1, role: 'mentor' });
  tv.send('ink', 'MentorIdentity00000000', { undo: 3, tv: 1, role: 'mentor' });
  assert.equal(tv.figure.querySelectorAll('polyline').length, 0);
});

test('a role the TV doesn’t know reads as Student, and nobody is named', () => {
  const tv = mount();
  tv.send('pointer', 'X', { o: OWNER, x: 1, y: 1, tv: 1, role: 'Ada Lovelace' });
  assert.equal(tv.figure.querySelector('.ocs__ink-dot').textContent, 'Student');
});
