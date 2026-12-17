import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BackendError } from '../../login/js/backend.js';
import { describeCount, formatLeft, initLoginLocks } from '../js/profile-login-locks.js';

// The Locked accounts card on small stand-in elements, with a fake Spring in place of the network.
function node(tag = 'span') {
  const listeners = {};
  return {
    tag, type: '', textContent: '', className: '', hidden: false, disabled: false, children: [],
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(type, handler) { listeners[type] = handler; },
    click() { return listeners.click?.(); },
  };
}
const doc = { createElement: (tag) => node(tag) };

function card() {
  const parts = { state: node(), list: node('tbody'), message: node(), refresh: node('button') };
  const root = { hidden: true, querySelector: (selector) => parts[selector.match(/data-locks-([a-z]+)/)[1]] };
  return { root, parts };
}

// answers: "METHOD path" to a value, an HTTP status to refuse with, or a function that gives either.
function spring(answers) {
  const calls = [];
  return {
    calls,
    async request(path, { method = 'GET' } = {}) {
      const key = `${method} ${path}`;
      calls.push(key);
      let answer = answers[key];
      if (typeof answer === 'function') answer = answer();
      if (typeof answer === 'number') throw new BackendError({ status: answer, method, path });
      return answer ?? null;
    },
  };
}

const rowsOf = (parts) => parts.list.children.map((row) => row.children.map((td) => td.children[0]));

test('formats the time left and the count', () => {
  assert.equal(formatLeft(754), '12:34');
  assert.equal(formatLeft(5.2), '0:06');
  assert.equal(formatLeft(-3), '0:00');
  assert.deepEqual(describeCount(0), { text: 'No locked accounts', tone: 'good' });
  assert.deepEqual(describeCount(2), { text: '2 locked accounts', tone: 'warn' });
});

test('staff see each locked account with its time left and an Unlock button', async () => {
  const { root, parts } = card();
  await initLoginLocks(root, { spring: spring({ 'GET /api/login-locks': [{ uid: 'toby', retryAfterSeconds: 900 }, { uid: 'hop', retryAfterSeconds: 61 }] }), doc });
  assert.equal(root.hidden, false);
  const rows = rowsOf(parts);
  assert.deepEqual(rows.map(([uid, left]) => [uid, left]), [['toby', '15:00'], ['hop', '1:01']]);
  assert.equal(rows[0][2].textContent, 'Unlock');
  assert.equal(parts.state.textContent, '2 locked accounts');
});

test('Unlock ends the lock and reloads the list', async () => {
  const { root, parts } = card();
  let locked = true;
  const backend = spring({
    'GET /api/login-locks': () => (locked ? [{ uid: 'toby', retryAfterSeconds: 900 }] : []),
    'DELETE /api/login-locks/toby': () => { locked = false; return null; },
  });
  await initLoginLocks(root, { spring: backend, doc });
  await rowsOf(parts)[0][2].click();
  assert.deepEqual(backend.calls, ['GET /api/login-locks', 'DELETE /api/login-locks/toby', 'GET /api/login-locks']);
  assert.equal(parts.message.textContent, 'toby is unlocked and can sign in now.');
  assert.equal(parts.state.textContent, 'No locked accounts');
});

test('a lock that already ended says so', async () => {
  const { root, parts } = card();
  const backend = spring({ 'GET /api/login-locks': [{ uid: 'toby', retryAfterSeconds: 3 }], 'DELETE /api/login-locks/toby': 404 });
  await initLoginLocks(root, { spring: backend, doc });
  await rowsOf(parts)[0][2].click();
  assert.equal(parts.message.textContent, 'toby was no longer locked.');
});

test('a uid is sent as one path segment', async () => {
  const { root, parts } = card();
  const backend = spring({ 'GET /api/login-locks': [{ uid: 'a/b', retryAfterSeconds: 3 }] });
  await initLoginLocks(root, { spring: backend, doc });
  await rowsOf(parts)[0][2].click();
  assert.ok(backend.calls.includes('DELETE /api/login-locks/a%2Fb'));
});

test('students, and a Spring without the route, never see the card', async () => {
  for (const status of [401, 403, 404, 0]) {
    const { root } = card();
    await initLoginLocks(root, { spring: spring({ 'GET /api/login-locks': status }), doc });
    assert.equal(root.hidden, true, `HTTP ${status}`);
  }
});
