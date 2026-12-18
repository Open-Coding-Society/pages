// GitHubBrief (js/github-brief.js): the GitHub loop's reads from Spring. A refusal keeps Spring's reason, its
// Retry-After and, when GitHub was busy or out of reach, the copy Spring kept (GitHubExceptionHandler).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { GitHubBrief, GitHubBriefError } from '../js/github-brief.js';

const brief = JSON.parse(readFileSync(new URL('./fixtures/github_brief.json', import.meta.url), 'utf8'));

function answer(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: name => headers[name] ?? null },
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  };
}

function recorder(respond) {
  const asked = [];
  const fetch = async (url, init) => {
    asked.push({ url, init });
    return respond(url, init);
  };
  return { asked, fetch };
}

test('a connection comes from a CallsApi, a TeamGroupApi or the page\'s own values, and needs Spring', async () => {
  const sent = [];
  const calls = GitHubBrief.connection({ javaURI: 'https://spring.example/', fetchOptions: { credentials: 'include' }, send: (url, init) => sent.push(['send', url, init]) });
  assert.equal(calls.javaURI, 'https://spring.example');
  await calls.fetch('u', {});
  const team = GitHubBrief.connection({ javaURI: 'https://spring.example', fetch: url => sent.push(['fetch', url]) });
  await team.fetch('v', {});
  assert.deepEqual(sent.map(entry => entry[0]), ['send', 'fetch']);
  assert.deepEqual(team.fetchOptions, {});
  assert.equal(GitHubBrief.connection({ javaURI: '' }), null);
  assert.equal(GitHubBrief.connection(null), null);
});

test('a read asks Spring\'s route with the page\'s fetch options, never GitHub', async () => {
  const { asked, fetch } = recorder(() => answer(200, brief));
  const connection = { javaURI: 'https://spring.example', fetchOptions: { credentials: 'include', headers: { 'X-Origin': 'client' } }, fetch };
  assert.deepEqual(await GitHubBrief.read(connection, 12, { since: '2026-12-10T00:00:00.000Z' }), brief);
  assert.equal(asked[0].url, 'https://spring.example/api/github/brief/12?since=2026-12-10T00%3A00%3A00.000Z');
  assert.equal(asked[0].init.method, 'GET');
  assert.equal(asked[0].init.credentials, 'include');
  assert.deepEqual(asked[0].init.headers, { 'X-Origin': 'client' });
  await GitHubBrief.read(connection, '12');
  assert.equal(asked[1].url, 'https://spring.example/api/github/brief/12');
  await GitHubBrief.radar(connection, { background: true });
  assert.equal(asked[2].url, 'https://spring.example/api/github/radar?background=true');
});

test('only a whole group id and a route under /api/github are asked', async () => {
  const { asked, fetch } = recorder(() => answer(200, {}));
  const connection = { javaURI: 'https://spring.example', fetchOptions: {}, fetch };
  ['../1', '0', '-3', '1.5', 'abc', null].forEach(id => assert.throws(() => GitHubBrief.read(connection, id), TypeError, String(id)));
  assert.throws(() => GitHubBrief.url('https://spring.example', '/../person'), TypeError);
  assert.throws(() => GitHubBrief.url('https://spring.example', 'https://evil.example/x'), TypeError);
  assert.equal(asked.length, 0);
});

test('a busy answer with a copy keeps the reason, Retry-After, the copy and its time', async () => {
  const { fetch } = recorder(() => answer(503, { reason: 'GITHUB_BUSY', stale: true, asOf: '2026-12-17T17:00:00Z', copy: brief }, { 'Retry-After': '600' }));
  const error = await GitHubBrief.read({ javaURI: 'https://spring.example', fetchOptions: {}, fetch }, 12).catch(caught => caught);
  assert.ok(error instanceof GitHubBriefError);
  assert.equal(error.status, 503);
  assert.equal(error.reason, 'GITHUB_BUSY');
  assert.equal(error.retryAfter, 600);
  assert.equal(error.copy.repo, 'ocs-demo/comm-and-cap');
  assert.equal(error.asOf, '2026-12-17T17:00:00Z');
});

test('a refusal without a copy has its reason only; a dropped connection reads as NETWORK', async () => {
  const refused = recorder(() => answer(404, { reason: 'GITHUB_NO_REPO' }));
  const error = await GitHubBrief.read({ javaURI: 'https://s', fetchOptions: {}, fetch: refused.fetch }, 12).catch(caught => caught);
  assert.deepEqual([error.status, error.reason, error.copy, error.asOf, error.retryAfter], [404, 'GITHUB_NO_REPO', null, null, null]);
  const broken = await GitHubBrief.read({ javaURI: 'https://s', fetchOptions: {}, fetch: async () => { throw new TypeError('offline'); } }, 12).catch(caught => caught);
  assert.deepEqual([broken.status, broken.reason], [0, 'NETWORK']);
  const garbled = recorder(() => ({ ok: false, status: 502, headers: { get: () => null }, text: async () => '<html>' }));
  const bad = await GitHubBrief.read({ javaURI: 'https://s', fetchOptions: {}, fetch: garbled.fetch }, 12).catch(caught => caught);
  assert.deepEqual([bad.status, bad.reason], [502, null]);
  await assert.rejects(GitHubBrief.read(null, 12), error => error.reason === 'NETWORK');
});

test('the repo route is asked once per team per page, and again after forget or a refusal', async () => {
  let calls = 0;
  let refuse = true;
  const connection = {
    javaURI: 'https://repo-memo.example',
    fetchOptions: {},
    fetch: async () => {
      calls += 1;
      return refuse ? answer(503, { reason: 'GITHUB_UNREACHABLE' }) : answer(200, { repo: 'ocs-demo/comm-and-cap', languages: ['Java'] });
    },
  };
  await assert.rejects(GitHubBrief.repo(connection, 12));
  refuse = false;
  await new Promise(resolve => { setTimeout(resolve, 0); });
  const first = await GitHubBrief.repo(connection, 12);
  const again = await GitHubBrief.repo(connection, 12);
  assert.equal(first, again);
  assert.equal(calls, 2);
  GitHubBrief.forget(connection, 12);
  await GitHubBrief.repo(connection, 12);
  assert.equal(calls, 3);
});

test('the Repo tab\'s choices: since the last call is Spring\'s default, else days back', () => {
  const now = () => new Date('2026-12-17T20:00:00Z');
  assert.equal(GitHubBrief.since('last', { now }), null);
  assert.equal(GitHubBrief.since('7', { now }), '2026-12-10T20:00:00.000Z');
  assert.equal(GitHubBrief.since(30, { now }), '2026-11-17T20:00:00.000Z');
  assert.equal(GitHubBrief.since('0', { now }), null);
  assert.equal(GitHubBrief.since('soon', { now }), null);
  // To the hour, so the reads it names stay the same for an hour and Spring's cache answers them.
  const later = () => new Date('2026-12-17T20:37:12.345Z');
  assert.equal(GitHubBrief.since('7', { now: later }), '2026-12-10T20:00:00.000Z');
});

test('a reason\'s sentences: slots filled, and a sentence with nothing to fill it left out', () => {
  const template = 'GitHub’s hourly limit for this server is used up. Try again at {time}. What’s on screen is from {asOf}.';
  const options = { now: () => Date.parse('2026-12-17T20:00:00Z'), locale: 'en-US', timeZone: 'UTC' };
  assert.equal(GitHubBrief.sentence(template, { retryAfter: 600, asOf: '2026-12-17T19:30:00Z' }, options), 'GitHub’s hourly limit for this server is used up. Try again at 8:10 PM. What’s on screen is from 7:30 PM.');
  assert.equal(GitHubBrief.sentence(template, { retryAfter: null, asOf: null }, options), 'GitHub’s hourly limit for this server is used up.');
  assert.equal(GitHubBrief.sentence(template, { retryAfter: 60, asOf: '2026-12-15T19:30:00Z' }, options), 'GitHub’s hourly limit for this server is used up. Try again at 8:01 PM. What’s on screen is from Dec 15, 7:30 PM.');
});

test('a team\'s capstone entry comes from /capstone/teams.json by its exact group name', async () => {
  const teams = [{ group: 'OCS Comm and Cap', title: 'OCS Comms', url: '/capstone/2026/comm/#team-room', repo: 'UGRC-CSA/Pages' }, { group: 'Nova', title: 'Nova', url: '/capstone/nova/' }];
  const asked = [];
  const fetch = async (url, init) => { asked.push([url, init]); return answer(200, teams); };
  assert.equal((await GitHubBrief.team({ teamsUrl: '/capstone/teams.json', group: 'OCS Comm and Cap', fetch })).repo, 'UGRC-CSA/Pages');
  assert.equal(await GitHubBrief.team({ teamsUrl: '/capstone/teams.json', group: 'ocs comm and cap', fetch }), null);
  assert.equal(await GitHubBrief.team({ teamsUrl: null, group: 'Nova', fetch }), null);
  assert.equal(await GitHubBrief.team({ teamsUrl: '/capstone/teams.json', group: 'Nova', fetch: async () => { throw new Error('offline'); } }), null);
  assert.equal(asked[0][1].credentials, 'same-origin');
});

test('the default brief is read once per team per page, for the timeline and the Repo tab both', async () => {
  let calls = 0;
  const connection = { javaURI: 'https://shared-brief.example', fetchOptions: {}, fetch: async () => { calls += 1; return answer(200, brief); } };
  const [first, second] = await Promise.all([GitHubBrief.shared(connection, 12), GitHubBrief.shared(connection, 12)]);
  assert.equal(first, second);
  assert.equal(calls, 1);
  GitHubBrief.forgetBrief(connection, 12);
  await GitHubBrief.shared(connection, 12);
  assert.equal(calls, 2);
});
