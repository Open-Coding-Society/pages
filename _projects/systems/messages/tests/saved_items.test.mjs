// Saved for later: which messages are saved, and saving or removing one.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from './fake-dom.mjs';

installFakeDom();

const { SavedItems } = await import('../js/saved-items.js');

test('an excerpt is the message as plain text, without its markers', () => {
  assert.equal(SavedItems.excerpt('[[thread:4]] <b>see</b> you&nbsp;at 3 &amp; bring snacks'), 'see you at 3 & bring snacks');
  assert.equal(SavedItems.excerpt('x'.repeat(400)).length, 280);
  assert.equal(SavedItems.excerpt(null), '');
});

test('saving and removing keep the list in step with Spring', async () => {
  const calls = [];
  const api = {
    savedMessages: async () => [{ type: 'group', chatId: 3, messageId: 'abc', excerpt: 'old', senderName: 'Grace' }],
    saveMessage: async (kind, chatId, messageId, details) => {
      calls.push(['save', kind, chatId, messageId, details.excerpt]);
      return { type: kind, chatId, messageId: String(messageId), excerpt: details.excerpt };
    },
    unsaveMessage: async (kind, chatId, messageId) => calls.push(['remove', kind, chatId, messageId]),
  };
  const count = document.createElement('small');
  const changes = [];
  const saved = new SavedItems({ api, elements: { count }, onOpen: () => true, onChange: (...args) => changes.push(args) });
  await saved.load();
  assert.ok(saved.has('group', 3, 'abc'));
  assert.equal(count.textContent, '1');

  assert.equal(await saved.toggle('dm', 9, { id: 42, body: '<i>hi</i>' }, { senderName: 'Ada' }, true), true);
  assert.ok(saved.has('dm', 9, 42));
  assert.deepEqual(calls[0], ['save', 'dm', 9, 42, 'hi']);
  assert.equal(count.textContent, '2');

  assert.equal(await saved.toggle('dm', 9, { id: 42 }, {}, false), false);
  assert.ok(!saved.has('dm', 9, 42));
  assert.deepEqual(changes.map(change => change[3]), [true, false]);
});

test('a save Spring refuses leaves the message as it was', async t => {
  t.mock.method(console, 'warn', () => {});
  const api = { savedMessages: async () => [], saveMessage: async () => { throw new Error('HTTP 409'); } };
  const saved = new SavedItems({ api, elements: {}, onOpen: () => true });
  await saved.load();
  assert.equal(await saved.toggle('dm', 1, { id: 5, body: 'x' }, {}, true), false);
  assert.ok(!saved.has('dm', 1, 5));
});
