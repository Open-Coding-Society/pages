// The room joins the call: the banner every call page shows while the room's camera and mic send (it
// stays up), and the per-TV toggle on Screens you paired, only when the site turns the setting on.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallScreens } from '../js/call-screens.js';
import { RoomDeviceBanner, RoomDeviceToggle } from '../js/room-device.js';
import { CONFIG, answer, scriptedFetch } from './helpers.mjs';
import { recordingMotion } from './room-tv-harness.mjs';

const state = (roomDevice) => ({ section: (name) => (name === 'room-device' ? roomDevice : null) });

test('the banner shows while the room device sends and stays up until it stops', () => {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  const banner = RoomDeviceBanner.mount(slot, { text: { in_call: 'This room’s camera and mic are in the call' }, state: state(null) });
  assert.equal(slot.childNodes.length, 0);
  banner.update(state({ live: true }));
  banner.update(state({ live: true }));
  assert.equal(slot.querySelectorAll('.ocs__banner--live').length, 1);
  assert.equal(slot.querySelector('.ocs__banner-text').textContent, 'This room’s camera and mic are in the call');
  assert.equal(slot.querySelector('button'), null, 'it can\'t be closed');
  banner.update(state({ live: false }));
  assert.equal(slot.childNodes.length, 0);
});

test('the toggle reads where it stands and turns it on and off', async () => {
  installFakeDom();
  const sent = [];
  let enabled = false;
  const api = { request: async (method, path, body) => { sent.push([method, path, body ?? null]); if (method === 'PUT') enabled = body.enabled; return { enabled }; } };
  const toggle = await RoomDeviceToggle.button(api, 7, { label: 'Room joins the call' });
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
  toggle.click();
  await settle();
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(sent, [['GET', '/displays/7/room-device', null], ['PUT', '/displays/7/room-device', { enabled: true }]]);
});

test('a TV\'s dialog on Screens you paired has the toggle only when the site turned the setting on', async () => {
  for (const on of [false, true]) {
    const { document } = installFakeDom();
    const root = document.createElement('main');
    document.body.appendChild(root);
    const scripted = scriptedFetch(CONFIG.javaURI, (method, path) => {
      if (path === '/api/calls/displays') return answer(200, { screens: [{ id: 7, name: 'Room 210 TV', room: { contextType: 'COURSE', contextKey: 'CSA', title: 'CSA' }, expiresAt: '2026-12-17T00:00:00Z', lastStatus: null }], rooms: [] });
      if (path === '/api/calls/settings/public') return answer(200, { media: 'galene', features: { 'room-device.enabled': on } });
      if (path === '/api/calls/displays/7/room-device') return answer(200, { enabled: false });
      return answer(404, null);
    });
    await CallScreens.start({ root, javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, motion: recordingMotion(), fetch: scripted.fetch,
      words: { screens: { status: {} }, screens_room_device: { label: 'Room joins the call' } } });
    await settle();
    await settle();
    root.querySelector('[data-screen-name]').click();
    await settle();
    const buttons = root.querySelector('[role="dialog"]').querySelectorAll('button');
    const toggle = buttons.find((button) => button.textContent === 'Room joins the call');
    assert.equal(Boolean(toggle), on);
    // In the dialog it is the size of the actions beside it.
    if (toggle) assert.equal(toggle.className, 'ocs__btn');
  }
});

test('the banner reads the envelope the call page hands update()', () => {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  const banner = RoomDeviceBanner.mount(slot, { text: { in_call: 'This room’s camera and mic are in the call' }, state: state(null) });
  banner.update({ v: 1, seq: 2, 'room-device': { live: true } });
  assert.equal(slot.querySelectorAll('.ocs__banner--live').length, 1);
});
