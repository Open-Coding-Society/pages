// chat-socket.js: follow() keeps one subscription for callers that pass two arguments, and
// a second one for a DM's status topic when `also` is given; unfollow() drops them all.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from './fake-dom.mjs';

const { window } = installFakeDom();
// The libraries are "already loaded", so no script tag is added.
window.__ocsChatScripts = {
  'https://cdnjs.cloudflare.com/ajax/libs/sockjs-client/1.5.1/sockjs.min.js': Promise.resolve(),
  'https://cdnjs.cloudflare.com/ajax/libs/stomp.js/2.3.3/stomp.min.js': Promise.resolve(),
};

const subscriptions = [];
let failConnection = null;
window.SockJS = class { close() {} };
window.Stomp = {
  over: () => ({
    debug: null,
    connect(headers, onConnected, onError) {
      failConnection = onError;
      onConnected();
    },
    subscribe(topic, onFrame) {
      const subscription = { topic, onFrame, active: true, unsubscribe() { subscription.active = false; } };
      subscriptions.push(subscription);
      return subscription;
    },
    disconnect() {},
  }),
};

const { createChatSocket } = await import('../js/chat-socket.js');

async function connectedSocket(onClose = () => {}) {
  subscriptions.length = 0;
  const socket = createChatSocket('http://localhost:8589', { onClose });
  assert.equal(await socket.connect(), true);
  return socket;
}

const frame = event => ({ body: JSON.stringify(event) });

test('two arguments follow one topic, as before', async () => {
  const socket = await connectedSocket();
  const seen = [];
  socket.follow('/topic/group/7', event => seen.push(event));
  assert.deepEqual(subscriptions.map(s => s.topic), ['/topic/group/7']);
  subscriptions[0].onFrame(frame({ id: 1 }));
  assert.deepEqual(seen, [{ id: 1 }]);
});

test('a status topic is followed alongside, with its own handler', async () => {
  const socket = await connectedSocket();
  const messages = [];
  const statuses = [];
  socket.follow('/topic/dm/5', event => messages.push(event), { topic: '/topic/dm/5/status', onEvent: event => statuses.push(event) });
  assert.deepEqual(subscriptions.map(s => s.topic), ['/topic/dm/5', '/topic/dm/5/status']);

  subscriptions[1].onFrame(frame({ type: 'typing' }));
  subscriptions[0].onFrame(frame({ type: 'message' }));
  assert.deepEqual(messages, [{ type: 'message' }]);
  assert.deepEqual(statuses, [{ type: 'typing' }]);
});

test('following something else, or unfollow(), drops every subscription', async () => {
  const socket = await connectedSocket();
  socket.follow('/topic/dm/5', () => {}, { topic: '/topic/dm/5/status', onEvent: () => {} });
  socket.follow('/topic/group/7', () => {});
  assert.deepEqual(subscriptions.filter(s => s.active).map(s => s.topic), ['/topic/group/7']);

  socket.follow('/topic/dm/6', () => {}, { topic: '/topic/dm/6/status', onEvent: () => {} });
  socket.unfollow();
  assert.equal(subscriptions.some(s => s.active), false);
});

test('an unreadable frame is skipped on either topic', async () => {
  const socket = await connectedSocket();
  const seen = [];
  socket.follow('/topic/dm/5', event => seen.push(event), { topic: '/topic/dm/5/status', onEvent: event => seen.push(event) });
  const warn = console.warn;
  console.warn = () => {};
  try {
    subscriptions[1].onFrame({ body: 'not json' });
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(seen, []);
});

test('a lost connection forgets the subscriptions and reports the close', async () => {
  let closed = 0;
  const socket = await connectedSocket(() => { closed += 1; });
  socket.follow('/topic/dm/5', () => {}, { topic: '/topic/dm/5/status', onEvent: () => {} });
  failConnection(new Error('closed'));
  assert.equal(closed, 1);
  socket.unfollow(); // nothing left to unsubscribe, and nothing throws
});
