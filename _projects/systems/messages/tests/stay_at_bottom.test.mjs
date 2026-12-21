// A message log at its foot stays there while a row in it grows (reaction chips, a link card,
// an image), and one scrolled up is left where it is.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from './fake-dom.mjs';

const { document } = installFakeDom();

const { StayAtBottom } = await import('../js/stay-at-bottom.js');

// A ResizeObserver that reports a change only when the test says so.
class FakeObserver {
  static last = null;
  constructor(callback) { this.callback = callback; this.rows = new Set(); FakeObserver.last = this; }
  observe(row) { this.rows.add(row); }
  disconnect() { this.rows.clear(); }
  grew() { this.callback(); }
}

function newLog() {
  const log = document.createElement('div');
  Object.assign(log, { scrollHeight: 1000, clientHeight: 400, scrollTop: 600 });
  return log;
}

test('a log at its foot follows a row that grows', () => {
  const log = newLog();
  const stay = new StayAtBottom(log, { Observer: FakeObserver });
  stay.watch(document.createElement('div'));
  log.scrollHeight = 1060; // chips arrived under the last message
  FakeObserver.last.grew();
  assert.equal(log.scrollTop, 1060);
  stay.destroy();
});

test('a log scrolled up is left where it is', () => {
  const log = newLog();
  const stay = new StayAtBottom(log, { Observer: FakeObserver });
  stay.watch(document.createElement('div'));
  log.scrollTop = 100;
  log.scrollHeight = 1060;
  FakeObserver.last.grew();
  assert.equal(log.scrollTop, 100);
  stay.destroy();
});

test('a row that grows again and again is followed each time', () => {
  const log = newLog();
  const stay = new StayAtBottom(log, { Observer: FakeObserver });
  stay.watch(document.createElement('div'));
  for (const height of [1060, 1100, 1500]) {
    log.scrollHeight = height; // chips, then a card, then the card's picture
    FakeObserver.last.grew();
    assert.equal(log.scrollTop, height);
  }
  stay.destroy();
});

test('a log that was a little short of its foot still follows, and a new conversation starts at the foot', () => {
  const log = newLog();
  log.scrollTop = 580; // 20px short, inside the slack
  const stay = new StayAtBottom(log, { Observer: FakeObserver });
  stay.watch(document.createElement('div'));
  log.scrollHeight = 1060;
  FakeObserver.last.grew();
  assert.equal(log.scrollTop, 1060);
  stay.reset();
  assert.equal(FakeObserver.last.rows.size, 0, 'the old rows are forgotten');
  stay.watch(document.createElement('div'));
  log.scrollHeight = 1200;
  log.scrollTop = 800;
  FakeObserver.last.grew();
  assert.equal(log.scrollTop, 1200);
  stay.destroy();
});

test('a browser with no ResizeObserver changes nothing', () => {
  const log = newLog();
  const stay = new StayAtBottom(log, { Observer: null });
  stay.watch(document.createElement('div'));
  log.scrollHeight = 1060;
  assert.equal(log.scrollTop, 600);
  stay.destroy();
});

test('the foot is within 40px of the bottom', () => {
  assert.equal(StayAtBottom.isNear({ scrollHeight: 1000, clientHeight: 400, scrollTop: 561 }), true);
  assert.equal(StayAtBottom.isNear({ scrollHeight: 1000, clientHeight: 400, scrollTop: 560 }), false);
});
