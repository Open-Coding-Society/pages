// Trimester: a capstone team's look back, from the records the room already read. Calls per week as
// bars, the totals, the records week by week, and a Reflection box that posts [[reflection]] into the
// team chat (Spring's /api/capstone/handoff/{id}/reflection). Weeks start on Monday where the reader
// is, so a week stays seven calendar days when the clocks change.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { TeamTrimester, TrimesterWeeks } from '../js/team-trimester.js';
import {
  CHAT, GROUP_ID, ZONE, ended, fakeMotion, mentor, msg, readSection, recordsOf, sectionContext, shown, started, teacher,
} from './team_room_fixtures.mjs';

const SPRING = 'http://spring.test';
const REFLECT = `/api/capstone/handoff/${GROUP_ID}/reflection`;

// Three weeks: a mentor hour on Tue Dec 1, nothing the week of Dec 7, then the seeded Monday call, a
// short call on Tuesday and a reflection.
const TERM = [
  msg(20, '2026-12-01T17:00:00Z', started(40, 'board'), 'Spring'),
  msg(21, '2026-12-01T17:30:00Z', ended(40, '2026-12-01T17:00:00Z', '2026-12-01T17:30:00Z', 'Ana%20Student:ROLE_STUDENT', 0, 'board'), 'Spring'),
  ...CHAT,
  msg(22, '2026-12-15T17:48:00Z', started(42), 'Spring'),
  msg(23, '2026-12-15T18:00:00Z', ended(42, '2026-12-15T17:48:00Z', '2026-12-15T18:00:00Z'), 'Spring'),
  msg(24, '2026-12-15T19:05:00Z', '[[reflection]] We shipped the login page.<br>Next: tests.', 'Ana Student'),
];

function fakeSpring(routes = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const path = url.slice(SPRING.length);
    calls.push({ method, path, body: init.body === undefined ? undefined : JSON.parse(init.body) });
    const route = routes[`${method} ${path}`];
    const { status = 200, body = null } = (typeof route === 'function' ? route(calls.at(-1)) : route) ?? { status: 404, body: { reason: 'NOT_FOUND' } };
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { api: { javaURI: SPRING, fetchOptions: {}, fetch }, calls };
}

function fullMotion() {
  const motion = fakeMotion();
  motion.calls.failed = [];
  motion.Feedback.failed = (control, { message, field } = {}) => {
    motion.calls.failed.push(message);
    control.setAttribute('data-state', 'failed');
    field?.setAttribute('aria-invalid', 'true');
    return () => control.removeAttribute('data-state');
  };
  motion.calls.nudged = [];
  motion.Feedback.nudge = element => { motion.calls.nudged.push(element); return null; };
  return motion;
}

function mount({ routes = {}, records = recordsOf(TERM), update = true, overrides = {} } = {}) {
  installFakeDom();
  const spring = fakeSpring(routes);
  const slot = document.createElement('div');
  const motion = fullMotion();
  let refreshed = 0;
  const context = sectionContext('trimester', {
    api: spring.api, callLink: {}, motion, refresh: async () => { refreshed += 1; }, ...overrides,
  });
  const section = TeamTrimester.mount(slot, context);
  if (update) section.update({ records, seen: null, live: null, phone: false, tab: null });
  return { slot, context, section, spring, motion, get refreshed() { return refreshed; } };
}

const reflectBox = slot => slot.querySelector('textarea');
const button = (slot, words) => slot.querySelectorAll('button').find(node => shown(node) === words);

test('the section is the last tab before the chat, with its words in its file', () => {
  const file = readSection('trimester');
  assert.equal(file.placement, 'tab');
  assert.equal(file.class, 'TeamTrimester');
  assert.equal(file.module, 'assets/js/projects/capstone/team-trimester.js');
  assert.ok(file.order > readSection('handoff').order && file.order < readSection('chat').order);
  assert.equal(file.text.week_of, 'Week of {date}');
});

test('a week starts on Monday where the reader is, also across the night the clocks go back', () => {
  const week = iso => TrimesterWeeks.weekOf(new Date(iso), ZONE);
  // US clocks go back at 2 AM on Sunday Nov 1 2026: that Sunday has 25 hours.
  assert.equal(week('2026-11-01T06:30:00Z'), '2026-10-26', 'Saturday 11:30 PM, before the change');
  assert.equal(week('2026-11-02T07:30:00Z'), '2026-10-26', 'Sunday 11:30 PM, after the change');
  assert.equal(week('2026-11-02T08:30:00Z'), '2026-11-02', 'Monday 12:30 AM');
  assert.equal(week('2026-12-16T20:00:00Z'), '2026-12-14');
  assert.deepEqual(TrimesterWeeks.mondays('2026-10-19', '2026-11-09'), ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09']);
  assert.deepEqual(TrimesterWeeks.mondays('2026-09-07', '2026-12-14', 13).length, 13, 'a trimester shows its last 13 weeks');
  assert.equal(TrimesterWeeks.mondays('2026-09-07', '2026-12-14', 13)[0], '2026-09-21');
});

test('with calls off the section steps aside and asks Spring nothing, but the timeline still names a reflection', () => {
  const { context, spring, section } = mount({ overrides: { callLink: null } });
  assert.equal(context.hidden, true);
  assert.deepEqual(spring.calls, []);
  assert.equal(RecordMarkers.labelOf(RecordMarkers.parse('[[reflection]] hi')), 'Reflection');
  section.destroy();
});

test('calls per week are bars from the first record to this week, weeks with none included', () => {
  const { slot } = mount();
  const rows = slot.querySelectorAll('.ocs__bar-row');
  assert.deepEqual(rows.map(row => [shown(row.querySelector('.ocs__bar-name')), shown(row.querySelector('.ocs__bar-value')), shown(row.querySelector('.ocs__bar-meta'))]), [
    ['Week of Nov 30', '1 call', '30 min'],
    ['Week of Dec 7', 'No calls', ''],
    ['Week of Dec 14', '2 calls', '54 min'],
  ]);
  const bars = rows.map(row => row.querySelector('progress'));
  assert.deepEqual(bars.map(bar => [bar.className, bar.getAttribute('max'), bar.getAttribute('value')]), [
    ['ocs__progress', '2', '1'], ['ocs__progress', '2', '0'], ['ocs__progress', '2', '2'],
  ]);
  assert.equal(bars[2].getAttribute('aria-label'), '2 calls in the week of Dec 14');
});

test('the totals: calls, time in calls, mentor hours from the calls made for one, and reflections', () => {
  const { slot } = mount();
  const readout = slot.querySelector('.ocs__readout');
  const items = readout.querySelectorAll('.ocs__readout-item');
  assert.deepEqual(items.map(item => [shown(item.querySelector('dt')), shown(item.querySelector('dd'))]), [
    ['Calls', '3'], ['Time in calls', '1 h 24 min'], ['Mentor hours', '1'], ['Reflections', '1'],
  ]);
  // The tab already says Trimester, so the totals open the view with no heading of their own.
  const view = readout.parentNode;
  assert.equal(view.firstChild, readout);
  assert.equal(view.className, 'ocs__stack ocs__stack--wide', 'blocks sit further apart than a heading from what it titles');
});

test('each heading sits with what it titles: the bars, then the weeks', () => {
  const { slot } = mount();
  const headings = slot.querySelectorAll('h4');
  assert.deepEqual(headings.map(heading => shown(heading)), ['Calls per week', 'Week by week']);
  assert.ok(headings[0].parentNode.contains(slot.querySelector('.ocs__bar-list')));
  assert.ok(headings[1].parentNode.contains(slot.querySelector('ol.ocs__tree')));
});

test('the records week by week: calls, minutes, handoffs and reflections, each linked to the chat', () => {
  const { slot } = mount();
  const tree = slot.querySelector('ol.ocs__tree');
  assert.equal(tree.className, 'ocs__tree ocs__tree--timeline');
  assert.deepEqual(tree.querySelectorAll('li.ocs__tree-day').map(day => shown(day)), ['Week of Nov 30', 'Week of Dec 14']);
  const items = tree.querySelectorAll('li.ocs__tree-item');
  assert.deepEqual(items.map(item => item.dataset.record), ['call:ended', 'call:ended', 'minutes', 'call:ended', 'reflection']);
  assert.match(shown(items[0]), /^Tue 9:30 AM Mentor hour ended · 30 min/);
  assert.equal(items[4].querySelector('a').getAttribute('href'), '/dm?group=7&message=24');
  assert.match(shown(items[4]), /Reflection · We shipped the login page\. Next: tests\. · Ana Student$/);
});

test('a reflection is text: what someone wrote never becomes markup', () => {
  const sneaky = [...TERM, msg(25, '2026-12-16T18:00:00Z', '[[reflection]] &lt;img src=x onerror=alert(1)&gt;', '<b>Ben</b>')];
  const { slot } = mount({ records: recordsOf(sneaky) });
  assert.equal(slot.querySelector('img'), null);
  assert.equal(slot.querySelectorAll('b').filter(node => shown(node) === 'Ben').length, 0);
  assert.match(shown(slot), /Reflection · <img src=x onerror=alert\(1\)> · <b>Ben<\/b>/);
});

test('a team with no calls yet reads so, and its students can still reflect', () => {
  const { slot } = mount({ records: recordsOf([msg(1, '2026-12-14T17:00:00Z', 'hello team')]) });
  assert.equal(slot.querySelector('.ocs__bar-list'), null);
  assert.match(shown(slot), /No calls yet this trimester\./);
  assert.ok(reflectBox(slot));
});

test('Post reflection sends the words, clears the box and asks the room to read the chat again', async () => {
  let sent = null;
  const room = mount({ routes: { [`POST ${REFLECT}`]: call => { sent = call.body; return { body: { recorded: true } }; } } });
  const { slot, motion } = room;
  const label = slot.querySelectorAll('label').find(node => node.getAttribute('for') === reflectBox(slot).id);
  assert.equal(shown(label), 'Your reflection');
  assert.equal(reflectBox(slot).getAttribute('maxlength'), '2000');
  reflectBox(slot).value = '  We learned to deploy.  ';
  reflectBox(slot).dispatchEvent(fakeEvent('input'));
  button(slot, 'Post reflection').click();
  assert.deepEqual(motion.calls.pending, ['Posting…']);
  await settle();
  assert.deepEqual(sent, { text: 'We learned to deploy.' });
  assert.equal(reflectBox(slot).value, '');
  assert.deepEqual(motion.calls.done, ['Posted']);
  assert.equal(room.refreshed, 1);
});

test('an empty reflection is caught at the field, and nothing is sent', async () => {
  const { slot, motion, spring } = mount();
  reflectBox(slot).value = '   ';
  button(slot, 'Post reflection').click();
  await settle();
  assert.deepEqual(motion.calls.failed, ['Write a few words first.']);
  assert.equal(reflectBox(slot).getAttribute('aria-invalid'), 'true');
  assert.deepEqual(spring.calls, []);
});

test("when the chat can't take it, the words stay and a banner offers Try again", async () => {
  let fails = true;
  const { slot, spring } = mount({
    routes: { [`POST ${REFLECT}`]: () => (fails ? { status: 503, body: { reason: 'CHAT_UNAVAILABLE' } } : { body: { recorded: true } }) },
  });
  reflectBox(slot).value = 'We learned to deploy.';
  button(slot, 'Post reflection').click();
  await settle();
  const banner = slot.querySelector('.ocs__banner--bad');
  assert.equal(shown(banner.querySelector('.ocs__banner-text')), "Couldn't post your reflection.");
  assert.equal(reflectBox(slot).value, 'We learned to deploy.');
  fails = false;
  banner.querySelector('button').click();
  await settle();
  assert.equal(slot.querySelector('.ocs__banner--bad'), null);
  assert.equal(reflectBox(slot).value, '');
  assert.equal(spring.calls.length, 2);
});

test('a mentor reads the trimester with no Reflection box; a teacher has one', () => {
  assert.equal(reflectBox(mount({ overrides: { viewer: mentor } }).slot), null);
  assert.ok(reflectBox(mount({ overrides: { viewer: teacher } }).slot));
});

test('while the records load the bars wait in words, and a failed read offers Try again', () => {
  const room = mount({ update: false });
  room.section.update({ records: null });
  assert.match(shown(room.slot), /Loading the trimester…/);
  room.section.update({ records: false });
  const banner = room.slot.querySelector('.ocs__banner--bad');
  assert.equal(shown(banner.querySelector('.ocs__banner-text')), "Couldn't load the team's records.");
  banner.querySelector('button').click();
  assert.equal(room.refreshed, 1);
  room.section.update({ records: recordsOf(TERM) });
  assert.equal(room.slot.querySelector('.ocs__banner--bad'), null);
  assert.equal(room.slot.querySelectorAll('.ocs__bar-row').length, 3);
});

test('destroy empties the slot and forgets the line it named', () => {
  const { slot, section } = mount();
  section.destroy();
  assert.equal(slot.childNodes.length, 0);
  assert.equal(RecordMarkers.registered('reflection'), null);
});
