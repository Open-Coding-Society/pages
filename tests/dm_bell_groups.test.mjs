import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const settle = () => new Promise(resolve => setImmediate(resolve));
const reply = body => ({ ok: true, status: 200, json: async () => body });

test('group messages stay on the bell when a DM refresh overtakes the first group check', async () => {
  const listeners = {};
  const element = () => ({ hidden: true, classList: { toggle() {} }, setAttribute() {} });
  const elements = { dmBell: element(), dmBellBadge: element() };
  const groupRequests = [];
  const source = readFileSync(new URL('../assets/js/api/dm-notifications.js', import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '');
  vm.runInNewContext(source, {
    javaURI: 'https://spring.test', springEnabled: true, fetchOptions: {}, resyncPush() {},
    fetch: url => (url.endsWith('/api/groups/chat/unread')
      ? new Promise(resolve => groupRequests.push(resolve))
      : Promise.resolve(reply({ count: 0, people: [] }))),
    document: { getElementById: id => elements[id], visibilityState: 'visible', addEventListener() {} },
    window: { addEventListener: (type, listener) => { listeners[type] = listener; }, dispatchEvent() {} },
    CustomEvent: class {}, setInterval: () => 1, clearInterval() {},
  });
  await settle();

  listeners['dm:refresh-unread'](new Event('dm:refresh-unread')); // the page opened a DM
  await settle();
  assert.equal(groupRequests.length, 1, 'groups were asked about seconds ago, so not again');
  groupRequests[0](reply({ unreadByGroup: { 12: 3 } }));
  await settle();

  assert.equal(elements.dmBellBadge.textContent, '1');
  assert.equal(elements.dmBellBadge.hidden, false);
});
