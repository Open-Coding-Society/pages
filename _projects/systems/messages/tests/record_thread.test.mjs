// The conversation pane with records in it (thread.js): it asks Spring which calls are live only
// when a Join could show, and again when that may have changed; what arrives on the socket lands;
// a reply quotes a record as words; an edit changes a note's words and keeps its marker; and a
// message Spring refuses for holding a call's record says why.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fakeEvent, installFakeDom, settle } from './fake-dom.mjs';

const { document } = installFakeDom();

const replyHelpers = await import('../../../../assets/js/chat/chat-reply.js');
const { createThread, THREAD_TEXTS } = await import('../js/thread.js');

const me = { id: 1, uid: 'ada', name: 'Ada Lovelace', pfp: null };

// The real reply helpers, with a composer and renderer that keep things as text.
function richTextWithReplies() {
  const composers = [];
  return {
    ...replyHelpers,
    composers,
    renderRichMessage(container, raw) { container.appendChild(document.createTextNode(String(raw ?? ''))); },
    createRichComposer(options) {
      let html = '';
      const composer = {
        options,
        element: document.createElement('div'),
        focus() {},
        clear() { html = ''; },
        setHTML(value) { html = value; },
        getHTML: () => html,
        isEmpty: () => html === '',
        isOverLimit: () => false,
        setEnabled() {},
        destroy() {},
      };
      composers.push(composer);
      return composer;
    },
  };
}

// api.live holds the rooms Spring says are live; every request is in api.calls.
function stubApi(groupMessages = []) {
  const api = {
    calls: [],
    live: [],
    refuse: null,
    groupMessages: async id => { api.calls.push(['groupMessages', id]); return groupMessages; },
    sendGroupMessage: async (id, message) => {
      api.calls.push(['sendGroupMessage', id, message]);
      if (api.refuse) throw api.refuse;
      return null;
    },
    editGroupMessage: async (id, messageId, message) => { api.calls.push(['editGroupMessage', id, messageId, message]); },
    liveCalls: async () => {
      api.calls.push(['liveCalls']);
      return api.live.map(id => ({ id, title: 'Team Turing', contextType: 'GROUP', count: 2, oneOnOne: false }));
    },
  };
  return api;
}

function makePane(groupMessages, options = {}) {
  const make = tag => document.createElement(tag);
  const elements = {
    title: make('h2'), subtitle: make('small'), messages: make('div'), formStatus: make('p'),
    form: make('form'), cancelEdit: make('button'), send: make('button'),
  };
  elements.form.append(elements.cancelEdit, elements.send);
  document.body.append(elements.messages, elements.form);
  const richText = richTextWithReplies();
  const api = stubApi(groupMessages);
  const socket = {
    handler: null,
    follow(topic, handler) { socket.handler = handler; },
    unfollow() { socket.handler = null; },
    isConnected: () => true,
  };
  const thread = createThread({ elements, api, socket, richText, me, ...options });
  return { thread, elements, api, socket, composer: richText.composers[0] };
}

const saved = (id, author, message, minute = 0) => ({ id, author, message, date: new Date(Date.UTC(2026, 11, 9, 18, minute)).toISOString() });
const frame = (messageId, sender, message) => ({ context: 'sendMessageServer', messageId, sender, message, date: '2026-12-09T19:00:00Z' });
const STARTED = '[[call:started|5|GROUP|7]]';
const asked = api => api.calls.filter(([name]) => name === 'liveCalls').length;
const joinOf = (elements, key) => elements.messages.querySelector(`li[data-key="${key}"]`)?.querySelector('a.ocs__btn') || null;
const rowOf = (elements, key) => elements.messages.querySelector(`.chat-msg[data-key="${key}"]`);
const words = node => node.textContent.replace(/\s+/g, ' ').trim();

async function openGroup(pane) {
  pane.thread.open('group', 7, { title: 'Team Turing', subtitle: '' });
  await settle();
  await settle();
}

test('once the history is drawn, Join shows on a start Spring says is live', async () => {
  const pane = makePane([saved('m1', 'Grace Hopper', STARTED)], { joinCalls: true, baseurl: '/pages' });
  pane.api.live = [5];
  await openGroup(pane);
  assert.equal(asked(pane.api), 1);
  assert.equal(joinOf(pane.elements, 'm1').getAttribute('href'), '/pages/calls/?group=7');
});

test('a chat with no call start, or a pane beside a call, never asks which calls are live', async () => {
  const plain = makePane([saved('m1', 'Grace Hopper', 'hi')], { joinCalls: true });
  await openGroup(plain);
  assert.equal(asked(plain.api), 0);

  const beside = makePane([saved('m1', 'Grace Hopper', STARTED)]);
  beside.api.live = [5];
  await openGroup(beside);
  assert.equal(asked(beside.api), 0);
  assert.equal(joinOf(beside.elements, 'm1'), null);
});

test('a start that arrives on the socket lands and offers Join at once', async () => {
  const pane = makePane([saved('m1', 'Grace Hopper', 'hi')], { joinCalls: true, baseurl: '' });
  await openGroup(pane);
  pane.socket.handler(frame('m2', 'Grace Hopper', '[[call:started|6|GROUP|7]]'));
  const line = pane.elements.messages.querySelector('li[data-key="m2"]');
  assert.equal(line.dataset.fresh, 'landing');
  assert.equal(joinOf(pane.elements, 'm2').getAttribute('href'), '/calls/?group=7');
  // History and a catch-up after a reconnect are still: only the socket's own frames land.
  pane.thread.destroy();
});

test('which calls are live is asked again after a reconnect and when the tab comes back, never per call frame', async () => {
  const pane = makePane([saved('m1', 'Grace Hopper', STARTED)], { joinCalls: true, onCall() {} });
  pane.api.live = [5];
  await openGroup(pane);
  assert.equal(asked(pane.api), 1);

  pane.thread.resume();
  await settle();
  await settle();
  assert.equal(asked(pane.api), 2);

  document.visibilityState = 'hidden';
  document.dispatchEvent(fakeEvent('visibilitychange'));
  await settle();
  assert.equal(asked(pane.api), 2, 'a hidden tab asks nothing');
  document.visibilityState = 'visible';
  document.dispatchEvent(fakeEvent('visibilitychange'));
  await settle();
  assert.equal(asked(pane.api), 3);

  // A busy call sends a frame each time someone joins; the records say when it starts and ends.
  pane.socket.handler({ context: 'callServer', callId: 5, state: 'LIVE', count: 9 });
  await settle();
  assert.equal(asked(pane.api), 3);

  pane.api.live = [];
  pane.thread.resume();
  await settle();
  await settle();
  assert.equal(joinOf(pane.elements, 'm1'), null, 'a call that ended without its record loses Join at the next check');
  pane.thread.destroy();
});

test('a check that fails leaves Join as it was and says nothing', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const pane = makePane([saved('m1', 'Grace Hopper', STARTED)], { joinCalls: true });
  pane.api.live = [5];
  await openGroup(pane);
  pane.api.liveCalls = async () => { throw new Error('GET /api/calls/live answered HTTP 502'); };
  pane.thread.resume();
  await settle();
  await settle();
  assert.ok(joinOf(pane.elements, 'm1'));
  assert.equal(pane.elements.formStatus.hidden, true);
  assert.ok(warn.mock.callCount() >= 1);
  pane.thread.destroy();
});

test('a reply quotes a record as the words it shows', async () => {
  const pane = makePane([saved('m3', 'Grace Hopper', '[[agenda]] Demo the login page')]);
  await openGroup(pane);
  rowOf(pane.elements, 'm3').querySelector('[aria-label="Reply"]').dispatchEvent(fakeEvent('click'));
  pane.composer.setHTML('On it');
  pane.elements.form.dispatchEvent(fakeEvent('submit'));
  await settle();
  const [, , body] = pane.api.calls.find(([name]) => name === 'sendGroupMessage');
  assert.equal(body, `[[reply:m3|Grace%20Hopper|${encodeURIComponent('Agenda · Demo the login page')}]] On it`);
  pane.thread.destroy();
});

test('an edit changes an agenda item\'s words and keeps it an agenda item', async () => {
  const pane = makePane([saved('m4', 'Ada Lovelace', '[[agenda]] Demo the login page')]);
  await openGroup(pane);
  rowOf(pane.elements, 'm4').querySelector('[aria-label="Edit message"]').dispatchEvent(fakeEvent('click'));
  assert.equal(pane.composer.getHTML(), 'Demo the login page', 'the editor holds the words, not the marker');
  pane.composer.setHTML('Demo the login and signup pages');
  pane.elements.form.dispatchEvent(fakeEvent('submit'));
  await settle();
  assert.deepEqual(pane.api.calls.find(([name]) => name === 'editGroupMessage'),
    ['editGroupMessage', 7, 'm4', '[[agenda]] Demo the login and signup pages']);
  assert.equal(words(rowOf(pane.elements, 'm4').querySelector('.chat-msg-body')), 'Agenda Demo the login and signup pages');
  pane.thread.destroy();
});

test('a message Spring refuses for holding a call\'s record says why', async t => {
  t.mock.method(console, 'warn', () => {});
  const pane = makePane([saved('m1', 'Grace Hopper', 'hi')]);
  await openGroup(pane);
  pane.api.refuse = Object.assign(new Error('POST /api/groups/chat/7/messages answered HTTP 400'), { status: 400, reason: '' });
  pane.composer.setHTML('[[call:ended|5|GROUP|7|x]]');
  pane.elements.form.dispatchEvent(fakeEvent('submit'));
  await settle();
  assert.equal(pane.elements.formStatus.textContent, THREAD_TEXTS.refusedCallRecord);
  pane.composer.setHTML('hello');
  pane.elements.form.dispatchEvent(fakeEvent('submit'));
  await settle();
  assert.equal(pane.elements.formStatus.textContent, THREAD_TEXTS.sendFailed, 'any other refusal reads as before');
  pane.thread.destroy();
});
