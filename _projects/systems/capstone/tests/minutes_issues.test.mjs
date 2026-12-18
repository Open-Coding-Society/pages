// The minutes on the team room timeline: each Next steps line with its GitHub issue (#12 · closed),
// "Not on GitHub yet · Open as issue" when the brief would have seen one, only "Open as issue" when
// it can't say, one line pointing at the Repo tab when the team has no repo, and nothing at all when
// the GitHub loop is off. The link is the agenda's link (calls' tests/fixtures/action_issues.json).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { ActionIssues } from '../js/action-issues.js';
import { GitHubBrief } from '../js/github-brief.js';
import { MinutesIssues } from '../js/minutes-issues.js';
import { TeamRecords } from '../js/team-records.js';
import { TeamTimeline } from '../js/team-timeline.js';
import { sectionContext, shown } from './team_room_fixtures.mjs';

const yaml = file => JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL(file, import.meta.url))], { encoding: 'utf8' }));
const TEXTS = yaml('../data/team_room_sections/repo.yml').text;
const SHARED = JSON.parse(readFileSync(new URL('../../calls/tests/fixtures/action_issues.json', import.meta.url), 'utf8')).issue;
const BRIEF = JSON.parse(readFileSync(new URL('./fixtures/github_brief.json', import.meta.url), 'utf8'));
const EVIL = '<img src=x onerror=alert(1)>';
const GROUP = 12;
const PAGE = { origin: 'https://pages.example', pathname: '/capstone/2026/comm/' };
const MINUTES = (lines = ['Wins: the demo ran', 'Decisions: use sockets', 'Blockers: none', 'Next steps: Write the socket test',
  'Next steps: Ask Rory about RSVPs', `Next steps: ${EVIL}`]) => `[[minutes]]\n${lines.join('\n')}`;

function respond(status, body) {
  return { ok: status >= 200 && status < 300, status, headers: { get: () => null }, text: async () => (body === undefined ? '' : JSON.stringify(body)) };
}

let made = 0;
/** A minutes entry under a timeline item, with Spring answering repo and brief from `answers`. */
async function mount(answers, { message = MINUTES(), at = SHARED.date, id = SHARED.recordId } = {}) {
  installFakeDom();
  made += 1;
  const javaURI = `https://spring-minutes-${made}.example`;
  const asked = [];
  const fetch = async url => {
    const path = new URL(url).pathname;
    asked.push(path);
    const answer = answers[path.replace(`/api/github/`, '').replace(/\/\d+$/, '')];
    return answer ? answer() : respond(404, { reason: 'NOT_FOUND' });
  };
  const records = TeamRecords.fromMessages([{ id, author: 'Morgan Mentor', message, date: at }], { groupId: GROUP, RecordMarkers });
  const entry = records.entries[0];
  const node = document.createElement('li');
  const issues = new MinutesIssues({
    api: { javaURI, fetchOptions: {}, fetch },
    group: { id: GROUP, name: 'OCS Comm and Cap' },
    textsFor: name => (name === 'repo' ? TEXTS : {}),
    RecordMarkers,
    locale: 'en-US',
    timeZone: SHARED.timeZone,
  }, { location: PAGE });
  issues.attach(node, entry);
  await settle();
  await settle();
  return { node, issues, asked, entry, javaURI };
}

const repoAnswer = (repo = SHARED.repo) => () => respond(200, { groupId: GROUP, repo, languages: ['Java'], stale: false });
const briefAnswer = (actions, extra = {}) => () => respond(200, { ...BRIEF, repo: SHARED.repo, actionsSince: '2026-12-17T17:00:00Z', actions, ...extra });
const issue = (number, state, title = 'Write the socket test') => ({ number, title, state, url: `https://github.com/${SHARED.repo}/issues/${number}` });
const lines = node => node.querySelector('[data-loop="minutes-issues"]')?.querySelectorAll('li') ?? [];
const line = (node, index) => lines(node)[index];

test('a Next steps line with an issue shows its number and state, linked to the issue in a new tab', async () => {
  const { node } = await mount({
    repo: repoAnswer(),
    brief: briefAnswer([{ key: '7e9e71a1f2', issue: issue(13, 'open') }, { key: 'bf4b03479a', issue: issue(12, 'closed', 'Ask Rory about RSVPs') }]),
  });
  assert.equal(lines(node).length, 3, 'one row per Next steps line, nothing for Wins or Blockers');
  const open = line(node, 0);
  assert.equal(open.dataset.state, 'open');
  assert.match(shown(open), /^Write the socket test · #13 · open$/);
  const link = open.querySelector('a');
  assert.equal(link.getAttribute('href'), 'https://github.com/ocs-demo/comm-and-cap/issues/13');
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.ok(open.querySelector('b').classList.contains('ocs__status-pill--neutral'));
  const closed = line(node, 1);
  assert.equal(closed.dataset.state, 'closed');
  assert.match(shown(closed), /#12 · closed$/);
  assert.ok(closed.querySelector('b').classList.contains('ocs__status-pill--good'), 'closed is the good tone');
});

test('a line the brief would have seen without an issue reads Not on GitHub yet, with the agenda\'s own link', async () => {
  const { node } = await mount({ repo: repoAnswer(), brief: briefAnswer([]) });
  const first = line(node, 0);
  assert.equal(first.dataset.state, 'missing');
  assert.equal(shown(first), `Write the socket test · ${TEXTS.not_on_github} · ${TEXTS.open_as_issue}`);
  const link = first.querySelector('[data-loop="open-issue"]');
  assert.equal(link.getAttribute('href'), SHARED.url, 'the same filled-in page the agenda opens');
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(link.getAttribute('aria-label'), 'Open “Write the socket test” as a GitHub issue');
});

test('minutes older than the brief\'s issue read offer Open as issue without saying it isn\'t on GitHub', async () => {
  const { node } = await mount({ repo: repoAnswer(), brief: briefAnswer([], { actionsSince: '2026-12-18T00:00:00Z' }) });
  const first = line(node, 0);
  assert.equal(first.dataset.state, 'unknown');
  assert.equal(shown(first), `Write the socket test · ${TEXTS.open_as_issue}`);
});

test('a stale copy still shows the issues it knew, and claims nothing about the rest', async () => {
  const copy = { ...BRIEF, actionsSince: '2026-12-17T17:00:00Z', actions: [{ key: '7e9e71a1f2', issue: issue(13, 'closed') }] };
  const { node } = await mount({
    repo: repoAnswer(),
    brief: () => respond(503, { reason: 'GITHUB_BUSY', stale: true, asOf: '2026-12-17T20:00:00Z', copy }),
  });
  assert.equal(line(node, 0).dataset.state, 'closed');
  assert.equal(line(node, 1).dataset.state, 'unknown');
});

test('when the brief can\'t be read the lines still open as issues', async () => {
  const { node } = await mount({ repo: repoAnswer(), brief: () => respond(503, { reason: 'GITHUB_UNREACHABLE' }) });
  assert.deepEqual(lines(node).map(item => item.dataset.state), ['unknown', 'unknown', 'unknown']);
});

test('a line\'s words stay words: markup in a Next steps line is never parsed', async () => {
  const { node } = await mount({ repo: repoAnswer(), brief: briefAnswer([]) });
  const evil = line(node, 2);
  assert.ok(shown(evil).startsWith(EVIL));
  assert.equal(node.querySelectorAll('img').length, 0);
  const href = evil.querySelector('[data-loop="open-issue"]').getAttribute('href');
  assert.ok(href.startsWith('https://github.com/ocs-demo/comm-and-cap/issues/new?title='), href);
  assert.equal(new URL(href).searchParams.get('title'), EVIL, 'GitHub gets the line as its title, encoded');
});

test('without a repo the minutes say once where to set it, and the brief isn\'t asked', async () => {
  const { node, asked } = await mount({ repo: () => respond(404, { reason: 'GITHUB_NO_REPO' }) });
  assert.equal(lines(node).length, 1);
  const only = line(node, 0);
  assert.equal(only.dataset.state, 'no-repo');
  assert.match(shown(only), new RegExp(`^${TEXTS.issues_no_repo}`));
  assert.equal(only.querySelector('a').getAttribute('href'), '#team-room-repo-title');
  assert.ok(!asked.some(path => path.includes('/brief/')), asked.join(' '));
});

test('when the GitHub loop is off, or the viewer can\'t read it, the minutes stay as they were', async () => {
  for (const answers of [
    { repo: () => respond(404, { reason: 'GITHUB_OFF' }) },
    { repo: () => respond(401, null) },
    { repo: repoAnswer(), brief: () => respond(404, { reason: 'GITHUB_OFF' }) },
  ]) {
    const { node } = await mount(answers);
    assert.equal(node.querySelector('[data-loop="minutes-issues"]'), null);
  }
});

test('minutes without Next steps ask Spring nothing', async () => {
  const { node, asked } = await mount({ repo: repoAnswer(), brief: briefAnswer([]) }, { message: MINUTES(['Wins: the demo ran']) });
  assert.equal(node.querySelector('[data-loop="minutes-issues"]'), null);
  assert.deepEqual(asked, []);
});

test('a repo saved on the Repo tab draws the lines again for the new repo', async () => {
  let repo = SHARED.repo;
  const { node, issues, javaURI } = await mount({
    repo: () => respond(200, { groupId: GROUP, repo, languages: [], stale: false }),
    brief: () => respond(200, { ...BRIEF, repo, actionsSince: '2026-12-17T17:00:00Z', actions: [] }),
  });
  repo = 'ocs-demo/planner';
  // As the Repo tab does after a save: forget what this page read, then say the repo changed.
  GitHubBrief.forget({ javaURI }, GROUP);
  GitHubBrief.forgetBrief({ javaURI }, GROUP);
  globalThis.window.dispatchEvent(fakeEvent('team-room:repo', { detail: { groupId: GROUP, repo } }));
  await settle();
  await settle();
  const href = line(node, 0).querySelector('[data-loop="open-issue"]').getAttribute('href');
  assert.ok(href.startsWith('https://github.com/ocs-demo/planner/issues/new?'), href);
  issues.destroy();
  assert.equal(globalThis.window.listenerCount('team-room:repo'), 0);
});

test('the team room timeline puts the lines under its minutes entry', async () => {
  installFakeDom();
  const javaURI = 'https://spring-minutes-timeline.example';
  const fetch = async url => {
    const path = new URL(url).pathname;
    if (path === `/api/github/repo/${GROUP}`) return repoAnswer()();
    if (path === `/api/github/brief/${GROUP}`) return briefAnswer([{ key: '7e9e71a1f2', issue: issue(13, 'open') }])();
    return respond(404, null);
  };
  const slot = document.createElement('div');
  const context = sectionContext('timeline', {
    group: { id: GROUP, name: 'OCS Comm and Cap', members: [] },
    api: { javaURI, fetchOptions: {}, fetch, request: async () => ({ ok: false, status: 404, data: null }) },
    textsFor: name => (name === 'repo' ? TEXTS : sectionContext(name).texts),
    headerSlots: [],
    markSeen: () => {},
    location: PAGE,
  });
  const timeline = TeamTimeline.mount(slot, context);
  const records = TeamRecords.fromMessages([{ id: 41, author: 'Morgan Mentor', message: MINUTES(), date: SHARED.date }], { groupId: GROUP, RecordMarkers });
  timeline.update({ records, seen: new Date(SHARED.date), phone: false });
  await settle();
  await settle();
  const minutes = slot.querySelectorAll('li.ocs__tree-item').find(item => item.dataset.record === 'minutes');
  assert.ok(minutes, 'the minutes entry is drawn');
  assert.equal(line(minutes, 0).dataset.state, 'open');
  assert.equal(new URL(line(minutes, 1).querySelector('[data-loop="open-issue"]').getAttribute('href')).searchParams.get('title'), 'Ask Rory about RSVPs');
  timeline.destroy();
  assert.equal(globalThis.window.listenerCount('team-room:repo'), 0, 'destroy lets go of the repo event');
});

test('the shared fixture\'s keys are what a Next steps line hashes to', async () => {
  assert.equal(await ActionIssues.key(SHARED.recordId, SHARED.index, SHARED.text), SHARED.key);
});

test('the lines are the grammar\'s timeline list, which draws no bullets beside the entry\'s own', async () => {
  const { node } = await mount({ repo: repoAnswer(), brief: briefAnswer([]) });
  const list = node.querySelector('[data-loop="minutes-issues"]');
  assert.deepEqual(list.className.split(' ').sort(), ['ocs__enter', 'ocs__tree', 'ocs__tree--timeline']);
});
