import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallLink } from '../js/call-link.js';
import { CallModel } from '../js/call-model.js';

test('links carry the site\'s baseurl', () => {
  assert.equal(CallLink.forGroup(12, '/pages'), '/pages/calls/?group=12');
  assert.equal(CallLink.forDm(34, '/pages/'), '/pages/calls/?dm=34');
  assert.equal(CallLink.forGroup(12), '/calls/?group=12');
});

test('a link opens the room it names', () => {
  const group = new URL(CallLink.forGroup(12), 'https://pages.example');
  assert.deepEqual(CallModel.contextFromQuery(group.searchParams), { contextType: 'GROUP', contextKey: '12', purpose: null, event: null });
  const dm = new URL(CallLink.forDm(34), 'https://pages.example');
  assert.equal(CallModel.contextFromQuery(dm.searchParams).contextType, 'DM');
});

test('ids must be positive whole numbers', () => {
  for (const id of [0, -3, 1.5, '12', NaN, null]) {
    assert.throws(() => CallLink.forGroup(id), TypeError, String(id));
    assert.throws(() => CallLink.forDm(id), TypeError, String(id));
  }
});

test('a course, a live call, a room display and a calendar event each have a link', () => {
  assert.equal(CallLink.forCourse('CSA', '/pages'), '/pages/calls/?course=CSA');
  assert.equal(CallLink.forCall(41), '/calls/?call=41');
  assert.equal(CallLink.forDisplay({ contextType: 'GROUP', contextKey: '12' }), '/calls/display/?group=12');
  assert.equal(CallLink.forDisplay({ contextType: 'COURSE', contextKey: 'CSA' }, '/pages/'), '/pages/calls/display/?course=CSA');
  assert.throws(() => CallLink.forDisplay({ contextType: 'DM', contextKey: '34' }), TypeError);
  assert.throws(() => CallLink.forCourse('c$a'), TypeError);
  assert.throws(() => CallLink.forCall('41'), TypeError);
});

test('a link may carry what the call is for and the event it belongs to', () => {
  const link = CallLink.forGroup(12, '', { purpose: 'standup', event: '/events/demo-night/' });
  assert.equal(link, '/calls/?group=12&purpose=standup&event=%2Fevents%2Fdemo-night%2F');
  const params = new URL(link, 'https://pages.example').searchParams;
  assert.deepEqual(CallModel.contextFromQuery(params), { contextType: 'GROUP', contextKey: '12', purpose: 'standup', event: '/events/demo-night/' });
  assert.equal(CallLink.forCourse('CSA', '', { event: '/events/' }), '/calls/?course=CSA&event=%2Fevents%2F');
});

test('an event is only ever this site\'s event page', () => {
  for (const event of ['https://evil.example/events/x', '//evil.example/events/', '/events//x', '/events/../dm', '/dm', 'events/x', '/events/a b', 7]) {
    assert.throws(() => CallLink.forGroup(12, '', { event }), TypeError, String(event));
    assert.equal(CallLink.isEventPath(event), false, String(event));
  }
  assert.throws(() => CallLink.forGroup(12, '', { purpose: 'Stand up' }), TypeError);
});

test('a calendar event carries the call as its linked doc, round trip through the calendar\'s own reader', async () => {
  const { readDocLaunchParams, joinLinkedDoc, splitLinkedDoc } = await import('../../calendar/js/CalendarDocLinks.js');
  const url = new URL(CallLink.forCalendar({ contextType: 'GROUP', contextKey: '12' }, 'Team Turing: stand-up', '/student/calendar', '/pages'), 'https://pages.example');
  assert.equal(url.pathname, '/student/calendar');
  assert.equal(url.searchParams.get('groupId'), '12');
  const origin = 'https://pages.example';
  const launch = readDocLaunchParams(url.search, origin);
  assert.equal(launch.docUrl, `${origin}/pages/calls/?group=12`);
  assert.equal(launch.title, 'Team Turing: stand-up');
  const saved = joinLinkedDoc('Weekly check-in', launch.docUrl);
  assert.equal(splitLinkedDoc(saved, origin).docUrl, launch.docUrl);
  const course = new URL(CallLink.forCalendar({ contextType: 'COURSE', contextKey: 'CSA' }, 'CSA', '/student/calendar'), 'https://pages.example');
  assert.equal(course.searchParams.get('group'), 'CSA');
  assert.equal(readDocLaunchParams(course.search, origin).docUrl, `${origin}/calls/?course=CSA`);
  assert.throws(() => CallLink.forCalendar({ contextType: 'DM', contextKey: '34' }, 'x', '/student/calendar'), TypeError);
  assert.throws(() => CallLink.forCalendar({ contextType: 'GROUP', contextKey: '12' }, 'x', ''), TypeError);
});

test('a live call\'s link opens it by id', () => {
  const params = new URL(CallLink.forCall(41), 'https://pages.example').searchParams;
  assert.deepEqual(CallModel.contextFromQuery(params), { callId: 41, purpose: null, event: null });
});

test('the chat a call belongs to, in Messages; a course call has none', () => {
  assert.equal(CallLink.toChat({ contextType: 'GROUP', contextKey: '12' }, '/pages'), '/pages/dm?group=12');
  assert.equal(CallLink.toChat({ contextType: 'DM', contextKey: '34' }, ''), '/dm?dm=34');
  assert.equal(CallLink.toChat({ contextType: 'COURSE', contextKey: 'CSA' }, ''), null);
  assert.equal(CallLink.toChat({ contextType: 'GROUP', contextKey: 'x1' }, ''), null);
});

test('a course call links by its code, and opens that class\'s room', () => {
  assert.equal(CallLink.forCourse('CSA', '/pages'), '/pages/calls/?course=CSA');
  const course = new URL(CallLink.forCourse('csp'), 'https://pages.example');
  assert.equal(CallModel.contextFromQuery(course.searchParams).contextKey, 'CSP');
  for (const code of ['', 'CS A', 'csa&dm=1', 12, null]) {
    assert.throws(() => CallLink.forCourse(code), TypeError, String(code));
  }
});

test('forContext links the call a chat\'s call record names, or gives null for one it can\'t open', () => {
  assert.equal(CallLink.forContext('GROUP', '12', '/pages'), '/pages/calls/?group=12');
  assert.equal(CallLink.forContext('DM', '34'), '/calls/?dm=34');
  assert.equal(CallLink.forContext('COURSE', 'CSA'), '/calls/?course=CSA');
  assert.equal(CallLink.forContext('DM', 'abc'), null);
  assert.equal(CallLink.forContext('DM', '0'), null);
  assert.equal(CallLink.forContext('COURSE', 'C S A'), null);
  assert.equal(CallLink.forContext('PARTY', '1'), null);
});
