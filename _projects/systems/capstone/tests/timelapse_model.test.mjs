// TimelapseModel (js/timelapse-model.js): built in public, a team's commits week by week (docs/github-
// showcase.md). Spring answers a team's history (GET /api/github/timelapse/{groupId}: weeks as {start,
// commits}) and a classroom TV's slide (the feed's "timelapse" section: weeks as counts from `from`); both
// read into the same shape. The bars are each week over the busiest one, the dates are the school's
// calendar days, and the moves add up to under a second with nothing that loops.
import assert from 'node:assert/strict';
import test from 'node:test';

import { TimelapseModel } from '../js/timelapse-model.js';
import { readData } from './showcase_fixtures.mjs';

const TEAM = {
  groupId: 7, team: 'OCS Comm and Cap', since: '2026-09-02', from: '2026-08-31',
  weeks: [{ start: '2026-08-31', commits: 4 }, { start: '2026-09-07', commits: 0 }, { start: '2026-09-14', commits: 16 }, { start: '2026-09-21', commits: 8 }],
  commits: 28, merged: 5, partial: false, asOf: '2026-12-17T18:40:00Z', stale: false,
};

test('a team\'s history reads into weeks with their Mondays, its totals and whether it is a last copy', () => {
  const read = TimelapseModel.read(TEAM);
  assert.equal(read.team, 'OCS Comm and Cap');
  assert.equal(read.since, '2026-09-02');
  assert.deepEqual(read.weeks.map(week => week.start), ['2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21']);
  assert.deepEqual(read.weeks.map(week => week.commits), [4, 0, 16, 8]);
  assert.equal(read.commits, 28);
  assert.equal(read.merged, 5);
  assert.equal(read.stale, false);
  assert.equal(TimelapseModel.read({ ...TEAM, stale: true }).stale, true);
});

test('the TV\'s counts read the same way: week i starts i weeks after `from`, across a month and a year', () => {
  const read = TimelapseModel.read({ team: 'Jarvis3000', since: '2026-12-20', from: '2026-12-14', weeks: [1, 2, 3, 0], commits: 6, merged: 1 });
  assert.deepEqual(read.weeks.map(week => week.start), ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04']);
  assert.deepEqual(read.weeks.map(week => week.commits), [1, 2, 3, 0]);
});

test('anything that isn\'t a history reads as nothing', () => {
  [null, 'x', {}, { ...TEAM, since: 'Sep 2' }, { ...TEAM, weeks: 'many' }, { ...TEAM, weeks: [{ start: 'later', commits: 2 }] },
    { ...TEAM, weeks: [-1] }, { ...TEAM, commits: -3 }].forEach(raw => assert.equal(TimelapseModel.read(raw), null, JSON.stringify(raw)));
  assert.equal(TimelapseModel.read({ ...TEAM, weeks: Array.from({ length: 61 }, () => 1) }).weeks.length, 60, 'the newest 60 weeks at most');
});

test('each bar is its week over the busiest week; an empty term is all zeros, never a division by zero', () => {
  assert.deepEqual(TimelapseModel.bars(TimelapseModel.read(TEAM).weeks).map(bar => bar.value), [0.25, 0, 1, 0.5]);
  assert.deepEqual(TimelapseModel.bars([{ start: '2026-09-07', commits: 0 }]).map(bar => bar.value), [0]);
  assert.deepEqual(TimelapseModel.bars([]), []);
});

test('dates are the calendar day wherever the TV is: "Sep 2", never the day before', () => {
  assert.equal(TimelapseModel.label('2026-09-02', { locale: 'en-US' }), 'Sep 2');
  assert.equal(TimelapseModel.label('2027-01-04', { locale: 'en-US' }), 'Jan 4');
});

test('the words: the totals, the chart\'s name and each bar\'s, from the slide\'s registry file', () => {
  const words = readData('display_modules/timelapse').text;
  const read = TimelapseModel.read(TEAM);
  assert.deepEqual(TimelapseModel.words(read, words, { locale: 'en-US' }), {
    commits: 'Commits since Sep 2',
    merged: 'Pull requests merged',
    chart: 'Commits per week since Sep 2',
    first: 'Aug 31',
    last: 'Sep 21',
  });
  assert.equal(TimelapseModel.barLabel(read.weeks[2], words, { locale: 'en-US' }), '16 in the week of Sep 14');
});

test('a slide shows the teams that have commits, in the order Spring sent them', () => {
  const feed = {
    kind: 'paired',
    sections: {
      timelapse: {
        teams: [
          { team: 'Jarvis3000', since: '2026-09-02', from: '2026-08-31', weeks: [3, 4], commits: 7, merged: 2 },
          { team: 'OCS Presence', since: '2026-09-02', from: '2026-08-31', weeks: [0, 0], commits: 0, merged: 0 },
          { team: 'OCS Comm and Cap', since: '2026-09-02', from: '2026-08-31', weeks: [9, 1], commits: 10, merged: 3 },
          { team: '', since: '2026-09-02', from: '2026-08-31', weeks: [1], commits: 1, merged: 0 },
        ],
      },
    },
  };
  assert.deepEqual(TimelapseModel.slideTeams(feed).map(team => team.team), ['Jarvis3000', 'OCS Comm and Cap'],
    'a team with nothing yet isn\'t put on the classroom\'s screen');
  assert.deepEqual(TimelapseModel.slideTeams({ kind: 'paired', sections: {} }), []);
  assert.deepEqual(TimelapseModel.slideTeams({ kind: 'idle' }), []);
});

test('the bars land in one move under a second, then the totals flap once, and nothing loops', () => {
  const { enter, land, flap } = TimelapseModel.BEATS;
  assert.equal(land[0], 0);
  assert.ok(land[1] < 1000, `the bars land for ${land[1]}ms`);
  assert.equal(flap[0], land[0] + land[1], 'the totals turn over as the bars finish');
  assert.equal(enter, 200, 'a TV slide comes in with the grammar\'s ocs__enter ($transition-base) before its chart starts');
  assert.ok(enter + flap[0] + flap[1] < 1200, `a slide moves for ${enter + flap[0] + flap[1]}ms, then holds still`);
  assert.deepEqual(TimelapseModel.beats({ reduced: false }), { land: true, flap: true });
  assert.deepEqual(TimelapseModel.beats({ reduced: true }), { land: false, flap: false });
});

test('the rotation: the idle board, then the next team, each in turn', () => {
  assert.equal(TimelapseModel.next(-1, 3), 0);
  assert.equal(TimelapseModel.next(0, 3), 1);
  assert.equal(TimelapseModel.next(2, 3), 0);
  assert.equal(TimelapseModel.next(5, 2), 0, 'a list that shrank starts again');
  assert.equal(TimelapseModel.seconds(20, { least: 5, most: 120, fallback: 20 }), 20);
  assert.equal(TimelapseModel.seconds('x', { least: 5, most: 120, fallback: 20 }), 20);
  assert.equal(TimelapseModel.seconds(1, { least: 5, most: 120, fallback: 20 }), 5);
});
