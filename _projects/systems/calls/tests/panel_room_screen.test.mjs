// The teacher's Room TV panel: the TVs paired with this room and their health, who is asked and who is
// shown (with Take off), Pair a TV, and under mesh the line that says why the TV shows only its board.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RoomScreenPanel } from '../js/panel-room-screen.js';
import { clockTimers, recordingMotion } from './room-tv-harness.mjs';

const TEXT = {
  title: 'Room TV', tvs: 'TVs paired with this room', no_tvs: 'No TV is paired with this room.', pair_tv: 'Pair a TV',
  mesh_note: 'Showing screens on the room TV needs the school’s media server.', showing: '{name} is on the room TV', asking: 'Asking {name}…',
  someone: 'Someone', take_off: 'Take off', take_off_label: 'Take {name}’s screen off the room TV',
  status: { showing: 'Showing', starting: 'Starting', idle: 'On', offline: 'Offline since {time}', never: 'Not seen yet', sound_blocked: 'Sound blocked' },
};
const NOW = Date.parse('2026-12-16T21:00:00Z');
const CSA = { contextType: 'COURSE', contextKey: 'CSA', title: 'CSA' };
const state = (display) => ({ section: (name) => (name === 'display' ? display : null), get: () => ({}) });

async function mount({ media = 'galene', screens = null, display = { shown: [], asking: [] } } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const hidden = [];
  const api = {
    request: async () => ({ screens: screens ?? [
      { id: 7, name: 'Room 210 TV', room: CSA, lastStatus: { status: 'showing', soundBlocked: false, at: '2026-12-16T20:59:58Z' } },
      { id: 8, name: 'Library TV', room: { contextType: 'GROUP', contextKey: '12', title: 'Team' }, lastStatus: null },
    ] }),
    hide: async (id, identity) => { hidden.push([id, identity]); },
  };
  const timers = clockTimers(NOW);
  const handle = RoomScreenPanel.mount(slot, {
    text: TEXT, baseurl: '', room: { id: 41, media, canModerate: true, contextType: 'COURSE', contextKey: 'CSA' }, api,
    motion: recordingMotion(), timers, document, now: () => NOW, state: state(display),
    people: { snapshot: () => ({ people: [{ identity: 'ada', name: 'Ada' }, { identity: 'grace', name: 'Grace' }] }) },
  });
  await settle();
  await settle();
  return { slot, handle, hidden };
}

test('lists only this room\'s TVs with their health, and Pair a TV opens the claim page', async () => {
  const panel = await mount();
  assert.match(panel.slot.textContent, /Room 210 TV/);
  assert.doesNotMatch(panel.slot.textContent, /Library TV/);
  assert.equal(panel.slot.querySelector('.ocs__status-pill').textContent.trim(), 'Showing');
  assert.ok(panel.slot.querySelector('.ocs__status-pill').querySelector('i').classList.contains('fa-tv'));
  assert.equal(panel.slot.querySelector('a').getAttribute('href'), '/calls/display/claim/');
  assert.doesNotMatch(panel.slot.textContent, /media server/);
});

test('under mesh it says why, and still lists the TVs', async () => {
  const panel = await mount({ media: 'mesh' });
  assert.match(panel.slot.textContent, /Showing screens on the room TV needs the school’s media server\./);
  assert.match(panel.slot.textContent, /Room 210 TV/);
});

test('no TV for this room says so', async () => {
  const panel = await mount({ screens: [] });
  assert.match(panel.slot.textContent, /No TV is paired with this room\./);
});

test('who is asked and who is shown, by their names in the call, with Take off', async () => {
  const panel = await mount({ display: { shown: [{ identity: 'ada', name: null, allowed: true }], asking: ['grace'] } });
  assert.match(panel.slot.textContent, /Ada is on the room TV/);
  assert.match(panel.slot.textContent, /Asking Grace…/);
  const off = panel.slot.querySelectorAll('button').find((button) => button.textContent === 'Take off');
  assert.equal(off.getAttribute('aria-label'), 'Take Ada’s screen off the room TV');
  off.click();
  await settle();
  assert.deepEqual(panel.hidden, [[41, 'ada']]);
});

test('names are text, never markup', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const panel = await mount({ screens: [{ id: 7, name: evil, room: CSA, lastStatus: null }] });
  assert.equal(panel.slot.querySelectorAll('img').length, 0);
  assert.match(panel.slot.textContent, /<img/);
});
