// CallPresenterCue: the presenter's banner. It shows for the person on stage ("You're on." and the
// slot's time) and the one up next ("You're up next. Your slot is 2 minutes."), warns at 0:59 and
// says time's up once each (a status line, never every tick), never animates the ticks, says
// "Your screen stays private" after Not now on the media server, and renders every name as text.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallPresenterCue } from '../js/call-presenter-cue.js';
import { ManualTimers, all, entryOf, motionKit } from './stage-helpers.mjs';

const NOW = '2026-12-16T18:00:00Z';
const entry = entryOf('call_panels', 'presenter-cue');
const words = entry.text;

const lineup = (...people) => people.map(([id, identity, label = null, minutes = 4]) => ({ id, label, identity, minutes, topic: null }));
const running = (overrides = {}) => ({
  v: 3,
  lineup: lineup(['a1', 'ada'], ['a2', 'grace', null, 2], ['a3', null, 'Team Jarvis']),
  current: 0,
  startsAt: NOW,
  startedAt: NOW,
  endsAt: '2026-12-16T18:04:00Z',
  blank: false,
  feedback: null,
  finished: null,
  ...overrides,
});

function cue({ identity = 'ada', media = 'galene', reduced = false } = {}) {
  const { document } = installFakeDom();
  const element = document.createElement('div');
  const timers = new ManualTimers(NOW);
  let envelope = null;
  let seq = 0;
  const context = {
    baseurl: '',
    room: { id: 41, canModerate: false, media },
    self: { get identity() { return identity; }, roles: ['ROLE_STUDENT'] },
    entry,
    text: words,
    motion: motionKit({ reduced }),
    timers,
    state: { get: () => envelope, section: (name) => envelope?.[name] ?? null, subscribe: () => () => {}, serverOffset: 0 },
    people: {
      snapshot: () => ({
        people: [
          { identity: 'ada', name: 'Ada Lovelace', isSelf: identity === 'ada' },
          { identity: 'grace', name: 'Grace Hopper', isSelf: identity === 'grace' },
        ],
      }),
    },
  };
  const panel = CallPresenterCue.mount(element, context);
  const push = (stage, display = { shown: [], asking: [] }) => {
    seq += 1;
    envelope = { v: 1, seq, serverTime: new Date(timers.now()).toISOString(), stage, display };
    panel.update(envelope);
  };
  return { element, panel, push, timers };
}

const banner = (element) => all(element).find((node) => node.classList?.contains('ocs__banner')) ?? null;
const status = (element) => all(element).find((node) => node.getAttribute?.('role') === 'status') ?? null;
const countdown = (element) => all(element).find((node) => node.classList?.contains('ocs__countdown')) ?? null;

test('nothing shows for someone who isn\'t on or up next', () => {
  const { element, push } = cue({ identity: 'ada' });
  push(running({ current: 1 }));
  assert.equal(banner(element), null);
  push(null);
  assert.equal(banner(element), null);
});

test('before Start, the first presenter is up next with their slot\'s length', () => {
  const { element, push } = cue();
  push(running({ current: -1, startsAt: null, startedAt: null, endsAt: null }));
  const shown = banner(element);
  assert.ok(shown.classList.contains('ocs__banner--live'));
  assert.equal(status(element).textContent, `${words.next_you} Your slot is 4 minutes.`);
  assert.equal(countdown(element), null, 'no clock before the slot starts');
});

test('a one-minute slot says minute, not minutes', () => {
  const { element, push } = cue({ identity: 'grace' });
  push(running({ lineup: lineup(['a1', 'ada'], ['a2', 'grace', null, 1]) }));
  assert.equal(status(element).textContent, `${words.next_you} ${words.slot_minute}`);
});

test('on stage: "You\'re on.", who is next and the time left, from the people in the call', () => {
  const { element, push } = cue();
  push(running());
  assert.equal(status(element).textContent, `${words.on_now} Up next: Grace Hopper`);
  assert.equal(status(element).querySelector('strong').textContent, words.on_now);
  const clock = countdown(element);
  assert.equal(clock.tagName, 'TIME');
  assert.equal(clock.textContent, '4:00 left');
  assert.ok(!clock.classList.contains('ocs__countdown--warn'));
  assert.ok(status(element).classList.contains('ocs__banner-text'), 'the banner\'s words are its status line');
  assert.equal(clock.getAttribute('role'), null, 'the ticking clock is not a live region');
});

test('the clock warns at 0:59 and runs over after zero, saying each once and never moving the digits', async () => {
  const { element, push, timers } = cue();
  push(running());
  const said = [];
  const listen = () => {
    const text = status(element).textContent;
    if (said.at(-1) !== text) said.push(text);
  };
  listen();
  for (let second = 0; second < 300; second += 1) {
    // eslint-disable-next-line no-await-in-loop -- one tick at a time
    await timers.advance(1000);
    listen();
    assert.equal(all(element).filter((node) => node.classList?.contains('ocs__flap-cell')).length, 0);
  }
  assert.deepEqual(said, [
    `${words.on_now} Up next: Grace Hopper`,
    `${words.one_minute} Up next: Grace Hopper`,
    `${words.time_up} Up next: Grace Hopper`,
  ]);
  const clock = countdown(element);
  assert.ok(clock.classList.contains('ocs__countdown--over'));
  assert.ok(!clock.classList.contains('ocs__countdown--warn'));
  assert.equal(clock.textContent, '1:01 over');
});

test('warn shows from 0:59 to 0:01', async () => {
  const { element, push, timers } = cue();
  push(running());
  await timers.advanceTo('2026-12-16T18:03:00.500Z');
  assert.equal(countdown(element).textContent, '1:00 left');
  assert.ok(!countdown(element).classList.contains('ocs__countdown--warn'));
  await timers.advanceTo('2026-12-16T18:03:01Z');
  assert.equal(countdown(element).textContent, '0:59 left');
  assert.ok(countdown(element).classList.contains('ocs__countdown--warn'));
  await timers.advanceTo('2026-12-16T18:03:59.500Z');
  assert.equal(countdown(element).textContent, '0:01 left');
  assert.ok(countdown(element).classList.contains('ocs__countdown--warn'));
});

test('the person up next while someone else is on sees their own slot\'s length', () => {
  const { element, push } = cue({ identity: 'grace' });
  push(running());
  assert.equal(status(element).textContent, `${words.next_you} Your slot is 2 minutes.`);
});

test('the last presenter has no Up next', () => {
  const { element, push } = cue({ identity: 'grace' });
  push(running({ lineup: lineup(['a1', 'ada'], ['a2', 'grace']), current: 1 }));
  assert.equal(status(element).textContent, words.on_now);
});

test('during the gap before their slot, the presenter is up next; at the slot\'s start they\'re on', async () => {
  const { element, push, timers } = cue({ identity: 'grace' });
  push(running({
    current: 1, startsAt: NOW, startedAt: '2026-12-16T18:00:30Z', endsAt: '2026-12-16T18:02:30Z',
    feedback: { entry: 'a1', from: NOW, until: '2026-12-16T18:00:30Z' },
  }));
  assert.equal(status(element).textContent, `${words.next_you} Your slot is 2 minutes.`);
  await timers.advanceTo('2026-12-16T18:00:30Z');
  assert.equal(status(element).textContent, `${words.on_now} Up next: Team Jarvis`);
  assert.equal(countdown(element).textContent, '2:00 left');
});

test('after Not now, the presenter is told their screen stays private (media server only)', () => {
  const { element, push } = cue();
  push(running(), { shown: [{ identity: 'ada', name: null, allowed: false }], asking: ['ada'] });
  assert.equal(status(element).textContent, `${words.on_now} Up next: Grace Hopper`);
  push(running(), { shown: [], asking: [] });
  assert.equal(status(element).textContent, `${words.on_now} ${words.private} Up next: Grace Hopper`);
  push(running(), { shown: [{ identity: 'ada', name: null, allowed: true }], asking: [] });
  assert.equal(status(element).textContent, `${words.on_now} Up next: Grace Hopper`, 'a teacher\'s new ask and a Show it clear it');
  const mesh = cue({ media: 'mesh' });
  mesh.push(running(), { shown: [], asking: [] });
  assert.equal(status(mesh.element).textContent, `${words.on_now} Up next: Grace Hopper`);
});

test('names are text: a label with markup never becomes an element', () => {
  const { element, push } = cue();
  const sneaky = '<img src=x onerror=alert(1)>';
  push(running({ lineup: lineup(['a1', 'ada'], ['a2', null, sneaky]) }));
  assert.equal(status(element).textContent, `${words.on_now} Up next: ${sneaky}`);
  assert.equal(all(element).filter((node) => node.tagName === 'IMG').length, 0);
});

test('the banner goes when the slot moves on, and with it every timer', async () => {
  const { element, push, timers } = cue();
  push(running());
  push(running({ v: 4, current: 1, startsAt: '2026-12-16T18:00:00Z' }));
  assert.equal(banner(element), null);
  assert.equal(timers.waiting, 0);
  push(running());
  push(running({ current: 3, finished: { slots: 3, plannedSeconds: 600, ranSeconds: 610, from: NOW, until: NOW } }));
  assert.equal(banner(element), null);
});

test('reduced motion: the same words and ticks, nothing that moves', async () => {
  const { element, push, timers, panel } = cue({ reduced: true });
  push(running());
  await timers.advance(3000);
  assert.equal(countdown(element).textContent, '3:57 left');
  assert.equal(all(element).filter((node) => node.classList?.contains('ocs__flap-cell')).length, 0);
  panel.destroy();
  assert.equal(element.children.length, 0);
  assert.equal(timers.waiting, 0);
});
