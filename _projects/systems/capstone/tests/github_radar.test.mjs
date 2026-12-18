// GitHubRadar (js/github-radar.js): the mentor lounge's Waiting on you. Spring answers every open pull
// request in the mentor's teams that asks anyone for a review or carries the label; the page keeps the
// ones that ask for this mentor's login (kept in this browser only) or carry the label, oldest first.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { GitHubRadar } from '../js/github-radar.js';

installFakeDom();

const radar = JSON.parse(readFileSync(new URL('./fixtures/github_radar.json', import.meta.url), 'utf8'));

test('the rows that ask for this login (any case) or carry the label, oldest first', () => {
  assert.deepEqual(GitHubRadar.rows(radar, 'callmentor').map(row => row.number), [7, 4]);
  assert.deepEqual(GitHubRadar.rows(radar, 'CALLMENTOR').map(row => row.number), [7, 4]);
  assert.deepEqual(GitHubRadar.rows(radar, 'another-mentor').map(row => row.number), [8, 4]);
});

test('without a login only the labelled rows show', () => {
  assert.deepEqual(GitHubRadar.rows(radar, null).map(row => row.number), [4]);
});

test('nothing waiting is an empty list, whatever Spring sent', () => {
  assert.deepEqual(GitHubRadar.rows({ ...radar, rows: [] }, 'callmentor'), []);
  assert.deepEqual(GitHubRadar.rows(null, 'callmentor'), []);
  assert.deepEqual(GitHubRadar.rows({ rows: [null, { number: 'x' }] }, 'callmentor'), []);
});

test('the login: one set on the lounge, else the uid when it is login-shaped', () => {
  assert.equal(GitHubRadar.loginFor('callmentor', null), 'callmentor');
  assert.equal(GitHubRadar.loginFor('mentor@school.org', null), null);
  assert.equal(GitHubRadar.loginFor('callmentor', 'Rory-Codes'), 'Rory-Codes');
  assert.equal(GitHubRadar.loginFor('callmentor', 'bad login'), 'callmentor');
});

test('an age reads Today, 1 day or the days', () => {
  const words = { age_new: 'Today', age_one: '1 day', age: '{days} days' };
  assert.deepEqual([0, 1, 16].map(days => GitHubRadar.age(days, words)), ['Today', '1 day', '16 days']);
});

test('the walk link asks for the team\'s board call with the pull request to walk through', () => {
  const row = radar.rows[1];
  const url = new URL(GitHubRadar.walkHref(row, '/site'), 'https://pages.example');
  assert.equal(url.pathname, '/site/calls/');
  assert.equal(url.searchParams.get('group'), '12');
  assert.equal(url.searchParams.get('purpose'), 'board');
  assert.equal(url.searchParams.get('walk'), 'https://github.com/ocs-demo/comm-and-cap/pull/7');
  assert.equal(GitHubRadar.walkHref({ ...row, url: 'https://evil.example/pull/7' }, ''), null);
});

test('titles, team names and checks go in as text', () => {
  const words = { open: 'Open on GitHub', walk: 'Walk through it in a call', walk_label: 'Walk {team} through #{number}', asked_you: 'Asks you', labeled: '{label}', age_new: 'Today', age_one: '1 day', age: '{days} days', checks_passing: 'Checks passing', checks_failing: 'Checks failing', checks_pending: 'Checks running', checks_none: 'No checks' };
  const evil = { ...radar.rows[1], title: '<img src=x onerror=alert(1)>', team: '<b>team</b>' };
  const row = GitHubRadar.rowNode(evil, { words, login: 'callmentor', label: 'mentor-review', baseurl: '' });
  assert.equal(row.querySelectorAll('img').length, 0);
  assert.equal(row.querySelectorAll('b').filter?.(node => node.textContent === 'team')?.length ?? 0, 0);
  assert.ok(row.textContent.includes('<img src=x onerror=alert(1)>'));
  const running = GitHubRadar.rowNode({ ...radar.rows[1], checks: { state: 'pending', failing: [] } }, { words, login: 'callmentor', label: 'mentor-review', baseurl: '' });
  assert.equal(running.querySelector('[data-loop="radar-checks"]').className, 'ocs__status-pill ocs__status-pill--warn');
});
