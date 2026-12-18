// The agenda's Next steps as GitHub issues (CallAgendaIssues): once the minutes are posted, each Next
// steps line reads "Not on GitHub yet · Open as issue", opening GitHub's filled-in new-issue page that
// the student submits. The key, body and link are the team room's (tests/fixtures/action_issues.json).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { CallAgendaIssues } from '../js/call-agenda-issues.js';
import { CallsApi } from '../js/calls-api.js';
import { CONFIG, answer, readRegistry, scriptedFetch } from './helpers.mjs';

const SHARED = JSON.parse(readFileSync(new URL('./fixtures/action_issues.json', import.meta.url), 'utf8'));
const ISSUE = SHARED.issue;
const ENTRY = readRegistry().call_panels.find((item) => item.id === 'agenda').entry;
const WORDS = ENTRY.text;
const XSS = '<img src=x onerror=alert(1)>';
const MINUTES = `[[minutes]]\nWins: the demo ran\nDecisions: use sockets\nBlockers: none\nNext steps: Write the socket test\nNext steps: Ask Rory about RSVPs\nNext steps: ${XSS}`;
const chat = (message = MINUTES) => [
  { id: '40', author: 'Ada Lovelace', author_uid: 'ada', message: '[[ask]] How do we test the socket?', date: '2026-12-17T19:30:00Z' },
  { id: ISSUE.recordId, author: 'Ada Lovelace', author_uid: 'ada', message, date: ISSUE.date },
];
const settings = (values = { github: true, githubBrief: true }) => ({ value: (key) => values[key] });

function mount({ message = MINUTES, repo = () => answer(200, { groupId: ISSUE.groupId, repo: ISSUE.repo, stale: false }), teams = [{ group: 'OCS Comm and Cap', url: ISSUE.teamUrl }], values } = {}) {
  installFakeDom();
  const { fetch, calls } = scriptedFetch(CONFIG.javaURI, (method, path) => {
    if (method === 'GET' && path === `/api/groups/chat/${ISSUE.groupId}/messages`) return answer(200, chat(message));
    if (method === 'GET' && path === `/api/github/repo/${ISSUE.groupId}`) return repo();
    return answer(404, { reason: 'NOT_FOUND' });
  });
  const siteAsked = [];
  const context = {
    api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch }),
    room: { id: 41, purpose: 'board', contextType: 'GROUP', contextKey: String(ISSUE.groupId), title: 'OCS Comm and Cap' },
    settings: settings(values),
    records: { RecordMarkers },
    links: { teams: '/capstone/teams.json' },
    siteFetch: async (url) => { siteAsked.push(url); return answer(200, teams); },
    origin: ISSUE.origin,
    baseurl: ISSUE.baseurl,
    reason: () => null,
    warn: () => {},
  };
  const issues = new CallAgendaIssues({ context, words: WORDS, label: 'Next steps', timeZone: ISSUE.timeZone, now: () => Date.parse(ISSUE.date) + 60_000 });
  return { issues, calls, siteAsked };
}

const rows = (issues) => issues.element.querySelectorAll('li');
const shown = (node) => node.textContent.replace(/\s+/g, ' ').trim();

test('the agenda builds a line\'s key, body and link exactly as the team room does', async () => {
  for (const { recordId, index, text, key } of SHARED.keys) {
    assert.equal(await CallAgendaIssues.key(recordId, index, text), key);
  }
  const link = CallAgendaIssues.recordLink({ origin: ISSUE.origin, baseurl: ISSUE.baseurl, teamUrl: ISSUE.teamUrl, recordId: ISSUE.recordId });
  assert.equal(link, ISSUE.link);
  const body = CallAgendaIssues.body({ template: ISSUE.template, date: new Date(ISSUE.date), link, groupId: ISSUE.groupId, key: ISSUE.key, timeZone: ISSUE.timeZone });
  assert.equal(body, ISSUE.body);
  assert.equal(CallAgendaIssues.url(ISSUE.repo, { title: ISSUE.text, body }), ISSUE.url);
  assert.equal(WORDS.issue_body, ISSUE.template, 'the agenda\'s words are the team room\'s');
});

test('a title is the line cut to 256 characters as a person counts them, and a bad repo gives no link', () => {
  const long = '🙂'.repeat(300);
  assert.equal([...CallAgendaIssues.title(long)].length, 256);
  assert.equal(CallAgendaIssues.url('not a repo', { title: 'x', body: 'y' }), null);
  assert.equal(CallAgendaIssues.url('../evil', { title: 'x', body: 'y' }), null);
});

test('after the minutes are posted, each Next steps line opens GitHub\'s filled-in page in a new tab', async () => {
  const { issues } = mount();
  assert.equal(issues.element.hidden, true, 'nothing shows before the minutes are posted');
  await issues.posted();
  assert.equal(issues.element.hidden, false);
  assert.equal(rows(issues).length, 3, 'one row per Next steps line');
  const first = rows(issues)[0];
  assert.equal(first.dataset.state, 'missing');
  assert.equal(shown(first), `Write the socket test · ${WORDS.not_on_github} · ${WORDS.open_as_issue}`);
  const link = first.querySelector('a');
  assert.equal(link.getAttribute('href'), ISSUE.url);
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(link.getAttribute('aria-label'), 'Open “Write the socket test” as a GitHub issue');
  assert.equal(issues.element.querySelector('h4').textContent, WORDS.issues_title);
});

test('a line\'s markup stays words on the page and in the link', async () => {
  const { issues } = mount();
  await issues.posted();
  const evil = rows(issues)[2];
  assert.ok(shown(evil).startsWith(XSS));
  assert.equal(issues.element.querySelectorAll('img').length, 0);
  assert.equal(new URL(evil.querySelector('a').getAttribute('href')).searchParams.get('title'), XSS);
});

test('a team without a team room links its minutes in Messages', async () => {
  const { issues } = mount({ teams: [] });
  await issues.posted();
  const body = new URL(rows(issues)[0].querySelector('a').getAttribute('href')).searchParams.get('body');
  assert.ok(body.startsWith(`From the mentor call on Dec 17: ${ISSUE.origin}/dm?group=${ISSUE.groupId}&message=${ISSUE.recordId}\n\n`), body);
  assert.ok(body.endsWith(`<!-- ocs-action:${ISSUE.groupId}:${ISSUE.key} -->`));
});

test('without a repo one line says where to set it', async () => {
  const { issues } = mount({ repo: () => answer(404, { reason: 'GITHUB_NO_REPO' }) });
  await issues.posted();
  assert.equal(rows(issues).length, 1);
  assert.equal(rows(issues)[0].dataset.state, 'no-repo');
  assert.equal(shown(rows(issues)[0]), WORDS.issues_no_repo);
});

test('with GitHub or the brief off, or minutes without Next steps, nothing is asked or shown', async () => {
  for (const options of [{ values: { github: false, githubBrief: true } }, { values: { github: true, githubBrief: false } }]) {
    const { issues, calls } = mount(options);
    await issues.posted();
    assert.equal(issues.element.hidden, true);
    assert.deepEqual(calls, []);
  }
  const { issues, calls } = mount({ message: '[[minutes]]\nWins: the demo ran' });
  await issues.posted();
  assert.equal(issues.element.hidden, true);
  assert.ok(!calls.some((call) => call.path.startsWith('/api/github/')), 'the repo isn\'t asked for minutes without Next steps');
});

test('when the repo can\'t be read the agenda says to open them from the team room', async () => {
  const { issues } = mount({ repo: () => answer(503, { reason: 'GITHUB_UNREACHABLE' }, { 'Retry-After': '60' }) });
  await issues.posted();
  assert.equal(issues.element.hidden, false);
  assert.equal(shown(issues.element.querySelector('[data-call="agenda-issues-failed"]')), WORDS.issues_failed);
  issues.destroy();
  await settle();
});

test('the lines are the grammar\'s timeline list, which draws no bullets', async () => {
  const { issues } = mount();
  await issues.posted();
  const list = issues.element.querySelector('ul');
  assert.deepEqual(list.className.split(' ').sort(), ['ocs__tree', 'ocs__tree--timeline']);
});
