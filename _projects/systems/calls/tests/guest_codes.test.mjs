// The Booth guests panel (data/call_panels/guest-codes.yml): a moderator makes a Silent Demo Night door
// code for an event's booths (this call and other running calls they tick), only with the media-release
// box ticked; sees the code, its watch link and a QR once; lists the codes still open and revokes one.
// The booth watchers banner (data/call_panels/booth-watchers.yml) tells everyone in a booth how many
// guests watch, never who. Call titles from Spring show as text.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as kit from '../../../../assets/js/motion/index.js';
import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallSettings } from '../js/call-settings.js';
import { CallsApi } from '../js/calls-api.js';
import { BoothWatchersBanner, GuestCodesPanel } from '../js/guest-codes.js';
import { flush } from './fake-mesh.mjs';
import { CONFIG, answer, readStrings, scriptedFetch } from './helpers.mjs';
import { entryOf } from './stage-helpers.mjs';

const ENTRY = entryOf('call_panels', 'guest-codes');
const WORDS = ENTRY.text;
const BANNER = entryOf('call_panels', 'booth-watchers');
const strings = readStrings();
const CODE = 'K7Q4PX9M';
const CODES = [
  { id: 3, eventSlug: 'booth-night-test', roomIds: [7, 12, 13], expiresAt: '2026-12-18T05:00:00Z' },
  { id: 4, eventSlug: 'booth-night-test', roomIds: [7], expiresAt: '2026-12-18T03:30:00Z' },
];
const LIVE = [
  { id: 7, title: 'OCS Comm and Cap', contextType: 'GROUP', count: 4, oneOnOne: false },
  { id: 12, title: 'Jarvis3000', contextType: 'GROUP', count: 3, oneOnOne: false },
  { id: 13, title: 'AP CSA', contextType: 'COURSE', count: 20, oneOnOne: false },
  { id: 14, title: null, contextType: 'DM', count: 2, oneOnOne: true },
];

function spring({ list = CODES, live = LIVE, create = null, revoke = answer(204) } = {}) {
  let codes = [...list];
  return (method, path, call) => {
    if (method === 'GET' && path === '/api/calls/live') return answer(200, live);
    if (method === 'GET' && (path === '/api/calls/guest-codes' || path === '/api/calls/guest-codes?event=booth-night-test')) return answer(200, codes);
    if (method === 'POST' && path === '/api/calls/guest-codes') {
      if (create) return create(call);
      const made = { id: 9, code: CODE, eventSlug: call.body.eventSlug, roomIds: call.body.roomIds, expiresAt: '2026-12-18T04:10:00Z' };
      codes = [{ id: 9, eventSlug: made.eventSlug, roomIds: made.roomIds, expiresAt: made.expiresAt }, ...codes];
      return answer(200, made);
    }
    if (method === 'DELETE' && path.startsWith('/api/calls/guest-codes/')) {
      codes = codes.filter((code) => `/api/calls/guest-codes/${code.id}` !== path);
      return revoke;
    }
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

async function mount({ routes = spring(), event = '/events/booth-night-test/', codeHours = 4, clipboard = null, loadQr = () => Promise.reject(new Error('no QR in tests')) } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const context = {
    baseurl: '/preview',
    origin: 'https://pages.example.test',
    api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }),
    room: { id: 7, canModerate: true, media: 'galene', purpose: 'team', contextType: 'GROUP', contextKey: '31', title: 'OCS Comm and Cap' },
    settings: new CallSettings({ media: 'galene', features: { 'guests.watch-enabled': true, 'guests.code-hours': codeHours } }),
    strings,
    motion: kit,
    entry: ENTRY,
    text: WORDS,
    links: { event },
    state: { get: () => ({}), section: () => null, subscribe: () => () => {} },
    reasonWords: (code) => ({ RELEASES_REQUIRED: 'Tick the box.', NOT_A_MEMBER: 'You can’t open one of those calls.' })[code] ?? strings.text.refused,
    reason: () => null,
  };
  const panel = new GuestCodesPanel(slot, context, { clipboard, loadQr, timeZone: 'America/Los_Angeles' });
  await panel.load();
  await flush();
  return { panel, slot, calls: scripted.calls, context, document };
}

const hook = (root, name) => root.querySelector(`[data-call="${name}"]`);
const rows = (slot) => hook(slot, 'codes').querySelectorAll('li');
const booths = (slot) => slot.querySelectorAll('[data-call="code-booth"]');
const asks = (env, method, path) => env.calls.filter((call) => call.method === method && call.path === path);
async function tick(box, checked = true) {
  box.checked = checked;
  box.dispatchEvent(fakeEvent('change'));
  await flush();
}
async function make(env) {
  hook(env.slot, 'code-form').dispatchEvent(fakeEvent('submit'));
  await flush(10);
}

test('the panel lists this event\'s open door codes with their booths and when each ends', async () => {
  const env = await mount();
  assert.equal(env.slot.querySelector('h3').textContent, WORDS.title);
  assert.equal(asks(env, 'GET', '/api/calls/guest-codes?event=booth-night-test').length, 1);
  const [first, second] = rows(env.slot);
  assert.equal(first.querySelector('.ocs__file-name').textContent, 'booth-night-test');
  assert.equal(first.querySelector('.ocs__file-meta').textContent, '3 booths · Works until 9:00 PM');
  assert.equal(second.querySelector('.ocs__file-meta').textContent, '1 booth · Works until 7:30 PM');
  // Revoke on a line of its own under the name, so the tools column keeps the booths and the time.
  assert.equal(first.querySelector('.ocs__file-actions'), null);
  const revoke = first.querySelector('[data-call="code-revoke"]');
  assert.equal(revoke.parentNode.className, 'ocs__links');
  assert.equal(revoke.parentNode.parentNode.className, 'ocs__file-text');
  assert.equal(hook(env.slot, 'codes-none').hidden, true);
});

test('a call that didn\'t come from an event lists every open code of this moderator', async () => {
  const env = await mount({ event: null, routes: spring({ list: [] }) });
  assert.equal(asks(env, 'GET', '/api/calls/guest-codes').length, 1);
  assert.equal(hook(env.slot, 'codes-none').hidden, false);
  assert.equal(hook(env.slot, 'codes-none').textContent, WORDS.none);
  assert.equal(hook(env.slot, 'code-event').value, '');
});

test('the booths are this call, ticked, then the other running class and group calls', async () => {
  const env = await mount();
  const boxes = booths(env.slot);
  assert.deepEqual(boxes.map((box) => box.value), ['7', '12', '13']);
  assert.deepEqual(boxes.map((box) => box.checked), [true, false, false]);
  const labels = boxes.map((box) => box.parentNode.textContent.trim());
  assert.deepEqual(labels, ['OCS Comm and Cap (this call)', 'Jarvis3000', 'AP CSA']);
  assert.equal(hook(env.slot, 'code-event').value, 'booth-night-test', 'the event the call came from');
  assert.equal(hook(env.slot, 'code-hours').getAttribute('max'), '4');
  assert.ok(env.slot.textContent.includes('Up to 4 hours.'));
});

test('Make door code stays off until the media-release box is ticked', async () => {
  const env = await mount();
  const create = hook(env.slot, 'code-create');
  assert.equal(create.disabled, true);
  await tick(hook(env.slot, 'code-releases'));
  assert.equal(create.disabled, false);
  await tick(hook(env.slot, 'code-releases'), false);
  assert.equal(create.disabled, true);
});

test('a door code is made for the ticked booths, then the code, its link and Copy show once', async () => {
  const copied = [];
  const env = await mount({ clipboard: { writeText: async (text) => { copied.push(text); } } });
  await tick(booths(env.slot)[1]);
  hook(env.slot, 'code-event').value = 'Booth Night (test)';
  hook(env.slot, 'code-hours').value = '2';
  await tick(hook(env.slot, 'code-releases'));
  await make(env);
  const [post] = asks(env, 'POST', '/api/calls/guest-codes');
  assert.deepEqual(post.body, { eventSlug: 'booth-night-test', roomIds: [7, 12], hours: 2, mediaReleaseOnFile: true });
  const code = hook(env.slot, 'door-code');
  assert.deepEqual(code.querySelectorAll('b').map((group) => group.textContent), ['K7Q4', 'PX9M']);
  assert.equal(code.getAttribute('aria-label'), 'Door code K 7 Q 4 P X 9 M');
  const link = hook(env.slot, 'code-link');
  assert.equal(link.value, 'https://pages.example.test/preview/calls/watch/?event=booth-night-test#code=K7Q4PX9M');
  assert.ok(link.hasAttribute('readonly'));
  assert.ok(env.calls.every((call) => !call.url.includes(CODE)), 'the code is never in an address');
  assert.equal(rows(env.slot).length, 3, 'the list reloads with the new code');
  assert.equal(hook(env.slot, 'code-releases').checked, false, 'the box is asked again for the next code');
  assert.equal(hook(env.slot, 'code-create').disabled, true);
  hook(env.slot, 'code-copy').click();
  await flush();
  assert.deepEqual(copied, [link.value]);
  hook(env.slot, 'code-done').click();
  await flush();
  assert.equal(hook(env.slot, 'door-code'), null, 'Done takes the code away for good');
});

test('the QR for the watch link is drawn into the grammar\'s QR tile when the library loads', async () => {
  const drawn = [];
  const env = await mount({ loadQr: async () => (url, label) => { drawn.push({ url, label }); return null; } });
  await tick(hook(env.slot, 'code-releases'));
  await make(env);
  const figure = env.slot.querySelector('figure.ocs__qr');
  assert.ok(figure.querySelector('.ocs__qr-code'));
  assert.deepEqual(drawn, [{ url: 'https://pages.example.test/preview/calls/watch/?event=booth-night-test#code=K7Q4PX9M', label: WORDS.qr_label }]);
});

test('a door code without a QR library still shows the code and the link', async () => {
  const env = await mount();
  await tick(hook(env.slot, 'code-releases'));
  await make(env);
  assert.ok(hook(env.slot, 'door-code'));
  assert.ok(hook(env.slot, 'code-link').value.endsWith('#code=K7Q4PX9M'));
});

test('without an event or a booth nothing is sent and the panel says what is missing', async () => {
  const env = await mount({ event: null });
  await tick(hook(env.slot, 'code-releases'));
  await make(env);
  assert.equal(asks(env, 'POST', '/api/calls/guest-codes').length, 0);
  assert.equal(hook(env.slot, 'code-event').getAttribute('aria-invalid'), 'true');
  assert.ok(env.slot.textContent.includes(WORDS.event_needed));
  hook(env.slot, 'code-event').value = 'booth-night';
  await tick(booths(env.slot)[0], false);
  await make(env);
  assert.equal(asks(env, 'POST', '/api/calls/guest-codes').length, 0);
  assert.equal(hook(env.slot, 'code-status').textContent, WORDS.booths_needed);
});

test('an event is named the way Spring wants it, whatever is typed', () => {
  assert.equal(GuestCodesPanel.slug('Booth Night (test)'), 'booth-night-test');
  assert.equal(GuestCodesPanel.slug('  Café Demo Night!! '), 'cafe-demo-night');
  assert.equal(GuestCodesPanel.slug('---'), '');
  assert.equal(GuestCodesPanel.slug('x'.repeat(100)).length, 80);
  assert.equal(GuestCodesPanel.eventOf('/events/booth-night-test/'), 'booth-night-test');
  assert.equal(GuestCodesPanel.eventOf('/calls/'), '');
});

test('Spring\'s refusal says why and shows no code', async () => {
  const env = await mount({ routes: spring({ create: () => answer(403, { reason: 'NOT_A_MEMBER' }) }) });
  await tick(hook(env.slot, 'code-releases'));
  await make(env);
  assert.equal(hook(env.slot, 'door-code'), null);
  assert.equal(hook(env.slot, 'code-status').textContent, 'You can’t open one of those calls.');
});

test('Revoke ends a door code and the list reloads', async () => {
  const env = await mount();
  const [first] = rows(env.slot);
  const revoke = first.querySelector('[data-call="code-revoke"]');
  assert.equal(revoke.getAttribute('aria-label'), 'Revoke the door code for booth-night-test');
  revoke.click();
  await flush(10);
  assert.equal(asks(env, 'DELETE', '/api/calls/guest-codes/3').length, 1);
  assert.equal(rows(env.slot).length, 1);
});

test('call titles from Spring show as text, never as markup', async () => {
  const sneaky = [...LIVE, { id: 15, title: '<img src=x onerror=alert(1)>', contextType: 'GROUP', count: 1, oneOnOne: false }];
  const env = await mount({ routes: spring({ live: sneaky }) });
  assert.equal(env.slot.querySelectorAll('img').length, 0);
  assert.equal(booths(env.slot).at(-1).parentNode.textContent.trim(), '<img src=x onerror=alert(1)>');
});

test('mount loads the panel and destroy empties its slot', async () => {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  const scripted = scriptedFetch(CONFIG.javaURI, spring());
  const panel = GuestCodesPanel.mount(slot, {
    baseurl: '', origin: 'https://pages.example.test', api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }),
    room: { id: 7, title: 'OCS Comm and Cap' }, settings: new CallSettings({ media: 'galene', features: {} }), strings, motion: kit, entry: ENTRY, text: WORDS,
    links: {}, state: { get: () => ({}), section: () => null, subscribe: () => () => {} }, reasonWords: () => strings.text.refused,
  });
  await flush(10);
  assert.equal(rows(slot).length, 2);
  panel.destroy();
  assert.equal(slot.childNodes.length, 0);
});

test('everyone in a booth sees how many guests watch its shared screens, never who', async () => {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  const watchers = (guests) => ({ watchers: { counts: { students: 2, guests }, named: [{ name: 'Ms. Lopez', role: 'Teacher' }] } });
  const banner = BoothWatchersBanner.mount(slot, { text: BANNER.text, state: { get: () => watchers(0), section: (name) => watchers(0)[name] ?? null } });
  assert.equal(slot.childNodes.length, 0, 'no guests, no banner');
  banner.update(watchers(1));
  assert.equal(slot.textContent.trim(), BANNER.text.one);
  banner.update(watchers(3));
  assert.equal(slot.textContent.trim(), '3 guests are watching this call’s shared screens');
  assert.ok(!slot.textContent.includes('Lopez'));
  banner.update(watchers(0));
  assert.equal(slot.childNodes.length, 0);
  banner.update(watchers(2));
  banner.destroy();
  assert.equal(slot.childNodes.length, 0);
});

test('the registry lists both panels for moderators and everyone, Galène only, behind booth watching', () => {
  assert.equal(ENTRY.audience, 'moderators');
  assert.equal(ENTRY.media, 'galene');
  assert.equal(ENTRY.setting, 'guests.watch-enabled');
  assert.equal(ENTRY.class, 'GuestCodesPanel');
  assert.equal(BANNER.audience, 'everyone');
  assert.equal(BANNER.media, 'galene');
  assert.equal(BANNER.setting, 'guests.watch-enabled');
  assert.equal(BANNER.class, 'BoothWatchersBanner');
});
