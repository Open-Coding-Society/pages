// Up next: the team's calendar entries for the next 14 days and the events whose room is this team's
// group, as a board, with Plan a call.
import assert from 'node:assert/strict';
import test from 'node:test';

import { CallLink } from '../../calls/js/call-link.js';
import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { TeamCalendar } from '../js/team-calendar.js';
import { TeamUpNext } from '../js/team-up-next.js';
import { fakeMotion, sectionContext, shown } from './team_room_fixtures.mjs';

const RANGE = '/api/calendar/events/range?start=2026-12-16&end=2026-12-30';

// A fake Spring and a fake site file: each answer by path, every request kept.
function fakes({ calendar = [], calendarStatus = 200, upcoming = null, upcomingFails = false } = {}) {
  const asked = [];
  const api = {
    request: async (method, path) => {
      asked.push(`${method} ${path}`);
      if (path.startsWith('/api/calendar/')) return { ok: calendarStatus < 400, status: calendarStatus, data: calendarStatus < 400 ? calendar : null };
      return { ok: false, status: 404, data: null };
    },
  };
  const readJson = async url => {
    asked.push(`SITE ${url}`);
    if (upcomingFails) throw new Error('404');
    return upcoming;
  };
  return { api, readJson, asked };
}

async function mount(overrides = {}, data = {}) {
  installFakeDom();
  const { api, readJson, asked } = fakes(data);
  const slot = document.createElement('div');
  const context = sectionContext('up-next', { api, readJson, ...overrides });
  const section = TeamUpNext.mount(slot, context);
  section.update({ phone: false });
  await settle();
  await settle();
  return { slot, context, section, asked };
}

// A row as a reader hears it: its cells in order, one space apart.
const rows = slot => slot.querySelectorAll('li').map(row => row.children.map(cell => shown(cell)).join(' '));
const calendarEvent = (date, title, extra = {}) => ({ id: 1, date, title, description: '', type: 'event', period: 'Personal', groupName: 'OCS Comm and Cap', ...extra });
const event = (date, title, room, extra = {}) => ({
  slug: title.toLowerCase().replace(/\W+/g, '-'), title, url: `/events/${title.toLowerCase().replace(/\W+/g, '-')}/`, date,
  start_time: '', end_time: '', timezone: 'America/Los_Angeles', room, teams: [], ...extra,
});

test("it asks the calendar for the next 14 days, not /events/filter, which keeps only a signed-in person's own entries", async () => {
  const { asked } = await mount();
  assert.deepEqual(asked, [`GET ${RANGE}`]);
});

test('calendar entries become date-only rows, soonest first, with no now edge', async () => {
  const { slot } = await mount({}, { calendar: [
    calendarEvent('2026-12-18', '[P1] Sprint review'),
    calendarEvent([2026, 12, 16], 'Mentor meeting with Morgan'),
    calendarEvent('2026-12-17', 'Someone else', { groupName: 'Another team' }),
  ] });
  assert.deepEqual(rows(slot), ['Today Mentor meeting with Morgan Team calendar', 'Fri, Dec 18 Sprint review Team calendar']);
  assert.equal(slot.querySelectorAll('.ocs__board-row--now').length, 0, 'a date-only row never gets the now edge');
  assert.ok(slot.querySelector('li').classList.contains('ocs__board-row--next'));
  assert.equal(slot.querySelector('time').getAttribute('datetime'), '2026-12-16');
});

test("events count only when their room is this team's group id, and the file is read only when given", async () => {
  const upcoming = [
    event('2026-12-17', 'Capstone Demo Day', { group_id: 7 }, { teams: ['OCS Comm and Cap', 'Jarvis3000'] }),
    event('2026-12-17', 'Named but not ours', { group_id: 12 }, { teams: ['OCS Comm and Cap'] }),
    event('2026-12-17', 'Class night', { course: 'CSA' }),
  ];
  const { slot, asked } = await mount({ upcomingUrl: '/events/upcoming.json' }, { upcoming });
  assert.ok(asked.includes('SITE /events/upcoming.json'));
  assert.deepEqual(rows(slot), ['Tomorrow Capstone Demo Day Event · OCS Comm and Cap, Jarvis3000']);
  assert.equal(slot.querySelector('a.ocs__board-what').getAttribute('href'), '/events/capstone-demo-day/');

  const without = await mount({ upcomingUrl: null }, { upcoming });
  assert.ok(!without.asked.some(line => line.startsWith('SITE')), 'no events file, no request');
});

test("an event's link keeps the baseurl and only ever goes to this site", async () => {
  const upcoming = [
    event('2026-12-17', 'Ours', { group_id: 7 }),
    event('2026-12-17', 'Elsewhere', { group_id: 7 }, { url: 'https://evil.example/x' }),
    event('2026-12-17', 'Script', { group_id: 7 }, { url: 'javascript:alert(1)' }),
  ];
  const { slot } = await mount({ upcomingUrl: '/pages/events/upcoming.json', baseurl: '/pages' }, { upcoming });
  assert.deepEqual(slot.querySelectorAll('a.ocs__board-what').map(link => link.getAttribute('href')), ['/pages/events/ours/']);
  assert.equal(slot.querySelectorAll('b.ocs__board-what').length, 2, 'the others show as plain titles');
});

test('a timed event happening now gets the now edge and a Now pill', async () => {
  // NOW is 12:00 PM in Los Angeles on Dec 16.
  const upcoming = [event('2026-12-16', 'Standup', { group_id: 7 }, { start_time: '11:45', end_time: '12:15' })];
  const { slot } = await mount({ upcomingUrl: '/events/upcoming.json' }, { upcoming });
  const row = slot.querySelector('li');
  assert.ok(row.classList.contains('ocs__board-row--now'));
  assert.equal(row.getAttribute('aria-current'), 'true');
  assert.deepEqual(rows(slot), ['Today 11:45 AM Standup Event Now']);
});

test('an events file that fails leaves the calendar rows', async () => {
  const { slot } = await mount({ upcomingUrl: '/events/upcoming.json' }, { calendar: [calendarEvent('2026-12-18', 'Review')], upcomingFails: true });
  assert.deepEqual(rows(slot), ['Fri, Dec 18 Review Team calendar']);
});

test('nothing planned says so, and Plan a call opens the calendar with the team and its call', async () => {
  const { slot } = await mount({ callLink: CallLink });
  assert.match(shown(slot), /Nothing planned\. Plan a call$/);
  const plan = slot.querySelector('a.ocs__btn');
  assert.ok(plan.classList.contains('ocs__btn--icon'), 'the icon keeps its gap from the words');
  const href = plan.getAttribute('href');
  assert.ok(href.startsWith('/calendar?'));
  const query = new URLSearchParams(href.split('?')[1]);
  assert.equal(query.get('title'), 'OCS Comm and Cap call');
  assert.equal(query.get('groupId'), '7');
  assert.equal(query.get('doc'), '/calls/?group=7');
});

test('with calls off, Plan a call still opens the calendar, with no call link', async () => {
  const { slot } = await mount({ callLink: null });
  const query = new URLSearchParams(slot.querySelector('a.ocs__btn').getAttribute('href').split('?')[1]);
  assert.equal(query.get('groupId'), '7');
  assert.equal(query.get('doc'), null);
});

test('more than six rows keeps six and says how many more', async () => {
  const calendar = Array.from({ length: 9 }, (_, index) => calendarEvent(`2026-12-${String(17 + index).padStart(2, '0')}`, `Item ${index + 1}`));
  const { slot } = await mount({}, { calendar });
  assert.equal(slot.querySelectorAll('li').length, 6);
  assert.equal(shown(slot.querySelector('.ocs__board-more')), '3 more in the next two weeks');
});

test('a failed calendar shows one row with Try again, which asks again', async () => {
  const motion = fakeMotion();
  const { slot, asked } = await mount({ motion }, { calendarStatus: 503 });
  assert.match(rows(slot)[0], /Couldn't load the calendar\. Try again/);
  const retry = slot.querySelector('button');
  retry.click();
  await settle();
  assert.deepEqual(motion.calls.pending, ['Trying again…']);
  assert.equal(asked.filter(line => line.includes('/api/calendar/')).length, 2);
});

test('while it loads: two flat placeholder rows and no words', async () => {
  installFakeDom();
  const slot = document.createElement('div');
  const never = { request: () => new Promise(() => {}) };
  TeamUpNext.mount(slot, sectionContext('up-next', { api: never })).update({ phone: false });
  assert.equal(slot.querySelectorAll('li.ocs__board-row.ocs__skeleton').length, 2, 'each row is the placeholder');
  assert.equal(slot.querySelector('ol').getAttribute('aria-busy'), 'true');
  // A row's size: the cells a row lays out (one line on a laptop, two on a phone), each a blank.
  slot.querySelectorAll('li.ocs__skeleton').forEach(row => {
    assert.deepEqual(row.children.map(cell => [cell.className, cell.textContent]),
      [['ocs__board-time', '\u00a0'], ['ocs__board-what', '\u00a0']]);
  });
});

test('titles and team names are text, never markup', async () => {
  const upcoming = [event('2026-12-17', '<img src=x onerror=alert(1)>', { group_id: 7 }, { teams: ['<script>x</script>'] })];
  const { slot } = await mount({ upcomingUrl: '/events/upcoming.json' }, {
    calendar: [calendarEvent('2026-12-18', '<b onmouseover=alert(1)>hi</b>')], upcoming,
  });
  assert.equal(slot.querySelector('img'), null);
  assert.equal(slot.querySelector('script'), null);
  assert.match(shown(slot), /<b onmouseover=alert\(1\)>hi<\/b>/);
  assert.match(shown(slot), /<script>x<\/script>/);
});

test("TeamCalendar's title drops the calendar's [P0]-[P3] priority, as its own list does", () => {
  assert.equal(TeamCalendar.title({ title: '[P2] Sprint review' }), 'Sprint review');
  assert.equal(TeamCalendar.title({ title: 'Plain' }), 'Plain');
  assert.equal(TeamCalendar.title({}), '');
});
