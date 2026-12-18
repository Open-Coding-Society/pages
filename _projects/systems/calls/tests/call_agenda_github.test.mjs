// The agenda with GitHub on, end to end on one page: pressing Next into the asks section, whose open
// question holds a pull request link, offers "Walk through #7" to the person who pressed it; posting
// the minutes brings their Next steps back as GitHub issues to open. With GitHub off neither shows.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { AgendaNotes } from '../../messages/js/agenda-notes.js';
import { GitHubLinks } from '../../messages/js/github-links.js';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { CallAgenda } from '../js/call-agenda.js';
import { CallGitHub } from '../js/call-github.js';
import { CallState } from '../js/call-state.js';
import { CallsApi } from '../js/calls-api.js';
import { CONFIG, answer, readRegistry, scriptedFetch } from './helpers.mjs';

const ENTRY = readRegistry().call_panels.find((item) => item.id === 'agenda').entry;
const GROUP_ID = 12;
const ROOM_ID = 41;
const PULL = 'https://github.com/ocs-demo/comm-and-cap/pull/7';
const click = (element) => element.dispatchEvent(fakeEvent('click', { target: element }));
const agendaAt = (index, running = true) => ({
  sections: ['wins', 'blockers', 'asks', 'next-steps'].map((key) => ({ key, minutes: 5 })),
  index, endsAt: running ? new Date(Date.now() + 300_000).toISOString() : null, running,
});

async function mount({ github = true, at = 1, roles = ['ROLE_STUDENT'], search = '' } = {}) {
  installFakeDom();
  globalThis.location = { search, origin: 'https://pages.example' };
  globalThis.sessionStorage = { items: new Map(), getItem(key) { return this.items.get(key) ?? null; }, setItem(key, value) { this.items.set(key, value); }, removeItem(key) { this.items.delete(key); } };
  const state = new CallState({ now: () => Date.now() });
  const chat = [{ id: '30', author: 'Ada', author_uid: 'ada', message: `[[ask]] Can you look at ${PULL} before we merge?`, date: '2026-12-17T19:00:00Z' }];
  const { fetch, calls } = scriptedFetch(CONFIG.javaURI, (method, path, call) => {
    if (method === 'GET' && path === `/api/groups/chat/${GROUP_ID}/messages`) return answer(200, chat);
    if (method === 'POST' && path === `/api/groups/chat/${GROUP_ID}/messages`) {
      chat.push({ id: '950', author: 'Ada', author_uid: 'ada', message: call.body.message, date: new Date().toISOString() });
      return answer(200, chat);
    }
    if (method === 'POST' && path === `/api/calls/${ROOM_ID}/agenda/next`) return answer(200, agendaAt(2));
    if (method === 'POST' && path === `/api/calls/${ROOM_ID}/agenda/stop`) return answer(200, agendaAt(3, false));
    if (method === 'GET' && path === `/api/github/repo/${GROUP_ID}`) return answer(200, { groupId: GROUP_ID, repo: 'ocs-demo/comm-and-cap', stale: false });
    return answer(404, { reason: 'NOT_FOUND' });
  });
  const opened = [];
  const off = CallGitHub.register('pull', async (link) => { opened.push(link.url); });
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const handle = CallAgenda.mount(slot, {
    api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch }),
    room: { id: ROOM_ID, canModerate: false, media: 'mesh', purpose: 'board', contextType: 'GROUP', contextKey: String(GROUP_ID), title: 'OCS Comm and Cap' },
    self: { identity: 'me-1', roles },
    state: { section: (name) => state.section(name), subscribe: (name, fn) => state.subscribe(name, fn), get serverOffset() { return state.serverOffset; } },
    entry: ENTRY,
    text: ENTRY.text,
    motion: null,
    records: { RecordMarkers, AgendaNotes, GitHubLinks },
    settings: { value: (key) => ({ github, githubBrief: github })[key] },
    links: { teams: '/capstone/teams.json' },
    siteFetch: async () => answer(200, [{ group: 'OCS Comm and Cap', url: '/capstone/2026/comm/#team-room' }]),
    origin: 'https://pages.example',
    baseurl: '',
    reason: () => null,
    toasts: { show() {} },
    clock: { now: () => Date.now(), every: () => 1, stop() {} },
    warn: () => {},
  });
  state.apply({ v: 1, seq: 1, serverTime: new Date().toISOString(), people: {}, agenda: agendaAt(at) });
  await settle();
  return { slot, handle, calls, opened, done: () => { handle.destroy(); off(); } };
}

const tour = (slot) => slot.querySelector('[data-call="agenda-tour-open"]');

test('pressing Next into the asks offers the pull request in a question to whoever pressed, and only a press opens it', async () => {
  const { slot, opened, done } = await mount();
  assert.equal(tour(slot), null, 'nothing is offered before anyone moves the agenda');
  click(slot.querySelector('[data-call="agenda-next"]'));
  await settle();
  await settle();
  assert.equal(tour(slot)?.textContent, 'Walk through #7');
  assert.deepEqual(opened, []);
  click(tour(slot));
  await settle();
  assert.deepEqual(opened, [PULL]);
  done();
});

test('posting the minutes brings their Next steps back as issues to open', async () => {
  const { slot, done } = await mount({ at: 3 });
  const box = slot.querySelector('[data-call="minutes"]').querySelector('textarea');
  box.value = 'Write the socket test';
  box.dispatchEvent(fakeEvent('input', { target: box }));
  click(slot.querySelector('[data-call="post-minutes"]'));
  for (let i = 0; i < 6; i += 1) await settle();
  const issues = slot.querySelector('[data-call="agenda-issues"]');
  assert.ok(issues && !issues.hidden, 'the issues show under the minutes');
  const link = issues.querySelector('[data-call="open-issue"]');
  const url = new URL(link.getAttribute('href'));
  assert.equal(url.pathname, '/ocs-demo/comm-and-cap/issues/new');
  assert.equal(url.searchParams.get('title'), 'Write the socket test');
  assert.match(url.searchParams.get('body'), /^From the mentor call on .+: https:\/\/pages\.example\/capstone\/2026\/comm\/#team-record-950\n\n<!-- ocs-action:12:[0-9a-f]{10} -->$/);
  done();
});

test('with GitHub off the agenda is as it was', async () => {
  const { slot, calls, done } = await mount({ github: false });
  click(slot.querySelector('[data-call="agenda-next"]'));
  await settle();
  assert.equal(tour(slot), null);
  assert.ok(!calls.some((call) => call.path.startsWith('/api/github/')));
  done();
});

test('a lounge link\'s ?walk= is offered to someone who may steer, never to a guest', async () => {
  const search = `?group=${GROUP_ID}&purpose=board&walk=${encodeURIComponent(PULL)}`;
  const mentor = await mount({ search });
  assert.equal(tour(mentor.slot)?.textContent, 'Walk through #7');
  mentor.done();
  const guest = await mount({ search, roles: ['ROLE_CALL_GUEST'] });
  assert.equal(tour(guest.slot), null);
  guest.done();
});
