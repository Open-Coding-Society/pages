// The event's window on its room (js/event-windows.js): when one of the room's moderators (a
// teacher or an admin) opens the event page, the page opens the room (POST /api/calls) and saves
// the event's times on it (PUT /api/calls/{id}/windows), once, so the call's lobby and the room TV
// know them. Nobody else sends anything, and an event that has ended is left alone.
import assert from 'node:assert/strict';
import test from 'node:test';
import { EventWindows } from '../js/event-windows.js';

const TEACHER = { id: 1, uid: 'callteacher', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_TEACHER' }] };
const STUDENT = { id: 7, uid: 'callstudent1', roles: [{ name: 'ROLE_STUDENT' }] };
const WINDOW = { opens: Date.parse('2026-12-18T20:50:00Z'), starts: Date.parse('2026-12-18T21:00:00Z'), ends: Date.parse('2026-12-18T23:00:00Z'), zone: 'America/Los_Angeles' };

function spring({ open = 200, save = 200 } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body === undefined ? undefined : JSON.parse(init.body), credentials: init.credentials });
    if (init.method === 'POST') return { ok: open === 200, status: open, json: async () => ({ id: 41, state: 'IDLE' }) };
    return { ok: save === 200, status: save, json: async () => ({ id: 3, sourceKey: '/events/capstone-demo-day/' }) };
  };
  return { fetch, calls };
}

const options = (fetch, now = Date.parse('2026-12-17T18:00:00Z')) => ({
  javaURI: 'http://spring.test', fetchOptions: { credentials: 'include', headers: { 'X-Origin': 'client' } }, fetch,
  sourceKey: '/events/capstone-demo-day/', title: 'Capstone Demo Day', window: WINDOW, now: () => now,
});

test('a teacher opening the page saves the event\'s window on its room', async () => {
  const { fetch, calls } = spring();
  const saved = await EventWindows.save({ contextType: 'GROUP', contextKey: '12' }, TEACHER, options(fetch));
  assert.deepEqual(calls.map(({ url, method }) => [method, url]), [
    ['POST', 'http://spring.test/api/calls'],
    ['PUT', 'http://spring.test/api/calls/41/windows'],
  ]);
  assert.deepEqual(calls[0].body, { contextType: 'GROUP', contextKey: '12' });
  assert.deepEqual(calls[1].body, {
    sourceKey: '/events/capstone-demo-day/', title: 'Capstone Demo Day',
    startsAt: '2026-12-18T21:00:00.000Z', endsAt: '2026-12-18T23:00:00.000Z', timezone: 'America/Los_Angeles',
  });
  assert.equal(calls[1].credentials, 'include');
  assert.equal(saved.id, 3);
});

test('a student, a signed-out visitor and a page after the event send nothing', async () => {
  for (const [person, now] of [[STUDENT, undefined], [null, undefined], [TEACHER, Date.parse('2026-12-19T00:00:00Z')]]) {
    const { fetch, calls } = spring();
    assert.equal(await EventWindows.save({ contextType: 'GROUP', contextKey: '12' }, person, options(fetch, now)), null);
    assert.equal(calls.length, 0);
  }
});

test('a refusal is reported, never thrown at the page', async () => {
  const warned = [];
  const original = console.warn;
  console.warn = (...args) => warned.push(args);
  try {
    const { fetch, calls } = spring({ save: 403 });
    assert.equal(await EventWindows.save({ contextType: 'COURSE', contextKey: 'CSA' }, TEACHER, options(fetch)), null);
    assert.equal(calls.length, 2);
    assert.equal(warned.length, 1);
  } finally {
    console.warn = original;
  }
});
