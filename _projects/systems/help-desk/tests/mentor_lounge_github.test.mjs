// The mentor lounge with the GitHub loop handed in (capstone's GitHubRadar and StackChips, from the
// page): Waiting on you comes first, the team cards carry their repos' top languages, and without the
// loop the lounge is as it was. Run: node --test _projects/systems/help-desk/tests/
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { GitHubRadar } from '../../capstone/js/github-radar.js';
import { StackChips } from '../../capstone/js/stack-chips.js';
import { MentorLounge } from '../js/mentor-lounge.js';

const RADAR = JSON.parse(readFileSync(new URL('../../capstone/tests/fixtures/github_radar.json', import.meta.url), 'utf8'));
const GITHUB_WORDS = {
  radar: { title: 'Waiting on you', empty: 'Nothing is waiting for you.', asked_you: 'asks you', labeled: 'labeled {label}', age: '{days} days',
    checks_failing: 'Checks fail', checks_passing: 'Checks pass', checks_none: 'No checks', walk: 'Walk through it in a call', walk_label: 'Walk {team} through #{number} in a call',
    login_is: 'Showing pull requests that ask {login} for a review or carry the {label} label.', login_change: 'Change login' },
  stack: { label: 'Languages in this repo: {languages}' },
  reasons: {},
};

const respond = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body });

let made = 0;
const open = [];
// A failed assertion mustn't leave the radar's ten-minute timer holding the run open.
afterEach(() => { open.splice(0).forEach(page => page.stop()); });
async function openLounge({ github = true, radarAnswer = () => respond(200, RADAR) } = {}) {
  installFakeDom();
  made += 1;
  const root = document.createElement('div');
  document.body.append(root);
  const asked = [];
  const springFetch = async url => {
    const path = new URL(url).pathname;
    asked.push(path);
    if (path === '/api/github/radar') return radarAnswer();
    if (path === '/api/github/repo/12') return respond(200, { groupId: 12, repo: 'ocs-demo/comm-and-cap', languages: ['Java', 'JavaScript', 'SCSS', 'HTML'] });
    if (path === '/api/github/repo/13') return respond(404, { reason: 'GITHUB_NO_REPO' });
    return respond(404, {});
  };
  const api = {
    me: async () => ({ id: 3, uid: 'callmentor', name: 'Morgan Mentor', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_MENTOR' }] }),
    groupsOf: async () => [{ id: 12, name: 'OCS Comm and Cap' }, { id: 13, name: 'Jarvis3000' }],
    helpLine: async () => ({ teams: [], visits: [] }),
    mentorHours: async () => ({ totals: { pendingMinutes: 0, monthApprovedMinutes: 0 } }),
    liveCalls: async () => [],
  };
  const teams = [{ group: 'OCS Comm and Cap', url: '/capstone/comm/#team-room' }, { group: 'Jarvis3000', url: '/capstone/jarvis/#team-room' }];
  const page = await MentorLounge.start({
    root, api, baseurl: '/pages', teamsUrl: '/pages/capstone/teams.json',
    words: { teams_title: 'Your teams', line_title: 'Waiting for help', line_empty: 'None of your teams is waiting.', hours_title: 'Your hours this month', open_room: 'Open team room', no_call: 'No call right now', minutes: '{minutes} min' },
    fetchImpl: async () => ({ ok: true, json: async () => teams }),
    github: github ? { Radar: GitHubRadar, StackChips, connection: { javaURI: `https://spring-lounge-${made}.example`, fetchOptions: {}, fetch: springFetch }, words: GITHUB_WORDS } : null,
  });
  open.push(page);
  await settle();
  await settle();
  await settle();
  return { root, page, asked };
}

const titles = root => root.querySelectorAll('section').map(section => section.querySelector('h3')?.textContent);

test('Waiting on you is the lounge\'s first section, with the pull requests that ask this mentor', async () => {
  const { root, page } = await openLounge();
  assert.deepEqual(titles(root), ['Waiting on you', 'Your teams', 'Waiting for help', 'Your hours this month']);
  const first = root.querySelectorAll('section')[0];
  assert.ok(first.querySelectorAll('li').some(row => row.textContent.includes('#7 Socket: reconnect after sleep')));
  page.stop();
});

test('a team card carries its repo\'s top three languages, and a team without a repo carries none', async () => {
  const { root, page } = await openLounge();
  const cards = root.querySelectorAll('.ocs__hub-card');
  const comm = cards.find(card => card.textContent.includes('OCS Comm and Cap'));
  const jarvis = cards.find(card => card.textContent.includes('Jarvis3000'));
  assert.deepEqual(comm.querySelector('[data-loop="stack"]').querySelectorAll('b').map(pill => pill.textContent), ['Java', 'JavaScript', 'SCSS']);
  assert.equal(jarvis.querySelector('[data-loop="stack"]'), null);
  page.stop();
});

test('with the radar off the section leaves, and the rest of the lounge stays', async () => {
  const { root, page } = await openLounge({ radarAnswer: () => respond(404, { reason: 'GITHUB_OFF' }) });
  assert.deepEqual(titles(root), ['Your teams', 'Waiting for help', 'Your hours this month']);
  page.stop();
});

test('without the GitHub loop the lounge is as it was and asks GitHub nothing', async () => {
  const { root, page, asked } = await openLounge({ github: false });
  assert.deepEqual(titles(root), ['Your teams', 'Waiting for help', 'Your hours this month']);
  assert.equal(root.querySelector('[data-loop="stack"]'), null);
  assert.deepEqual(asked, []);
  page.stop();
});

test('a redraw of the team cards keeps their chips and asks no repo again, even one without a repo', async () => {
  const { root, page, asked } = await openLounge();
  const before = asked.filter(path => path.startsWith('/api/github/repo/')).length;
  page.drawTeams();
  await settle();
  await settle();
  assert.equal(asked.filter(path => path.startsWith('/api/github/repo/')).length, before);
  const comm = root.querySelectorAll('.ocs__hub-card').find(card => card.textContent.includes('OCS Comm and Cap'));
  assert.ok(comm.querySelector('[data-loop="stack"]'), 'the new card has its chips');
  page.stop();
});
