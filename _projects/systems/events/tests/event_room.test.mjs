// The event room banner (js/event-room.js, UI-DIRECTION 6.7): before the window "The room opens at
// 12:50 PM", from open_minutes before the start to the end a live banner with Join (the call in the
// same tab, with the event's path), after it "This event has ended" with the team chat for its
// members; signed out, "Sign in to join". Window math in the event's time zone, across DST.
import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallLink } from '../../calls/js/call-link.js';
import { clockTimers, recordingMotion } from '../../calls/tests/room-tv-harness.mjs';
import { EventRoom, EventRoomModel } from '../js/event-room.js';

const LA = 'America/Los_Angeles';
const TEXTS = {
  title: 'Event room', opens: 'The room opens at {time}', opens_on: 'The room opens {date} at {time}', open: 'The room is open',
  open_until: 'until {time}', join: 'Join the call', sign_in: 'Sign in to join', ended: 'This event has ended',
  records: 'Open the team chat', unavailable: 'Live details aren’t available right now.',
};
const PERSON = { id: 7, uid: 'callstudent1', roles: [{ name: 'ROLE_STUDENT' }] };

function page({ day = '2026-12-18', start = '13:00', end = '15:00', zone = LA, group = '12', course = '', open = '10' } = {}) {
  const { document } = installFakeDom();
  const article = document.createElement('article');
  Object.entries({ 'data-event-page': '', 'data-event-day': day, 'data-event-start': start, 'data-event-end': end, 'data-event-zone': zone })
    .forEach(([name, value]) => article.setAttribute(name, value));
  const room = document.createElement('section');
  Object.entries({ 'data-event-room': '', 'data-room-group': group, 'data-room-course': course, 'data-room-open': open })
    .forEach(([name, value]) => room.setAttribute(name, value));
  article.appendChild(room);
  document.body.appendChild(article);
  return { document, article, room };
}

function springFetch({ person = PERSON, status = 200, groups = [{ id: 12, name: 'OCS Comm and Cap' }] } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    if (status === 'down') throw new TypeError('Failed to fetch');
    if (url.endsWith('/api/person/get')) return { ok: status === 200, status, json: async () => person };
    if (url.includes('/api/groups/person/')) return { ok: true, status: 200, json: async () => groups };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { fetch, calls };
}

function mount(at, options = {}) {
  const dom = page(options.page);
  const timers = clockTimers(Date.parse(at));
  const motion = recordingMotion();
  const spring = springFetch(options.spring);
  const handle = EventRoom.mount(dom.article, {
    texts: TEXTS, CallLink, baseurl: '/base', eventPath: '/events/capstone-demo-day/', title: 'Capstone Demo Day',
    javaURI: 'http://spring.test', fetchOptions: { credentials: 'include', headers: {} }, motion, fetch: spring.fetch, timers, now: timers.now, signedIn: options.signedIn,
  });
  return { ...dom, handle, timers, motion, spring };
}

const banner = (room) => room.querySelector('.ocs__banner');

test('the window opens open_minutes before the start and closes at the end, in the event\'s zone', () => {
  const window = EventRoomModel.window({ day: '2026-12-18', start: '13:00', end: '15:00', zone: LA, openMinutes: 10 });
  assert.equal(new Date(window.starts).toISOString(), '2026-12-18T21:00:00.000Z');
  assert.equal(new Date(window.opens).toISOString(), '2026-12-18T20:50:00.000Z');
  assert.equal(new Date(window.ends).toISOString(), '2026-12-18T23:00:00.000Z');
  const london = EventRoomModel.window({ day: '2027-06-01', start: '18:00', end: '20:00', zone: 'Europe/London', openMinutes: 0 });
  assert.equal(new Date(london.opens).toISOString(), '2027-06-01T17:00:00.000Z');
});

test('across a daylight-saving change the window still counts real minutes', () => {
  // Clocks in Los Angeles go from 2:00 to 3:00 on March 14, 2027: 3:30 is 10:30 UTC, open 60 minutes before.
  const window = EventRoomModel.window({ day: '2027-03-14', start: '03:30', end: '05:00', zone: LA, openMinutes: 60 });
  assert.equal(new Date(window.starts).toISOString(), '2027-03-14T10:30:00.000Z');
  assert.equal(window.starts - window.opens, 60 * 60000);
  // An event with no end lasts to the end of its day.
  const allDay = EventRoomModel.window({ day: '2026-11-01', start: '09:00', end: '', zone: LA, openMinutes: 10 });
  assert.equal(new Date(allDay.ends).toISOString(), '2026-11-02T08:00:00.000Z');
});

test('the state is before, open or ended, and the next change is the next edge', () => {
  const window = { opens: 100, starts: 200, ends: 300 };
  assert.equal(EventRoomModel.state(window, 99), 'before');
  assert.equal(EventRoomModel.state(window, 100), 'open');
  assert.equal(EventRoomModel.state(window, 299), 'open');
  assert.equal(EventRoomModel.state(window, 300), 'ended');
  assert.equal(EventRoomModel.nextChange(window, 50), 100);
  assert.equal(EventRoomModel.nextChange(window, 150), 300);
  assert.equal(EventRoomModel.nextChange(window, 300), null);
});

test('before the window the banner says when the room opens, and nothing links to the call yet', async () => {
  const { room, handle } = mount('2026-12-18T19:00:00Z');
  await handle.ready;
  assert.equal(banner(room).getAttribute('role'), 'status');
  assert.equal(banner(room).querySelector('strong').textContent, 'The room opens at 12:50 PM');
  assert.equal(room.querySelector('a'), null);
  assert.equal(banner(room).classList.contains('ocs__banner--live'), false);
});

test('on another day it names the day too', async () => {
  const { room, handle } = mount('2026-12-16T19:00:00Z');
  await handle.ready;
  assert.equal(banner(room).querySelector('strong').textContent, 'The room opens Fri, Dec 18 at 12:50 PM');
});

test('in the window the live banner rises in with Join, the call in this tab with the event\'s path', async () => {
  const { room, handle, timers, motion } = mount('2026-12-18T20:45:00Z');
  await handle.ready;
  const before = banner(room);
  await timers.advance(5 * 60000);
  const live = banner(room);
  assert.notEqual(live, before, 'a new banner, so it rises in');
  assert.deepEqual(motion.leaves, [before], 'the old one leaves');
  assert.equal(live.classList.contains('ocs__banner--live'), true);
  assert.equal(live.querySelector('strong').textContent, 'The room is open');
  const join = live.querySelector('a.ocs__banner-action');
  assert.equal(join.textContent, 'Join the call');
  assert.equal(join.getAttribute('href'), '/base/calls/?group=12&event=%2Fevents%2Fcapstone-demo-day%2F');
  assert.equal(join.getAttribute('target'), null, 'the event page\'s own Join stays in this tab');
  assert.match(live.textContent, /until 3:00 PM/);
});

test('a class room joins the course\'s call', async () => {
  const { room, handle } = mount('2026-12-18T21:30:00Z', { page: { group: '', course: 'CSA' } });
  await handle.ready;
  assert.equal(room.querySelector('a.ocs__banner-action').getAttribute('href'), '/base/calls/?course=CSA&event=%2Fevents%2Fcapstone-demo-day%2F');
});

test('when the site header says nobody is signed in, the banner asks Spring nothing', async () => {
  const { room, handle, spring } = mount('2026-12-18T21:30:00Z', { signedIn: async () => false });
  assert.equal(await handle.ready, null);
  await settle();
  assert.deepEqual(spring.calls, []);
  assert.match(banner(room).textContent, /Sign in to join/);
});

test('when the site header says someone is signed in, the banner asks Spring who', async () => {
  const { handle, spring } = mount('2026-12-18T21:30:00Z', { signedIn: async () => true });
  await handle.ready;
  assert.ok(spring.calls.some(call => call.url.endsWith('/api/person/get')));
});

test('signed out, the open room says Sign in to join', async () => {
  const { room, handle } = mount('2026-12-18T21:30:00Z', { spring: { status: 401 } });
  assert.equal(await handle.ready, null);
  const action = room.querySelector('a.ocs__banner-action');
  assert.equal(action.textContent, 'Sign in to join');
  assert.equal(action.getAttribute('href'), '/base/login');
});

test('after the end: This event has ended, with the team chat only for the team\'s members', async () => {
  const member = mount('2026-12-18T23:30:00Z');
  await member.handle.ready;
  await settle();
  assert.equal(banner(member.room).querySelector('strong').textContent, 'This event has ended');
  assert.equal(member.room.querySelector('a.ocs__banner-action').getAttribute('href'), '/base/dm?group=12');
  const other = mount('2026-12-18T23:30:00Z', { spring: { groups: [{ id: 30, name: 'Jarvis3000' }] } });
  await other.handle.ready;
  await settle();
  assert.equal(other.room.querySelector('a'), null);
});

test('when Spring can\'t be reached the room says so in one muted line', async () => {
  const { room, handle } = mount('2026-12-18T21:30:00Z', { spring: { status: 'down' } });
  await handle.ready;
  assert.equal(banner(room), null);
  assert.equal(room.querySelector('p.ocs__text').textContent, 'Live details aren’t available right now.');
});

test('a bad room or time on the page leaves the section empty and says why in the console', async () => {
  const warned = [];
  const original = console.warn;
  console.warn = (...args) => warned.push(args);
  try {
    const { room, handle } = mount('2026-12-18T21:30:00Z', { page: { group: '0', course: '' } });
    await handle.ready;
    assert.equal(room.children.length, 0);
    assert.equal(warned.length, 1);
  } finally {
    console.warn = original;
  }
});

test('destroy stops the timer and empties the section', async () => {
  const { room, handle, timers } = mount('2026-12-18T19:00:00Z');
  await handle.ready;
  assert.ok(timers.pending.size > 0);
  handle.destroy();
  assert.equal(timers.pending.size, 0);
  assert.equal(room.children.length, 0);
});
