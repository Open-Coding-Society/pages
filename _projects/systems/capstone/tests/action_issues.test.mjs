// ActionIssues (js/action-issues.js): a minutes' Next steps line as a GitHub issue the team files itself.
// The key, body and link come from calls' tests/fixtures/action_issues.json, which calls' agenda reads too, so a
// line is the same issue wherever it shows.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ActionIssues } from '../js/action-issues.js';

const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const shared = JSON.parse(readFileSync(new URL('../../calls/tests/fixtures/action_issues.json', import.meta.url), 'utf8'));

test('a line\'s key is the first 10 hex of SHA-256 of record id, index and text, the same every time', async () => {
  for (const { recordId, index, text, key } of shared.keys) {
    assert.equal(await ActionIssues.key(recordId, index, text), key);
    assert.equal(await ActionIssues.key(recordId, index, text), key, 'a second view computes the same key');
  }
  assert.notEqual(await ActionIssues.key('41', 3, 'Write the socket test'), await ActionIssues.key('41', 4, 'Write the socket test'));
});

test('the body links the record and carries the marker, and names nobody', () => {
  const { issue } = shared;
  const body = ActionIssues.body({ template: issue.template, date: new Date(issue.date), link: issue.link, groupId: issue.groupId, key: issue.key, timeZone: issue.timeZone });
  assert.equal(body, issue.body);
  assert.match(body, /^From the mentor call on Dec 17: https:\/\/\S+\n\n<!-- ocs-action:12:[0-9a-f]{10} -->$/);
});

test('the new-issue link is GitHub\'s own page with the title and body encoded', () => {
  const { issue } = shared;
  assert.equal(ActionIssues.url(issue.repo, { title: issue.text, body: issue.body }), issue.url);
  const odd = ActionIssues.url('ocs-demo/comm-and-cap', { title: 'a&b=c #1 ?x', body: '' });
  assert.equal(new URL(odd).searchParams.get('title'), 'a&b=c #1 ?x');
  assert.equal(new URL(odd).origin, 'https://github.com');
  assert.equal(new URL(odd).pathname, '/ocs-demo/comm-and-cap/issues/new');
});

test('only a real owner/name repo gets a link', () => {
  ['', 'ocs-demo', '../x/y', 'ocs-demo/comm-and-cap/extra', 'https://github.com/ocs-demo/x', 'o/..', 'javascript:alert(1)/x', null]
    .forEach(repo => assert.equal(ActionIssues.url(repo, { title: 't', body: 'b' }), null, String(repo)));
});

test('a title is the line cut to 256 characters, counted as characters a person sees', () => {
  assert.equal(ActionIssues.title('x'.repeat(300)).length, 256);
  const emoji = '🙂'.repeat(300);
  assert.equal([...ActionIssues.title(emoji)].length, 256);
  assert.equal(ActionIssues.title('  Ship the login  '), 'Ship the login');
});

test('the record link lands on the timeline entry on the team\'s page', () => {
  const { issue } = shared;
  assert.equal(ActionIssues.recordLink({ origin: issue.origin, baseurl: issue.baseurl, teamUrl: issue.teamUrl, recordId: issue.recordId }), issue.link);
  assert.equal(ActionIssues.recordLink({ origin: 'https://pages.example', baseurl: '/site', teamUrl: '/capstone/x/', recordId: '7' }), 'https://pages.example/site/capstone/x/#team-record-7');
  assert.equal(ActionIssues.recordLink({ origin: 'https://pages.example', baseurl: '', teamUrl: 'https://evil.example/x', recordId: '7' }), null);
});

test('Next steps are the lines under that label, with their index among all the minutes\' lines', () => {
  const lines = [{ label: 'Wins', text: 'Login works' }, { label: 'Next steps', text: 'Write the socket test' }, { label: '', text: 'loose words' }, { label: 'Next steps', text: 'Ask Rory' }];
  assert.deepEqual(ActionIssues.nextSteps(lines, 'Next steps'), [{ index: 1, text: 'Write the socket test' }, { index: 3, text: 'Ask Rory' }]);
  assert.deepEqual(ActionIssues.nextSteps(lines, 'Asks'), []);
});

test('the brief\'s actions map keys to issues, and an issue reads as its chip', () => {
  const issues = ActionIssues.byKey(fixture('github_brief').actions);
  assert.equal(issues.get('a1b2c3d4e5').number, 11);
  assert.equal(issues.get('5e6f7a8b9c').state, 'closed');
  assert.equal(issues.get('nope'), undefined);
  const words = { chip: '#{number} · {state}', issue_open: 'open', issue_closed: 'closed' };
  assert.deepEqual(ActionIssues.chip(issues.get('a1b2c3d4e5'), words), { text: '#11 · open', tone: 'neutral' });
  assert.deepEqual(ActionIssues.chip(issues.get('5e6f7a8b9c'), words), { text: '#12 · closed', tone: 'good' });
  assert.equal(ActionIssues.byKey([{ key: 'BAD', issue: {} }, null]).size, 0);
});

test('the marker is the HTML comment Spring scans for', () => {
  assert.equal(ActionIssues.marker(12, '7e9e71a1f2'), '<!-- ocs-action:12:7e9e71a1f2 -->');
  assert.throws(() => ActionIssues.marker(12, 'not-hex'));
  assert.throws(() => ActionIssues.marker(0, '7e9e71a1f2'));
});
