import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { chatSocketEndpoint, createLiveTransport } from '../js/announcement-calendar/calendar-data.js';

// config.js is a Jekyll page (front matter and {{ site.* }} tags), so Node can't import it as it is.
// Its front matter and tags are rendered away here and what is left, the real file, is loaded once
// for each hostname. The addresses below are read from it, not copied into this test.
const ROOT = new URL('../../../../', import.meta.url);
const configSource = readFileSync(new URL('assets/js/api/config.js', ROOT), 'utf8')
  .replace(/^---[\s\S]*?\n---\n/, '')
  .replace(/\{\{[^}]*\}\}/g, '');

async function loadConfig(hostname) {
  globalThis.location = { hostname };
  return import(`data:text/javascript,${encodeURIComponent(`// ${hostname}\n${configSource}`)}`);
}
const LOCAL = await loadConfig('localhost');
const PROD = await loadConfig('pages.opencodingsociety.com');

test('the socket endpoint is javaWebSocketURI plus /ws-chat', () => {
  for (const config of [LOCAL, PROD]) {
    assert.equal(chatSocketEndpoint(config.javaWebSocketURI), `${config.javaWebSocketURI}/ws-chat`);
  }
});

test('config.js gives the socket its own port on localhost and the normal address in production', () => {
  assert.notEqual(new URL(LOCAL.javaWebSocketURI).port, new URL(LOCAL.javaURI).port);
  assert.equal(PROD.javaWebSocketURI, PROD.javaURI);
});

// A chat page with the two scripts it loads already "loaded", a socket that records its address
// and a Spring that answers the group lookup. Returns what the transport did.
async function startTransport(config, { saved = true } = {}) {
  const seen = { sockets: [], socketSends: [], requests: [] };
  globalThis.window = globalThis;
  window.__ocsChatScripts = {};
  for (const src of [
    'https://cdnjs.cloudflare.com/ajax/libs/sockjs-client/1.5.1/sockjs.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/stomp.js/2.3.3/stomp.min.js',
  ]) window.__ocsChatScripts[src] = Promise.resolve();
  window.SockJS = class { constructor(url) { seen.sockets.push(url); } };
  window.Stomp = {
    over: () => ({ connect: (_h, ok) => ok(), subscribe() {}, send: (...args) => seen.socketSends.push(args), disconnect() {} }),
  };
  globalThis.fetch = async (url, init = {}) => {
    seen.requests.push({ url: String(url), method: init.method, body: init.body });
    const isPost = init.method === 'POST';
    return {
      ok: isPost ? saved : true,
      status: isPost && !saved ? 500 : 200,
      json: async () => (String(url).includes('/api/groups/search') ? [{ name: 'g', id: 5 }] : []),
    };
  };
  const transport = createLiveTransport({
    groupName: 'g', course: 'csa', javaURI: config.javaURI, javaWebSocketURI: config.javaWebSocketURI,
    fetchOptions: config.fetchOptions,
  });
  await transport.start(() => {});
  return { transport, seen };
}

test('the live transport connects to the configured socket address', async () => {
  for (const config of [LOCAL, PROD]) {
    const { transport, seen } = await startTransport(config);
    assert.deepEqual(seen.sockets, [chatSocketEndpoint(config.javaWebSocketURI)]);
    transport.stop();
  }
});

test('a message is posted over HTTP, because Spring drops a socket send', async () => {
  const { transport, seen } = await startTransport(LOCAL);
  const before = seen.requests.length;
  assert.equal(await transport.send({ sender: 'Ada', message: '<p>Hello</p>' }), true);
  const post = seen.requests.slice(before).find((request) => request.method === 'POST');
  assert.equal(post.url, `${LOCAL.javaURI}/api/groups/chat/5/messages`);
  assert.deepEqual(JSON.parse(post.body), { message: '<p>Hello</p>', image: null });
  assert.deepEqual(seen.socketSends, []);
  transport.stop();
});

test('a message Spring did not save is reported as not sent', async () => {
  const { transport } = await startTransport(LOCAL, { saved: false });
  assert.equal(await transport.send({ sender: 'Ada', message: 'x' }), false);
  transport.stop();
});

test('nothing is posted before the chat is connected', async () => {
  const { transport, seen } = await startTransport(LOCAL);
  transport.stop();
  const before = seen.requests.length;
  assert.equal(await transport.send({ sender: 'Ada', message: 'x' }), false);
  assert.equal(seen.requests.length, before);
});

test('no chat hardcodes the socket port any more', () => {
  const port = new URL(LOCAL.javaWebSocketURI).port;
  const files = [
    '_projects/systems/courses/_includes/announcement_chat.html',
    '_projects/systems/courses/_includes/lesson_chat.html',
    '_projects/systems/courses/js/announcement-calendar/calendar-data.js',
  ];
  for (const file of files) {
    const text = readFileSync(new URL(file, ROOT), 'utf8');
    const code = text.split('\n').filter((line) => !/^\s*(\/\/|\*)/.test(line)).join('\n');
    assert.ok(!code.includes(port), `${file} still hardcodes the port ${port}`);
    assert.ok(!code.includes('CHAT_SOCKET_PORT'), `${file} still defines CHAT_SOCKET_PORT`);
  }
  for (const file of files.slice(0, 2)) {
    const text = readFileSync(new URL(file, ROOT), 'utf8');
    assert.match(text, /import \{[^}]*javaWebSocketURI[^}]*\} from '\{\{site\.baseurl\}\}\/assets\/js\/api\/config\.js'/);
    assert.match(text, /return javaWebSocketURI \+ '\/ws-chat'/);
  }
});
