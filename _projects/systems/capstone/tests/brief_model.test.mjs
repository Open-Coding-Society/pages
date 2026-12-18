// BriefModel (js/brief-model.js): the brief Spring answers (GET /api/github/brief/{groupId}) read into the
// lobby's four chapters, the states a read can end in, and the people behind the commits.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { BriefModel } from '../js/brief-model.js';
import { GitHubBriefError } from '../js/github-brief.js';

const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const WORDS = {
  shipped: 'Shipped', in_review: 'In review', from_last_time: 'From last time', checks: 'Checks',
  merged_none: 'Nothing merged', commits_one: '1 commit', commits: '{count} commits',
  waiting_none: 'Nothing waiting', actions_none: 'No action items yet', actions_of: '{closed} of {total}', actions_closed: 'closed',
  day_one: '1 day', days: '{days} days', today: 'Today',
  checks_passing: 'Passing', checks_failing: 'Failing', checks_pending: 'Running', checks_none: 'None',
  issue_open: 'open', issue_closed: 'closed',
};

test('a brief reads as four chapters in order, each with its figure and its links', () => {
  const chapters = BriefModel.chapters(fixture('github_brief'), WORDS);
  assert.deepEqual(chapters.map(chapter => chapter.id), ['shipped', 'review', 'actions', 'checks']);
  const [shipped, review, actions, checks] = chapters;
  assert.equal(shipped.term, 'Shipped');
  assert.equal(shipped.figure, '1');
  assert.equal(shipped.note, '6 commits');
  assert.deepEqual(shipped.items, [{ text: '#9 Login: remember the last course', url: 'https://github.com/ocs-demo/comm-and-cap/pull/9', meta: '', tone: null }]);
  assert.equal(review.figure, '1');
  assert.deepEqual(review.items, [{ text: '#7 Socket: reconnect after sleep', url: 'https://github.com/ocs-demo/comm-and-cap/pull/7', meta: '16 days', tone: null }]);
  assert.equal(actions.figure, '1 of 2');
  assert.equal(actions.note, 'closed');
  assert.deepEqual(actions.items.map(item => [item.text, item.meta, item.tone]), [['#11 Write the socket test', 'open', 'neutral'], ['#12 Ask Rory about RSVPs', 'closed', 'good']]);
  assert.equal(checks.figure, 'Failing');
  assert.equal(checks.tone, 'bad');
  assert.deepEqual(checks.items.map(item => item.text), ['test']);
  const running = BriefModel.chapters({ ...fixture('github_brief_quiet'), checks: { state: 'pending', failing: [] } }, WORDS)[3];
  assert.deepEqual([running.figure, running.tone], ['Running', 'warn'], 'the grammar has no waiting tone of its own: warn is the waiting one');
});

test('the first chapter with something new is the one whose edge grows', () => {
  const chapters = BriefModel.chapters(fixture('github_brief'), WORDS);
  assert.equal(BriefModel.edge(chapters), 'shipped');
  const reviewOnly = { ...fixture('github_brief_quiet'), pulls: { merged: [], opened: [], waiting: [{ number: 7, title: 'x', url: 'https://github.com/o/r/pull/7', days: 4, checks: null }] } };
  assert.equal(BriefModel.edge(BriefModel.chapters(reviewOnly, WORDS)), 'review');
  assert.equal(BriefModel.edge(BriefModel.chapters(fixture('github_brief_quiet'), WORDS)), null);
});

test('one commit and one day read in the singular, and a PR opened today reads Today', () => {
  const brief = { ...fixture('github_brief_quiet'), commits: { count: 1, authors: [], recent: [] }, pulls: { merged: [], opened: [], waiting: [{ number: 3, title: 'A', url: 'https://github.com/o/r/pull/3', days: 1, checks: null }, { number: 4, title: 'B', url: 'https://github.com/o/r/pull/4', days: 0, checks: null }] } };
  const [shipped, review] = BriefModel.chapters(brief, WORDS);
  assert.equal(shipped.note, '1 commit');
  assert.deepEqual(review.items.map(item => item.meta), ['1 day', 'Today']);
});

test('nothing new: the brief is quiet, and an empty one has nothing to show', () => {
  const quiet = fixture('github_brief_quiet');
  assert.equal(BriefModel.isQuiet(quiet), true);
  assert.equal(BriefModel.isEmpty(quiet), true);
  assert.equal(BriefModel.isQuiet(fixture('github_brief')), false);
  const waitingOnly = { ...quiet, pulls: { merged: [], opened: [], waiting: [{ number: 7, title: 'x', url: 'https://github.com/o/r/pull/7', days: 4, checks: null }] } };
  assert.equal(BriefModel.isQuiet(waitingOnly), true);
  assert.equal(BriefModel.isEmpty(waitingOnly), false);
  assert.equal(BriefModel.outcome({ brief: quiet }).state, 'quiet');
  assert.equal(BriefModel.outcome({ brief: fixture('github_brief') }).state, 'filled');
});

test('since names the weekday within a week, else the date', () => {
  const now = () => new Date('2026-12-17T20:00:00Z');
  const options = { now, locale: 'en-US', timeZone: 'America/Los_Angeles' };
  assert.equal(BriefModel.sinceWords('2026-12-15T21:00:00Z', options), 'Tuesday');
  assert.equal(BriefModel.sinceWords('2026-12-02T21:00:00Z', options), 'Dec 2');
  assert.equal(BriefModel.sinceWords('not a date', options), '');
});

test('a busy or unreachable answer with a copy is stale, with the copy and its time', () => {
  const copy = fixture('github_brief');
  const busy = new GitHubBriefError({ status: 503, reason: 'GITHUB_BUSY', retryAfter: 600, copy, asOf: '2026-12-17T17:00:00Z' });
  const outcome = BriefModel.outcome({ error: busy });
  assert.equal(outcome.state, 'stale');
  assert.equal(outcome.reason, 'GITHUB_BUSY');
  assert.equal(outcome.asOf, '2026-12-17T17:00:00Z');
  assert.equal(outcome.brief.repo, 'ocs-demo/comm-and-cap');
  assert.equal(outcome.brief.stale, true);
});

test('a busy answer with no copy fails with its reason, and the other refusals have their own states', () => {
  assert.deepEqual(BriefModel.outcome({ error: new GitHubBriefError({ status: 503, reason: 'GITHUB_BUSY', retryAfter: 60 }) }), { state: 'failed', reason: 'GITHUB_BUSY', brief: null, asOf: null, retryAfter: 60 });
  const state = reason => BriefModel.outcome({ error: new GitHubBriefError({ status: 404, reason }) }).state;
  assert.equal(state('GITHUB_NO_REPO'), 'no-repo');
  assert.equal(state('GITHUB_REPO_PRIVATE'), 'private');
  assert.equal(state('GITHUB_NOT_FOUND'), 'not-found');
  assert.equal(state('GITHUB_OFF'), 'off');
  assert.equal(state('NOT_ON_THE_TEAM'), 'hidden');
  assert.equal(BriefModel.outcome({ error: new GitHubBriefError({ status: 401, reason: null }) }).state, 'hidden');
  assert.equal(BriefModel.outcome({ error: new GitHubBriefError({ status: 0, reason: 'NETWORK' }) }).state, 'failed');
});

test('who has been on what: each login with its count and recent messages, busiest first, no unknown authors', () => {
  const people = BriefModel.people(fixture('github_brief'));
  assert.deepEqual(people.map(person => [person.login, person.count]), [['callstudent1', 4], ['Ada-Codes', 2]]);
  assert.deepEqual(people[0].recent, ['Split the login form into steps', 'Add the RSVP model', 'Fix the socket reconnect']);
  assert.deepEqual(BriefModel.people(fixture('github_brief_quiet')), []);
  const shuffled = { commits: { authors: [{ login: 'zed', count: 1, recent: [] }, { login: 'amy', count: 5, recent: [] }, { login: 'bob', count: 1, recent: [] }] } };
  assert.deepEqual(BriefModel.people(shuffled).map(person => person.login), ['amy', 'bob', 'zed']);
});

test('a brief that is not one Spring could send reads as nothing, never as a crash', () => {
  assert.equal(BriefModel.outcome({ brief: { repo: 'x' } }).state, 'quiet');
  assert.deepEqual(BriefModel.chapters({}, WORDS).map(chapter => chapter.figure), ['0', '0', '0', 'None']);
  assert.deepEqual(BriefModel.people(null), []);
});
