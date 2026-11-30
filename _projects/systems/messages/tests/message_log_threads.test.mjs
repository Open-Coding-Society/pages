// The log's Slack-style parts: thread replies held under their message, messages grouped by
// sender, Save for later and Copy link, and a log without Edit.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from './fake-dom.mjs';

installFakeDom();

const { createMessageLog } = await import('../js/message-log.js');

const me = { uid: 'ada', name: 'Ada Lovelace', pfp: null };
const richText = {
  renderRichMessage(container, raw) { container.appendChild(document.createTextNode(String(raw ?? ''))); },
};

const message = (id, body, extra = {}) => ({
  id, key: id, senderKey: 'Grace Hopper', senderName: 'Grace Hopper', senderPfp: null,
  body, sentAt: '2026-11-29T18:00:00Z', edited: false, deleted: false, image: null, ...extra,
});

function makeLog(options = {}) {
  const element = document.createElement('div');
  const opened = [];
  const changed = [];
  const log = createMessageLog(element, {
    richText, me, onEdit() {}, onDelete() {},
    onOpenThread: parent => opened.push(parent.id),
    onThreadChange: parentId => changed.push(parentId),
    ...options,
  });
  return { element, log, opened, changed };
}

test('a thread reply is kept under its message, which says how many replies it has', () => {
  const { element, log, opened, changed } = makeLog();
  log.append(message('p1', 'who has the slides?'), false);
  log.append(message('r1', '[[thread:p1]] not me', { senderName: 'Alan Turing', senderKey: 'Alan Turing' }), false);
  log.append(message('r2', '[[thread:p1]] I do', { senderKey: 'Ada Lovelace' }), true);
  assert.equal(element.querySelectorAll('.chat-msg').length, 1, 'replies are not drawn in the chat');
  const summary = element.querySelector('[data-key="p1"]').querySelector('.chat-thread-summary');
  assert.equal(summary.querySelector('.chat-thread-count').textContent, '2 replies');
  assert.deepEqual(changed, ['p1', 'p1']);
  assert.deepEqual(log.repliesOf('p1').map(reply => reply.id), ['r1', 'r2']);
  summary.click();
  assert.deepEqual(opened, ['p1']);
});

test('deleting a reply counts it out, and an edit stays in the thread', () => {
  const { element, log, changed } = makeLog();
  log.append(message('p1', 'question'), false);
  log.append(message('r1', '[[thread:p1]] one'), false);
  log.append(message('r2', '[[thread:p1]] two'), false);
  log.markDeleted('r1');
  assert.equal(element.querySelector('.chat-thread-count').textContent, '1 reply');
  log.updateBody('r2', '[[thread:p1]] two, edited');
  assert.equal(log.get('r2').body, '[[thread:p1]] two, edited');
  assert.equal(element.querySelectorAll('.chat-msg').length, 1);
  assert.equal(changed.at(-1), 'p1');
});

test('the thread panel’s log draws replies like any message, without their marker', () => {
  const { element, log } = makeLog({ showThreadReplies: true, onOpenThread: null });
  log.append(message('r1', '[[thread:p1]] not me'), false);
  assert.equal(element.querySelector('.chat-msg-body').textContent, 'not me');
  assert.equal(element.querySelector('[data-action="thread"]'), null);
});

test('the same person within five minutes joins their last message', () => {
  const { element, log } = makeLog();
  log.append(message('m1', 'one', { sentAt: '2026-11-29T18:00:00Z' }), false);
  log.append(message('m2', 'two', { sentAt: '2026-11-29T18:02:00Z' }), false);
  log.append(message('m3', 'three', { sentAt: '2026-11-29T18:20:00Z' }), false);
  log.append(message('m4', 'mine', { sentAt: '2026-11-29T18:20:30Z', senderKey: 'ada' }), true);
  const grouped = key => element.querySelector(`[data-key="${key}"]`).classList.contains('is-continuation');
  assert.deepEqual(['m1', 'm2', 'm3', 'm4'].map(grouped), [false, true, false, false]);
});

test('Save for later, Copy link and Reply in thread are on each message', () => {
  const saves = [];
  const links = [];
  const { element, log } = makeLog({
    onSave: (stored, saved) => saves.push([stored.id, saved]),
    isSaved: stored => stored.id === 'm2',
    onCopyLink: stored => links.push(stored.id),
  });
  log.append(message('m1', 'hello'), false);
  log.append(message('m2', 'saved already'), false);
  const save = key => element.querySelector(`[data-key="${key}"]`).querySelector('[data-action="save"]');
  assert.equal(save('m1').getAttribute('aria-pressed'), 'false');
  assert.equal(save('m2').getAttribute('aria-pressed'), 'true');
  save('m1').click();
  assert.deepEqual(saves, [['m1', true]]);
  log.setSaved('m1', true);
  assert.equal(save('m1').getAttribute('aria-pressed'), 'true');
  assert.equal(save('m1').getAttribute('aria-label'), 'Remove from saved');
  element.querySelector('[data-key="m1"]').querySelector('[aria-label="Copy link to message"]').click();
  assert.deepEqual(links, ['m1']);
  assert.ok(element.querySelector('[data-key="m1"]').querySelector('[data-action="thread"]'));
});

test('without onEdit your messages have Delete but no Edit', () => {
  const { element, log } = makeLog({ onEdit: null });
  log.append(message('m1', 'mine', { senderKey: 'ada' }), true);
  const row = element.querySelector('[data-key="m1"]');
  assert.equal(row.querySelector('[aria-label="Edit message"]'), null);
  assert.ok(row.querySelector('[aria-label="Delete message"]'));
});

test('mentions of people in the chat are marked', () => {
  const { element, log } = makeLog({ mentionNames: () => ['Grace Hopper', 'grace', 'Ada Lovelace', 'ada'] });
  log.append(message('m1', 'thanks @ada and @Grace Hopper'), false);
  const marks = element.querySelectorAll('mark.chat-mention');
  assert.deepEqual([...marks].map(mark => mark.textContent), ['@ada', '@Grace Hopper']);
  assert.ok(marks[0].classList.contains('is-me'));
});

test('a log that can’t open threads (an embedded chat) shows replies in line', () => {
  const { element, log } = makeLog({ onOpenThread: null });
  log.append(message('p1', 'question'), false);
  log.append(message('r1', '[[thread:p1]] answer'), false);
  assert.equal(element.querySelectorAll('.chat-msg').length, 2);
  assert.equal(element.querySelector('[data-key="r1"]').querySelector('.chat-msg-body').textContent, 'answer');
});
