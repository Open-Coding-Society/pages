// CallBriefing: the lobby's briefing for a mentor hour (a board call in a capstone team's group): the
// team's last call, its last minutes and the questions still open, from the team chat, then whether
// the mentor can come in yet. Everything the team wrote stays text.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { CONFIG, answer, readRegistry, scriptedFetch } from './helpers.mjs';
import { GROUP_ID, XSS, quietChat, teamChat } from './mentor_hour_fixtures.mjs';

installFakeDom();
const { CallBriefing } = await import('../js/call-briefing.js');
const { CallsApi } = await import('../js/calls-api.js');
const { CallRegistry } = await import('../js/call-registry.js');

const ENTRY = readRegistry().call_panels.find((item) => item.id === 'briefing').entry;
const ROOM_ID = 41;
const STUDENT = { id: 3, roles: [{ name: 'ROLE_STUDENT' }] };
const MENTOR = { id: 5, roles: [{ name: 'ROLE_MENTOR' }, { name: 'ROLE_STUDENT' }] }; // callmentor holds both
const TEACHER = { id: 1, roles: [{ name: 'ROLE_TEACHER' }] };

// The lobby's context for a board call (CallPage.panelContext with no token yet).
function mount({ chat = () => answer(200, teamChat()), view = { supervisorPresent: false }, me = STUDENT, records = { RecordMarkers }, room = {} } = {}) {
  const route = (method, path) => {
    if (path === `/api/groups/chat/${GROUP_ID}/messages`) return chat();
    if (path === `/api/calls/${ROOM_ID}`) return answer(200, { id: ROOM_ID, state: 'LIVE', purpose: 'board', people: [], ...view });
    if (path === '/api/person/get') return answer(200, me);
    return answer(404, { reason: 'not_found' });
  };
  const { fetch, calls } = scriptedFetch(CONFIG.javaURI, route);
  const api = new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch });
  const slot = document.createElement('div');
  const warnings = [];
  const handle = CallBriefing.mount(slot, {
    api,
    room: { id: ROOM_ID, canModerate: false, media: 'mesh', purpose: 'board', contextType: 'GROUP', contextKey: String(GROUP_ID), title: 'OCS Comm and Cap', ...room },
    self: { identity: null, roles: [] },
    entry: ENTRY,
    text: ENTRY.text,
    records,
    warn: (message) => warnings.push(message),
  });
  return { slot, handle, calls, warnings };
}

const texts = (root, selector) => root.querySelectorAll(selector).map((node) => node.textContent);
const briefing = (slot) => slot.querySelector('[data-call="briefing"]');

test('the registry puts the briefing in the lobby of a board call in a group, for everyone', () => {
  assert.equal(ENTRY.slot, 'lobby');
  assert.equal(ENTRY.module, 'assets/js/projects/calls/call-briefing.js');
  assert.equal(ENTRY.class, 'CallBriefing');
  const who = (purpose, contextType) => ({ canModerate: false, roles: [], media: 'mesh', settings: null, purpose, contextType });
  assert.ok(CallRegistry.allows(ENTRY, who('board', 'GROUP')));
  assert.ok(!CallRegistry.allows(ENTRY, who('meeting', 'GROUP')));
  assert.ok(!CallRegistry.allows(ENTRY, who('board', 'DM')));
});

test('while the chat loads it shows three flat rows, and never touches Join', () => {
  const { slot } = mount({ chat: () => new Promise(() => {}) });
  const box = briefing(slot);
  assert.equal(box.className, 'ocs__callout');
  assert.equal(box.getAttribute('aria-busy'), 'true');
  assert.equal(box.querySelectorAll('.ocs__skeleton').length, 3);
  assert.ok(box.querySelector('.ocs__skeleton').parentNode.classList.contains('ocs__stack'), 'the rows stand apart like the records will');
  assert.equal(texts(box, 'h4')[0], ENTRY.text.title);
  assert.equal(slot.querySelectorAll('button').length, 0);
});

test('with the team\'s records: the last call, its minutes as lines, and the open questions', async () => {
  const { slot, calls } = mount();
  await settle();
  const box = briefing(slot);
  assert.equal(box.getAttribute('aria-busy'), null);
  assert.equal(box.querySelectorAll('.ocs__skeleton').length, 0);
  // The last call: when, how long, how many.
  assert.deepEqual(texts(box, 'dt'), [ENTRY.text.last_call, ENTRY.text.length, ENTRY.text.people]);
  assert.deepEqual(texts(box, 'dd'), ['Dec 9', '18 min', '4']);
  // The newest minutes, a line each, the label in strong.
  const minutes = box.querySelector('[data-call="briefing-minutes"]');
  assert.equal(minutes.className, 'ocs__tree ocs__tree--timeline');
  assert.deepEqual(texts(minutes, 'li'), ['Wins: Demo order set', 'Next steps: Write the pitch', `Next steps: ${XSS}`]);
  assert.deepEqual(texts(minutes, 'strong'), ['Wins', 'Next steps', 'Next steps']);
  assert.ok(texts(box, 'h4').includes('Minutes from Dec 9'));
  // The questions still open, oldest first, each with who asked; the count beside the heading.
  const asks = box.querySelector('[data-call="briefing-asks"]');
  assert.deepEqual(texts(asks, 'li').map((line) => line.replace(/\s+/g, ' ')), [
    'Should RSVPs live in Flask? Grace Hopper',
    'Is our pitch too long? Linus',
    `${XSS} what does this do? Mallory`,
  ]);
  assert.deepEqual(texts(box, '.ocs__status-pill'), ['3']);
  // One read of the chat, one of the room, one of who you are.
  assert.deepEqual(calls.map((call) => call.path).sort(), ['/api/calls/41', `/api/groups/chat/${GROUP_ID}/messages`, '/api/person/get']);
});

test('markup the team typed is shown as the characters typed, never as an element', async () => {
  const { slot } = mount();
  await settle();
  const box = briefing(slot);
  assert.equal(box.querySelectorAll('img').length, 0);
  assert.ok(box.textContent.includes(XSS));
});

test('a team\'s first mentor hour: no minutes, no questions, no last call', async () => {
  const { slot } = mount({ chat: () => answer(200, quietChat()) });
  await settle();
  const box = briefing(slot);
  assert.equal(box.querySelector('dl'), null);
  assert.ok(texts(box, 'p').includes(ENTRY.text.no_minutes));
  assert.ok(texts(box, 'p').includes(ENTRY.text.no_asks));
  assert.equal(box.querySelector('[data-call="briefing-minutes"]'), null);
});

test('the chat can\'t be read: it says so, and the lobby goes on', async () => {
  for (const chat of [() => answer(500, { reason: 'boom' }), () => answer(403, { reason: 'NOT_A_MEMBER' }), () => { throw new Error('offline'); }]) {
    const { slot } = mount({ chat });
    // eslint-disable-next-line no-await-in-loop -- one lobby at a time
    await settle();
    const box = briefing(slot);
    assert.ok(texts(box, 'p').includes(ENTRY.text.chat_failed));
    assert.equal(box.querySelectorAll('.ocs__skeleton').length, 0);
    assert.equal(box.getAttribute('aria-busy'), null);
  }
});

test('a page that didn\'t hand in RecordMarkers says the chat couldn\'t load, without asking Spring for it', async () => {
  const { slot, calls, warnings } = mount({ records: null });
  await settle();
  assert.ok(texts(briefing(slot), 'p').includes(ENTRY.text.chat_failed));
  assert.ok(!calls.some((call) => call.path.startsWith('/api/groups/chat/')));
  assert.equal(warnings.length, 1);
  assert.equal(slot.querySelector('[data-call="briefing-retry"]'), null, 'trying again wouldn\'t help');
});

test('Try again reads the chat once more: the rows come back while it loads, then the records', async () => {
  const answers = [() => answer(500, { reason: 'boom' }), () => answer(200, teamChat())];
  const { slot, calls } = mount({ chat: () => answers.shift()() });
  await settle();
  const retry = slot.querySelector('[data-call="briefing-retry"]');
  assert.equal(retry.textContent, ENTRY.text.try_again);
  retry.click();
  const box = briefing(slot);
  assert.equal(box.querySelectorAll('.ocs__skeleton').length, 3, 'loading again');
  assert.equal(box.getAttribute('aria-busy'), 'true');
  assert.ok(!texts(box, 'p').includes(ENTRY.text.chat_failed));
  await settle();
  await settle();
  assert.ok(box.querySelector('[data-call="briefing-minutes"]'));
  assert.equal(box.querySelectorAll('.ocs__skeleton').length, 0);
  assert.equal(box.querySelector('[data-call="briefing-retry"]'), null);
  assert.equal(calls.filter((call) => call.path === `/api/groups/chat/${GROUP_ID}/messages`).length, 2);
  // The records sit where the failure was: above the wait line.
  assert.equal(box.querySelector('.ocs__stack').children.at(-1).getAttribute('data-call'), 'briefing-wait');
});

test('the wait, told honestly: a mentor waits for a teacher, the team hears why the mentor isn\'t in', async () => {
  const line = async (me, view) => {
    const { slot } = mount({ me, view });
    await settle();
    return slot.querySelector('[data-call="briefing-wait"]');
  };
  const mentor = await line(MENTOR, { supervisorPresent: false });
  assert.equal(mentor.textContent, ENTRY.text.mentor_waits, 'a mentor who is also a student still waits as a mentor');
  assert.equal(mentor.getAttribute('role'), 'status');
  assert.equal((await line(STUDENT, { supervisorPresent: false })).textContent, ENTRY.text.team_waits);
  assert.equal((await line({ roles: ['ROLE_CALL_GUEST'] }, { supervisorPresent: false })).textContent, ENTRY.text.mentor_waits);
  assert.equal(await line(TEACHER, { supervisorPresent: false }), null, 'a teacher is the one they wait for');
  assert.equal(await line(MENTOR, { supervisorPresent: true }), null, 'a teacher is in: nobody waits');
  assert.equal(await line(STUDENT, { supervisorPresent: true }), null);
});

test('leaving the lobby before Spring answers draws nothing more', async () => {
  let release;
  const { slot, handle } = mount({ chat: () => new Promise((resolve) => { release = () => resolve(answer(200, teamChat())); }) });
  handle.destroy();
  release();
  await settle();
  assert.equal(slot.querySelector('[data-call="briefing-minutes"]'), null);
  assert.equal(slot.querySelector('[data-call="briefing-wait"]'), null);
});

test('its parts are spaced by the grammar: one stack holds the title, the records and the wait line, and each heading keeps its list', async () => {
  const { slot } = mount();
  await settle();
  await settle();
  const box = briefing(slot);
  const stack = box.children[0];
  assert.equal(box.children.length, 1, 'the callout holds one stack');
  assert.ok(stack.classList.contains('ocs__stack'));
  const parts = stack.children;
  assert.equal(parts[0].tagName, 'H4', 'the title leads');
  assert.equal(parts.at(-1).getAttribute('data-call'), 'briefing-wait', 'the wait line closes it');
  const records = parts[1];
  assert.ok(records.classList.contains('ocs__stack') && records.classList.contains('ocs__enter'), 'the records rise in as a stack of their own');
  const groups = records.children;
  assert.equal(groups[0].getAttribute('data-call'), 'briefing-last-call');
  // The minutes and the questions: each a group of its heading and its list, so the stack's gap falls between groups.
  assert.deepEqual(groups.slice(1).map((group) => group.children.map((child) => child.tagName)), [['H4', 'OL'], ['H4', 'UL']]);
});
