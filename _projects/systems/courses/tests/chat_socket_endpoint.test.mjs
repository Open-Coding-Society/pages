import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { chatSocketEndpoint, createLiveTransport } from '../js/announcement-calendar/calendar-data.js';

// config.js (a Jekyll page) decides these two values from location.hostname.
const LOCAL = { javaURI: 'http://localhost:8585', javaWebSocketURI: 'http://localhost:8589' };
const PROD = { javaURI: 'https://spring.opencodingsociety.com', javaWebSocketURI: 'https://spring.opencodingsociety.com' };

// The endpoint the three chats built before they read javaWebSocketURI.
function oldEndpoint(javaURI) {
  const uri = new URL(javaURI);
  if (uri.hostname === 'localhost' || uri.hostname === '127.0.0.1') {
    return `${uri.protocol}//${uri.hostname}:8589/ws-chat`;
  }
  return `${javaURI}/ws-chat`;
}

test('the socket endpoint is javaWebSocketURI plus /ws-chat', () => {
  assert.equal(chatSocketEndpoint(LOCAL.javaWebSocketURI), 'http://localhost:8589/ws-chat');
  assert.equal(chatSocketEndpoint(PROD.javaWebSocketURI), 'https://spring.opencodingsociety.com/ws-chat');
});

test('the endpoint is unchanged for the values config.js produces', () => {
  for (const config of [LOCAL, PROD]) {
    assert.equal(chatSocketEndpoint(config.javaWebSocketURI), oldEndpoint(config.javaURI));
  }
});

test('the live transport connects to the configured socket address', async () => {
  const opened = [];
  globalThis.window = globalThis;
  window.__ocsChatScripts = {};
  for (const src of [
    'https://cdnjs.cloudflare.com/ajax/libs/sockjs-client/1.5.1/sockjs.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/stomp.js/2.3.3/stomp.min.js',
  ]) window.__ocsChatScripts[src] = Promise.resolve();
  window.SockJS = class { constructor(url) { opened.push(url); } };
  window.Stomp = { over: () => ({ connect: (_h, ok) => ok(), subscribe() {}, send() {}, disconnect() {} }) };
  globalThis.fetch = async (url) => ({
    ok: true, status: 200,
    json: async () => (String(url).includes('/api/groups/search') ? [{ name: 'g', id: 5 }] : []),
  });
  const transport = createLiveTransport({
    groupName: 'g', course: 'csa', javaURI: LOCAL.javaURI, javaWebSocketURI: LOCAL.javaWebSocketURI, fetchOptions: {},
  });
  await transport.start(() => {});
  assert.deepEqual(opened, ['http://localhost:8589/ws-chat']);
  transport.stop();
});

test('no chat hardcodes the socket port any more', () => {
  const root = new URL('../../../../', import.meta.url);
  const files = [
    '_projects/systems/courses/_includes/announcement_chat.html',
    '_projects/systems/courses/_includes/lesson_chat.html',
    '_projects/systems/courses/js/announcement-calendar/calendar-data.js',
  ];
  for (const file of files) {
    const text = readFileSync(new URL(file, root), 'utf8');
    const code = text.split('\n').filter((line) => !/^\s*(\/\/|\*)/.test(line)).join('\n');
    assert.ok(!code.includes('8589'), `${file} still hardcodes the port`);
    assert.ok(!code.includes('CHAT_SOCKET_PORT'), `${file} still defines CHAT_SOCKET_PORT`);
  }
  for (const file of files.slice(0, 2)) {
    const text = readFileSync(new URL(file, root), 'utf8');
    assert.match(text, /import \{[^}]*javaWebSocketURI[^}]*\} from '\{\{site\.baseurl\}\}\/assets\/js\/api\/config\.js'/);
    assert.match(text, /return javaWebSocketURI \+ '\/ws-chat'/);
  }
});
