// Threads: a reply in a thread is a message whose body starts with [[thread:<parent id>]].
import assert from 'node:assert/strict';
import test from 'node:test';

import { ThreadMarker } from '../js/thread-model.js';

test('a thread reply starts with its parent’s marker, and reads back', () => {
  const body = ThreadMarker.add('<b>agreed</b>', 42);
  assert.equal(body, '[[thread:42]] <b>agreed</b>');
  assert.deepEqual(ThreadMarker.extract(body), { parentId: '42', html: '<b>agreed</b>' });
  assert.ok(ThreadMarker.isReply(body));
  const uuid = '0b6f5c1e-8f0a-4c3e-9d5a-1b2c3d4e5f60';
  assert.equal(ThreadMarker.extract(ThreadMarker.add('[[reply:7|Ada|hi]] ok', uuid)).parentId, uuid);
});

test('an ordinary message is no thread reply, and a marker later in the text doesn’t count', () => {
  assert.deepEqual(ThreadMarker.extract('hello'), { parentId: null, html: 'hello' });
  assert.equal(ThreadMarker.extract('see [[thread:4]]').parentId, null);
  assert.equal(ThreadMarker.isReply(null), false);
});

test('a thread needs a real message id', () => {
  assert.throws(() => ThreadMarker.add('x', ''), TypeError);
  assert.throws(() => ThreadMarker.add('x', 'a]]b'), TypeError);
});

test('the summary counts replies that weren’t deleted and names up to three people, newest first', () => {
  const reply = (senderName, sentAt, extra = {}) => ({ senderName, sentAt, isSelf: false, deleted: false, ...extra });
  const summary = ThreadMarker.summary([
    reply('Grace', '2026-11-29T10:00:00Z'),
    reply('Alan', '2026-11-29T10:01:00Z'),
    reply('Grace', '2026-11-29T10:02:00Z'),
    reply('Ada', '2026-11-29T10:03:00Z', { isSelf: true }),
    reply('Linus', '2026-11-29T10:04:00Z', { deleted: true }),
  ]);
  assert.equal(summary.count, 4);
  assert.deepEqual(summary.names, ['You', 'Grace', 'Alan']);
  assert.equal(summary.lastAt.toISOString(), '2026-11-29T10:03:00.000Z');
  assert.deepEqual(ThreadMarker.summary([]), { count: 0, names: [], lastAt: null });
});
