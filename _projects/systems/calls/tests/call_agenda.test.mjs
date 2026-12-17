// CallAgenda: a mentor hour's agenda on the call's stage. Before Start the team sets each section's
// minutes; Spring then keeps one timer in the room's state (section "agenda") that every page reads,
// so the board (done, now, up next) and the countdown agree on every page, whichever room class
// carries the state. The team and moderators steer it (Start, Next, Stop); a guest only reads it.
// The asks section lists the open questions with Answered; the minutes are CallMinutes'.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { AgendaNotes } from '../../messages/js/agenda-notes.js';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { Feedback } from '../../../../assets/js/motion/feedback.js';
import { Flap } from '../../../../assets/js/motion/flap.js';
import { Motion } from '../../../../assets/js/motion/motion.js';
import { CallAgenda } from '../js/call-agenda.js';
import { CallRegistry } from '../js/call-registry.js';
import { CallState } from '../js/call-state.js';
import { CallsApi } from '../js/calls-api.js';
import { CONFIG, answer, readRegistry, scriptedFetch } from './helpers.mjs';
import { GROUP_ID, XSS, joinedRoom, teamChat } from './mentor_hour_fixtures.mjs';

installFakeDom();
const ENTRY = readRegistry().call_panels.find((item) => item.id === 'agenda').entry;
const WORDS = ENTRY.text;
const ROOM_ID = 41;
const T0 = Date.parse('2026-12-16T18:00:00Z');
const MINUTE = 60_000;
const STUDENT = ['ROLE_STUDENT'];
const GUEST = ['ROLE_CALL_GUEST'];

const iso = (ms) => new Date(ms).toISOString();
const agendaAt = (index, { running = true, endsAt = running ? T0 + 10 * MINUTE : null, minutes = [5, 10, 10, 5] } = {}) => ({
  sections: ['wins', 'blockers', 'asks', 'next-steps'].map((key, at) => ({ key, minutes: minutes[at] })),
  index,
  endsAt: endsAt === null ? null : iso(endsAt),
  running,
});

// A clock the test moves by hand; every(fn) is the panel's one-second tick.
function manualClock(start = T0) {
  const clock = {
    time: start,
    ticks: new Map(),
    made: 0,
    now: () => clock.time,
    every(fn) { clock.made += 1; clock.ticks.set(clock.made, fn); return clock.made; },
    stop(id) { clock.ticks.delete(id); },
    advance(ms) { clock.time += ms; clock.ticks.forEach((fn) => fn()); },
  };
  return clock;
}

function agendaPanel({ roles = STUDENT, canModerate = false, replies = {}, clock = manualClock(), records = { RecordMarkers, AgendaNotes }, reasonWords, storage = null } = {}) {
  installFakeDom();
  globalThis.sessionStorage = storage ?? { items: new Map(), getItem(key) { return this.items.get(key) ?? null; }, setItem(key, value) { this.items.set(key, value); }, removeItem(key) { this.items.delete(key); } };
  const state = new CallState({ now: () => clock.now() });
  let seq = 0;
  const send = (agenda, serverTime = clock.now()) => {
    seq += 1;
    state.apply({ v: 1, seq, serverTime: iso(serverTime), people: {}, ...(agenda ? { agenda } : {}) });
  };
  const { fetch, calls } = scriptedFetch(CONFIG.javaURI, (method, path, body) => {
    const reply = replies[`${method} ${path}`];
    if (reply) return reply(body);
    if (method === 'GET' && path === `/api/groups/chat/${GROUP_ID}/messages`) return answer(200, teamChat());
    if (method === 'POST' && path === `/api/groups/chat/${GROUP_ID}/messages`) return answer(200, { id: 950 });
    if (method === 'POST' && path.startsWith(`/api/calls/${ROOM_ID}/agenda/`)) return answer(200, agendaAt(0));
    return answer(404, { reason: 'not_found' });
  });
  const api = new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch });
  const toasts = [];
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const handle = CallAgenda.mount(slot, {
    api,
    room: { id: ROOM_ID, canModerate, media: 'mesh', purpose: 'board', contextType: 'GROUP', contextKey: String(GROUP_ID), title: 'OCS Comm and Cap' },
    self: { identity: 'me-1', roles },
    state: { section: (name) => state.section(name), subscribe: (name, fn) => state.subscribe(name, fn), get serverOffset() { return state.serverOffset; } },
    entry: ENTRY,
    text: WORDS,
    motion: { Motion, Flap, Feedback, Toasts: { show: (text, options) => toasts.push({ text, ...options }) } },
    records,
    clock,
    ...(reasonWords ? { reasonWords } : {}),
    warn: () => {},
  });
  return { slot, handle, calls, toasts, send, clock, state };
}

const card = (slot) => slot.querySelector('[data-call="agenda"]');
const rows = (slot) => slot.querySelectorAll('.ocs__board-row');
const rowParts = (row) => [row.querySelector('.ocs__board-time').textContent, row.querySelector('.ocs__board-what').textContent, row.querySelector('.ocs__board-end')?.textContent ?? ''];
const countdown = (slot) => slot.querySelector('.ocs__countdown');
const button = (slot, hook) => slot.querySelector(`[data-call="${hook}"]`);
const line = (slot) => slot.querySelector('[data-call="agenda-line"]');
const steered = (calls) => calls.filter((call) => call.path.startsWith(`/api/calls/${ROOM_ID}/agenda/`)).map((call) => [call.path.split('/').at(-1), call.body]);

test('the registry puts the agenda on the stage of a board call in a group, with sections Spring accepts', () => {
  assert.equal(ENTRY.slot, 'stage');
  assert.equal(ENTRY.class, 'CallAgenda');
  const who = (purpose, contextType) => ({ canModerate: false, roles: [], media: 'galene', settings: null, purpose, contextType });
  assert.ok(CallRegistry.allows(ENTRY, who('board', 'GROUP')));
  assert.ok(!CallRegistry.allows(ENTRY, who('standup', 'GROUP')));
  assert.deepEqual(ENTRY.sections.map((section) => [section.key, section.label, section.minutes]), [
    ['wins', 'Wins', 5], ['blockers', 'Blockers', 10], ['asks', 'Asks', 10], ['next-steps', 'Next steps', 5],
  ]);
  ENTRY.sections.forEach((section) => {
    assert.match(section.key, /^[a-z][a-z0-9-]{0,31}$/, 'Spring\'s key pattern');
    assert.ok(section.minutes >= 1 && section.minutes <= ENTRY.max_minutes);
    assert.equal(typeof section.hint, 'string');
  });
  assert.equal(ENTRY.max_minutes, 30, 'Spring\'s calls.agenda.max-minutes default');
  assert.ok(ENTRY.sections.length <= 8, 'Spring\'s calls.agenda.max-sections default');
});

test('before Start the team sets each section\'s minutes and sees the total', () => {
  const { slot } = agendaPanel();
  assert.equal(card(slot).querySelector('h3').textContent, WORDS.title);
  const inputs = slot.querySelectorAll('input[type="number"]');
  assert.deepEqual(inputs.map((input) => input.value), ['5', '10', '10', '5']);
  assert.deepEqual(slot.querySelector('[data-call="agenda-plan"]').querySelectorAll('label').map((label) => label.textContent), ['Wins', 'Blockers', 'Asks', 'Next steps']);
  assert.deepEqual(slot.querySelector('[data-call="agenda-plan"]').querySelectorAll('small').map((hint) => hint.textContent), ENTRY.sections.map((section) => section.hint));
  assert.ok(inputs.every((input) => input.getAttribute('min') === '1' && input.getAttribute('max') === '30'));
  assert.equal(slot.querySelector('[data-call="agenda-total"]').textContent, '30 minutes in all');
  inputs[1].value = '15';
  inputs[1].dispatchEvent(fakeEvent('input'));
  assert.equal(slot.querySelector('[data-call="agenda-total"]').textContent, '35 minutes in all');
  assert.equal(button(slot, 'agenda-start').textContent, WORDS.start);
  assert.equal(rows(slot).length, 0, 'no board until it starts');
});

test('Start sends the sections with the minutes as typed, and the answer shows at once', async () => {
  const { slot, calls } = agendaPanel({ replies: { [`POST /api/calls/${ROOM_ID}/agenda/start`]: () => answer(200, agendaAt(0, { endsAt: T0 + 5 * MINUTE, minutes: [5, 15, 10, 5] })) } });
  const inputs = slot.querySelectorAll('input[type="number"]');
  inputs[1].value = '15';
  inputs[1].dispatchEvent(fakeEvent('input'));
  button(slot, 'agenda-start').click();
  assert.equal(button(slot, 'agenda-start').getAttribute('data-state'), 'pending');
  await settle();
  assert.deepEqual(steered(calls), [['start', { sections: [{ key: 'wins', minutes: 5 }, { key: 'blockers', minutes: 15 }, { key: 'asks', minutes: 10 }, { key: 'next-steps', minutes: 5 }] }]]);
  assert.equal(rows(slot).length, 4);
  assert.equal(countdown(slot).textContent, '5:00 left');
  assert.equal(slot.querySelector('input[type="number"]'), null, 'the plan gives way to the board');
});

test('minutes outside 1 to the most allowed are refused at the box, and nothing is sent', async () => {
  const { slot, calls } = agendaPanel();
  const inputs = slot.querySelectorAll('input[type="number"]');
  for (const bad of ['0', '45', '2.5', '']) {
    inputs[2].value = bad;
    inputs[2].dispatchEvent(fakeEvent('input'));
    button(slot, 'agenda-start').click();
    // eslint-disable-next-line no-await-in-loop -- one try at a time
    await settle();
    const field = inputs[2].closest('.ocs__field');
    assert.equal(field.getAttribute('data-state'), 'failed', `${bad} is refused`);
    assert.equal(inputs[2].getAttribute('aria-invalid'), 'true');
  }
  assert.deepEqual(steered(calls), []);
});

test('running: done, now and up next; the countdown is calm, warns under a minute (said once) and runs over', () => {
  const { slot, send, clock, toasts } = agendaPanel();
  send(agendaAt(1, { endsAt: T0 + 10 * MINUTE }));
  assert.deepEqual(rows(slot).map((row) => row.className), [
    'ocs__board-row ocs__board-row--done', 'ocs__board-row ocs__board-row--now', 'ocs__board-row ocs__board-row--next', 'ocs__board-row',
  ]);
  assert.deepEqual(rows(slot).map(rowParts), [
    ['5 min', 'Wins', WORDS.done], ['10 min', 'Blockers', '10:00 left'], ['10 min', 'Asks', WORDS.up_next], ['5 min', 'Next steps', ''],
  ]);
  assert.equal(rows(slot)[1].getAttribute('aria-current'), 'true');
  const timer = countdown(slot);
  assert.equal(timer.tagName, 'TIME');
  assert.equal(timer.getAttribute('role'), 'timer');
  assert.equal(timer.getAttribute('datetime'), 'PT10M0S');
  assert.equal(timer.className, 'ocs__countdown ocs__board-end');
  const bar = slot.querySelector('progress.ocs__progress--clock');
  assert.equal(bar.getAttribute('max'), '600');
  clock.advance(4 * MINUTE + 30_000);
  assert.equal(countdown(slot).textContent, '5:30 left');
  assert.equal(bar.value, 270);
  clock.advance(4 * MINUTE + 30_000);
  assert.equal(countdown(slot).textContent, '1:00 left');
  assert.deepEqual(toasts, []);
  clock.advance(1_000);
  assert.equal(countdown(slot).textContent, '0:59 left');
  assert.equal(countdown(slot).className, 'ocs__countdown ocs__board-end ocs__countdown--warn');
  clock.advance(1_000);
  assert.deepEqual(toasts.map((toast) => toast.text), ['1 minute left for Blockers.']);
  clock.advance(59_000);
  assert.equal(countdown(slot).textContent, '0:01 over');
  assert.equal(countdown(slot).className, 'ocs__countdown ocs__board-end ocs__countdown--over');
  assert.equal(bar.value, 600);
  clock.advance(41_000);
  assert.equal(countdown(slot).textContent, '0:42 over');
  assert.equal(toasts.length, 1, 'over says it in words, without another toast');
});

test('every page reads Spring\'s clock: a laptop whose clock is three minutes slow shows the same time left', () => {
  const clock = manualClock(T0 - 3 * MINUTE);
  const { slot, send } = agendaPanel({ clock });
  send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }), T0);
  assert.equal(countdown(slot).textContent, '5:00 left');
});

test('a page that joins late, already under a minute, shows the warning without a toast', () => {
  const { slot, send, toasts } = agendaPanel();
  send(agendaAt(0, { endsAt: T0 + 30_000 }));
  assert.equal(countdown(slot).textContent, '0:30 left');
  assert.ok(countdown(slot).classList.contains('ocs__countdown--warn'));
  assert.deepEqual(toasts, []);
});

for (const media of ['galene', 'mesh']) {
  test(`${media}: the agenda arrives with Spring's room state and the board follows it`, async () => {
    const { room, send } = await joinedRoom(media);
    const clock = manualClock();
    const state = new CallState({ now: () => clock.now() });
    state.follow(room);
    const slot = document.createElement('div');
    CallAgenda.mount(slot, {
      api: null, room: { id: ROOM_ID, canModerate: false, purpose: 'board', contextType: 'GROUP', contextKey: String(GROUP_ID) },
      self: { identity: 'me-1', roles: GUEST }, entry: ENTRY, text: WORDS, clock, records: null, warn: () => {},
      state: { section: (name) => state.section(name), subscribe: (name, fn) => state.subscribe(name, fn), get serverOffset() { return state.serverOffset; } },
      motion: { Motion, Flap, Feedback, Toasts: { show() {} } },
    });
    send({ v: 1, seq: 3, serverTime: iso(T0), people: {}, agenda: agendaAt(2, { endsAt: T0 + 7 * MINUTE }) });
    assert.equal(slot.querySelector('[aria-current="true"]').querySelector('.ocs__board-what').textContent, 'Asks');
    assert.equal(countdown(slot).textContent, '7:00 left');
  });
}

test('Next and Stop steer Spring; the last section says Finish', async () => {
  const { slot, send, calls } = agendaPanel();
  send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
  assert.equal(button(slot, 'agenda-next').textContent, 'Next: Blockers');
  button(slot, 'agenda-next').click();
  await settle();
  send(agendaAt(3, { endsAt: T0 + 5 * MINUTE }));
  assert.equal(button(slot, 'agenda-next').textContent, WORDS.finish);
  button(slot, 'agenda-stop').click();
  await settle();
  assert.deepEqual(steered(calls), [['next', null], ['stop', null]], 'no body: Spring reads the step from the path');
});

test('a refusal says Spring\'s reason in the card, and the button is itself again', async () => {
  const refuse = () => answer(403, { reason: 'NOT_ON_THE_TEAM' });
  const { slot, send } = agendaPanel({ replies: { [`POST /api/calls/${ROOM_ID}/agenda/next`]: refuse }, reasonWords: (code) => `words for ${code}` });
  send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
  button(slot, 'agenda-next').click();
  await settle();
  assert.equal(line(slot).textContent, 'words for NOT_ON_THE_TEAM');
  assert.equal(line(slot).getAttribute('role'), 'status');
  assert.equal(button(slot, 'agenda-next').getAttribute('data-state'), null);
  // A page whose kit doesn't pass reason words says the agenda's own line.
  const plain = agendaPanel({ replies: { [`POST /api/calls/${ROOM_ID}/agenda/next`]: refuse } });
  plain.send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
  button(plain.slot, 'agenda-next').click();
  await settle();
  assert.equal(line(plain.slot).textContent, WORDS.failed);
});

test('stopped: the board shows where the team stopped, and Start over opens the plan with those minutes', () => {
  const { slot, send } = agendaPanel();
  send(agendaAt(2, { running: false, minutes: [5, 10, 20, 5] }));
  assert.equal(line(slot).textContent, 'Stopped during Asks.');
  assert.equal(countdown(slot), null);
  assert.equal(slot.querySelector('progress'), null);
  assert.deepEqual(rows(slot).map((row) => row.className.includes('--done')), [true, true, false, false]);
  button(slot, 'agenda-start-over').click();
  assert.deepEqual(slot.querySelectorAll('input[type="number"]').map((input) => input.value), ['5', '10', '20', '5']);
});

test('done: every row is done and the card says to post the minutes', () => {
  const { slot, send } = agendaPanel();
  send(agendaAt(4, { running: false }));
  assert.ok(rows(slot).every((row) => row.className.includes('--done')));
  assert.equal(line(slot).textContent, WORDS.finished);
  assert.ok(button(slot, 'agenda-start-over'));
  assert.equal(button(slot, 'agenda-next'), null);
});

test('done and posted: the card stops asking for the minutes, and the minutes say when they went', async () => {
  const { slot, send } = agendaPanel();
  send(agendaAt(4, { running: false }));
  const box = slot.querySelector('[data-call="minutes-notes"]').querySelector('textarea');
  box.value = 'Demo order set';
  box.dispatchEvent(fakeEvent('input'));
  button(slot, 'post-minutes').click();
  await settle();
  await settle();
  assert.equal(line(slot), null, 'no "post the minutes" once they are posted');
  assert.ok(slot.querySelector('[data-call="minutes-posted"]'));
  box.value = 'One more thing';
  box.dispatchEvent(fakeEvent('input'));
  assert.equal(slot.querySelector('[data-call="minutes-posted"]'), null);
});

test('in the asks section the open questions show with Answered, which posts the answered mark', async () => {
  const { slot, send, calls } = agendaPanel();
  await settle();
  send(agendaAt(2, { endsAt: T0 + 10 * MINUTE }));
  await settle();
  const asks = slot.querySelector('[data-call="agenda-asks"]');
  assert.deepEqual(asks.querySelectorAll('li').map((item) => item.querySelector('[data-call="ask-text"]').textContent), [
    'Should RSVPs live in Flask?', 'Is our pitch too long?', `${XSS} what does this do?`,
  ]);
  assert.equal(asks.querySelectorAll('img').length, 0, 'a question\'s markup is words');
  assert.equal(rows(slot)[2].querySelector('.ocs__board-where').textContent, '3 open');
  asks.querySelector('[data-call="ask-answered"]').click();
  await settle();
  const marks = calls.filter((call) => call.method === 'POST' && call.path === `/api/groups/chat/${GROUP_ID}/messages`).map((call) => call.body);
  assert.deepEqual(marks, [{ message: '[[ask:answered|105]]', image: null }]);
  await new Promise((resolve) => { setTimeout(resolve, 400); }); // the row's fade (Motion.leave) ends
  assert.equal(slot.querySelector('[data-call="agenda-asks"]').querySelectorAll('li').length, 2);
  assert.equal(rows(slot)[2].querySelector('.ocs__board-where').textContent, '2 open');
});

test('outside the asks section the questions wait, and the asks row says how many', async () => {
  const { slot, send } = agendaPanel();
  await settle();
  send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
  assert.equal(slot.querySelector('[data-call="agenda-asks"]'), null);
  assert.equal(rows(slot)[2].querySelector('.ocs__board-where').textContent, '3 open');
});

test('Spring restarted: the agenda went away mid-call, so the card says so and offers the plan again', () => {
  const { slot, send } = agendaPanel();
  send(agendaAt(1, { endsAt: T0 + 5 * MINUTE }));
  send(null);
  assert.equal(line(slot).textContent, WORDS.reset);
  assert.equal(slot.querySelectorAll('input[type="number"]').length, 4);
  assert.equal(countdown(slot), null);
});

test('a guest reads the agenda but can\'t steer it, take notes or mark questions answered', async () => {
  const { slot, send } = agendaPanel({ roles: GUEST });
  assert.equal(slot.querySelector('input'), null);
  assert.equal(slot.querySelector('[data-call="agenda-line"]').textContent, WORDS.waiting_to_start);
  assert.deepEqual(rows(slot).map((row) => row.querySelector('.ocs__board-what').textContent), ['Wins', 'Blockers', 'Asks', 'Next steps'], 'the plan, to read');
  await settle();
  send(agendaAt(2, { endsAt: T0 + 5 * MINUTE }));
  await settle();
  assert.equal(slot.querySelectorAll('button').length, 0);
  assert.equal(slot.querySelector('textarea'), null);
});

test('a teacher steers a team\'s agenda as a moderator', () => {
  const { slot, send } = agendaPanel({ roles: ['ROLE_TEACHER'], canModerate: true });
  send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
  assert.ok(button(slot, 'agenda-next'));
  assert.ok(slot.querySelector('textarea'), 'and can keep the minutes');
});

test('End and post minutes stops a running agenda first, then posts', async () => {
  const { slot, send, calls } = agendaPanel();
  send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
  const box = slot.querySelector('textarea');
  box.value = 'Demo order set';
  box.dispatchEvent(fakeEvent('input'));
  button(slot, 'post-minutes').click();
  await settle();
  const order = calls.filter((call) => call.method === 'POST').map((call) => call.path.split('/').at(-1));
  assert.deepEqual(order, ['stop', 'messages']);
});

test('leaving asks first while the notes aren\'t posted (beforeLeave, for the kit)', () => {
  const { slot, handle, send } = agendaPanel();
  assert.equal(handle.beforeLeave(), null);
  send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
  const box = slot.querySelector('textarea');
  box.value = 'Demo order set';
  box.dispatchEvent(fakeEvent('input'));
  assert.equal(handle.beforeLeave().confirm, WORDS.leave_confirm);
});

test('a page that handed in no Messages records still runs the timer, without notes or questions', async () => {
  const { slot, send, calls } = agendaPanel({ records: null });
  await settle();
  send(agendaAt(2, { endsAt: T0 + 5 * MINUTE }));
  assert.equal(countdown(slot).textContent, '5:00 left');
  assert.equal(slot.querySelector('textarea'), null);
  assert.equal(slot.querySelector('[data-call="agenda-asks"]'), null);
  assert.ok(!calls.some((call) => call.path.startsWith('/api/groups/')));
});

test('destroy() stops the tick and the listening, and takes the card away', () => {
  const { slot, handle, send, clock } = agendaPanel();
  send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
  assert.equal(clock.ticks.size, 1, 'one tick while it runs');
  handle.destroy();
  assert.equal(clock.ticks.size, 0);
  send(agendaAt(1, { endsAt: T0 + 5 * MINUTE }));
  assert.equal(card(slot), null);
});

test('the tick runs only while a section runs', () => {
  const { send, clock } = agendaPanel();
  assert.equal(clock.ticks.size, 0, 'not started: nothing ticks');
  send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
  assert.equal(clock.ticks.size, 1);
  send(agendaAt(1, { running: false }));
  assert.equal(clock.ticks.size, 0);
});

test('under reduced motion the time bar moves in ten-second steps; the words still change every second', () => {
  globalThis.matchMedia = (query) => ({ matches: query.includes('reduce') });
  try {
    const { slot, send, clock } = agendaPanel();
    send(agendaAt(0, { endsAt: T0 + 5 * MINUTE }));
    clock.advance(17_000);
    assert.equal(countdown(slot).textContent, '4:43 left');
    assert.equal(slot.querySelector('progress').value, 10);
  } finally {
    delete globalThis.matchMedia;
  }
});

test('every refusal Spring\'s agenda and board calls give has words in a reason file', () => {
  const reasons = new Map(readRegistry().reasons.map(({ entry }) => [entry.code, entry]));
  for (const code of ['NOT_A_BOARD_CALL', 'AGENDA_NOT_RUNNING', 'NOT_ON_THE_TEAM', 'BAD_AGENDA', 'NOT_IN_CALL']) {
    assert.ok(reasons.has(code), `${code} has a reason file`);
    assert.equal(typeof reasons.get(code).text, 'string', `${code} says something`);
    assert.ok(['warn', 'bad'].includes(reasons.get(code).tone));
  }
  assert.equal(reasons.get('NOT_A_BOARD_CALL').tone, 'bad', 'the join is refused, not held');
});

test('the mentor hour modules never call an array method on a live DOM list (a browser\'s children and NodeList aren\'t arrays)', () => {
  const files = ['call-agenda.js', 'call-agenda-board.js', 'call-agenda-plan.js', 'call-agenda-asks.js', 'call-minutes.js', 'call-briefing.js', 'call-chat-reader.js', 'panel-teacher-badge.js', 'display-teacher-badge.js'];
  const arrayOnly = /\.(?:children|childNodes|querySelectorAll\([^)]*\))\.(?:slice|map|filter|at|includes|indexOf|every|some|find|reduce)\(|\.children\.forEach\(/;
  for (const file of files) {
    const source = readFileSync(fileURLToPath(new URL(`../js/${file}`, import.meta.url)), 'utf8');
    assert.equal(arrayOnly.test(source), false, `${file} spreads a DOM list into an array first`);
  }
});
