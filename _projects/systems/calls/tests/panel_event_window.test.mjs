// The lobby's event line (js/panel-event-window.js): the room's saved event windows (GET
// /api/calls/{id}/windows) give "This room is for Capstone Demo Day, 1:00 – 3:00 PM" for the window on
// now or the next one, in the window's time zone; none today or ahead, or a refusal, takes the panel
// out of the lobby (its element is an ocs__stack, which [hidden] can't hide).
import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { EventWindowPanel } from '../js/panel-event-window.js';

const TEXT = { for: 'This room is for {title}, {time}', for_on: 'This room is for {title}, {date}, {time}' };
// Intl puts thin and narrow no-break spaces around a range's dash and before PM.
const plain = (text) => text.replace(/[\u2009\u202f]/g, ' ');
const DEMO = { id: 3, sourceKey: '/events/capstone-demo-day/', title: 'Capstone Demo Day', startsAt: '2026-12-18T21:00:00Z', endsAt: '2026-12-18T23:00:00Z', timezone: 'America/Los_Angeles' };

async function mount(windows, now = Date.parse('2026-12-18T20:00:00Z'), { refuse = false } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const asked = [];
  const api = { request: async (method, path) => { asked.push([method, path]); if (refuse) throw Object.assign(new Error('403'), { status: 403 }); return windows; } };
  const handle = EventWindowPanel.mount(slot, { text: TEXT, api, room: { id: 41 }, now: () => now });
  await handle.ready;
  return { slot, handle, asked };
}

test('the window on now or next says what the room is for, in the window\'s zone', async () => {
  const { slot, asked } = await mount([DEMO]);
  assert.deepEqual(asked, [['GET', '/41/windows']]);
  assert.ok(slot.parentNode, 'it stays in the lobby');
  assert.equal(slot.querySelector('strong').textContent, 'Capstone Demo Day');
  assert.equal(plain(slot.querySelector('p').textContent), 'This room is for Capstone Demo Day, 1:00 – 3:00 PM');
});

test('a window on another day names the day', async () => {
  const { slot } = await mount([DEMO], Date.parse('2026-12-16T20:00:00Z'));
  assert.equal(plain(slot.querySelector('p').textContent), 'This room is for Capstone Demo Day, Fri, Dec 18, 1:00 – 3:00 PM');
});

test('past windows, no windows, bad rows or a refusal leave the lobby without the panel', async () => {
  for (const shown of [await mount([DEMO], Date.parse('2026-12-19T00:00:00Z')), await mount([]), await mount([{ title: 'x', startsAt: 'nope' }]), await mount([DEMO], undefined, { refuse: true })]) {
    assert.equal(shown.slot.parentNode, null);
    assert.equal(shown.slot.hasAttribute('hidden'), false);
  }
});

test('a title with markup stays text', async () => {
  const { slot } = await mount([{ ...DEMO, title: '<img src=x onerror=alert(1)>' }]);
  assert.equal(slot.querySelectorAll('img').length, 0);
  assert.equal(slot.querySelector('strong').textContent, '<img src=x onerror=alert(1)>');
});
