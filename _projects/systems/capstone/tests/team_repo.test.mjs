// The team room's Repo tab (js/team-repo.js) on the Messages fake DOM: the team's repo from the kit's repo
// route, the one press that saves the repo the capstone page lists, Change for the team's students and
// staff, the brief since the last call, 7 or 30 days, GitHub's refusals in words, a host for
// github-showcase's checklist, and the standup kind registered for the timeline.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { TeamRepo } from '../js/team-repo.js';
import { mentor, student, teacher, team } from './team_room_fixtures.mjs';

const ENTRY = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))', fileURLToPath(new URL('../data/team_room_sections/repo.yml', import.meta.url))], { encoding: 'utf8' }));
const TEXTS = ENTRY.text;
const BRIEF = JSON.parse(readFileSync(new URL('./fixtures/github_brief.json', import.meta.url), 'utf8'));
const REPO = { groupId: 7, repo: 'ocs-demo/comm-and-cap', public: true, defaultBranch: 'main', description: 'Comms', homepage: 'https://ocs-demo.github.io/comm-and-cap/', hasPages: true, languages: ['Java'], pushedAt: '2026-12-17T18:00:00Z', asOf: '2026-12-17T19:00:00Z', stale: false };
const TEAMS = [{ group: 'OCS Comm and Cap', title: 'OCS Comms', url: '/capstone/2026/comm/#team-room', repo: 'UGRC-CSA/Pages', board: 'https://github.com/orgs/UGRC-CSA/projects/1' }];
const EVIL = '<img src=x onerror=alert(1)>';
const click = element => element.dispatchEvent(fakeEvent('click', { target: element }));

let made = 0;
function respond(status, body, headers = {}) {
  return { ok: status < 300, status, headers: { get: name => headers[name] ?? null }, text: async () => (body === undefined ? '' : JSON.stringify(body)) };
}

async function mount(viewer, answers, { teams = TEAMS } = {}) {
  installFakeDom();
  made += 1;
  const javaURI = `https://spring-${made}.example`;
  const sent = [];
  const fetch = async (url, init = {}) => {
    const parsed = new URL(url);
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    sent.push([method, parsed.pathname, parsed.search, body]);
    const answer = answers[`${method} ${parsed.pathname}`];
    const value = typeof answer === 'function' ? answer(body, parsed) : answer;
    if (!value) return respond(404, { reason: 'NOT_FOUND' });
    return respond(value[0], value[1], value[2]);
  };
  const siteAsked = [];
  const siteFetch = async url => { siteAsked.push(url); return respond(200, teams); };
  const slot = document.createElement('div');
  document.body.append(slot);
  const hidden = [];
  const registered = [];
  const records = { register: (kind, options) => registered.push([kind, options]), registered: () => null };
  const section = TeamRepo.mount(slot, {
    entry: ENTRY, texts: TEXTS, group: team, groupName: team.name, viewer, baseurl: '',
    api: { javaURI, fetchOptions: {}, fetch }, siteFetch, RecordMarkers: records,
    motion: null, now: () => new Date('2026-12-17T20:00:00Z'), locale: 'en-US', timeZone: 'America/Los_Angeles',
    hide: value => hidden.push(value),
  });
  for (let round = 0; round < 6; round += 1) await settle();
  return { slot, section, sent, siteAsked, hidden, registered, javaURI };
}

test('the team\'s repo, its board and its site, with the brief since the last call under them', async () => {
  const { slot, sent } = await mount(student, {
    'GET /api/github/repo/7': [200, REPO],
    'GET /api/github/brief/7': [200, BRIEF],
  });
  const repo = slot.querySelector('[data-loop="repo-link"]');
  assert.equal(repo.getAttribute('href'), 'https://github.com/ocs-demo/comm-and-cap');
  assert.equal(repo.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(repo.textContent, 'github.com/ocs-demo/comm-and-cap');
  assert.equal(slot.querySelector('[data-loop="repo-board"]').getAttribute('href'), 'https://github.com/orgs/UGRC-CSA/projects/1');
  assert.equal(slot.querySelector('[data-loop="repo-site"]').getAttribute('href'), 'https://ocs-demo.github.io/comm-and-cap/');
  assert.ok(slot.querySelector('dl.ocs__readout--chapters'), 'the brief');
  assert.deepEqual(sent.filter(call => call[1] === '/api/github/brief/7').map(call => call[2]), [''], 'the default brief: Spring starts it at the last call');
  const choices = slot.querySelector('[data-loop="since"]').querySelectorAll('button');
  assert.deepEqual(choices.map(button => [button.textContent, button.getAttribute('aria-pressed')]), [['Since the last call', 'true'], ['7 days', 'false'], ['30 days', 'false']]);
});

test('7 or 30 days reads the brief again from then, and the choice shows pressed', async () => {
  const { slot, sent } = await mount(mentor, {
    'GET /api/github/repo/7': [200, REPO],
    'GET /api/github/brief/7': (body, url) => [200, { ...BRIEF, since: url.searchParams.get('since') ?? BRIEF.since }],
  });
  click(slot.querySelector('[data-loop="since"]').querySelectorAll('button')[2]);
  for (let round = 0; round < 4; round += 1) await settle();
  const asked = sent.filter(call => call[1] === '/api/github/brief/7').map(call => new URLSearchParams(call[2]).get('since'));
  assert.deepEqual(asked, [null, '2026-11-17T20:00:00.000Z']);
  assert.deepEqual(slot.querySelector('[data-loop="since"]').querySelectorAll('button').map(button => button.getAttribute('aria-pressed')), ['false', 'false', 'true']);
});

test('no repo yet: the team gets one press for the repo its capstone page lists, and Change', async () => {
  let saved = null;
  const { slot, sent } = await mount(student, {
    'GET /api/github/repo/7': () => (saved ? [200, { ...REPO, repo: saved }] : [404, { reason: 'GITHUB_NO_REPO' }]),
    'GET /api/github/brief/7': () => (saved ? [200, BRIEF] : [404, { reason: 'GITHUB_NO_REPO' }]),
    'PUT /api/advice/repo': body => { saved = body.repo; return [200, { groupId: 7, repo: body.repo }]; },
  });
  assert.match(slot.textContent, /This team hasn’t added its GitHub repo yet\./);
  const offer = slot.querySelector('[data-loop="repo-offer"]');
  assert.equal(offer.textContent, 'Use github.com/UGRC-CSA/Pages');
  assert.ok(slot.querySelector('[data-loop="repo-change"]'), 'Change is there too');
  click(offer);
  for (let round = 0; round < 6; round += 1) await settle();
  assert.deepEqual(sent.find(call => call[0] === 'PUT').slice(1), ['/api/advice/repo', '', { groupId: 7, repo: 'UGRC-CSA/Pages' }]);
  assert.equal(slot.querySelector('[data-loop="repo-link"]').textContent, 'github.com/UGRC-CSA/Pages');
});

test('with no repo the field is for adding one: Use another repo beside the offer, Add your repo without one', async () => {
  const missing = {
    'GET /api/github/repo/7': [404, { reason: 'GITHUB_NO_REPO' }],
    'GET /api/github/brief/7': [404, { reason: 'GITHUB_NO_REPO' }],
  };
  const offered = await mount(student, missing);
  assert.equal(offered.slot.querySelector('[data-loop="repo-change"]').textContent, TEXTS.add_other);
  const bare = await mount(student, missing, { teams: [] });
  assert.equal(bare.slot.querySelector('[data-loop="repo-change"]').textContent, TEXTS.add);
  assert.equal(TEXTS.add, 'Add your repo');
  assert.equal(TEXTS.add_other, 'Use another repo');
});

test('a mentor sees that the repo is missing, with no offer and no field', async () => {
  const { slot } = await mount(mentor, {
    'GET /api/github/repo/7': [404, { reason: 'GITHUB_NO_REPO' }],
    'GET /api/github/brief/7': [404, { reason: 'GITHUB_NO_REPO' }],
  });
  assert.match(slot.textContent, /This team hasn’t added its GitHub repo yet\./);
  assert.equal(slot.querySelector('[data-loop="repo-offer"]'), null);
  assert.equal(slot.querySelector('[data-loop="repo-change"]'), null);
});

test('Change: a bad repo is refused in words beside the field, and a good one saves', async () => {
  let saved = 'ocs-demo/comm-and-cap';
  const { slot, sent } = await mount(teacher, {
    'GET /api/github/repo/7': () => [200, { ...REPO, repo: saved }],
    'GET /api/github/brief/7': [200, BRIEF],
    'PUT /api/advice/repo': body => (/^[\w.-]+\/[\w.-]+$/.test(body.repo) ? (saved = body.repo, [200, { groupId: 7, repo: body.repo }]) : [400, { reason: 'BAD_REPO' }]),
  });
  click(slot.querySelector('[data-loop="repo-change"]'));
  const input = slot.querySelector('input[data-field="repo"]');
  assert.equal(input.value, 'ocs-demo/comm-and-cap');
  input.value = 'not a repo';
  click(slot.querySelector('[data-loop="repo-save"]'));
  for (let round = 0; round < 4; round += 1) await settle();
  assert.match(slot.textContent, /Write the repo as owner\/name\./);
  input.value = 'ocs-demo/nova';
  click(slot.querySelector('[data-loop="repo-save"]'));
  for (let round = 0; round < 6; round += 1) await settle();
  assert.deepEqual(sent.filter(call => call[0] === 'PUT').map(call => call[3].repo), ['not a repo', 'ocs-demo/nova']);
  assert.equal(slot.querySelector('[data-loop="repo-link"]').textContent, 'github.com/ocs-demo/nova');
});

test('someone not on the team never sees the tab', async () => {
  const { hidden, slot } = await mount(mentor, {
    'GET /api/github/repo/7': [403, { reason: 'NOT_ON_THE_TEAM' }],
    'GET /api/github/brief/7': [403, { reason: 'NOT_ON_THE_TEAM' }],
  });
  assert.equal(hidden.at(-1), true);
  assert.equal(slot.querySelectorAll('a').length, 0);
});

test('a busy GitHub keeps the last copy and says from when', async () => {
  const { slot } = await mount(student, {
    'GET /api/github/repo/7': [503, { reason: 'GITHUB_BUSY', stale: true, asOf: '2026-12-17T19:30:00Z', copy: REPO }, { 'Retry-After': '600' }],
    'GET /api/github/brief/7': [503, { reason: 'GITHUB_BUSY', stale: true, asOf: '2026-12-17T19:30:00Z', copy: BRIEF }, { 'Retry-After': '600' }],
  });
  assert.equal(slot.querySelector('[data-loop="repo-link"]').textContent, 'github.com/ocs-demo/comm-and-cap');
  assert.match(slot.textContent, /GitHub is busy, so this is from 11:30 AM\./);
  assert.match(slot.textContent, /What’s on screen is from 11:30 AM\./);
});

test('the checklist has a place in the tab, and the standup kind is registered for the timeline', async () => {
  const { registered } = await mount(student, {
    'GET /api/github/repo/7': [200, REPO],
    'GET /api/github/brief/7': [200, BRIEF],
  });
  const host = TeamRepo.host(7);
  assert.ok(host, 'github-showcase finds its place by the team');
  assert.equal(TeamRepo.host(99), null);
  assert.deepEqual(registered.map(([kind, options]) => [kind, options.label]), [['standup', 'Standup']]);
});

test('the repo, the board and the site are links only when they are what they say', async () => {
  const { slot } = await mount(student, {
    'GET /api/github/repo/7': [200, { ...REPO, homepage: 'javascript:alert(1)', description: EVIL }],
    'GET /api/github/brief/7': [200, BRIEF],
  }, { teams: [{ ...TEAMS[0], board: 'https://evil.example/board' }] });
  assert.equal(slot.querySelector('[data-loop="repo-site"]'), null);
  assert.equal(slot.querySelector('[data-loop="repo-board"]'), null);
  assert.equal(slot.querySelectorAll('img').length, 0);
});

