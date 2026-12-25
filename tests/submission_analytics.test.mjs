// Student Submission Analytics: the context file at the top of a code submission's gist.
// Run: node --test tests/submission_analytics.test.mjs
process.env.TZ = 'America/Los_Angeles';

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ANALYTICS_FILE,
  ANALYTICS_KIND,
  MAX_ROW_SECONDS,
  SCHOOL_CALENDAR_ID,
  buildSubmissionAnalytics,
  formatAnalytics,
  formatDuration,
  isWeekday,
  pagePath,
  readSchoolCalendar,
  recentSchoolDays,
  sessionStart,
  summarizeAnalytics,
  withSubmissionAnalytics,
} from '../assets/js/submission-analytics.js';
import { isSchoolDay, parseSchoolCalendar } from '../_projects/systems/courses/js/announcement-calendar/calendar-model.js';

const LESSON = '/csa/unit-3/loops';
const DAYS = ['2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];

// Pacific 10:00 is 18:00 UTC; the tracker sends UTC and Spring keeps it without a zone.
function row(day, { seconds = 60, runs = 0, url = `http://localhost:4500${LESSON}/`, scroll = 0, hour = 18 } = {}) {
  return {
    sessionStartTime: `${day}T${String(hour).padStart(2, '0')}:00:00`,
    sessionDurationSeconds: seconds,
    codeExecutions: runs,
    pageUrl: url,
    scrollDepthPercentage: scroll,
  };
}

test('recent school days skip weekends and end today', () => {
  assert.deepEqual(recentSchoolDays('2026-12-17', 5, isWeekday), DAYS);
});

test('a weekend submission covers the five school days before it', () => {
  assert.deepEqual(recentSchoolDays('2026-12-19', 5, isWeekday), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
});

test('the school calendar skips holidays and breaks', () => {
  const { weeks } = parseSchoolCalendar({
    weeks: {
      4: { monday: '2026-09-07', friday: '2026-09-11', holidays: ['Labor Day'], holidayAdjustment: 'tuesday' },
      5: { monday: '2026-09-14', friday: '2026-09-18', skipWeek: true },
      6: { monday: '2026-09-21', friday: '2026-09-25' },
    },
  });
  assert.equal(isSchoolDay(weeks, '2026-09-07'), false, 'Labor Day');
  assert.equal(isSchoolDay(weeks, '2026-09-08'), true);
  assert.equal(isSchoolDay(weeks, '2026-09-15'), false, 'break week');
  assert.deepEqual(
    recentSchoolDays('2026-09-22', 5, (iso) => isSchoolDay(weeks, iso)),
    ['2026-09-09', '2026-09-10', '2026-09-11', '2026-09-21', '2026-09-22'],
  );
});

test('session times without a zone are read as UTC', () => {
  // 02:00 UTC on Dec 17 is the evening of Dec 16 in California.
  const start = sessionStart('2026-12-17T02:00:00');
  assert.equal(start.toISOString(), '2026-12-17T02:00:00.000Z');
  assert.equal(start.getDate(), 16);
  assert.equal(sessionStart([2026, 12, 17, 2, 0, 0]).toISOString(), '2026-12-17T02:00:00.000Z');
  assert.equal(sessionStart('not a date'), null);
  assert.equal(sessionStart(null), null);
});

test('page paths ignore the query, hash and trailing slash', () => {
  assert.equal(pagePath('http://localhost:4500/csa/unit-3/loops/?context=course&course=csa#part-2'), LESSON);
  assert.equal(pagePath(`${LESSON}/`), LESSON);
  assert.equal(pagePath('/'), '/');
  assert.equal(pagePath(''), '');
});

test('the summary totals each school day and this lesson', () => {
  const rows = [
    row('2026-12-11', { seconds: 120, runs: 2, scroll: 40 }),
    row('2026-12-11', { seconds: 60, runs: 1, url: 'http://localhost:4500/dm' }),
    row('2026-12-17', { seconds: 240, runs: 5, scroll: 100, url: `http://localhost:4500${LESSON}?context=topics` }),
    row('2026-12-13', { seconds: 300, scroll: 70 }), // Sunday: counts for the lesson only
    row('2026-12-10', { seconds: 600, runs: 9 }), // before the window
  ];
  const summary = summarizeAnalytics(rows, { days: DAYS, today: '2026-12-17', lessonPath: `${LESSON}/` });

  assert.deepEqual(summary.days.map((day) => [day.date, day.seconds, day.codeRuns]), [
    ['2026-12-11', 180, 3],
    ['2026-12-14', 0, 0],
    ['2026-12-15', 0, 0],
    ['2026-12-16', 0, 0],
    ['2026-12-17', 240, 5],
  ]);
  assert.deepEqual(summary.total, { seconds: 420, codeRuns: 8 });
  assert.deepEqual(summary.lesson, { seconds: 660, maxScroll: 100 });
});

test('one row counts for at most five minutes, since idle time reaches the tracker as one row', () => {
  const summary = summarizeAnalytics([row('2026-12-17', { seconds: 3600 })], { days: DAYS, today: '2026-12-17', lessonPath: LESSON });
  assert.equal(summary.total.seconds, MAX_ROW_SECONDS);
});

test('evening work lands on the local day, not the UTC day', () => {
  const summary = summarizeAnalytics([row('2026-12-17', { seconds: 60, hour: 2 })], { days: DAYS, today: '2026-12-17', lessonPath: LESSON });
  assert.equal(summary.days.find((day) => day.date === '2026-12-16').seconds, 60);
});

test('durations read as minutes and hours', () => {
  assert.equal(formatDuration(0), '0m');
  assert.equal(formatDuration(45), '<1m');
  assert.equal(formatDuration(2100), '35m');
  assert.equal(formatDuration(10260), '2h 51m');
  assert.equal(formatDuration(3900), '1h 05m');
});

test('the file is a short header, one line per school day, a total, and this lesson last', () => {
  const rows = [row('2026-12-11', { seconds: 2100, runs: 1, scroll: 100 }), row('2026-12-17', { seconds: 120, runs: 3, url: '/dm' })];
  const text = formatAnalytics(summarizeAnalytics(rows, { days: DAYS, today: '2026-12-17', lessonPath: LESSON }));
  const lines = text.trimEnd().split('\n');

  assert.equal(lines.length, 9);
  assert.equal(lines[0], 'ANALYTICS (NOT GRADED)');
  assert.equal(lines[1], 'Last 5 school days, approximate');
  assert.equal(lines[2], 'Fri, Dec 11  5m      1 code run');
  assert.equal(lines[3], 'Mon, Dec 14  0m');
  assert.equal(lines[6], 'Thu, Dec 17  2m      3 code runs');
  assert.equal(lines[7], 'Total        7m      4 code runs');
  assert.equal(lines[8], 'This lesson  5m      max scroll 100%');
  assert.doesNotMatch(text, /copy|paste|\/dm/i);
});

test('the analytics file goes first and is marked as context, without changing the inputs', () => {
  const files = { 'hack_1.java': { content: 'code' } };
  const manifest = { kinds: { 'hack_1.java': 'code' }, runners: { total: 1 } };
  const gist = withSubmissionAnalytics(files, manifest, { content: 'summary', data: { total: {} } });

  assert.deepEqual(Object.keys(gist.files), [ANALYTICS_FILE, 'hack_1.java']);
  assert.equal(gist.manifest.kinds[ANALYTICS_FILE], ANALYTICS_KIND);
  assert.deepEqual(gist.manifest.analytics, { total: {} });
  assert.deepEqual(gist.manifest.runners, { total: 1 });
  assert.deepEqual(Object.keys(files), ['hack_1.java']);
  assert.equal(manifest.kinds[ANALYTICS_FILE], undefined);
});

test('the school calendar on the page is read from the YAML field names', () => {
  const doc = fakeDocument({ school_year: '2026-2027', weeks: { 4: { monday: '2026-09-07', friday: '2026-09-11', holiday_adjustment: 'tuesday', skip_week: false } } });
  assert.deepEqual(readSchoolCalendar(doc), {
    schoolYear: '2026-2027',
    weeks: { 4: { monday: '2026-09-07', friday: '2026-09-11', holidays: undefined, holidayAdjustment: 'tuesday', skipWeek: false } },
  });
  assert.equal(readSchoolCalendar(fakeDocument(null)), null);
});

test('building the file asks Spring for the padded range and summarizes it', async (t) => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(url);
    return { ok: true, json: async () => [row('2026-12-17', { seconds: 120, runs: 2, scroll: 80 })] };
  });
  const { content, data } = await buildSubmissionAnalytics({
    javaURI: 'http://localhost:8585',
    fetchOptions: { credentials: 'include' },
    lessonPath: LESSON,
    now: new Date(2026, 11, 17, 12),
    doc: fakeDocument(null),
  });

  assert.deepEqual(requests, ['http://localhost:8585/api/ocs-analytics/user/range?start=2026-12-10&end=2026-12-18']);
  assert.match(content, /This lesson  2m      max scroll 80%/);
  assert.equal(data.total.codeRuns, 2);
});

test('when Spring refuses, the file says analytics are unavailable instead of failing the submission', async (t) => {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 401 }));
  const { content, data } = await buildSubmissionAnalytics({
    javaURI: 'http://localhost:8585', fetchOptions: {}, lessonPath: LESSON, now: new Date(2026, 11, 17, 12), doc: fakeDocument(null),
  });

  assert.equal(content, 'ANALYTICS (NOT GRADED)\nUnavailable: OCS Analytics answered 401\n');
  assert.equal(data, null);
});

function fakeDocument(calendar) {
  return {
    getElementById: (id) => (id === SCHOOL_CALENDAR_ID && calendar ? { textContent: JSON.stringify(calendar) } : null),
  };
}
