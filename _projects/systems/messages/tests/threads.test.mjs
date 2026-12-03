// Slack's threads in /dm: a reply in a thread is a message with a [[thread:<id>]] marker. The
// log keeps it out of the conversation and shows a summary under its message; the pane sends
// replies, keeps the marker through an edit, and the thread panel draws the thread.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fakeEvent, installFakeDom, settle } from './fake-dom.mjs';

const { document } = installFakeDom();

const { ThreadMarker, ThreadSummary } = await import('../js/thread-replies.js');
const { createMessageLog } = await import('../js/message-log.js');
const { createThread } = await import('../js/thread.js');
const { ThreadPanel } = await import('../js/thread-panel.js');
const { Mentions } = await import('../js/mentions.js');

const me = { id: 1, uid: 'ada', name: 'Ada Lovelace', pfp: null };
const richText = {
  renderRichMessage(container, raw) { container.appendChild(document.createTextNode(String(raw ?? ''))); },
};
const message = (id, body, extra = {}) => ({
  id, key: id, senderKey: 'Grace Hopper', senderName: 'Grace Hopper', senderPfp: null,
  body, sentAt: '2026-12-01T10:00:00Z', edited: false, deleted: false, image: null, ...extra,
});
const rowOf = (element, key) => element.querySelector(`[data-key="${key}"]`);

function makeLog(options = {}) {
  const element = document.createElement('div');
  const opened = [];
  const activity = [];
  const log = createMessageLog(element, {
    richText, me, onEdit() {}, onDelete() {}, threads: true,
    onOpenThread: (parent, focusKey) => opened.push([parent?.key, focusKey]),
    onThreadActivity: id => activity.push(id),
    ...options,
  });
  return { element, log, opened, activity };
}

test('ThreadMarker writes and reads a thread reply, with and without "also to the conversation"', () => {
  assert.equal(ThreadMarker.add('<p>hi</p>', 12), '[[thread:12]] <p>hi</p>');
  assert.equal(ThreadMarker.add('<p>hi</p>', '12', { alsoToChannel: true }), '[[thread:12|channel]] <p>hi</p>');
  assert.deepEqual(ThreadMarker.extract('[[thread:12|channel]] [[reply:3|Bo|x]] hi'), {
    parentId: '12', alsoToChannel: true, html: '[[reply:3|Bo|x]] hi',
  });
  assert.deepEqual(ThreadMarker.extract('just words'), { parentId: null, alsoToChannel: false, html: 'just words' });
  assert.throws(() => ThreadMarker.add('x', ''), TypeError);
  assert.throws(() => ThreadMarker.add('x', 'a]b'), TypeError);
});

test('ThreadSummary counts live replies and names up to three people, newest first', () => {
  const replies = [
    { senderName: 'Bo', sentAt: '2026-12-01T10:00:00Z' },
    { senderName: 'Cy', sentAt: '2026-12-01T10:01:00Z', deleted: true },
    { isSelf: true, sentAt: '2026-12-01T10:02:00Z' },
    { senderName: 'Di', sentAt: '2026-12-01T10:03:00Z' },
    { senderName: 'Ed', sentAt: '2026-12-01T10:04:00Z' },
  ];
  const summary = ThreadSummary.of(replies);
  assert.equal(summary.count, 4);
  assert.deepEqual(summary.people, ['Ed', 'Di', 'You']);
  assert.equal(summary.lastAt.toISOString(), '2026-12-01T10:04:00.000Z');
  assert.equal(ThreadSummary.countText(1), '1 reply');
});

test('a thread reply stays out of the log and its message shows how many replies it has', () => {
  const { element, log, activity } = makeLog();
  log.append(message('1', 'Who can review?'), false);
  log.append(message('2', '[[thread:1]] I can', { senderName: 'Bo', senderKey: 'Bo' }), false);
  log.append(message('3', '[[thread:1]] me too', { senderKey: 'ada' }), true);

  assert.equal(rowOf(element, '2'), null, 'the reply is in the thread, not the log');
  const summary = rowOf(element, '1').querySelector('.chat-thread-summary');
  assert.match(summary.textContent, /2 replies/);
  assert.equal(log.thread('1').replies.length, 2);
  assert.equal(log.thread('1').replies[0].body, 'I can', 'the marker is off the stored body');
  assert.deepEqual(activity, ['1', '1']);
  assert.equal(log.list().length, 3, 'the Shared panel still sees every message');
});

test('a reply also sent to the conversation shows in it, saying which thread', () => {
  const { element, log, opened } = makeLog();
  log.append(message('1', 'Plan for Friday'), false);
  log.append(message('2', '[[thread:1|channel]] Posting for all', { senderName: 'Bo' }), false);
  const row = rowOf(element, '2');
  assert.ok(row, 'it is in the log');
  const context = row.querySelector('.chat-thread-context');
  assert.match(context.textContent, /replied to a thread: Plan for Friday/);
  context.querySelector('.chat-system-link').dispatchEvent(fakeEvent('click'));
  assert.deepEqual(opened, [['1', '2']]);
  assert.match(rowOf(element, '1').querySelector('.chat-thread-summary').textContent, /1 reply/);
});

test('a reply whose message isn’t loaded, or in a log without threads (an embed), shows in the log', () => {
  const orphan = makeLog();
  orphan.log.append(message('9', '[[thread:4]] about that'), false);
  assert.ok(rowOf(orphan.element, '9'));
  assert.doesNotMatch(rowOf(orphan.element, '9').querySelector('.chat-msg-body').textContent, /\[\[thread/);

  const embed = makeLog({ threads: false });
  embed.log.append(message('1', 'hello'), false);
  embed.log.append(message('2', '[[thread:1]] hi back'), false);
  const row = rowOf(embed.element, '2');
  assert.ok(row);
  assert.equal(row.querySelector('.chat-thread-context').querySelector('.chat-system-link'), null, 'no thread to open in an embed');
});

test('deleting a reply updates the summary, and finding a reply opens its thread', () => {
  const { element, log, opened } = makeLog();
  log.append(message('1', 'question'), false);
  log.append(message('2', '[[thread:1]] answer'), false);
  log.markDeleted('2');
  assert.equal(rowOf(element, '1').querySelector('.chat-thread-summary'), null, 'no live replies, no summary');
  assert.equal(log.reveal('2'), true);
  assert.deepEqual(opened, [['1', '2']]);
});

test('Reply in thread, Save for later and Copy link are on each message when the page gives them', () => {
  const saves = [];
  const { element, log, opened } = makeLog({
    onSave: shown => { saves.push(shown.id); return true; },
    isSaved: shown => shown.id === '2',
    onCopyLink: async () => true,
  });
  log.append(message('1', 'one'), false);
  log.append(message('2', 'two'), false);
  const labels = key => rowOf(element, key).querySelectorAll('.chat-msg-action').map(button => button.getAttribute('aria-label'));
  assert.deepEqual(labels('1'), ['Reply in thread', 'Save for later', 'Copy link to message']);
  assert.deepEqual(labels('2'), ['Reply in thread', 'Remove from saved', 'Copy link to message']);

  rowOf(element, '1').querySelector('[data-action="thread"]').dispatchEvent(fakeEvent('click'));
  assert.deepEqual(opened, [['1', null]]);
  const save = rowOf(element, '1').querySelector('[data-action="save"]');
  save.dispatchEvent(fakeEvent('click'));
  assert.deepEqual(saves, ['1']);
  assert.equal(save.getAttribute('aria-pressed'), 'true');
});

test('the same person again within five minutes is grouped; a new person, a gap or a quote is not', () => {
  const { element, log } = makeLog({ richText: { ...richText, extractReplyMarker: body => (body.startsWith('[[reply:') ? { reply: { id: '1' }, html: 'q' } : { reply: null, html: body }) } });
  const at = minute => `2026-12-01T10:${String(minute).padStart(2, '0')}:00Z`;
  log.append(message('1', 'a', { sentAt: at(0) }), false);
  log.append(message('2', 'b', { sentAt: at(2) }), false);
  log.append(message('3', 'c', { sentAt: at(20) }), false);
  log.append(message('4', 'd', { sentAt: at(21), senderKey: 'Bo', senderName: 'Bo' }), false);
  log.append(message('5', '[[reply:4|Bo|d]] e', { sentAt: at(22), senderKey: 'Bo', senderName: 'Bo' }), false);
  const grouped = ['1', '2', '3', '4', '5'].map(key => rowOf(element, key).classList.contains('is-continued'));
  assert.deepEqual(grouped, [false, true, false, false, false]);
});

test('lastOwnMessage is your newest message that can be edited', () => {
  const { log } = makeLog();
  log.append(message('1', 'mine', { senderKey: 'ada' }), true);
  log.append(message('2', 'theirs'), false);
  log.append(message('3', '[[thread:2]] in a thread', { senderKey: 'ada' }), true);
  assert.equal(log.lastOwnMessage().key, '1');
});

test('mentions of known people are marked in a message, yours most of all', () => {
  const body = document.createElement('div');
  body.appendChild(document.createTextNode('ping @Ada Lovelace and @Grace Hopper, not @Adam'));
  assert.equal(Mentions.highlight(body, ['Ada Lovelace', 'Grace Hopper', 'Ada'], 'Ada Lovelace'), 2);
  const marks = body.querySelectorAll('mark');
  assert.deepEqual(marks.map(mark => [mark.textContent, mark.className]), [
    ['@Ada Lovelace', 'chat-mention is-me'], ['@Grace Hopper', 'chat-mention'],
  ]);
  assert.equal(body.textContent, 'ping @Ada Lovelace and @Grace Hopper, not @Adam');
});

test('Mentions reads the @ being typed and offers matching people, starts-with first, never you', () => {
  assert.equal(Mentions.typedQuery('hey @gr'), 'gr');
  assert.equal(Mentions.typedQuery('@'), '');
  assert.equal(Mentions.typedQuery('mail me at a@b'), null, 'an email address is not a mention');
  const people = [{ name: 'Grace Hopper', uid: 'grace' }, { name: 'Ada Lovelace', uid: 'ada' }, { name: 'Margaret Hamilton', uid: 'mh' }];
  assert.deepEqual(Mentions.matches(people, 'ha', { exclude: 'ada' }).map(person => person.name), ['Margaret Hamilton']);
  assert.deepEqual(Mentions.matches(people, '', { exclude: 'ada' }).map(person => person.name), ['Grace Hopper', 'Margaret Hamilton']);
});

// ── The pane and the panel ──────────────────────────────────────────────────────
const composers = [];
function stubRichText() {
  return {
    ...richText,
    createRichComposer() {
      let html = '';
      const element = document.createElement('div');
      const editor = document.createElement('div');
      element.appendChild(editor);
      const composer = {
        element, editor, focus() {}, clear() { html = ''; }, setHTML(value) { html = value; }, getHTML: () => html,
        isEmpty: () => html === '', isOverLimit: () => false, setEnabled() {}, destroy() {},
      };
      composers.push(composer);
      return composer;
    },
  };
}

function makePane(history, options = {}) {
  const make = tag => document.createElement(tag);
  const elements = { title: make('h2'), subtitle: make('small'), messages: make('div'), formStatus: make('p'), form: make('form'), cancelEdit: make('button'), send: make('button') };
  elements.form.append(elements.cancelEdit, elements.send);
  const sent = [];
  const edits = [];
  const api = {
    groupMessages: async () => history,
    sendGroupMessage: async (id, html) => { sent.push(html); return [...history, { id: String(100 + sent.length), author: me.name, message: html, date: '2026-12-01T11:00:00Z' }]; },
    editGroupMessage: async (id, messageId, html) => { edits.push([messageId, html]); },
  };
  const socket = { follow() {}, unfollow() {}, isConnected: () => true };
  const rich = stubRichText();
  let panel = null;
  const pane = createThread({
    elements, api, socket, richText: rich, me, threads: true,
    onOpenThread: (parent, focusKey) => panel.open(parent, focusKey),
    onThreadActivity: id => panel?.refresh(id),
    ...options,
  });
  const panelElements = {
    panel: make('aside'), title: make('h2'), subtitle: make('small'), log: make('div'), form: make('form'), send: make('button'),
    alsoSend: Object.assign(make('input'), { checked: false }), alsoLabel: make('span'), status: make('p'), close: make('button'), menuHost: null,
  };
  panelElements.panel.hidden = true;
  const changes = [];
  panel = new ThreadPanel({
    elements: panelElements, pane, richText: rich, conversationName: () => 'Team Turing', onOpenChange: open => changes.push(open),
  });
  return { pane, panel, elements, panelElements, sent, edits, changes };
}

const groupRaw = (id, author, text) => ({ id, author, message: text, date: '2026-12-01T10:00:00Z' });

test('the thread panel shows a message and its replies, and sends a reply with the thread marker', async () => {
  const { pane, panel, elements, panelElements, sent, changes } = makePane([
    groupRaw('1', 'Grace Hopper', 'Who can review?'),
    groupRaw('2', 'Bo', '[[thread:1]] I can'),
  ]);
  pane.open('group', 7, { title: 'Team Turing', subtitle: '' });
  await settle();

  rowOf(elements.messages, '1').querySelector('[data-action="thread"]').dispatchEvent(fakeEvent('click'));
  assert.equal(panel.isOpen(), true);
  assert.deepEqual(changes, [true]);
  assert.equal(panelElements.panel.hidden, false);
  assert.ok(rowOf(panelElements.log, '1'), 'the message the thread hangs from');
  assert.ok(rowOf(panelElements.log, '2'), 'its reply');
  assert.equal(rowOf(panelElements.log, '2').querySelector('.chat-thread-context'), null, 'no "in a thread" note inside the thread');
  assert.equal(panelElements.alsoLabel.textContent, 'Also send to Team Turing');

  assert.equal(await pane.sendThreadReply('1', '<p>thanks :tada:</p>', { alsoToChannel: false }), '');
  assert.deepEqual(sent, ['[[thread:1]] <p>thanks 🎉</p>']);
  await settle();
  assert.ok(rowOf(panelElements.log, '101'), 'the new reply shows in the panel');
  assert.equal(rowOf(elements.messages, '101'), null, 'and not in the conversation');

  panel.close();
  assert.deepEqual(changes, [true, false]);
});

test('editing a thread reply keeps it in its thread', async () => {
  const { pane, elements, panelElements, edits } = makePane([
    groupRaw('1', 'Grace Hopper', 'Who can review?'),
    groupRaw('2', me.name, '[[thread:1]] I can'),
  ]);
  pane.open('group', 7, { title: 'Team Turing', subtitle: '' });
  await settle();
  rowOf(elements.messages, '1').querySelector('[data-action="thread"]').dispatchEvent(fakeEvent('click'));
  const edit = rowOf(panelElements.log, '2').querySelectorAll('.chat-msg-action').find(button => button.getAttribute('aria-label') === 'Edit message');
  edit.dispatchEvent(fakeEvent('click'));
  elements.form.dispatchEvent(fakeEvent('submit'));
  await settle();
  assert.deepEqual(edits, [['2', '[[thread:1]] I can']]);
});

test('↑ in an empty box edits your last message; drafts come back when you return to a conversation', async () => {
  const kept = new Map();
  const drafts = {
    get: (kind, id) => kept.get(`${kind}:${id}`) || '',
    set: (kind, id, html) => (html ? kept.set(`${kind}:${id}`, html) : kept.delete(`${kind}:${id}`)),
    clear: (kind, id) => kept.delete(`${kind}:${id}`),
  };
  const history = [groupRaw('1', me.name, 'my last'), groupRaw('2', 'Bo', 'theirs')];
  const { pane, elements } = makePane(history, { drafts });
  const composer = composers.at(-2); // the pane's; the panel made its own after it
  pane.open('group', 7, { title: 'A', subtitle: '' });
  await settle();
  const composerElement = elements.form.querySelector('div');
  const up = fakeEvent('keydown', { key: 'ArrowUp' });
  composerElement.dispatchEvent(up);
  assert.equal(up.defaultPrevented, true);
  assert.equal(elements.cancelEdit.hidden, false, 'editing');
  composerElement.dispatchEvent(fakeEvent('keydown', { key: 'Escape' }));
  assert.equal(elements.cancelEdit.hidden, true);

  // A draft is kept when you move to another conversation and back.
  kept.set('group:8', '<p>half written</p>');
  composer.setHTML('<p>for A</p>');
  pane.open('group', 8, { title: 'B', subtitle: '' });
  await settle();
  assert.equal(kept.get('group:7'), '<p>for A</p>', 'what was typed in A is kept for A');
  assert.equal(composer.getHTML(), '<p>half written</p>', 'B’s draft is back in the box');
  composer.clear();
  pane.close();
  assert.equal(kept.has('group:8'), false, 'an emptied box forgets the draft');
});
