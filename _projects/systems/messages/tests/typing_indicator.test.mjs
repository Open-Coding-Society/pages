// The typing line under the composer and the signals this browser sends (typing-indicator.js).
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from './fake-dom.mjs';
import { TypingIndicator, TypingSignal } from '../js/typing-indicator.js';

installFakeDom();

// Timers the test fires by hand, so nothing waits on the clock.
function fakeTimers() {
  let next = 1;
  const pending = new Map();
  return {
    setTimer: (callback, ms) => {
      const id = next++;
      pending.set(id, { callback, ms });
      return id;
    },
    clearTimer: id => pending.delete(id),
    fireAll() {
      const due = [...pending.values()];
      pending.clear();
      due.forEach(({ callback }) => callback());
    },
    count: () => pending.size,
  };
}

test('describe names one or two people and counts more', () => {
  assert.equal(TypingIndicator.describe([]), '');
  assert.equal(TypingIndicator.describe(['Ana']), 'Ana is typing…');
  assert.equal(TypingIndicator.describe(['Ana', 'Ben']), 'Ana and Ben are typing…');
  assert.equal(TypingIndicator.describe(['Ana', 'Ben', 'Cy']), 'Several people are typing…');
  assert.equal(TypingIndicator.describe(['Ana'], { typingOne: '{name} écrit…' }), 'Ana écrit…');
});

test('the line shows who types, hides when empty, and keeps the words out of the markup', () => {
  const timers = fakeTimers();
  const element = document.createElement('p');
  const line = new TypingIndicator({ element, ...timers });
  assert.ok(element.hidden);
  assert.equal(element.getAttribute('aria-live'), 'polite');

  line.show('ana', '<b>Ana</b>');
  assert.equal(element.hidden, false);
  assert.match(element.textContent, /<b>Ana<\/b> is typing…/);
  assert.equal(element.querySelector('b'), null, 'a name is text, never markup');

  line.show('ben', 'Ben');
  assert.match(element.textContent, /<b>Ana<\/b> and Ben are typing…/);
  line.hide('ana');
  assert.match(element.textContent, /^Ben is typing…$/);
  line.clear();
  assert.ok(element.hidden);
  assert.equal(timers.count(), 0, 'clearing stops every timer');
});

test('a person drops off the line once their frames stop, and a new frame keeps them on', () => {
  const timers = fakeTimers();
  const element = document.createElement('p');
  const line = new TypingIndicator({ element, ...timers });
  line.show('ana', 'Ana');
  line.show('ana', 'Ana');
  assert.equal(timers.count(), 1, 'a repeat frame restarts the one timer');
  timers.fireAll();
  assert.ok(element.hidden);
  assert.deepEqual(line.names(), []);
});

test('typing sends once, repeats only after the repeat time, and a pause sends one stop', () => {
  const timers = fakeTimers();
  let now = 0;
  const sent = [];
  const signal = new TypingSignal({ send: (kind, id, on) => { sent.push([kind, id, on]); return Promise.resolve(); }, now: () => now, ...timers });
  signal.setTarget({ kind: 'dm', id: 5 });

  signal.noteInput(true);
  now = 1000;
  signal.noteInput(true);
  now = 3000;
  signal.noteInput(true);
  assert.deepEqual(sent, [['dm', 5, true], ['dm', 5, true]]);

  timers.fireAll(); // the idle timer
  assert.deepEqual(sent.at(-1), ['dm', 5, false]);
  signal.stop();
  assert.equal(sent.length, 3, 'a second stop sends nothing');
});

test('clearing the box stops, a sent message resets without a stop, and switching chats stops the old one', () => {
  const timers = fakeTimers();
  const sent = [];
  const signal = new TypingSignal({ send: (kind, id, on) => { sent.push([kind, id, on]); }, now: () => 0, ...timers });
  signal.setTarget({ kind: 'group', id: 7 });
  signal.noteInput(true);
  signal.noteInput(false);
  assert.deepEqual(sent, [['group', 7, true], ['group', 7, false]]);

  signal.noteInput(true);
  signal.reset();
  signal.stop();
  assert.equal(sent.length, 3, 'the message said it: no stop after a send');

  signal.noteInput(true);
  signal.setTarget({ kind: 'dm', id: 2 });
  assert.deepEqual(sent.at(-1), ['group', 7, false]);
  signal.setTarget({ kind: 'dm', id: '2' });
  assert.equal(sent.length, 5, 'the same chat again changes nothing');
});

test('a refused signal (a mentor rule) ends the signals for that chat only', async () => {
  const timers = fakeTimers();
  const sent = [];
  const signal = new TypingSignal({
    send: (kind, id, on) => {
      sent.push([kind, id, on]);
      return kind === 'dm' ? Promise.reject(Object.assign(new Error('refused'), { status: 403 })) : Promise.resolve();
    },
    now: () => 0,
    ...timers,
  });
  const debug = console.debug;
  console.debug = () => {};
  try {
    signal.setTarget({ kind: 'dm', id: 3 });
    signal.noteInput(true);
    await new Promise(resolve => setImmediate(resolve));
    signal.reset();
    signal.noteInput(true);
    assert.deepEqual(sent, [['dm', 3, true]]);

    signal.setTarget({ kind: 'group', id: 9 });
    signal.noteInput(true);
    assert.deepEqual(sent.at(-1), ['group', 9, true]);
  } finally {
    console.debug = debug;
  }
});
