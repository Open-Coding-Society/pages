import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BackendError } from '../../login/js/backend.js';
import { browserName, describeOutcome, describeRevoke, describeUnseen, initSecurity } from '../js/profile-security.js';

// The Security card on small stand-in elements, with a fake Spring in place of the network.
function node(tag = 'span') {
  const listeners = {};
  return {
    tag, textContent: '', className: '', hidden: false, disabled: false, children: [],
    addEventListener(type, handler) { listeners[type] = handler; },
    click() { return listeners.click?.(); },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
  };
}
const doc = { createElement: (tag) => node(tag) };

function card() {
  const parts = { state: node(), events: node('tbody'), message: node(), revoke: node('button'), 'revoke-status': node() };
  const root = { hidden: true, querySelector: (selector) => parts[selector.match(/data-security-([a-z-]+)/)[1]] };
  return { root, parts };
}

function spring(answers) {
  const calls = [];
  return {
    calls,
    async request(path, { method = 'GET' } = {}) {
      calls.push(`${method} ${path}`);
      const answer = answers[`${method} ${path}`];
      if (typeof answer === 'number') throw new BackendError({ status: answer, method, path });
      return answer ?? null;
    },
  };
}

const CHROME_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const EDGE = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';
const CHROMEBOOK = 'Mozilla/5.0 (X11; CrOS x86_64 15359.58.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

test('browserName tells computers apart without the version noise', () => {
  assert.equal(browserName(CHROME_WIN), 'Chrome on Windows');
  assert.equal(browserName(SAFARI_IPHONE), 'Safari on iOS');
  assert.equal(browserName(EDGE), 'Edge on Windows');
  assert.equal(browserName(CHROMEBOOK), 'Chrome on ChromeOS');
  assert.equal(browserName('curl/8.4.0'), 'Other');
  assert.equal(browserName(null), 'Unknown browser');
});

test('each outcome has a label and a tone', () => {
  assert.deepEqual(describeOutcome('success'), { label: 'Signed in', tone: 'good' });
  assert.deepEqual(describeOutcome('failure'), { label: 'Wrong password', tone: 'bad' });
  assert.deepEqual(describeOutcome('locked'), { label: 'Locked out', tone: 'warn' });
  assert.deepEqual(describeUnseen(0), { text: 'No new failed sign-ins', tone: 'good' });
  assert.deepEqual(describeUnseen(1), { text: '1 new failed sign-in', tone: 'bad' });
  assert.deepEqual(describeUnseen(3), { text: '3 new failed sign-ins', tone: 'bad' });
});

test('shows each sign-in as a row and marks new failures seen', async () => {
  const { root, parts } = card();
  const backend = spring({
    'GET /api/login-activity': {
      events: [
        { at: '2026-12-15T08:00:00Z', outcome: 'failure', userAgent: SAFARI_IPHONE },
        { at: '2026-12-14T16:30:00Z', outcome: 'success', userAgent: CHROME_WIN },
      ],
      unseenFailures: 1,
    },
  });
  await initSecurity(root, { spring: backend, doc });
  assert.equal(root.hidden, false);
  assert.equal(parts.events.children.length, 2);
  const [first] = parts.events.children;
  const [, result, browser] = first.children.map((td) => td.children[0]);
  assert.equal(result.textContent, 'Wrong password');
  assert.equal(result.className, 'ocs__status-pill ocs__status-pill--bad');
  assert.equal(browser, 'Safari on iOS');
  assert.equal(parts.state.textContent, '1 new failed sign-in');
  assert.deepEqual(backend.calls, ['GET /api/login-activity', 'POST /api/login-activity/seen']);
});

test('with nothing new it does not mark anything seen', async () => {
  const { root, parts } = card();
  const backend = spring({ 'GET /api/login-activity': { events: [], unseenFailures: 0 } });
  await initSecurity(root, { spring: backend, doc });
  assert.equal(parts.state.textContent, 'No new failed sign-ins');
  assert.match(parts.message.textContent, /No sign-ins recorded yet/);
  assert.deepEqual(backend.calls, ['GET /api/login-activity']);
});

test('stays hidden when Spring has no sign-in history route, or cannot be reached', async () => {
  for (const status of [404, 0]) {
    const { root } = card();
    await initSecurity(root, { spring: spring({ 'GET /api/login-activity': status }), doc });
    assert.equal(root.hidden, true, `HTTP ${status}`);
  }
});

test('asks to sign in again when Spring refuses the login', async () => {
  const { root, parts } = card();
  await initSecurity(root, { spring: spring({ 'GET /api/login-activity': 401 }), doc });
  assert.equal(root.hidden, false);
  assert.equal(parts.message.textContent, 'Sign in again to see your sign-ins.');
});

const ACTIVITY = { 'GET /api/login-activity': { events: [], unseenFailures: 0 } };

test('Sign out everywhere else asks first, then signs out of Flask and then Spring', async () => {
  const { root, parts } = card();
  const flask = spring({});
  const backend = spring(ACTIVITY);
  const asked = [];
  await initSecurity(root, { flask, spring: backend, doc, confirm: (text) => { asked.push(text); return true; } });
  await parts.revoke.click();
  assert.equal(asked.length, 1);
  assert.deepEqual(flask.calls, ['POST /api/user/sessions/revoke']);
  assert.deepEqual(backend.calls.slice(1), ['POST /api/sessions/revoke']);
  assert.equal(parts['revoke-status'].textContent, 'Signed out everywhere else. This browser is still signed in.');
  assert.equal(parts.revoke.disabled, false);
});

test('Cancel signs nobody out', async () => {
  const { root, parts } = card();
  const flask = spring({});
  await initSecurity(root, { flask, spring: spring(ACTIVITY), doc, confirm: () => false });
  await parts.revoke.click();
  assert.deepEqual(flask.calls, []);
});

test('when Flask refuses, Spring is not asked', async () => {
  const { root, parts } = card();
  const backend = spring(ACTIVITY);
  await initSecurity(root, { flask: spring({ 'POST /api/user/sessions/revoke': 0 }), spring: backend, doc, confirm: () => true });
  await parts.revoke.click();
  assert.deepEqual(backend.calls, ['GET /api/login-activity']);
  assert.match(parts['revoke-status'].textContent, /^Nothing was signed out/);
});

test('each partial result says what happened', () => {
  const missing = new BackendError({ status: 404, method: 'POST', path: '/api/sessions/revoke' });
  const down = new BackendError({ status: 0, method: 'POST', path: '/api/sessions/revoke' });
  assert.match(describeRevoke(true, missing), /does not support ending Spring sign-ins yet/);
  assert.match(describeRevoke(true, down), /Spring did not answer/);
});
