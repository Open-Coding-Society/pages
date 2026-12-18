// The message log a host can reword, show read-only and reformat (formatBody), as the
// embedded chats do, while /dm keeps its own wording.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fakeEvent, installFakeDom, settle } from './fake-dom.mjs';

installFakeDom();

const { LOG_TEXTS, createMessageLog, fillText, shownBody, withTexts } = await import('../js/message-log.js');

const me = { uid: 'ada', name: 'Ada Lovelace', pfp: null };
// Bodies arrive as stored HTML; this stub keeps them as text so a test can read them.
const richText = {
  renderRichMessage(container, raw) { container.appendChild(document.createTextNode(String(raw ?? ''))); },
};

function makeLog(options = {}) {
  const element = document.createElement('div');
  const edits = [];
  const log = createMessageLog(element, {
    richText, me, onEdit: message => edits.push(message), onDelete() {}, ...options,
  });
  return { element, log, edits };
}

const message = (id, body, extra = {}) => ({
  id, key: id, senderKey: 'Grace Hopper', senderName: 'Grace Hopper', senderPfp: null,
  body, sentAt: null, edited: false, deleted: false, image: null, ...extra,
});
const bodyOf = (element, key) => element.querySelector(`[data-key="${key}"]`).querySelector('.chat-msg-body');

test('fillText fills each {slot} and leaves one without a value as written', () => {
  assert.equal(fillText('{sender} shared {filename}', { sender: 'Ada', filename: 'plan.pdf' }), 'Ada shared plan.pdf');
  assert.equal(fillText('Image from {name}', {}), 'Image from {name}');
  assert.equal(fillText('No slots', { name: 'x' }), 'No slots');
});

test('withTexts keeps the defaults a host leaves out and ignores keys and values it cannot use', () => {
  const merged = withTexts({ you: 'You', edited: '(edited)' }, { you: 'Du', edited: 42, extra: 'unused' });
  assert.deepEqual(merged, { you: 'Du', edited: '(edited)' });
  assert.throws(() => withTexts(LOG_TEXTS, null), TypeError);
  assert.throws(() => withTexts(LOG_TEXTS, ['Du']), TypeError);
});

test('shownBody shows what formatBody makes of a message, and the body as sent if formatBody fails', t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const sent = message('m1', 'hello');
  assert.equal(shownBody(sent, null), 'hello');
  assert.equal(shownBody(sent, (body, shown) => `${shown.senderName}: ${body}`), 'Grace Hopper: hello');
  assert.equal(shownBody(sent, () => { throw new Error('boom'); }), 'hello');
  assert.equal(warn.mock.callCount(), 1);
});

test('a log made without texts says what /dm says', () => {
  const { element, log } = makeLog();
  log.append(message('m1', 'mine', { edited: true }), true);
  log.append(message('m2', 'gone', { deleted: true }), false);
  const mine = element.querySelector('[data-key="m1"]');
  assert.equal(mine.querySelector('.chat-msg-sender').textContent, 'You');
  assert.equal(mine.querySelector('.chat-msg-edited').textContent, '(edited)');
  assert.deepEqual(mine.querySelectorAll('.chat-msg-action').map(button => button.getAttribute('aria-label')), ['Edit message', 'Delete message']);
  const gone = bodyOf(element, 'm2');
  assert.equal(gone.textContent, 'This message was deleted.');
  assert.ok(gone.classList.contains('is-deleted'));
});

test('texts reword the log', () => {
  const { element, log } = makeLog({ texts: { you: 'Du', deleted: 'Gelöscht.', imageFrom: 'Bild von {name}' } });
  log.append(message('m1', 'hallo'), true);
  log.append(message('m2', '', { image: '/images/plan.png' }), false);
  log.markDeleted('m1');
  assert.equal(element.querySelector('[data-key="m1"]').querySelector('.chat-msg-sender').textContent, 'Du');
  assert.equal(bodyOf(element, 'm1').textContent, 'Gelöscht.');
  assert.equal(element.querySelector('[data-key="m2"]').querySelector('img.ocs__image-frame').alt, 'Bild von Grace Hopper');
  assert.equal(element.querySelector('[data-key="m2"]').querySelector('.chat-msg-image-link').target, '_blank');
});

test('a read-only log offers no edit or delete, even on your own messages', () => {
  const { element, log } = makeLog({ readOnly: true });
  log.append(message('m1', 'mine'), true);
  assert.ok(!element.querySelector('.chat-msg-actions'), 'no .chat-msg-actions is built');
});

test('formatBody changes what a message and its edits show, but Edit still loads the body as sent', () => {
  const { element, log, edits } = makeLog({ formatBody: body => body.toUpperCase() });
  log.append(message('m1', 'first draft'), true);
  assert.equal(bodyOf(element, 'm1').textContent, 'FIRST DRAFT');
  log.updateBody('m1', 'second draft');
  assert.equal(bodyOf(element, 'm1').textContent, 'SECOND DRAFT');
  element.querySelector('[data-key="m1"]').querySelector('.chat-msg-action').dispatchEvent({ type: 'click' });
  assert.equal(edits[0].body, 'second draft');
});

test('a formatBody that is not a function is refused when the log is made', () => {
  assert.throws(() => makeLog({ formatBody: 'uppercase' }), TypeError);
});

// The image viewer. A plain click opens it over the conversation; the ways people ask
// for a new tab on purpose are left to the browser.
function withImage(options = {}) {
  const made = makeLog(options);
  made.log.append(message('m1', '', { image: '/images/plan.png' }), false);
  made.link = made.element.querySelector('.chat-msg-image-link');
  return made;
}

test('a plain click on a sent image opens the viewer instead of following the link', () => {
  const { log, link } = withImage();
  const event = fakeEvent('click');
  link.dispatchEvent(event);
  assert.ok(event.defaultPrevented, 'the link is not followed');
  assert.ok(log.isViewerOpen(), 'the viewer is open');
  const image = document.body.querySelector('.chat-image-viewer-image');
  assert.equal(image.src, '/images/plan.png');
  assert.equal(image.alt, 'Image from Grace Hopper');
  log.destroy();
});

test('the viewer is not opened by the clicks that mean "open in a new tab"', () => {
  for (const props of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    const { log, link } = withImage();
    const event = fakeEvent('click', props);
    link.dispatchEvent(event);
    assert.ok(!event.defaultPrevented, `${JSON.stringify(props)} is left to the browser`);
    assert.ok(!log.isViewerOpen(), `${JSON.stringify(props)} opens no viewer`);
    log.destroy();
  }
});

test('the viewer closes on the image, the backdrop and Escape, and stops listening after', () => {
  const { log, link } = withImage();
  link.dispatchEvent(fakeEvent('click'));
  document.body.querySelector('.chat-image-viewer-image').dispatchEvent(fakeEvent('click'));
  assert.ok(!log.isViewerOpen(), 'clicking the image closes it');

  link.dispatchEvent(fakeEvent('click'));
  const viewer = document.body.querySelector('.chat-image-viewer');
  viewer.dispatchEvent(fakeEvent('click', { target: viewer }));
  assert.ok(!log.isViewerOpen(), 'clicking the backdrop closes it');

  link.dispatchEvent(fakeEvent('click'));
  document.dispatchEvent(fakeEvent('keydown', { key: 'Escape' }));
  assert.ok(!log.isViewerOpen(), 'Escape closes it');

  // Closed, so Escape is no longer listened for: nothing is left on the document.
  const after = fakeEvent('keydown', { key: 'Escape' });
  document.dispatchEvent(after);
  assert.ok(!after.defaultPrevented, 'the Escape listener was taken back on close');
  log.destroy();
});

test('a click inside the viewer that is not the backdrop leaves it open', () => {
  const { log, link } = withImage();
  link.dispatchEvent(fakeEvent('click'));
  const viewer = document.body.querySelector('.chat-image-viewer');
  const close = viewer.querySelector('.chat-image-viewer-close');
  viewer.dispatchEvent(fakeEvent('click', { target: close }));
  assert.ok(log.isViewerOpen(), 'the backdrop handler ignores clicks on its children');
  close.dispatchEvent(fakeEvent('click'));
  assert.ok(!log.isViewerOpen(), 'the close button closes it');
  log.destroy();
});

test('deleting a message whose image is open closes the viewer', () => {
  const { log, link } = withImage();
  link.dispatchEvent(fakeEvent('click'));
  assert.ok(log.isViewerOpen());
  log.markDeleted('m1');
  assert.ok(!log.isViewerOpen(), 'the viewer does not outlive the image it was showing');
  log.destroy();
});

test('destroy takes the viewer off the page', () => {
  const { log, link } = withImage();
  link.dispatchEvent(fakeEvent('click'));
  assert.ok(document.body.querySelector('.chat-image-viewer'), 'built on first use');
  log.destroy();
  assert.ok(!document.body.querySelector('.chat-image-viewer'), 'and removed again');
});

test('a host can reword the viewer close button', () => {
  const { log, link } = withImage({ texts: { closeImage: 'Bild schließen' } });
  link.dispatchEvent(fakeEvent('click'));
  const close = document.body.querySelector('.chat-image-viewer-close');
  assert.equal(close.getAttribute('aria-label'), 'Bild schließen');
  log.destroy();
});

test('reveal scrolls to a message and marks it, and only the newest find stays marked', () => {
  const { element, log } = makeLog();
  log.append(message('m1', 'first'), false);
  log.append(message('m2', 'second'), false);
  const first = element.querySelector('[data-key="m1"]');
  const second = element.querySelector('[data-key="m2"]');

  assert.equal(log.reveal('m1'), true);
  assert.equal(first.classList.contains('is-found'), true);
  assert.deepEqual(first.scrolledIntoView, { block: 'center' });

  assert.equal(log.reveal('m2'), true);
  assert.equal(first.classList.contains('is-found'), false);
  assert.equal(second.classList.contains('is-found'), true);
});

test('reveal says when the message is not in the log', () => {
  const { log } = makeLog();
  log.append(message('m1', 'first'), false);
  assert.equal(log.reveal('m9'), false);
});

test('with onSchedule, anyone\'s message gets an Add to calendar button; edit and delete stay on your own', () => {
  const scheduled = [];
  const { element, log } = makeLog({ onSchedule: (shown, opener) => scheduled.push([shown.id, opener]) });
  log.append(message('m1', 'lunch friday'), false);
  log.append(message('m2', 'ok', { senderKey: 'ada' }), true);

  const labels = key => element.querySelector(`[data-key="${key}"]`).querySelectorAll('.chat-msg-action').map(b => b.getAttribute('aria-label'));
  assert.deepEqual(labels('m1'), ['Add to calendar']);
  assert.deepEqual(labels('m2'), ['Add to calendar', 'Edit message', 'Delete message']);

  const button = element.querySelector('[data-key="m1"]').querySelector('.chat-msg-action');
  button.dispatchEvent(fakeEvent('click'));
  assert.deepEqual(scheduled, [['m1', button]]);
});

test('no Add to calendar button in a read-only log, on a deleted message, or without onSchedule', () => {
  const readOnly = makeLog({ onSchedule() {}, readOnly: true });
  readOnly.log.append(message('m1', 'hi'), false);
  assert.equal(readOnly.element.querySelector('.chat-msg-action'), null);

  const { element, log } = makeLog({ onSchedule() {} });
  log.append(message('m2', '', { deleted: true }), false);
  assert.equal(element.querySelector('.chat-msg-action'), null);

  const plain = makeLog();
  plain.log.append(message('m3', 'hi'), false);
  assert.equal(plain.element.querySelector('.chat-msg-actions'), null);
});

// ── GitHub cards ─────────────────────────────────────────────────────────────────────
// linkCards(html) is what the page passes: GitHubCards.forBody, a box of cards or null.
function cardLog(options = {}) {
  const asked = [];
  const { element, log } = makeLog({
    linkCards: html => {
      asked.push(html);
      if (!/github\.com/.test(html)) return null;
      const box = document.createElement('div');
      const card = document.createElement('a');
      card.className = 'ocs__nav-card ocs__nav-card--compact';
      box.appendChild(card);
      return box;
    },
    onReply() {},
    ...options,
  });
  return { element, log, asked };
}
const mainOf = (element, key) => element.querySelector(`[data-key="${key}"]`).querySelector('.chat-msg-main');
const partsOf = (element, key) => mainOf(element, key).children.map(child => child.className);

test('a message with a GitHub link gets its cards last, before the action bar', () => {
  const { element, log } = cardLog();
  log.append(message('m1', 'look https://github.com/Open-Coding-Society/pages/pull/2066'), false);
  log.append(message('m2', 'no links here'), false);

  assert.deepEqual(partsOf(element, 'm1'), ['chat-msg-meta', 'chat-msg-body', 'chat-cards', 'chat-msg-actions']);
  assert.equal(mainOf(element, 'm2').querySelector('.chat-cards'), null);
});

test('an edit redraws the cards, and a deleted message drops them', () => {
  const { element, log } = cardLog();
  log.append(message('m1', 'see https://github.com/a/b/pull/1'), true);

  log.updateBody('m1', 'nothing to show now');
  assert.equal(mainOf(element, 'm1').querySelector('.chat-cards'), null);
  log.updateBody('m1', 'back: https://github.com/a/b/pull/2');
  assert.deepEqual(partsOf(element, 'm1'), ['chat-msg-meta', 'chat-msg-body', 'chat-cards', 'chat-msg-actions']);

  log.markDeleted('m1');
  assert.equal(mainOf(element, 'm1').querySelector('.chat-cards'), null);
});

test('a link only inside the quote of a reply makes no card', () => {
  const { log, asked } = cardLog({ richText: { ...richText, extractReplyMarker: body => ({ reply: { id: '9' }, html: body.replace(/^\[\[reply:[^\]]*\]\]/, '') }) } });
  log.append(message('m1', '[[reply:9|Grace|see https://github.com/a/b/pull/1]] thanks!'), false);

  assert.deepEqual(asked, [' thanks!']);
});

test('cards come from what the message shows: a link formatBody takes out makes no card', () => {
  const { element, log, asked } = cardLog({ formatBody: body => body.replace(/https:\/\/\S+/g, '(link removed)') });
  log.append(message('m1', 'see https://github.com/a/b/pull/1'), false);

  assert.deepEqual(asked, ['see (link removed)']);
  assert.equal(mainOf(element, 'm1').querySelector('.chat-cards'), null);
});

// ── Pins ─────────────────────────────────────────────────────────────────────────────
// A pin is a message of its own ([[pin:<id>]]); the log draws it as a one-line note and
// marks the message it pins.
const pinRow = (id, senderName, body, extra = {}) => ({ ...message(id, body, extra), senderKey: senderName, senderName });

test('a pin message shows as a note that names who pinned what, and the message gets marked', () => {
  const pinned = [];
  const { element, log } = makeLog({ onPin: (stored, isPinned) => pinned.push([stored.id, isPinned]) });
  log.append(pinRow('m1', 'Grace', 'Demo is Friday at 3'), false);
  log.append(pinRow('m2', 'Ada Lovelace', '[[pin:m1]]'), true);
  const note = element.querySelector('.chat-pin-note');
  assert.match(note.textContent, /You pinned a message:/);
  assert.match(note.textContent, /Demo is Friday at 3/);
  const target = element.querySelector('[data-key="m1"]');
  assert.equal(target.classList.contains('is-pinned'), true);
  assert.match(target.textContent, /Pinned/);
  const pinButton = target.querySelector('[data-action="pin"]');
  assert.equal(pinButton.getAttribute('aria-label'), 'Unpin');
  assert.equal(pinButton.getAttribute('aria-pressed'), 'true');
  pinButton.dispatchEvent(fakeEvent('click'));
  assert.deepEqual(pinned, [['m1', true]]);
  assert.equal(log.isPinned('m1'), true);
  assert.equal(element.querySelector('[data-key="m2"]').querySelector('[data-action="pin"]'), null, 'a pin note has no Pin button');
});

test('an unpin, or deleting the pin message, takes the pin away', () => {
  const { element, log } = makeLog({ onPin() {} });
  log.append(pinRow('m1', 'Grace', 'hello'), false);
  log.append(pinRow('p1', 'Grace', '[[pin:m1]]'), false);
  assert.equal(log.isPinned('m1'), true);
  log.markDeleted('p1');
  assert.equal(log.isPinned('m1'), false);
  assert.equal(element.querySelector('.chat-pin-note'), null);
  log.append(pinRow('p2', 'Alan', '[[pin:m1]]'), false);
  log.append(pinRow('p3', 'Alan', '[[unpin:m1]]'), false);
  assert.equal(log.isPinned('m1'), false);
  assert.match(element.textContent, /Alan unpinned a message:/);
  assert.equal(element.querySelector('[data-key="m1"]').classList.contains('is-pinned'), false);
});

test('a pinned message that is deleted drops out, and a read-only log has no Pin buttons', () => {
  const { element, log } = makeLog({ onPin() {} });
  log.append(pinRow('m1', 'Grace', 'hello'), false);
  log.append(pinRow('p1', 'Grace', '[[pin:m1]]'), false);
  log.markDeleted('m1');
  assert.equal(log.isPinned('m1'), false);
  assert.equal(element.querySelector('[data-key="m1"]').querySelector('.chat-msg-pinned'), null);

  const readOnly = makeLog({ readOnly: true });
  readOnly.log.append(pinRow('m1', 'Grace', 'hello'), false);
  readOnly.log.append(pinRow('p1', 'Grace', '[[pin:m1]]'), false);
  assert.equal(readOnly.element.querySelector('[data-action="pin"]'), null);
  assert.equal(readOnly.log.isPinned('m1'), true, 'the mark still shows who pinned what');
});

// ── Calls ────────────────────────────────────────────────────────────────────────────
// Spring writes [[call:started|…]] and [[call:ended|…]] into the chat (call-record.js reads
// them, record-notes.js draws them): a line each on the chat's timeline, with Join on a call
// that is live. record_notes.test.mjs covers the lines' wording and Join's state in full.
const callStart = '[[call:started|5|DM|12]]';
const callEnd = '[[call:ended|5|DM|12|2026-12-16T10:00:00Z|2026-12-16T10:12:00Z|Grace%20Hopper:,Ada%20Lovelace:ROLE_TEACHER|0]]';
const callLink = record => `/calls/?dm=${record.contextKey}`;
const callLine = (element, key) => element.querySelector(`li[data-key="${key}"]`);

test('a started call is a line with Join to the host\'s callLink while it is live, never the marker', () => {
  const { element, log } = makeLog({ callLink, joinCalls: true, onReply() {}, onReact: async () => {} });
  log.append(pinRow('c1', 'Grace Hopper', callStart), false);
  log.setLiveCalls([5]);
  const line = callLine(element, 'c1');
  assert.doesNotMatch(element.textContent, /\[\[call:/);
  const join = line.querySelector('[data-action="join-call"]');
  assert.equal(join.tagName.toLowerCase(), 'a');
  assert.equal(join.getAttribute('href'), '/calls/?dm=12');
  assert.equal(join.className, 'ocs__btn ocs__btn--icon small accent fill');
  assert.equal(join.textContent, 'Join');
  assert.equal(line.querySelector('.chat-msg-actions'), null, 'a call line has no Reply, React, Edit or Delete');
});

test('the end of a call says how long it ran and who was in it, and takes Join off its start', () => {
  const { element, log } = makeLog({ callLink, joinCalls: true });
  log.append(pinRow('c1', 'Grace Hopper', callStart), false);
  log.setLiveCalls([5]);
  log.append(pinRow('c2', 'Grace Hopper', callEnd), false);
  assert.equal(element.querySelector('[data-action="join-call"]'), null);
  assert.match(callLine(element, 'c1').textContent, /Ended/);
  // A line's figures are flap cells, whose spaces are no-break.
  assert.match(callLine(element, 'c2').textContent.replace(/\u00a0/g, ' '), /Call ended · 12 min · 2 people: Grace Hopper and Ada Lovelace/);
  assert.doesNotMatch(element.textContent, /\[\[call:|ROLE_/);
});

test('a started call has no Join with calls off, or when callLink has no page for it', () => {
  const off = makeLog({ callLink });
  off.log.append(pinRow('c1', 'Grace Hopper', callStart), false);
  off.log.setLiveCalls([5]);
  assert.equal(off.element.querySelector('[data-action="join-call"]'), null);
  const none = makeLog({ callLink: () => null, joinCalls: true });
  none.log.append(pinRow('c1', 'Grace Hopper', callStart), false);
  none.log.setLiveCalls([5]);
  assert.equal(none.element.querySelector('[data-action="join-call"]'), null);
  assert.throws(() => makeLog({ callLink: '/calls/' }), TypeError);
});

test('a call line is never the message ↑ edits, and deleting one takes its line away', () => {
  const { element, log } = makeLog({ callLink, joinCalls: true });
  log.append(message('m1', 'hello', { senderKey: 'Ada Lovelace', senderName: 'Ada Lovelace' }), true);
  log.append(pinRow('c1', 'Ada Lovelace', callStart), true);
  assert.equal(log.lastOwnMessage().key, 'm1');
  log.updateBody('c1', 'changed');
  assert.match(callLine(element, 'c1').textContent, /Call started/);
  log.markDeleted('c1');
  assert.equal(callLine(element, 'c1'), null);
});

test('list() gives the messages as loaded, oldest first, pin notes included', () => {
  const { log } = makeLog({ onPin() {} });
  log.append(pinRow('m1', 'Grace', 'hello'), false);
  log.append(pinRow('p1', 'Grace', '[[pin:m1]]'), false);
  assert.deepEqual(log.list().map(stored => stored.key), ['m1', 'p1']);
});

test('the log says when its messages change: an append, an edit, a delete', () => {
  let changes = 0;
  const { log } = makeLog({ onChange: () => { changes += 1; } });
  log.append(pinRow('m1', 'Grace', 'hello'), false);
  log.updateBody('m1', 'hello there');
  log.markDeleted('m1');
  assert.equal(changes, 3);
});

test('a message edited into a pin marker shows as text and pins nothing, now and after a reload', () => {
  const { element, log } = makeLog({ onPin() {} });
  log.append(pinRow('m1', 'Grace', 'hello'), false);
  log.append(pinRow('m2', 'Grace', 'typo'), false);
  log.updateBody('m2', '[[pin:m1]]');
  assert.equal(log.isPinned('m1'), false);
  assert.equal(element.querySelector('.chat-pin-note'), null);

  const reloaded = makeLog({ onPin() {} });
  reloaded.log.append(pinRow('m1', 'Grace', 'hello'), false);
  reloaded.log.append(pinRow('m2', 'Grace', '[[pin:m1]]', { edited: true }), false);
  assert.equal(reloaded.log.isPinned('m1'), false);
  assert.equal(reloaded.element.querySelector('.chat-pin-note'), null);
  assert.match(bodyOf(reloaded.element, 'm2').textContent, /\[\[pin:m1\]\]/);
});

// ── Reactions ───────────────────────────────────────────────────────────────────────────
const rowOf = (element, key) => element.querySelector(`[data-key="${key}"]`);
const reactButtonOf = (element, key) => rowOf(element, key).querySelector('[data-action="react"]');
const chipsOf = (element, key) => rowOf(element, key).querySelector('.chat-reactions');
const chipButtons = (element, key) => chipsOf(element, key).querySelectorAll('button');
// Each part of a message by its chat-* class (a grammar class, such as ocs__file-list, can come first).
const order = (element, key) => mainOf(element, key).children
  .map(child => child.className.split(' ').find(name => name.startsWith('chat-')) ?? child.className);
const likedBy = (...people) => [{ reaction: 'like', people: people.map(([uid, name]) => ({ uid, name })) }];

// Opens a message's reaction picker and picks one by its label.
function pick(element, key, label) {
  reactButtonOf(element, key).dispatchEvent(fakeEvent('click'));
  const item = rowOf(element, key).querySelectorAll('.ocs__menu-item')
    .find(choice => choice.querySelector('.ocs__menu-name').textContent === label);
  item.dispatchEvent(fakeEvent('click'));
}

test('the React button comes first, only where reactions can go', () => {
  const onReact = async () => ({});
  const { element, log } = makeLog({ onReact, onReply() {} });
  log.append(message('1', 'hi'), false);
  log.append(message('2', 'gone', { deleted: true }), false);
  log.append(message(null, 'from before ids', { key: 'Grace|old' }), false);

  const actions = rowOf(element, '1').querySelector('.chat-msg-actions');
  assert.equal(actions.children[0], reactButtonOf(element, '1'), 'React is the first button');
  assert.equal(reactButtonOf(element, '1').getAttribute('aria-label'), 'Add reaction');
  assert.equal(reactButtonOf(element, '1').querySelector('i').className, 'fas fa-face-smile');
  assert.equal(reactButtonOf(element, '2'), null, 'not on a deleted message');
  assert.equal(reactButtonOf(element, 'Grace|old'), null, 'not on a message without an id');

  const readOnly = makeLog({ onReact, readOnly: true });
  readOnly.log.append(message('1', 'hi'), false);
  assert.equal(reactButtonOf(readOnly.element, '1'), null, 'not in a read-only log');

  const without = makeLog({ onReply() {} });
  without.log.append(message('1', 'hi'), false);
  assert.equal(reactButtonOf(without.element, '1'), null, 'not when the host takes no reactions');
});

test('picking a reaction asks to add it, and picking yours asks to remove it', async () => {
  const calls = [];
  const { element, log } = makeLog({ onReact: async (picked, reaction, on) => { calls.push([picked.key, reaction, on]); } });
  log.append(message('1', 'hi'), false);
  log.setReactions('1', likedBy(['grace', 'Grace Hopper']));

  pick(element, '1', 'Like');
  await settle();
  log.setReactions('1', likedBy(['grace', 'Grace Hopper'], ['ada', 'Ada Lovelace']));
  pick(element, '1', 'Like');
  await settle();
  // Your own chip takes yours back too.
  chipButtons(element, '1')[0].dispatchEvent(fakeEvent('click'));
  await settle();

  assert.deepEqual(calls, [['1', 'like', true], ['1', 'like', false], ['1', 'like', false]]);
});

test('setReactions draws chips before the action bar, and markDeleted removes them', () => {
  const { element, log } = makeLog({ onReact: async () => {} });
  log.append(message('1', 'hi'), false);
  log.setReactions('1', likedBy(['grace', 'Grace Hopper']));

  assert.deepEqual(order(element, '1'), ['chat-msg-meta', 'chat-msg-body', 'chat-reactions', 'chat-msg-actions']);
  assert.equal(chipButtons(element, '1')[0].textContent, '👍 1');

  log.markDeleted('1');
  assert.equal(chipsOf(element, '1'), null);
  log.setReactions('1', likedBy(['grace', 'Grace Hopper']));
  assert.equal(chipsOf(element, '1'), null, 'a deleted message takes no chips');
});

test('editing a message keeps its chips', () => {
  const linkCards = html => {
    if (!/github/.test(html)) return null;
    const box = document.createElement('div');
    box.textContent = 'card';
    return box;
  };
  const { element, log } = makeLog({ onReact: async () => {}, linkCards });
  log.append(message('1', '[[files:f~notes.md~10]] see https://github.com/o/r'), true);
  log.setReactions('1', likedBy(['grace', 'Grace Hopper']));
  const row = rowOf(element, '1');

  log.updateBody('1', '[[files:f~notes.md~10]] see https://github.com/o/r now');

  assert.equal(rowOf(element, '1'), row, 'the row stays in place');
  assert.deepEqual(order(element, '1'),
    ['chat-msg-meta', 'chat-msg-body', 'chat-files', 'chat-cards', 'chat-reactions', 'chat-msg-actions']);
  assert.equal(chipButtons(element, '1')[0].textContent, '👍 1');
});

test('a message without an id has no reactions', () => {
  const { element, log } = makeLog({ onReact: async () => {} });
  log.append(message(null, 'from before ids', { key: 'Grace|old' }), false);
  log.setReactions('Grace|old', likedBy(['grace', 'Grace Hopper']));
  assert.equal(chipsOf(element, 'Grace|old'), null);
});

test('while a reaction is saving, that message’s controls are disabled', async () => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const calls = [];
  const { element, log } = makeLog({ onReact: (picked, reaction) => { calls.push(reaction); return held; } });
  log.append(message('1', 'hi'), false);
  log.setReactions('1', likedBy(['grace', 'Grace Hopper']));

  pick(element, '1', 'Love');
  assert.equal(reactButtonOf(element, '1').disabled, true);
  assert.ok(chipButtons(element, '1').every(chip => chip.disabled));
  // A second change on the same message waits for the first.
  chipButtons(element, '1')[0].dispatchEvent(fakeEvent('click'));
  // Chips drawn again while it saves (a frame from someone else) stay disabled.
  log.setReactions('1', likedBy(['grace', 'Grace Hopper'], ['alan', 'Alan Turing']));
  assert.ok(chipButtons(element, '1').every(chip => chip.disabled));

  release({});
  await settle();
  assert.equal(reactButtonOf(element, '1').disabled, false);
  assert.ok(chipButtons(element, '1').every(chip => !chip.disabled));
  assert.deepEqual(calls, ['love']);
});

test('clearing the log or deleting the message closes an open reaction picker', () => {
  const { element, log } = makeLog({ onReact: async () => {} });
  log.append(message('1', 'hi'), false);
  log.append(message('2', 'there'), false);
  const before = document.listenerCount('click');

  reactButtonOf(element, '2').dispatchEvent(fakeEvent('click'));
  assert.equal(document.listenerCount('click'), before + 1, 'an open picker listens for a click elsewhere');
  log.markDeleted('2');
  assert.equal(document.listenerCount('click'), before);

  reactButtonOf(element, '1').dispatchEvent(fakeEvent('click'));
  log.clear();
  assert.equal(document.listenerCount('click'), before);
});

test('a reaction picker near the foot of the log opens upward', () => {
  const { element, log } = makeLog({ onReact: async () => {} });
  log.append(message('1', 'hi'), false);
  const actions = rowOf(element, '1').querySelector('.chat-msg-actions');
  const menu = rowOf(element, '1').querySelector('.ocs__menu');
  element.getBoundingClientRect = () => ({ top: 0, bottom: 300 });
  menu.getBoundingClientRect = () => ({ height: 240 });

  actions.getBoundingClientRect = () => ({ top: 270, bottom: 296 });
  reactButtonOf(element, '1').dispatchEvent(fakeEvent('click'));
  assert.equal(actions.classList.contains('is-menu-above'), true, 'no room below, so it opens upward');
  reactButtonOf(element, '1').dispatchEvent(fakeEvent('click')); // closes it

  actions.getBoundingClientRect = () => ({ top: 10, bottom: 36 });
  reactButtonOf(element, '1').dispatchEvent(fakeEvent('keydown', { key: 'ArrowDown' }));
  assert.equal(actions.classList.contains('is-menu-above'), false, 'room below again, opened from the keyboard');
});

test('after a reaction saves, focus that fell off the page goes back to the React button', async () => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const { element, log } = makeLog({ onReact: () => held });
  document.body.appendChild(element);
  log.append(message('1', 'hi'), false);

  pick(element, '1', 'Like');
  document.activeElement = document.body; // the picked item went away, and the button is disabled
  release({});
  await settle();

  assert.equal(document.activeElement, reactButtonOf(element, '1'));
});

test('the reaction menu marks the reactions that are yours', () => {
  const { element, log } = makeLog({ onReact: async () => {} });
  log.append(message('1', 'hi'), false);
  log.setReactions('1', [{ reaction: 'love', people: [{ uid: 'ada', name: 'Ada Lovelace' }] }]);

  reactButtonOf(element, '1').dispatchEvent(fakeEvent('click'));
  const items = rowOf(element, '1').querySelectorAll('.ocs__menu-item');
  const checked = items.filter(item => item.getAttribute('aria-checked') === 'true')
    .map(item => item.querySelector('.ocs__menu-name').textContent);
  assert.deepEqual(checked, ['Love']);
  assert.equal(rowOf(element, '1').querySelector('.ocs__menu').getAttribute('aria-orientation'), 'horizontal');
});

// A log that gets shorter (on a phone the header wraps when the Team room link or a call's
// notice appears) keeps its latest message in view, unless you had scrolled up to read.
test('a log that gets shorter keeps its latest message in view, unless you scrolled up', t => {
  const observers = [];
  globalThis.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
      this.targets = new Set();
      observers.push(this);
    }

    observe(target) { this.targets.add(target); }

    disconnect() { this.targets.clear(); }
  };
  t.after(() => { delete globalThis.ResizeObserver; });
  const { element, log } = makeLog();
  assert.equal(observers.length, 1);
  assert.ok(observers[0].targets.has(element), 'the log watches its own size');
  const shrink = () => {
    element.clientHeight -= 60;
    observers[0].callback([{ target: element }]);
  };

  element.scrollHeight = 1000;
  element.clientHeight = 400;
  element.scrollTop = 600; // at its foot
  element.dispatchEvent(fakeEvent('scroll'));
  shrink();
  assert.equal(element.scrollTop, 1000, 'still at its foot');

  element.scrollTop = 200; // scrolled up to read
  element.dispatchEvent(fakeEvent('scroll'));
  shrink();
  assert.equal(element.scrollTop, 200, 'left where you were reading');

  log.destroy();
  assert.equal(observers[0].targets.size, 0, 'destroy stops watching');
});

test('a log that gets a little shorter still keeps its latest message whole', t => {
  // The composer's one-line status (why a message was not sent) takes 33px: less than the
  // 40px that counts as near the bottom, but enough to hide the latest message's last line.
  let watch = null;
  globalThis.ResizeObserver = class {
    constructor(callback) { watch = callback; }

    observe() {}

    disconnect() {}
  };
  t.after(() => { delete globalThis.ResizeObserver; });
  const { element, log } = makeLog();
  element.scrollHeight = 1000;
  element.clientHeight = 400;
  element.scrollTop = 600; // at its foot
  element.dispatchEvent(fakeEvent('scroll'));
  element.clientHeight -= 33;
  watch([{ target: element }]);
  assert.equal(element.scrollTop, 1000, 'still at its foot');
  log.destroy();
});

test('a log without ResizeObserver still works', () => {
  const { log } = makeLog();
  log.append(message('m1', 'hello'), false);
  log.destroy();
});
