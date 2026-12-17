// CallView, the page's frame: no empty rows between the header and the call, the notices line
// only while it holds something, and the chat at the top of the lobby's aside (in Chat once in
// the call), so its card lines up with the lobby's.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallView } from '../js/call-view.js';
import { mediaError } from './fake-galene.mjs';
import { readRegistry, readStrings } from './helpers.mjs';
import { ME, ROOM, hook, joinCall, moderator, open, pills, sc, sourceModule } from './page-harness.mjs';

function built({ hasChat = true } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  const view = new CallView({ root, strings: readStrings() }).build({ room: ROOM, purpose: { key: 'meeting', label: '' }, hasChat });
  return { root, view, frame: root.children[0] };
}

const parts = (frame) => frame.children.map((child) => child.getAttribute('data-call') ?? child.className);

test('the header sits right over the call: no notices line until there is a notice', () => {
  const { view, frame } = built();
  assert.deepEqual(parts(frame), ['header', 'ocs__split ocs__split--aside-end', 'sound']);
  view.banner('muted', { text: 'You are muted', tone: 'warn' });
  assert.deepEqual(parts(frame), ['header', 'notices', 'ocs__split ocs__split--aside-end', 'sound']);
  view.banner('muted', null);
  assert.deepEqual(parts(frame), ['header', 'ocs__split ocs__split--aside-end', 'sound']);
});

test('a page\'s own notices share the line, which goes with the last of them', () => {
  const { view, frame } = built();
  const callout = globalThis.document.createElement('p');
  view.addNotice(callout);
  view.banner('reconnecting', { text: 'Reconnecting…', tone: 'warn' });
  assert.equal(hook(frame, 'notices').children.length, 2);
  view.dropNotice(callout);
  assert.deepEqual(parts(frame), ['header', 'notices', 'ocs__split ocs__split--aside-end', 'sound']);
  view.banner('reconnecting', null);
  assert.deepEqual(parts(frame), ['header', 'ocs__split ocs__split--aside-end', 'sound']);
});

test('a banner that fades out takes the line with it once it has gone', async () => {
  const { view, frame } = built();
  let finish;
  const motion = { Motion: { leave: () => new Promise((resolve) => { finish = resolve; }) } };
  view.banner('paused', { text: 'Paused', tone: 'warn' });
  view.banner('paused', null, motion);
  assert.ok(hook(frame, 'notices'), 'still there while it fades');
  finish();
  await settle();
  assert.deepEqual(parts(frame), ['header', 'ocs__split ocs__split--aside-end', 'sound']);
});

test('in the lobby the chat leads the aside, level with the lobby; in the call it moves into Chat', () => {
  const { view } = built();
  const card = globalThis.document.createElement('div');
  view.placeChat(card);
  view.inCall(false);
  assert.equal(view.aside.children[0], card, 'first in the aside');
  assert.equal(view.tabs.panelArea.hidden, true, 'no empty panels under it');
  view.inCall(true);
  assert.equal(view.panel('chat').children[0], card);
  assert.equal(view.tabs.panelArea.hidden, false);
  view.inCall(false);
  assert.equal(view.aside.children[0], card, 'and back when the call ends');
});

test('the lobby\'s status line and its one action sit in the card\'s header row, beside its title', async () => {
  const env = await open({ failures: { camera: mediaError('NotAllowedError') } });
  const header = hook(env.root, 'lobby').querySelector('.ocs__card-header');
  assert.ok(header, 'the lobby card has a header row');
  assert.ok(header.querySelector('[id="callLobbyStatus"]'), 'the status line');
  assert.ok(header.querySelector('[data-call="join-without-camera"]'), 'its action');
  assert.ok(!hook(env.root, 'lobby').classList.contains('ocs__stack'), 'a plain card: its rows\' own margins space it, so an empty row takes no room');
});

const stageRows = (root) => hook(root, 'main').children.map((child) => child.getAttribute('data-call') ?? child.getAttribute('data-call-slot'));

test('the stage has no empty rows: shared screens and other systems\' stage panels join it when they are there', async () => {
  const env = await joinCall();
  assert.deepEqual(stageRows(env.root), ['spotlight', 'cells', 'toolbar'], 'just the call: its tiles line up with the aside');
  const ada = sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  const share = sc(env).offer(ada, 'screenshare', ['video']);
  await settle();
  assert.deepEqual(stageRows(env.root), ['screens', 'spotlight', 'cells', 'toolbar']);
  share.close();
  await settle();
  assert.deepEqual(stageRows(env.root), ['spotlight', 'cells', 'toolbar'], 'the screen and its row go at once');
});

test('a stage panel\'s slot joins the stage above the call, and the overlay\'s after the toolbar', async () => {
  const registry = readRegistry();
  const entry = (id, slot) => ({ system: 'stage', id, entry: { id, slot, order: 50, module: `assets/js/projects/stage/${id}.js`, class: 'Panel', audience: 'everyone', media: 'any' } });
  registry.call_panels.push(entry('lineup', 'stage'), entry('ink', 'overlay'));
  const Panel = { mount: (element) => { element.append(globalThis.document.createElement('p')); return {}; } };
  const env = await joinCall({ registry, importModule: async (url) => (url.includes('/projects/stage/') ? { Panel } : sourceModule(url)) });
  await settle();
  assert.deepEqual(stageRows(env.root), ['stage', 'spotlight', 'cells', 'toolbar', 'overlay']);
});

test('People is the grammar\'s list of people: one row each, the name first and its tools at the end of the row', async () => {
  const env = await joinCall({ routes: moderator() });
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  const list = hook(env.root, 'people').querySelector('ul');
  assert.ok(list.classList.contains('ocs__entity-list'), 'rows, not an indented bullet list');
  const ada = list.querySelector('[data-person="ada-id"]');
  assert.equal(ada.children[0].tagName, 'STRONG');
  assert.equal(ada.children[ada.children.length - 1].tagName, 'DETAILS', 'Manage ends the row');
});

test('beside a header panel that names the teacher, the status pill says Live, not Teacher in the call', async () => {
  const registry = readRegistry();
  registry.call_panels.push({ system: 'mentor', id: 'badge', entry: { id: 'badge', slot: 'header', order: 50, module: 'assets/js/projects/mentor/badge.js', class: 'Panel', audience: 'everyone', media: 'any' } });
  const Panel = { mount: (element) => {
    const pill = globalThis.document.createElement('b');
    pill.setAttribute('data-call-supervision', '');
    pill.textContent = 'Teacher here: Ms. Lee';
    element.append(pill);
    return {};
  } };
  const env = await joinCall({ registry, importModule: async (url) => (url.includes('/projects/mentor/') ? { Panel } : sourceModule(url)) });
  sc(env).list({ ...ME, 'lee-9': { name: 'Ms. Lee', roles: ['ROLE_TEACHER'], paused: false, supervisor: true } });
  await settle();
  await settle();
  const header = env.root.querySelector('.ocs__card-header');
  assert.deepEqual(pills(header).filter((text) => [env.t.live, env.t.teacher_in].includes(text)), [env.t.live]);
});

test('with no such panel, the status pill still says a teacher is in the call', async () => {
  const env = await joinCall();
  sc(env).list({ ...ME, 'lee-9': { name: 'Ms. Lee', roles: ['ROLE_TEACHER'], paused: false, supervisor: true } });
  await settle();
  const header = env.root.querySelector('.ocs__card-header');
  assert.ok(pills(header).includes(env.t.teacher_in));
});
