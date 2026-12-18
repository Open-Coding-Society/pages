// Previously on (js/call-previously.js, data/call_panels/previously.yml): in a capstone team's lobby,
// under mentor-hour's briefing, what the team did on GitHub since its last call. Board calls and the
// team's own calls only; a students' call in any other group shows nothing and asks Spring nothing. The
// landing (MOTION 5.11) plays once per person per call and never under reduced motion.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallsApi } from '../../calls/js/calls-api.js';
import { CallRegistry } from '../../calls/js/call-registry.js';
import { answer, scriptedFetch } from '../../calls/tests/helpers.mjs';
import { CallPreviously } from '../js/call-previously.js';

const yaml = path => JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))', fileURLToPath(new URL(path, import.meta.url))], { encoding: 'utf8' }));
const ENTRY = yaml('../data/call_panels/previously.yml');
const REASONS = Object.fromEntries(['GITHUB_BUSY', 'GITHUB_NO_REPO', 'GITHUB_UNREACHABLE'].map(code => [code, yaml(`../../calls/data/reasons/${code}.yml`)]));
const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const GROUP_ID = 12;
const TEAMS = [{ group: 'OCS Comm and Cap', title: 'OCS Comms', url: '/capstone/2026/comm/#team-room', repo: 'ocs-demo/comm-and-cap' }];
const STUDENT = { id: 3, uid: 'callstudent1', roles: [{ name: 'ROLE_STUDENT' }] };
const MENTOR = { id: 5, uid: 'callmentor', roles: [{ name: 'ROLE_MENTOR' }, { name: 'ROLE_STUDENT' }] };
const TEACHER = { id: 1, uid: 'callteacher', roles: [{ name: 'ROLE_TEACHER' }] };

class MemoryStorage {
  constructor() { this.items = new Map(); }
  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
  setItem(key, value) { this.items.set(key, String(value)); }
  removeItem(key) { this.items.delete(key); }
}

let made = 0;
async function mount({ me = STUDENT, brief = () => answer(200, fixture('github_brief')), purpose = 'board', title = 'OCS Comm and Cap',
  teams = TEAMS, reduced = false, phone = false, storage = new MemoryStorage(), rounds = 8 } = {}) {
  installFakeDom();
  made += 1;
  const javaURI = `http://spring-${made}.example`;
  const route = (method, path) => {
    if (path === '/api/person/get') return answer(200, me);
    if (path.startsWith(`/api/github/brief/${GROUP_ID}`)) return brief();
    return answer(404, { reason: 'not_found' });
  };
  const { fetch, calls } = scriptedFetch(javaURI, route);
  const siteAsked = [];
  const siteFetch = async (url) => { siteAsked.push(url); return teams === null ? answer(404) : answer(200, teams); };
  const played = [];
  const motion = {
    Motion: { reduced },
    Flap: { set: (element, text) => { element.textContent = text; played.push(text); } },
  };
  globalThis.sessionStorage = storage;
  globalThis.matchMedia = query => ({ matches: query === '(max-width: 767px)' ? phone : false });
  const slot = document.createElement('div');
  document.body.append(slot);
  const handle = CallPreviously.mount(slot, {
    baseurl: '',
    api: new CallsApi({ javaURI, fetchOptions: {}, fetch }),
    room: { id: 41, canModerate: false, media: 'mesh', purpose, contextType: 'GROUP', contextKey: String(GROUP_ID), title },
    self: { identity: null, roles: [] },
    entry: ENTRY,
    text: ENTRY.text,
    motion,
    links: { teams: '/capstone/teams.json' },
    siteFetch,
    reason: code => REASONS[code] ?? null,
    timers: { setTimeout: () => 0, clearTimeout() {} },
    now: () => Date.parse('2026-12-17T20:00:00Z'),
    locale: 'en-US',
    timeZone: 'America/Los_Angeles',
  });
  for (let round = 0; round < rounds; round += 1) await settle();
  const github = calls.filter(call => call.path.startsWith('/api/github/'));
  return { slot, handle, calls, github, siteAsked, played, storage };
}

const box = slot => slot.querySelector('[data-loop="previously"]');

test('the registry puts Previously on in the lobby under the briefing, for members of a group call with the brief on', () => {
  assert.equal(ENTRY.slot, 'lobby');
  assert.equal(ENTRY.module, 'assets/js/projects/capstone/call-previously.js');
  assert.equal(ENTRY.class, 'CallPreviously');
  assert.ok(ENTRY.order > 10, 'under mentor-hour\'s briefing (order 10)');
  const settings = on => ({ value: key => (key === 'githubBrief' ? on : undefined) });
  const who = ({ roles = [], on = true, contextType = 'GROUP', purpose = 'board' } = {}) => ({ canModerate: false, roles, media: 'mesh', settings: settings(on), purpose, contextType });
  assert.ok(CallRegistry.allows(ENTRY, who()));
  assert.ok(CallRegistry.allows(ENTRY, who({ purpose: 'meeting' })), 'the team\'s own calls too');
  assert.ok(!CallRegistry.allows(ENTRY, who({ roles: ['ROLE_CALL_GUEST'] })), 'never a guest');
  assert.ok(!CallRegistry.allows(ENTRY, who({ on: false })), 'not with the brief off');
  assert.ok(!CallRegistry.allows(ENTRY, who({ contextType: 'COURSE' })));
});

test('a board call opens on Previously on the team: four chapters from the brief since the last call', async () => {
  const { slot, github } = await mount({ me: MENTOR });
  const panel = box(slot);
  assert.equal(panel.querySelector('h4').textContent, 'Previously on OCS Comms');
  const chapters = panel.querySelectorAll('.ocs__readout-item');
  assert.deepEqual(chapters.map(item => item.querySelector('dt').textContent), ['Shipped', 'In review', 'From last time', 'Checks']);
  assert.match(chapters[2].textContent, /1 of 2/);
  assert.match(chapters[1].textContent, /#7 Socket: reconnect after sleep/);
  assert.match(chapters[3].textContent, /test/);
  assert.deepEqual(github.map(call => call.path), [`/api/github/brief/${GROUP_ID}`], 'one read, from Spring\'s default start (the last call)');
});

test('the team\'s own call shows it when the capstone page lists the group; any other group\'s call shows nothing and asks nothing', async () => {
  const team = await mount({ purpose: null });
  assert.ok(box(team.slot));
  const other = await mount({ purpose: null, title: 'Study buddies' });
  assert.equal(other.slot.parentNode, null, 'the panel takes its element out of the lobby');
  assert.deepEqual(other.github, [], 'Spring and GitHub are never asked for a group that isn\'t a capstone team');
});

test('nothing new: one line, and a student is told to push before the call', async () => {
  const quiet = () => answer(200, fixture('github_brief_quiet'));
  const student = await mount({ brief: quiet, me: STUDENT });
  assert.match(box(student.slot).textContent, /Nothing new on GitHub since Tuesday\./);
  assert.match(box(student.slot).textContent, /Push your work before the call so your mentor can see it\./);
  const mentor = await mount({ brief: quiet, me: MENTOR });
  assert.doesNotMatch(box(mentor.slot).textContent, /Push your work/);
});

test('no repo yet: the kit\'s reason, with the team room\'s Repo tab one press away', async () => {
  const { slot } = await mount({ brief: () => answer(404, { reason: 'GITHUB_NO_REPO' }) });
  assert.match(box(slot).textContent, /This team hasn’t added its GitHub repo yet\./);
  assert.equal(box(slot).querySelector('a').getAttribute('href'), '/capstone/2026/comm/#team-room-repo-title');
});

test('a busy GitHub shows the last copy and says from when; a failed read offers Try again', async () => {
  const busy = await mount({ brief: () => answer(503, { reason: 'GITHUB_BUSY', stale: true, asOf: '2026-12-17T19:30:00Z', copy: fixture('github_brief') }, { 'Retry-After': '600' }) });
  assert.match(box(busy.slot).textContent, /What’s on screen is from 11:30 AM\./);
  assert.ok(box(busy.slot).querySelector('dl.ocs__readout--chapters'));
  let tries = 0;
  const failed = await mount({ brief: () => { tries += 1; if (tries === 1) throw new TypeError('offline'); return answer(200, fixture('github_brief')); } });
  assert.match(box(failed.slot).textContent, /Couldn’t load what the team did on GitHub\./);
  box(failed.slot).querySelector('button').click();
  for (let round = 0; round < 6; round += 1) await settle();
  assert.equal(tries, 2);
  assert.ok(box(failed.slot).querySelector('dl.ocs__readout--chapters'));
});

test('who has been on what: mentors and staff on a laptop; never students, never phones', async () => {
  const people = async options => Boolean(box((await mount(options)).slot).querySelector('[data-loop="people"]'));
  assert.equal(await people({ me: MENTOR }), true);
  assert.equal(await people({ me: TEACHER }), true);
  assert.equal(await people({ me: STUDENT }), false);
  assert.equal(await people({ me: MENTOR, phone: true }), false);
});

test('the landing plays once per person per call, and never under reduced motion', async () => {
  const storage = new MemoryStorage();
  const first = await mount({ me: MENTOR, storage });
  assert.deepEqual(box(first.slot).querySelectorAll('.ocs__readout-item').map(item => item.dataset.fresh), ['landing', 'landing', 'landing', 'landing']);
  assert.deepEqual(first.played, ['1', '1', '1 of 2', 'Failing']);
  const again = await mount({ me: MENTOR, storage });
  assert.equal(again.played.length, 0, 'the same call, seen again: still');
  assert.ok(box(again.slot).querySelector('dl.ocs__readout--chapters'));
  assert.ok(box(again.slot).querySelector('[data-loop="brief"]').classList.contains('ocs__enter'), 'seen again, it rises in like the briefing\'s records');
  const reduced = await mount({ me: MENTOR, reduced: true });
  assert.equal(reduced.played.length, 0);
  assert.equal(box(reduced.slot).querySelectorAll('.ocs__readout-item').some(item => item.dataset.fresh !== undefined), false);
  assert.ok(box(reduced.slot).querySelector('[data-loop="brief"]').classList.contains('ocs__enter'), 'the grammar\'s own reduced entrance');
  assert.equal(reduced.storage.items.size, 0, 'a landing it never played is still to come');
});

test('the team\'s name from the capstone page is text', async () => {
  const { slot } = await mount({ teams: [{ ...TEAMS[0], title: '<img src=x onerror=alert(1)>' }] });
  assert.equal(box(slot).querySelectorAll('img').length, 0);
  assert.equal(box(slot).querySelector('h4').textContent, 'Previously on <img src=x onerror=alert(1)>');
});

test('a read that lands after the lobby closed draws nothing', async () => {
  let release;
  const { slot, handle } = await mount({ brief: () => new Promise(resolve => { release = () => resolve(answer(200, fixture('github_brief'))); }), rounds: 4 });
  handle.destroy();
  release?.();
  for (let round = 0; round < 4; round += 1) await settle();
  assert.equal(slot.querySelector('dl'), null);
});
