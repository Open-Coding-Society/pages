// The teachers' team pulse wall (/capstone/pulse/): every team's light for today, blocked first, with
// the reason, who set it, the team's room and On my way. It reads Spring again every refreshSeconds,
// also in a background tab, where a new red light puts "● 1 red · " before the title and, when this
// device turned sounds on, knocks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { Poller } from '../../../../assets/js/motion/poller.js';
import { PulseWall } from '../js/pulse-wall.js';
import { ZONE, fakeMotion, fakeTimers, readSection, shown } from './team_room_fixtures.mjs';

const SPRING = 'http://spring.test';
const LIGHTS = readSection('pulse').text;

// capstone_extras.yml's wall words, read the way Jekyll reads the file (two levels, quoted strings).
function wallWords() {
  const words = {};
  let inWall = false;
  readFileSync(new URL('../data/capstone_extras.yml', import.meta.url), 'utf8').split('\n').forEach(line => {
    if (/^\S/.test(line)) inWall = /^wall:\s*$/.test(line);
    const inner = /^\s+([a-z_]+):\s*(.*)$/.exec(line);
    if (inWall && inner) words[inner[1]] = inner[2].replace(/^"(.*)"$/, '$1');
  });
  return words;
}
const WORDS = wallWords();

const team = (groupId, name, color, overrides = {}) => ({
  groupId, team: name, color, setAt: color ? '2026-12-16T18:05:00Z' : null, acknowledged: false,
  acknowledgedBy: null, acknowledgedAt: null, canSet: true, ...overrides,
});
const TEAMS = [
  team(13, 'Jarvis3000', 'GREEN', { setAt: '2026-12-16T17:00:00Z' }),
  team(12, 'OCS Comm and Cap', 'RED', { reason: 'login broken', setBy: 'Ana Student' }),
  team(14, 'OCS Presence', null),
  team(15, 'Qikr', 'YELLOW', { reason: 'waiting on a review', setBy: 'Ben Student', setAt: '2026-12-16T17:30:00Z' }),
];
const answer = (teams = TEAMS, extra = {}) => ({ serverTime: '2026-12-16T20:00:00Z', refreshSeconds: 15, course: null, canAcknowledge: true, teams, ...extra });
const PAGES = [['OCS Comm and Cap', '/capstone/communication-system/'], ['Jarvis3000', '/capstone/jarvis/'], ['OCS Comm and Cap', '/capstone/old-comm/']];

function fakeSpring(routes) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const path = url.slice(SPRING.length);
    calls.push({ method, path });
    const route = routes[`${method} ${path}`];
    const { status = 200, body = null } = (typeof route === 'function' ? route() : route) ?? { status: 404, body: { reason: 'NOT_FOUND' } };
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { api: { javaURI: SPRING, fetchOptions: { credentials: 'include' }, fetch }, calls };
}

function fakeSounds(enabled = false) {
  const log = [];
  return {
    log,
    get enabled() { return enabled; },
    enable() { enabled = true; log.push('enable'); return true; },
    disable() { enabled = false; log.push('disable'); },
    play(name) { log.push(name); return enabled; },
  };
}

async function start({ routes = { 'GET /api/andon': { body: answer() } }, course = null, sounds = fakeSounds(), read = true, showcase, now } = {}) {
  const { document } = installFakeDom();
  document.title = 'Team pulse';
  const root = document.createElement('div');
  document.body.appendChild(root);
  const spring = fakeSpring(routes);
  const timers = fakeTimers();
  const motion = { ...fakeMotion(), Poller, SoundCues: sounds };
  motion.Motion.flip = (container, mutate) => mutate((node, before) => container.insertBefore(node, before ?? null));
  const wall = PulseWall.start({
    root, api: spring.api, baseurl: '/pages', motion, words: WORDS, lights: LIGHTS, teamPages: PAGES, course,
    document, timers, ...ZONE, ...(showcase ? { showcase } : {}), ...(now ? { now } : {}),
  });
  if (read) await settle();
  return { root, wall, spring, timers, motion, sounds, document };
}

const cards = root => root.querySelectorAll('[data-team]');
const card = (root, name) => cards(root).find(node => node.dataset.team === name);
const ackButton = node => node.querySelectorAll('button').find(button => shown(button) === 'On my way');

test('while the lights load, each team with a page shows as a flat card with its name, and no light is claimed', async () => {
  const { root } = await start({ read: false });
  assert.match(shown(root), /Loading the team lights…/);
  assert.deepEqual(cards(root).map(node => shown(node)), ['Jarvis3000', 'OCS Comm and Cap']);
  assert.equal(root.querySelector('.ocs__signal'), null, 'not "No light set": the lights are not known yet');
  assert.equal(root.querySelectorAll('button').filter(button => shown(button) === 'On my way').length, 0);
});

test('when the first read fails the loading cards go, so no team seems to have no light', async () => {
  const { root } = await start({ routes: { 'GET /api/andon': { status: 503, body: { reason: 'CALLS_UNAVAILABLE' } } } });
  assert.ok(root.querySelector('.ocs__banner--bad'));
  assert.equal(cards(root).length, 0);
  const loading = root.querySelectorAll('p').find(node => shown(node) === 'Loading the team lights…');
  assert.equal(loading?.hidden ?? true, true, 'the loading words go with the cards');
});

test('every team, blocked first, then stuck, then no light, then on track, each with its room', async () => {
  const { root, spring } = await start();
  assert.deepEqual(spring.calls.map(call => `${call.method} ${call.path}`), ['GET /api/andon']);
  assert.deepEqual(cards(root).map(node => node.dataset.team), ['OCS Comm and Cap', 'Qikr', 'OCS Presence', 'Jarvis3000']);
  assert.deepEqual(cards(root).map(node => node.querySelector('.ocs__signal').className), [
    'ocs__signal ocs__signal--stop', 'ocs__signal ocs__signal--soon', 'ocs__signal ocs__signal--off', 'ocs__signal ocs__signal--go',
  ]);
  const comm = card(root, 'OCS Comm and Cap');
  // Each card is a title row (the team's name, then its signal: a word with its mark) over the details.
  assert.equal(comm.className, 'ocs__grid-cell');
  const header = comm.firstChild;
  assert.equal(header.className, 'ocs__card-header');
  assert.equal(shown(header.querySelector('strong')), 'OCS Comm and Cap');
  assert.equal(shown(header.querySelector('.ocs__signal')), 'Blocked');
  assert.equal(header.nextSibling.className, 'ocs__stack');
  assert.match(shown(comm), /login broken/);
  assert.match(shown(comm), /Set at 10:05 AM by Ana Student\./);
  const room = comm.querySelector('a');
  assert.equal(shown(room), 'Open team room');
  assert.equal(room.getAttribute('href'), '/pages/capstone/communication-system/#team-room', 'the newest page for a team wins');
  assert.equal(card(root, 'OCS Presence').querySelector('a'), null, 'a team with no page has no link');
  assert.equal(shown(root.querySelector('[data-pulse-summary]')), '1 blocked · 1 stuck · 1 on track · 1 with no light');
  // Three across beside the sidebar (two on a tablet, one on a phone), so a name and its signal share a row.
  assert.equal(root.querySelector('[role="list"]').className, 'ocs__grid ocs__grid--card cols-3');
});

test('a course reads only its teams, and the page says which', async () => {
  const { root, spring } = await start({ routes: { 'GET /api/andon?course=CSA': { body: answer(TEAMS.slice(0, 2), { course: 'CSA' }) } }, course: 'CSA' });
  assert.deepEqual(spring.calls.map(call => call.path), ['/api/andon?course=CSA']);
  assert.match(shown(root), /Teams in CSA\./);
  assert.equal(cards(root).length, 2);
});

test("the page's ?course= is a class group's name, or every team", () => {
  assert.equal(PulseWall.course('CSA'), 'CSA');
  assert.equal(PulseWall.course(null), null);
  assert.equal(PulseWall.course(''), null);
  assert.equal(PulseWall.course('CSA&group=7'), null);
});

test('reasons and names are text, never markup', async () => {
  const sneaky = [team(12, '<b>Team</b>', 'RED', { reason: '<img src=x onerror="alert(1)">', setBy: '<script>bad()</script>' })];
  const { root } = await start({ routes: { 'GET /api/andon': { body: answer(sneaky) } } });
  assert.equal(root.querySelector('img'), null);
  assert.equal(root.querySelector('script'), null);
  assert.equal(cards(root)[0].querySelector('strong').textContent, '<b>Team</b>');
  assert.match(shown(root), /<img src=x onerror="alert\(1\)">/);
  assert.match(shown(root), /by <script>bad\(\)<\/script>\./);
});

test('On my way waits on Spring, then the card says who is coming and the button goes', async () => {
  let acknowledged = false;
  const { root, motion, spring } = await start({
    routes: {
      'GET /api/andon': () => ({ body: answer() }),
      'POST /api/andon/12/acknowledge': () => {
        acknowledged = true;
        return { body: team(12, 'OCS Comm and Cap', 'RED', { acknowledged: true, acknowledgedBy: 'Mr. Mortensen', acknowledgedAt: '2026-12-16T20:00:00Z', reason: 'login broken', setBy: 'Ana Student' }) };
      },
    },
  });
  assert.ok(ackButton(card(root, 'Qikr')), 'stuck teams get one too');
  assert.equal(ackButton(card(root, 'Jarvis3000')), undefined);
  assert.equal(ackButton(card(root, 'OCS Presence')), undefined);
  ackButton(card(root, 'OCS Comm and Cap')).click();
  assert.deepEqual(motion.calls.pending, ['Sending…']);
  await settle();
  assert.equal(acknowledged, true);
  assert.ok(spring.calls.some(call => call.method === 'POST' && call.path === '/api/andon/12/acknowledge'));
  const comm = card(root, 'OCS Comm and Cap');
  assert.equal(ackButton(comm), undefined);
  assert.match(shown(comm), /On my way · Mr\. Mortensen at 12:00 PM/);
});

test("when On my way can't be sent the card says so and the button is back", async () => {
  const { root } = await start({
    routes: { 'GET /api/andon': { body: answer() }, 'POST /api/andon/12/acknowledge': { status: 503, body: { reason: 'CALLS_UNAVAILABLE' } } },
  });
  ackButton(card(root, 'OCS Comm and Cap')).click();
  await settle();
  const comm = card(root, 'OCS Comm and Cap');
  assert.ok(ackButton(comm));
  assert.equal(ackButton(comm).disabled, false);
  assert.match(shown(comm), /Couldn't send On my way\. Try again\./);
});

test('without the right to answer (a student who opened the wall) there is no On my way', async () => {
  const { root } = await start({ routes: { 'GET /api/andon': { body: answer(TEAMS, { canAcknowledge: false }) } } });
  assert.equal(root.querySelectorAll('button').filter(button => shown(button) === 'On my way').length, 0);
});

test('a light that turns red while the tab is hidden puts the count before the title until the tab is back', async () => {
  let teams = TEAMS.filter(item => item.color !== 'RED');
  const { document, timers } = await start({ routes: { 'GET /api/andon': () => ({ body: answer(teams) }) } });
  assert.equal(document.title, 'Team pulse');
  document.visibilityState = 'hidden';
  document.dispatchEvent(fakeEvent('visibilitychange'));
  teams = TEAMS;
  timers.tick(17000); // the wall keeps reading in a background tab
  await settle();
  assert.equal(document.title, '● 1 red · Team pulse');
  document.visibilityState = 'visible';
  document.dispatchEvent(fakeEvent('visibilitychange'));
  assert.equal(document.title, 'Team pulse');
});

test('reds already up when the wall opens, or seen while the tab is in front, leave the title alone', async () => {
  let teams = TEAMS;
  const { document, timers } = await start({ routes: { 'GET /api/andon': () => ({ body: answer(teams) }) } });
  teams = [...TEAMS, team(16, 'XRCare', 'RED', { setAt: '2026-12-16T19:59:00Z' })];
  timers.tick(17000);
  await settle();
  assert.equal(document.title, 'Team pulse');
});

test('a new red knocks only on a device that turned sounds on, and never for the reds the wall opened with', async () => {
  let teams = TEAMS.filter(item => item.color !== 'RED');
  const quiet = await start({ routes: { 'GET /api/andon': () => ({ body: answer(teams) }) } });
  teams = TEAMS;
  quiet.timers.tick(17000);
  await settle();
  assert.deepEqual(quiet.sounds.log, []);

  teams = TEAMS.filter(item => item.color !== 'RED');
  const sounds = fakeSounds(true);
  const loud = await start({ routes: { 'GET /api/andon': () => ({ body: answer(teams) }) }, sounds });
  assert.deepEqual(sounds.log, [], 'no knock for the first read');
  teams = TEAMS;
  loud.timers.tick(17000);
  await settle();
  assert.deepEqual(sounds.log, ['knock']);
  loud.timers.tick(17000);
  await settle();
  assert.deepEqual(sounds.log, ['knock'], 'the same red knocks once');
});

test('the knock is a switch, which turns sounds on inside the press, as autoplay rules require', async () => {
  const sounds = fakeSounds(false);
  const { root } = await start({ sounds });
  const label = root.querySelectorAll('label').find(node => shown(node) === 'Knock when a light turns red');
  assert.equal(label.className, 'ocs__toggle', 'a switch shows whether it is on; a plain button would not');
  const input = label.querySelector('input');
  assert.equal(input.className, 'ocs__toggle-input');
  assert.equal(input.getAttribute('type'), 'checkbox');
  assert.equal(input.checked, false);
  input.checked = true;
  input.dispatchEvent(fakeEvent('change'));
  assert.deepEqual(sounds.log, ['enable']);
  input.checked = false;
  input.dispatchEvent(fakeEvent('change'));
  assert.deepEqual(sounds.log, ['enable', 'disable']);
});

test('a device that turned sounds on before finds the switch on', async () => {
  const { root } = await start({ sounds: fakeSounds(true) });
  assert.equal(root.querySelector('input').checked, true);
});

test('with sounds already on, the first press anywhere on the page wakes the audio, as browsers require', async () => {
  const sounds = fakeSounds(true);
  const { document } = await start({ sounds });
  document.dispatchEvent(fakeEvent('pointerdown'));
  document.dispatchEvent(fakeEvent('pointerdown'));
  assert.deepEqual(sounds.log, ['enable']);
});

test('no teams reads as an empty wall in words', async () => {
  const { root } = await start({ routes: { 'GET /api/andon': { body: answer([]) } } });
  assert.equal(cards(root).length, 0);
  assert.match(shown(root), /No capstone teams yet\./);
});

test("when the lights can't be read the wall says so with Try again", async () => {
  let fails = true;
  const { root, spring } = await start({ routes: { 'GET /api/andon': () => (fails ? { status: 500, body: null } : { body: answer() }) } });
  const banner = root.querySelector('.ocs__banner--bad');
  assert.equal(banner.getAttribute('role'), 'status');
  assert.equal(shown(banner.querySelector('.ocs__banner-text')), "Couldn't load the team lights.");
  fails = false;
  banner.querySelector('button').click();
  await settle();
  assert.equal(root.querySelector('.ocs__banner--bad'), null);
  assert.equal(cards(root).length, 4);
  assert.equal(spring.calls.length, 2);
});

test('destroy stops the reads, the listeners and puts the title back', async () => {
  let teams = TEAMS.filter(item => item.color !== 'RED');
  const { wall, spring, timers, document } = await start({ routes: { 'GET /api/andon': () => ({ body: answer(teams) }) } });
  document.visibilityState = 'hidden';
  teams = TEAMS;
  timers.tick(17000);
  await settle();
  assert.equal(document.title, '● 1 red · Team pulse');
  wall.destroy();
  assert.equal(document.title, 'Team pulse');
  timers.tick(60000);
  await settle();
  assert.equal(spring.calls.length, 2);
  assert.equal(document.listenerCount('visibilitychange'), 0);
  assert.equal(document.listenerCount('pointerdown'), 0);
});

// The GitHub showcase on the wall (docs/github-showcase.md): for staff, each team's Ready for Night at
// the Museum score ("Ready 4/6"), read when the wall opens and every ten minutes after, never on the
// 15-second light reads; and with ?course=, the switch for the class TV's Built in public slide.
const SHOWCASE = (() => {
  const words = {};
  let inWall = false;
  readFileSync(new URL('../data/github_showcase.yml', import.meta.url), 'utf8').split('\n').forEach(line => {
    if (/^\S/.test(line)) inWall = /^wall:\s*$/.test(line);
    const inner = /^\s+([a-z_]+):\s*(.*)$/.exec(line);
    if (inWall && inner) words[inner[1]] = inner[2].replace(/^"(.*)"$/, '$1');
  });
  return words;
})();
const settingsOf = (features = {}) => ({ body: { media: 'mesh', features: { githubReady: true, githubShip: true, githubTimelapse: true, ...features } } });
const checklist = (passed, extra = {}) => ({
  groupId: 0, repo: 'ocs-demo/x', passed, total: 6, asOf: '2026-12-16T19:58:00Z', stale: false,
  items: ['readme', 'description', 'homepage', 'checks', 'pushed', 'pulls'].map((id, index) => ({ id, ok: index < passed, detail: {} })),
  ...extra,
});
const showcaseRoutes = (extra = {}) => ({
  'GET /api/andon': { body: answer() },
  'GET /api/calls/settings': settingsOf(),
  'GET /api/github/ready/13': { body: checklist(6) },
  'GET /api/github/ready/12': { body: checklist(4) },
  'GET /api/github/ready/14': { status: 404, body: { reason: 'GITHUB_NO_REPO' } },
  'GET /api/github/ready/15': { status: 503, body: { reason: 'GITHUB_BUSY', stale: true, asOf: '2026-12-16T18:40:00Z', copy: checklist(3, { stale: true, asOf: '2026-12-16T18:40:00Z' }) } },
  ...extra,
});
const readyPill = node => node.querySelectorAll('.ocs__status-pill').find(pill => pill.dataset.ready !== undefined) ?? null;
const settleAll = async () => { for (let i = 0; i < 6; i += 1) await settle(); };

test('staff see each team\'s Ready score on its card: 6/6 good, 4/6 to fix, a last check with its time, no repo nothing', async () => {
  const { root, spring } = await start({ routes: showcaseRoutes(), showcase: SHOWCASE, now: () => 0 });
  await settleAll();
  const jarvis = readyPill(card(root, 'Jarvis3000'));
  assert.equal(jarvis.textContent, 'Ready 6/6');
  assert.ok(jarvis.classList.contains('ocs__status-pill--good'));
  assert.equal(jarvis.getAttribute('aria-label'), 'Ready for Night at the Museum: 6 of 6');
  const comm = readyPill(card(root, 'OCS Comm and Cap'));
  assert.equal(comm.textContent, 'Ready 4/6');
  assert.ok(comm.classList.contains('ocs__status-pill--warn'));
  assert.equal(readyPill(card(root, 'Qikr')).textContent, 'Ready 3/6 · from 10:40 AM');
  assert.equal(readyPill(card(root, 'OCS Presence')), null);
  assert.deepEqual(spring.calls.map(call => call.path).filter(path => path.startsWith('/api/github/')),
    ['/api/github/ready/12', '/api/github/ready/15', '/api/github/ready/14', '/api/github/ready/13'], 'one at a time, in the wall\'s order');
});

test('the lights\' 15-second reads never read GitHub again; ten minutes later the scores are read again', async () => {
  let clock = 0;
  const { spring, timers } = await start({ routes: showcaseRoutes(), showcase: SHOWCASE, now: () => clock });
  await settleAll();
  const readyReads = () => spring.calls.filter(call => call.path.startsWith('/api/github/ready/')).length;
  assert.equal(readyReads(), 4);
  clock = 15000;
  timers.tick(17000);
  await settleAll();
  assert.equal(readyReads(), 4);
  clock = 10 * 60 * 1000;
  timers.tick(17000);
  await settleAll();
  assert.equal(readyReads(), 8);
  assert.equal(spring.calls.filter(call => call.path === '/api/calls/settings').length, 1, 'the settings once');
});

test('nobody but staff reads the scores, and a wall without the showcase\'s words reads nothing of it', async () => {
  const student = await start({ routes: showcaseRoutes({ 'GET /api/andon': { body: answer(TEAMS, { canAcknowledge: false }) } }), showcase: SHOWCASE });
  await settleAll();
  assert.deepEqual(student.spring.calls.map(call => call.path), ['/api/andon']);
  const plain = await start({ routes: showcaseRoutes() });
  await settleAll();
  assert.deepEqual(plain.spring.calls.map(call => call.path), ['/api/andon']);
});

test('with GitHub off the wall reads the settings and nothing else', async () => {
  const routes = showcaseRoutes({
    'GET /api/andon?course=CSA': { body: answer(TEAMS, { course: 'CSA' }) },
    'GET /api/calls/settings': settingsOf({ githubReady: false, githubTimelapse: false }),
  });
  const { root, spring } = await start({ routes, showcase: SHOWCASE, course: 'CSA' });
  await settleAll();
  assert.deepEqual(spring.calls.map(call => call.path), ['/api/andon?course=CSA', '/api/calls/settings']);
  assert.equal(root.querySelector('[data-showcase-slide]'), null);
});

test('with ?course= staff get the class TV\'s Built in public switch, saved to Spring', async () => {
  const routes = showcaseRoutes({
    'GET /api/andon?course=CSA': { body: answer(TEAMS, { course: 'CSA' }) },
    'GET /api/github/timelapse/course/CSA': { body: { course: 'CSA', on: false } },
    'PUT /api/github/timelapse/course/CSA': { body: { course: 'CSA', on: true } },
  });
  const { root, spring } = await start({ routes, showcase: SHOWCASE, course: 'CSA' });
  await settleAll();
  const toggle = root.querySelector('[data-showcase-slide]');
  assert.ok(toggle);
  assert.equal(shown(toggle.closest('label')), 'Built in public on the CSA TV');
  assert.equal(toggle.checked, false);
  assert.equal(root.querySelector(`[id="${toggle.getAttribute('aria-describedby')}"]`).textContent, SHOWCASE.slide_hint);
  toggle.checked = true;
  toggle.dispatchEvent(fakeEvent('change'));
  await settleAll();
  assert.equal(toggle.checked, true);
  assert.deepEqual(spring.calls.filter(call => call.method === 'PUT').map(call => call.path), ['/api/github/timelapse/course/CSA']);
});

test('a switch Spring turns down goes back, and says so', async () => {
  const routes = showcaseRoutes({
    'GET /api/andon?course=CSA': { body: answer(TEAMS, { course: 'CSA' }) },
    'GET /api/github/timelapse/course/CSA': { body: { course: 'CSA', on: false } },
    'PUT /api/github/timelapse/course/CSA': { status: 503, body: { reason: 'GITHUB_BUSY' } },
  });
  const { root } = await start({ routes, showcase: SHOWCASE, course: 'CSA' });
  await settleAll();
  const toggle = root.querySelector('[data-showcase-slide]');
  toggle.checked = true;
  toggle.dispatchEvent(fakeEvent('change'));
  await settleAll();
  assert.equal(toggle.checked, false);
  assert.match(shown(root), /Couldn’t change the CSA TV\. Try again\./);
});
