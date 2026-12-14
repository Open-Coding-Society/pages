import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { TeamCalendar } from '../js/team-calendar.js';

const texts = {
  loading: 'Loading', signIn: 'Sign in', empty: 'No events', unavailable: 'Unavailable',
};

function calendar(response) {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  const calls = [];
  const view = new TeamCalendar(root, {
    groupName: 'Team A', javaURI: 'https://spring.example', fetchOptions: { credentials: 'include' },
    texts, today: () => '2026-12-12',
    fetch: async (...args) => { calls.push(args); return response; },
  });
  return { root, view, calls };
}

test('shows only this group’s upcoming events in date order as text', async () => {
  const { root, view, calls } = calendar({
    ok: true, status: 200, json: async () => [
      { groupName: 'Team A', date: [2026, 12, 14], title: '<img src=x>' },
      { groupName: 'Team A', date: '2026-12-12', title: '[P1] Meeting' },
      { groupName: 'Team A', date: '2026-12-11', title: 'Past' },
      { groupName: 'Team A extra', date: '2026-12-12', title: 'Other team' },
      { groupName: '', period: 'CSP', date: '2026-12-12', title: 'Class event' },
    ],
  });
  await view.refresh();
  assert.equal(root.children[0].children.length, 2);
  assert.equal(root.children[0].children[0].textContent, '2026-12-12 — Meeting');
  assert.equal(root.children[0].children[1].textContent, '2026-12-14 — <img src=x>');
  assert.equal(root.children[0].children[1].children.length, 0);
  assert.deepEqual(calls, [['https://spring.example/api/calendar/events', { credentials: 'include' }]]);
});

test('shows an empty state when no matching events exist', async () => {
  const { root, view } = calendar({ ok: true, status: 200, json: async () => [] });
  await view.refresh();
  assert.equal(root.textContent, 'No events');
});

test('distinguishes a signed-out visitor from a failed calendar', async () => {
  const signedOut = calendar({ ok: false, status: 401 });
  await signedOut.view.refresh();
  assert.equal(signedOut.root.textContent, 'Sign in');

  const failed = calendar({ ok: true, status: 200, json: async () => ({}) });
  const warn = console.warn;
  console.warn = () => {};
  try {
    await failed.view.refresh();
    assert.equal(failed.root.textContent, 'Unavailable');
  } finally {
    console.warn = warn;
  }
});

test('a slower refresh cannot replace newer calendar results', async () => {
  const { root, view } = calendar(null);
  let answerOld;
  view.fetch = () => new Promise(resolve => { answerOld = resolve; });
  const old = view.refresh();
  view.fetch = async () => ({ ok: true, status: 200, json: async () => [
    { groupName: 'Team A', date: '2026-12-13', title: 'New' },
  ] });
  await view.refresh();
  answerOld({ ok: true, status: 200, json: async () => [] });
  await old;
  assert.match(root.textContent, /New/);
});
