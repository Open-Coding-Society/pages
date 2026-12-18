// Our site on the TV, the page's side: a site address goes to Spring (PUT /api/calls/{id}/site), which decides the
// host; a link with the wrong shape is refused at once. While a site shows, its starter and moderators get the
// remote (Reload, Back to the start, a page on the same site, Stop); everyone sees the top line and may watch along
// in a sandboxed frame of their own, off until they ask.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallSite } from '../js/call-site.js';

const TEXT = {
  title: 'Our site on the TV', idle: 'Show the team’s site on the room TV, live.', link_label: 'Site address', show: 'Show on the TV',
  live: 'On the TV', showing: '{host} · shown by the {role}', reload: 'Reload', home: 'Back to the start', path_label: 'A page on this site', go: 'Go',
  stop: 'Stop', watch: 'Watch along here', watch_stop: 'Stop watching here', hint: 'If the TV can’t show it, share your screen instead.',
  who_starts: 'The teacher or whoever is presenting can put a site on the TV.', starting: 'Putting it on the TV…', stopped: 'The site is off the TV.',
  roles: { teacher: 'teacher', mentor: 'mentor', student: 'student' },
};
const SITE = { url: 'https://nova.github.io/planner/', host: 'nova.github.io', startedBy: 'teacher', by: 'id-teacher', seq: 1, start: 'https://nova.github.io/planner/', loadSeconds: 8 };

async function mount({ identity = 'id-teacher', canModerate = true, site = null, fail = null, stage = null, students = false, hold = null } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const requests = [];
  const sections = { site, stage };
  const api = { request: async (method, path, body) => { requests.push({ method, path, body }); if (hold) await hold; if (fail) throw Object.assign(new Error(fail), { reason: fail }); return null; } };
  const state = { section: (name) => sections[name] ?? null, get: () => ({ sections }) };
  const settings = { value: (key) => ({ sites: true, sitesStudents: students })[key] ?? null };
  const handle = CallSite.mount(slot, { text: TEXT, room: { id: 41, canModerate }, api, state, settings, self: { identity, roles: [] }, reasonWords: (code) => `words for ${code}` });
  handle.update(state);
  await settle();
  const set = async (value) => { sections.site = value; handle.update(state); await settle(); };
  return { slot, requests, set };
}

test('a site address goes to Spring, which decides whether its host may be framed', async () => {
  const panel = await mount({ canModerate: false, identity: 'id-ada', students: true });
  panel.slot.querySelector('[data-call="site-link"]').value = ' http://localhost:4600/ ';
  panel.slot.querySelector('[data-call="site-show"]').click();
  await settle();
  assert.deepEqual(panel.requests, [{ method: 'PUT', path: '/41/site', body: { url: 'http://localhost:4600/' } }]);
});

test('a link with the wrong shape is refused at once, in words', async () => {
  const panel = await mount();
  panel.slot.querySelector('[data-call="site-link"]').value = 'javascript:alert(1)';
  panel.slot.querySelector('[data-call="site-show"]').click();
  await settle();
  assert.equal(panel.requests.length, 0);
  assert.match(panel.slot.textContent, /words for SITE_NOT_ALLOWED/);
});

test('Spring’s refusal shows in words', async () => {
  const panel = await mount({ fail: 'SITE_NOT_ALLOWED' });
  panel.slot.querySelector('[data-call="site-link"]').value = 'https://evil.example/';
  panel.slot.querySelector('[data-call="site-show"]').click();
  await settle();
  assert.match(panel.slot.textContent, /words for SITE_NOT_ALLOWED/);
});

test('the starter works the remote: Reload, Back to the start, a page on this site, Stop', async () => {
  const panel = await mount({ site: SITE, canModerate: false });
  assert.equal(panel.slot.querySelector('.ocs__status-pill').textContent.trim(), 'On the TV', 'a short pill: a long one can’t wrap in the aside');
  assert.match(panel.slot.textContent, /nova.github.io · shown by the teacher/);
  panel.slot.querySelector('[data-call="site-reload"]').click();
  panel.slot.querySelector('[data-call="site-home"]').click();
  panel.slot.querySelector('[data-call="site-path"]').value = '/planner/week/';
  panel.slot.querySelector('[data-call="site-go"]').click();
  panel.slot.querySelector('[data-call="site-path"]').value = '//evil.example/x<y';
  panel.slot.querySelector('[data-call="site-go"]').click();
  panel.slot.querySelector('[data-call="site-stop"]').click();
  await settle();
  assert.deepEqual(panel.requests.map(({ method, body }) => [method, body]), [
    ['PUT', { action: 'reload' }], ['PUT', { action: 'home' }], ['PUT', { path: '/planner/week/' }], ['DELETE', undefined],
  ]);
});

test('everyone else sees the top line and may watch along in a sandboxed frame, off until asked', async () => {
  const panel = await mount({ site: SITE, canModerate: false, identity: 'id-ada' });
  assert.ok(panel.slot.querySelector('[data-call="site-reload"]') === null);
  assert.ok(panel.slot.querySelector('iframe') === null);
  panel.slot.querySelector('[data-call="site-watch"]').click();
  await settle();
  const frame = panel.slot.querySelector('iframe');
  assert.equal(frame.getAttribute('src'), SITE.url);
  assert.equal(frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-forms');
  assert.equal(frame.getAttribute('referrerpolicy'), 'no-referrer');
  await panel.set({ ...SITE, url: 'https://nova.github.io/planner/week/', seq: 2 });
  assert.equal(panel.slot.querySelector('iframe').getAttribute('src'), 'https://nova.github.io/planner/week/', 'watching follows the remote');
  await panel.set(null);
  assert.ok(panel.slot.querySelector('iframe') === null);
  assert.match(panel.slot.textContent, /The teacher or whoever is presenting can put a site on the TV/, 'back to the start, for a student');
});

test('moderators, the presenter on stage, and students when the school allows it may put a site on the TV', async () => {
  const student = await mount({ canModerate: false, identity: 'id-ada' });
  assert.ok(student.slot.querySelector('[data-call="site-show"]') === null);
  assert.match(student.slot.textContent, /The teacher or whoever is presenting can put a site on the TV/);
  const presenter = await mount({ canModerate: false, identity: 'id-ada', stage: { lineup: [{ identity: 'id-ada' }], current: 0 } });
  assert.ok(presenter.slot.querySelector('[data-call="site-show"]'));
  const allowed = await mount({ canModerate: false, identity: 'id-ada', students: true });
  assert.ok(allowed.slot.querySelector('[data-call="site-show"]'));
  const teacher = await mount();
  assert.ok(teacher.slot.querySelector('[data-call="site-show"]'));
});

test('Show says it’s putting the site on the TV until Spring answers, and keeps the address', async () => {
  let release = null;
  const panel = await mount({ hold: new Promise((resolve) => { release = resolve; }) });
  panel.slot.querySelector('[data-call="site-link"]').value = 'https://nova.github.io/planner/';
  panel.slot.querySelector('[data-call="site-show"]').click();
  await settle();
  const busy = panel.slot.querySelector('[data-call="site-show"]');
  assert.equal(busy.disabled, true);
  assert.equal(busy.getAttribute('aria-busy'), 'true');
  assert.match(busy.textContent, /Putting it on the TV…/);
  assert.equal(panel.slot.querySelector('[data-call="site-link"]').value, 'https://nova.github.io/planner/');
  release();
  await settle();
  await settle();
  assert.equal(panel.slot.querySelector('[data-call="site-show"]').disabled, false);
});

test('when the site comes off the TV, the panel says so', async () => {
  const panel = await mount({ site: SITE });
  await panel.set(null);
  assert.match(panel.slot.textContent, /The site is off the TV\./);
  await panel.set(SITE);
  assert.doesNotMatch(panel.slot.textContent, /off the TV/);
});

test('watching along keeps its frame while the remote works; only the room’s Reload (a new seq) loads it again', async () => {
  let release;
  const hold = new Promise((resolve) => { release = resolve; });
  const panel = await mount({ site: SITE, hold });
  panel.slot.querySelector('[data-call="site-watch"]').click();
  await settle();
  const frame = panel.slot.querySelector('iframe');
  let removed = 0;
  const remove = frame.remove.bind(frame);
  frame.remove = () => { removed += 1; remove(); };
  panel.slot.querySelector('[data-call="site-reload"]').click();
  await settle();
  assert.equal(panel.slot.querySelector('[data-call="site-reload"]').getAttribute('aria-busy'), 'true');
  release();
  await settle();
  await settle();
  assert.equal(removed, 0, 'a frame taken out and put back loads its site again');
  assert.ok(panel.slot.querySelector('iframe') === frame);
  await panel.set({ ...SITE, seq: 2 });
  assert.ok(panel.slot.querySelector('iframe') !== frame, 'Spring’s new seq is the reload');
});
