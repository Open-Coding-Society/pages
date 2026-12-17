// The Guest speakers panel (data/call_panels/guest-invites.yml): a moderator lists the call's invites,
// invites someone from outside the school (only with the media-release box ticked), sees the link once
// with Copy, and revokes an invite. Names and organizations from Spring show as text.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as kit from '../../../../assets/js/motion/index.js';
import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallSettings } from '../js/call-settings.js';
import { CallsApi } from '../js/calls-api.js';
import { GuestInvitesPanel } from '../js/guest-invites.js';
import { flush } from './fake-mesh.mjs';
import { CONFIG, answer, readStrings, scriptedFetch } from './helpers.mjs';
import { entryOf } from './stage-helpers.mjs';

const ENTRY = entryOf('call_panels', 'guest-invites');
const WORDS = ENTRY.text;
const strings = readStrings();
const NOW = Date.parse('2026-12-17T21:03:00Z');
const TOKEN = 'Zx9_aB-3kLmNoPqRsTuVwXyZ0123456789abcdefghi';
const INVITES = [
  { id: 4, guestName: 'Dr. Priya Rao', organization: 'UCSD', startsAt: '2026-12-17T22:00:00Z', endsAt: '2026-12-17T22:45:00Z', state: 'waiting' },
  { id: 5, guestName: 'Sam Lee', organization: null, startsAt: '2026-12-17T21:00:00Z', endsAt: '2026-12-17T21:30:00Z', state: 'used' },
];

function spring({ list = INVITES, create = null, revoke = answer(204) } = {}) {
  let invites = [...list];
  return (method, path, call) => {
    if (method === 'GET' && path === '/api/calls/7/invites') return answer(200, invites);
    if (method === 'POST' && path === '/api/calls/7/invites') {
      if (create) return create(call);
      const made = { id: 9, token: TOKEN, guestName: call.body.guestName, organization: call.body.organization || null, startsAt: call.body.startsAt, endsAt: '2026-12-17T22:50:00Z' };
      invites = [...invites, { ...made, state: 'waiting', token: undefined }];
      return answer(200, made);
    }
    if (method === 'DELETE' && path.startsWith('/api/calls/invites/')) {
      invites = invites.filter((invite) => `/api/calls/invites/${invite.id}` !== path);
      return revoke;
    }
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

async function mount({ routes = spring(), sections = {}, maxMinutes = 90, clipboard = null } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const listeners = [];
  const context = {
    baseurl: '/preview',
    origin: 'https://pages.example.test',
    api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }),
    room: { id: 7, canModerate: true, media: 'galene', purpose: 'class', contextType: 'COURSE', contextKey: 'csa', title: 'AP CSA' },
    settings: new CallSettings({ media: 'galene', features: { 'guests.speakers-enabled': true, 'guests.max-invite-minutes': maxMinutes } }),
    strings,
    motion: kit,
    entry: ENTRY,
    text: WORDS,
    state: {
      get: () => ({ ...sections }),
      section: (name) => sections[name] ?? null,
      subscribe: (name, fn) => { listeners.push(fn); return () => {}; },
    },
    reasonWords: (code) => ({ RELEASES_REQUIRED: 'Tick the box.', INVITE_NOT_VALID: 'Check the name.' })[code] ?? strings.text.refused,
    reason: () => null,
  };
  const panel = new GuestInvitesPanel(slot, context, { now: () => NOW, clipboard, timeZone: 'America/Los_Angeles' });
  await panel.load();
  await flush();
  return { panel, slot, calls: scripted.calls, context, document };
}

const hook = (root, name) => root.querySelector(`[data-call="${name}"]`);
const rows = (slot) => hook(slot, 'invites').querySelectorAll('li');
async function type(input, value) {
  input.value = value;
  input.dispatchEvent(fakeEvent('input'));
  await flush();
}
async function tick(box) {
  box.checked = true;
  box.dispatchEvent(fakeEvent('change'));
  await flush();
}
async function create(env) {
  hook(env.slot, 'invite-form').dispatchEvent(fakeEvent('submit'));
  await flush();
}

test('the panel lists the call\'s invites with when each is and where it stands', async () => {
  const env = await mount();
  assert.equal(env.slot.querySelector('h3').textContent, WORDS.title);
  assert.equal(env.calls[0].path, '/api/calls/7/invites');
  const [rao, lee] = rows(env.slot);
  assert.equal(rao.querySelector('.ocs__file-name').textContent, 'Dr. Priya Rao (UCSD)');
  // A short day and time, then where it stands and Revoke on a line of their own: the tools column is
  // about 250px wide, and a pill and Revoke at the row's end left a name seven letters.
  assert.equal(rao.querySelector('.ocs__file-meta').textContent, 'Thu, Dec 17, 2:00 PM–2:45 PM');
  assert.equal(rao.querySelector('.ocs__file-actions'), null);
  const line = rao.querySelector('.ocs__links');
  assert.equal(line.parentNode.className, 'ocs__file-text', 'under the name and the time');
  assert.equal(line.querySelector('.ocs__status-pill').textContent, WORDS.waiting);
  assert.equal(line.lastChild.dataset.call, 'invite-revoke');
  assert.equal(lee.querySelector('.ocs__file-name').textContent, 'Sam Lee');
  assert.equal(lee.querySelector('.ocs__status-pill').textContent, WORDS.used);
  assert.equal(hook(env.slot, 'invites-none').hidden, true);
});

test('with no invites the panel says so', async () => {
  const env = await mount({ routes: spring({ list: [] }) });
  assert.equal(rows(env.slot).length, 0);
  assert.equal(hook(env.slot, 'invites-none').hidden, false);
  assert.equal(hook(env.slot, 'invites-none').textContent, WORDS.none);
});

test('Create stays off until the media-release box is ticked, and minutes stop at the school\'s limit', async () => {
  const env = await mount({ maxMinutes: 60 });
  const button = hook(env.slot, 'invite-create');
  assert.equal(button.disabled, true);
  await tick(hook(env.slot, 'invite-releases'));
  assert.equal(button.disabled, false);
  assert.equal(hook(env.slot, 'invite-minutes').getAttribute('max'), '60');
  assert.ok(env.slot.textContent.includes('Up to 60 minutes.'));
});

test('an invite posts the guest, the start, the minutes and the release box, then shows its link once', async () => {
  const env = await mount();
  await type(hook(env.slot, 'invite-name'), '  Dr. Priya Rao ');
  await type(hook(env.slot, 'invite-organization'), 'UCSD');
  await type(hook(env.slot, 'invite-starts'), '2026-12-17T14:00');
  await type(hook(env.slot, 'invite-minutes'), '45');
  await tick(hook(env.slot, 'invite-releases'));
  await create(env);
  const post = env.calls.find((call) => call.method === 'POST');
  assert.equal(post.path, '/api/calls/7/invites');
  assert.deepEqual(post.body, { guestName: 'Dr. Priya Rao', organization: 'UCSD', startsAt: new Date('2026-12-17T14:00').toISOString(), minutes: 45, releasesOnFile: true });
  const link = hook(env.slot, 'invite-link');
  assert.equal(link.value, `https://pages.example.test/preview/calls/guest/#invite=${TOKEN}`);
  assert.equal(link.readOnly ?? link.hasAttribute('readonly'), true);
  assert.ok(env.calls.every((call) => !call.url.includes(TOKEN)), 'the token never goes in an address');
  assert.equal(rows(env.slot).length, 3, 'the list reloads');
  assert.equal(hook(env.slot, 'invite-name').value, '', 'the form clears');
  assert.equal(hook(env.slot, 'invite-releases').checked, false);
  // Done takes the link away; it can't be shown again.
  hook(env.slot, 'invite-done').click();
  await flush();
  assert.equal(hook(env.slot, 'invite-link'), null);
  assert.ok(!env.slot.textContent.includes(TOKEN));
});

test('Copy puts the link on the clipboard', async () => {
  const copied = [];
  const env = await mount({ clipboard: { writeText: async (text) => { copied.push(text); } } });
  await type(hook(env.slot, 'invite-name'), 'Dr. Priya Rao');
  await tick(hook(env.slot, 'invite-releases'));
  await create(env);
  hook(env.slot, 'invite-copy').click();
  await flush();
  assert.deepEqual(copied, [`https://pages.example.test/preview/calls/guest/#invite=${TOKEN}`]);
});

test('without a name nothing is sent, and the name field says why', async () => {
  const env = await mount();
  await tick(hook(env.slot, 'invite-releases'));
  await create(env);
  assert.equal(env.calls.filter((call) => call.method === 'POST').length, 0);
  assert.ok(env.slot.textContent.includes(WORDS.name_needed));
  assert.equal(hook(env.slot, 'invite-name').getAttribute('aria-invalid'), 'true');
});

test('a refused invite says Spring\'s reason and shows no link', async () => {
  const env = await mount({ routes: spring({ create: () => answer(400, { reason: 'INVITE_NOT_VALID' }) }) });
  await type(hook(env.slot, 'invite-name'), 'Dr. Priya Rao');
  await tick(hook(env.slot, 'invite-releases'));
  await create(env);
  assert.equal(hook(env.slot, 'invite-link'), null);
  assert.equal(hook(env.slot, 'invite-status').textContent, 'Check the name.');
});

test('Revoke ends an invite and reloads the list', async () => {
  const env = await mount();
  rows(env.slot)[0].querySelector('[data-call="invite-revoke"]').click();
  await flush();
  assert.ok(env.calls.some((call) => call.method === 'DELETE' && call.path === '/api/calls/invites/4'));
  assert.equal(rows(env.slot).length, 1);
  assert.equal(rows(env.slot)[0].querySelector('.ocs__file-name').textContent, 'Sam Lee');
});

test('the room\'s guests section says who is in the call now', async () => {
  const env = await mount({ sections: { guests: { 'guest-1': { name: 'Dr. Priya Rao', organization: 'UCSD', label: 'Dr. Priya Rao (UCSD)' } } } });
  env.panel.update(env.context.state.get());
  assert.equal(hook(env.slot, 'guests-here').textContent, 'In the call now: Dr. Priya Rao (UCSD)');
  env.panel.update({});
  assert.equal(hook(env.slot, 'guests-here').hidden, true);
});

test('names and organizations from Spring show as text, never as markup', async () => {
  const sneaky = [{ id: 4, guestName: '<img src=x onerror=alert(1)>', organization: '<b>Org</b>', startsAt: INVITES[0].startsAt, endsAt: INVITES[0].endsAt, state: 'open' }];
  const env = await mount({ routes: spring({ list: sneaky }), sections: { guests: { g: { label: '<img src=y>' } } } });
  env.panel.update(env.context.state.get());
  assert.equal(env.slot.querySelectorAll('img').length, 0);
  assert.equal(rows(env.slot)[0].querySelector('.ocs__file-name').textContent, '<img src=x onerror=alert(1)> (<b>Org</b>)');
  assert.ok(hook(env.slot, 'guests-here').textContent.includes('<img src=y>'));
});

test('mount loads the list, and destroy empties the panel', async () => {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  const scripted = scriptedFetch(CONFIG.javaURI, spring());
  const context = {
    baseurl: '', origin: 'https://pages.example.test', strings, motion: kit, entry: ENTRY, text: WORDS,
    api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }),
    room: { id: 7, canModerate: true, media: 'mesh', contextType: 'GROUP', contextKey: '12' },
    settings: new CallSettings({ features: { 'guests.speakers-enabled': true } }),
    state: { get: () => ({}), section: () => null, subscribe: () => () => {} },
    reasonWords: () => strings.text.refused,
  };
  const panel = GuestInvitesPanel.mount(slot, context);
  await flush();
  assert.equal(slot.querySelectorAll('li').length, 2);
  panel.destroy();
  assert.equal(slot.childNodes.length, 0);
});

test('the registry shows the panel to moderators of a class or group call, on both transports, when guest speakers are on', () => {
  assert.equal(ENTRY.audience, 'moderators');
  assert.equal(ENTRY.media, 'any');
  assert.equal(ENTRY.setting, 'guests.speakers-enabled');
  assert.deepEqual(ENTRY.contexts, ['GROUP', 'COURSE']);
  assert.equal(ENTRY.class, 'GuestInvitesPanel');
});
