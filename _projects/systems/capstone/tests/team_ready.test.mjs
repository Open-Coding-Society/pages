// The Team Room's Ready tab (data/team_room_sections/ready.yml, js/team-ready.js; docs/github-showcase.md):
// "Ready for Night at the Museum? 4 of 6" with an ocs__progress, one board row per check saying exactly
// what to do, read from GitHub when the tab first shows and again on Check again; under it, the team's
// commits week by week. Staff read why live ship moments are off. Calls or GitHub off: it asks nothing.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { ShowcaseApi, TeamReady } from '../js/team-ready.js';
import { READY, SETTINGS, TIMELAPSE, XSS, fakeSpring, fakeTimers, readData, showcaseMotion, shown } from './showcase_fixtures.mjs';
import { fakeIntersections, mentor, sectionContext, student, teacher } from './team_room_fixtures.mjs';

const ENTRY = readData('team_room_sections/ready');

function spring({ settings = [200, SETTINGS()], ready = [200, READY()], timelapse = [200, TIMELAPSE()] } = {}) {
  const answers = { settings, ready, timelapse };
  const server = fakeSpring((method, path) => {
    if (path === '/api/calls/settings') return answers.settings;
    if (path === '/api/github/ready/7') {
      if (answers.ready === 'offline') throw new TypeError('Failed to fetch');
      return answers.ready;
    }
    if (path === '/api/github/timelapse/7') return answers.timelapse;
    return [404, { reason: 'NO_ROUTE' }];
  });
  return { ...server, answers };
}

// github-loop's Repo tab as a room has it: TeamRepo.host(groupId) is the place at the end of that tab for
// this checklist, or null when the tab has no place for the team.
function repoModule({ place = true } = {}) {
  const hosts = new Map();
  return {
    host: id => hosts.get(id) ?? null,
    load: async () => ({
      TeamRepo: {
        host(id) {
          if (!place) return null;
          if (!hosts.has(id)) hosts.set(id, document.createElement('div'));
          return hosts.get(id);
        },
      },
    }),
  };
}

// A room has a Repo tab when its registry lists one (github-loop's repo.yml); `repo` stands in for that tab's
// module. Without one, the module is never asked for: `asked` counts any ask.
async function mountReady({ viewer = student, server = spring(), callLink = {}, reduced = false, watch = null, repo = null } = {}) {
  installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const motion = showcaseMotion({ reduced });
  const timers = fakeTimers();
  const context = sectionContext('ready', {
    texts: ENTRY.text, viewer, api: server.api, callLink, motion, timers,
    IntersectionObserver: watch?.IntersectionObserver ?? null,
    textsFor: name => (name === 'repo' && repo ? { tab: 'Repo', title: 'Repo' } : {}),
  });
  const asked = [];
  const importRepo = repo ? repo.load : async () => {
    asked.push('team-repo.js');
    throw new Error('this room has no Repo tab');
  };
  const handle = TeamReady.mount(slot, context, { importRepo });
  await settle();
  await settle();
  await settle();
  return { slot, context, handle, motion, timers, server, asked };
}

const rows = slot => slot.querySelectorAll('.ocs__board-row');
const score = node => node.querySelector('.ocs__readout-item')?.querySelector('dd')?.textContent;
const row = (slot, id) => rows(slot).find(node => node.dataset.check === id);
const paths = server => server.calls.map(call => `${call.method} ${call.path}`);

test('the section is a tab after Advice, a card for everyone in the room, with words for every check', () => {
  assert.equal(ENTRY.placement, 'tab');
  assert.equal(ENTRY.order, 75);
  assert.equal(ENTRY.audience, 'everyone');
  assert.equal(ENTRY.look, 'card');
  assert.equal(ENTRY.class, 'TeamReady');
  assert.equal(ENTRY.module, 'assets/js/projects/capstone/team-ready.js');
  assert.equal(ENTRY.text.title, 'Ready for Night at the Museum?');
  assert.equal(ENTRY.text.tab, 'Ready');
  ['readme', 'description', 'homepage', 'checks', 'pushed', 'pulls'].forEach(id => assert.equal(typeof ENTRY.text[id], 'string', id));
});

test('with calls off it steps aside and asks Spring nothing', async () => {
  const server = spring();
  const { context } = await mountReady({ server, callLink: null });
  assert.equal(context.hidden, true);
  assert.deepEqual(server.calls, []);
});

test('with GitHub off it steps aside after the settings, and asks GitHub nothing', async () => {
  const server = spring({ settings: [200, SETTINGS({ githubReady: false, githubShip: false, githubTimelapse: false })] });
  const { context } = await mountReady({ server });
  assert.equal(context.hidden, true);
  assert.deepEqual(paths(server), ['GET /api/calls/settings']);
});

test('it reads GitHub when the tab first comes into view, not before', async () => {
  const watch = fakeIntersections();
  const server = spring();
  const { slot } = await mountReady({ server, watch });
  assert.deepEqual(paths(server), ['GET /api/calls/settings']);
  assert.match(shown(slot), /Checking your repo on GitHub…/);
  watch.show([slot]);
  await settle();
  await settle();
  assert.deepEqual(paths(server), ['GET /api/calls/settings', 'GET /api/github/ready/7', 'GET /api/github/timelapse/7']);
  watch.show([slot], 0);
  watch.show([slot]);
  await settle();
  assert.equal(server.calls.length, 3, 'coming back into view within a minute reads nothing again');
});

test('4 of 6: the score and its bar, what is left, and one row per check that says what to do', async () => {
  const { slot } = await mountReady();
  const score = slot.querySelector('.ocs__readout-item');
  assert.equal(score.querySelector('dt').textContent, 'Ready');
  assert.equal(score.querySelector('dd').textContent, '4 of 6');
  const bar = slot.querySelector('progress');
  assert.equal(bar.getAttribute('value'), '4');
  assert.equal(bar.getAttribute('max'), '6');
  assert.equal(bar.getAttribute('aria-label'), '4 of 6 ready');
  assert.match(shown(slot), /2 things to fix before Night at the Museum\./);
  assert.deepEqual(rows(slot).map(node => node.dataset.check), ['readme', 'description', 'homepage', 'checks', 'pushed', 'pulls']);
  assert.ok(row(slot, 'readme').classList.contains('ocs__board-row--done'));
  assert.equal(row(slot, 'readme').querySelector('.ocs__status-pill').textContent, 'Ready');
  assert.ok(row(slot, 'readme').querySelector('.ocs__status-pill').classList.contains('ocs__status-pill--good'));
  const website = row(slot, 'homepage');
  assert.ok(website.classList.contains('ocs__board-row--now'), 'the first thing to fix carries the now edge');
  assert.equal(website.getAttribute('aria-current'), 'step');
  assert.equal(website.querySelector('.ocs__board-what').textContent, 'Website');
  assert.equal(website.querySelector('.ocs__board-where').textContent, ENTRY.text.homepage_fix);
  assert.ok(website.querySelector('.ocs__status-pill').classList.contains('ocs__status-pill--warn'));
  assert.equal(website.querySelector('.ocs__status-pill').textContent, 'To fix');
  assert.equal(row(slot, 'pulls').querySelector('.ocs__board-where').textContent, 'PR #7 has been open 16 days. Merge it or close it.');
  assert.equal(row(slot, 'pulls').classList.contains('ocs__board-row--now'), false, 'one now row');
  assert.equal(row(slot, 'checks').querySelector('.ocs__board-where').textContent, 'Passing on main');
  assert.equal(row(slot, 'pushed').querySelector('.ocs__board-where').textContent, 'Pushed 2 days ago');
  // Every row keeps its three cells, so the board's columns hold and every pill lines up at the end.
  rows(slot).forEach(node => assert.deepEqual(node.children.map(cell => cell.className.split(' ').find(name => name.startsWith('ocs__board-'))),
    ['ocs__board-what', 'ocs__board-where', 'ocs__board-end']));
  assert.equal(row(slot, 'readme').querySelector('.ocs__board-where').hidden, false, 'empty, but still in its column');
  assert.match(shown(slot), /Checked 11:58 AM/);
});

test('each check\'s advice in its other states', async () => {
  const server = spring({
    ready: [200, READY({
      readme: { ok: false, detail: {} },
      checks: { ok: false, detail: { state: 'failing', branch: 'main', failing: ['build', 'lint'] } },
      pushed: { ok: false, detail: { days: 12 } },
      pulls: { ok: false, detail: { count: 3, number: 4, days: 21 } },
    })],
  });
  const { slot } = await mountReady({ server });
  const where = id => row(slot, id).querySelector('.ocs__board-where').textContent;
  assert.equal(where('readme'), 'Add a README: on GitHub, Add file, then Create new file, and name it README.md.');
  assert.equal(where('checks'), 'Failing on main: build, lint. Open the Actions tab, fix the first failing step, then push.');
  assert.equal(where('pushed'), 'Nothing pushed for 12 days. Commit what you have and push it.');
  assert.equal(where('pulls'), 'PR #4 has been open 21 days, and 2 more are waiting too. Merge them or close them.');
  assert.ok(row(slot, 'readme').classList.contains('ocs__board-row--now'));
});

test('checks still running wait rather than ask for a fix; an empty repo has none yet and no push', async () => {
  const server = spring({
    ready: [200, READY({
      checks: { ok: false, detail: { state: 'pending', branch: 'main', failing: [] } },
      pushed: { ok: false, detail: { days: null } },
    })],
  });
  const { slot } = await mountReady({ server });
  const pill = row(slot, 'checks').querySelector('.ocs__status-pill');
  assert.equal(pill.textContent, 'Running');
  assert.ok(pill.classList.contains('ocs__status-pill--waiting'));
  assert.equal(row(slot, 'checks').querySelector('.ocs__board-where').textContent, 'Still running on main. Look again in a few minutes.');
  assert.equal(row(slot, 'pushed').querySelector('.ocs__board-where').textContent, 'Nothing pushed yet. Commit your first files and push them.');
  const empty = await mountReady({ server: spring({ ready: [200, READY({ checks: { ok: true, detail: { state: 'none', branch: null, failing: [] } } })] }) });
  assert.equal(row(empty.slot, 'checks').querySelector('.ocs__board-where').textContent, 'No checks yet');
});

test('all six: the whole bar, the line that says so, and no row asking for anything', async () => {
  const server = spring({ ready: [200, READY({ homepage: { ok: true, detail: {} }, pulls: { ok: true, detail: { count: 0 } } })] });
  const { slot } = await mountReady({ server });
  assert.equal(slot.querySelector('.ocs__readout-item').querySelector('dd').textContent, '6 of 6');
  assert.match(shown(slot), /All six are ready\. Your repo is set for Night at the Museum\./);
  assert.equal(rows(slot).filter(node => node.classList.contains('ocs__board-row--now')).length, 0);
  assert.equal(row(slot, 'pulls').querySelector('.ocs__board-where').textContent, 'None waiting too long');
});

test('a check\'s name from GitHub is only ever text', async () => {
  const server = spring({ ready: [200, READY({ checks: { ok: false, detail: { state: 'failing', branch: 'main', failing: [XSS] } } })] });
  const { slot } = await mountReady({ server });
  assert.equal(slot.querySelector('img'), null);
  assert.ok(row(slot, 'checks').querySelector('.ocs__board-where').textContent.includes(XSS));
});

test('no repo, a private repo and a missing one each say what to do, and draw no chart', async () => {
  for (const [reason, status, words] of [['GITHUB_NO_REPO', 404, ENTRY.text.no_repo], ['GITHUB_REPO_PRIVATE', 403, ENTRY.text.private], ['GITHUB_NOT_FOUND', 404, ENTRY.text.not_found]]) {
    const server = spring({ ready: [status, { reason }], timelapse: [status, { reason }] });
    // eslint-disable-next-line no-await-in-loop -- one room at a time
    const { slot } = await mountReady({ server });
    assert.equal(shown(slot.querySelector('[data-ready-note]')), words, reason);
    assert.equal(slot.querySelector('.ocs__board'), null);
    assert.equal(slot.querySelector('.ocs__columns'), null);
  }
});

test('busy with a last check: that copy, and when it was from', async () => {
  const copy = { ...READY(), asOf: '2026-12-16T18:40:00Z', stale: true };
  const server = spring({ ready: [503, { reason: 'GITHUB_BUSY', stale: true, asOf: '2026-12-16T18:40:00Z', copy }] });
  const { slot } = await mountReady({ server });
  assert.equal(rows(slot).length, 6);
  assert.match(shown(slot), /From 10:40 AM: GitHub is busy, so this is the last check\./);
});

test('busy with nothing kept, or Spring out of reach: the words and Check again, which reads again', async () => {
  const server = spring({ ready: [503, { reason: 'GITHUB_BUSY' }] });
  const { slot, motion } = await mountReady({ server });
  assert.match(shown(slot), /GitHub is busy right now\. Check again in a few minutes\./);
  server.answers.ready = 'offline';
  slot.querySelector('[data-ready-check]').dispatchEvent(fakeEvent('click'));
  await settle();
  await settle();
  assert.match(shown(slot), /Couldn’t check your repo\./);
  assert.ok(slot.querySelector('.ocs__banner--bad'));
  server.answers.ready = [200, READY()];
  slot.querySelector('[data-ready-check]').dispatchEvent(fakeEvent('click'));
  await settle();
  await settle();
  assert.equal(rows(slot).length, 6);
  assert.deepEqual(motion.calls.pending, ['Checking…', 'Checking…']);
});

test('Check again reads GitHub again: the score turns over and a row that changed lands', async () => {
  const server = spring();
  const { slot, motion, timers } = await mountReady({ server });
  server.answers.ready = [200, READY({ homepage: { ok: true, detail: {} } })];
  const button = slot.querySelector('[data-ready-check]');
  assert.equal(button.textContent, 'Check again');
  button.dispatchEvent(fakeEvent('click'));
  await settle();
  await settle();
  assert.equal(paths(server).filter(path => path === 'GET /api/github/ready/7').length, 2);
  assert.ok(motion.calls.flap.some(call => call.text === '5 of 6'));
  assert.deepEqual(motion.calls.done, ['Checked']);
  assert.ok(row(slot, 'homepage').hasAttribute('data-fresh'));
  assert.equal(row(slot, 'readme').hasAttribute('data-fresh'), false, 'only what changed');
  timers.tick(1200);
  assert.equal(row(slot, 'homepage').hasAttribute('data-fresh'), false, 'the tint settles back');
  assert.ok(row(slot, 'pulls').classList.contains('ocs__board-row--now'), 'the now edge moves on to the next thing to fix');
});

test('someone not on the team never sees it', async () => {
  const server = spring({ ready: [403, { reason: 'NOT_ON_THE_TEAM' }] });
  const { context } = await mountReady({ server });
  assert.equal(context.hidden, true);
});

test('staff read why live ship moments are off; students and mentors don\'t, and nobody does when they\'re on', async () => {
  const off = () => spring({ settings: [200, SETTINGS({ githubShip: false })] });
  const staff = await mountReady({ viewer: teacher, server: off() });
  assert.equal(shown(staff.slot.querySelector('.ocs__callout')), ENTRY.text.ship_off);
  assert.match(ENTRY.text.ship_off, /GITHUB_API_TOKEN/);
  for (const viewer of [student, mentor]) {
    // eslint-disable-next-line no-await-in-loop -- one room at a time
    const { slot } = await mountReady({ viewer, server: off() });
    assert.equal(slot.querySelector('.ocs__callout'), null);
  }
  const on = await mountReady({ viewer: teacher });
  assert.equal(on.slot.querySelector('.ocs__callout'), null);
});

test('in a room with the Repo tab, the checklist sits at the end of that tab under its own heading, and its own tab steps aside', async () => {
  const repo = repoModule();
  const { slot, context } = await mountReady({ repo });
  const host = repo.host(7);
  assert.ok(host, 'the Repo tab was asked for its place for team 7');
  assert.equal(context.hidden, true, 'its own tab steps aside');
  assert.deepEqual(slot.children, [], 'nothing is left in its own tab');
  // Its own stack in that place, named by its heading, so it's spaced like a section and read as one.
  assert.equal(host.children.length, 1);
  const box = host.children[0];
  assert.equal(box.tagName, 'SECTION');
  assert.ok(box.matches('.ocs__stack[data-ready-place]'));
  const title = box.children[0];
  assert.equal(title.tagName, 'H4');
  assert.ok(title.matches('.ocs__section-title[data-ready-title]'));
  assert.equal(title.textContent, ENTRY.text.title);
  assert.equal(box.getAttribute('aria-labelledby'), title.getAttribute('id'));
  assert.equal(title.getAttribute('id'), 'team-room-ready-title-7');
  assert.equal(score(host), '4 of 6');
  assert.deepEqual(rows(host).map(node => node.dataset.check), ['readme', 'description', 'homepage', 'checks', 'pushed', 'pulls']);
  assert.ok(host.querySelector('[data-ready-timelapse]'), 'built in public comes along');
});

test('in a room without the Repo tab it keeps its own tab, with no heading of its own, and never asks for the Repo tab', async () => {
  const { slot, context, asked } = await mountReady();
  assert.equal(context.hidden, false);
  assert.deepEqual(asked, []);
  assert.equal(slot.querySelector('[data-ready-title]'), null, 'the tab\'s own title says it');
  assert.equal(score(slot), '4 of 6');
});

test('a Repo tab with no place for this team, or one that fails to load, leaves the checklist in its own tab', async () => {
  const none = await mountReady({ repo: repoModule({ place: false }) });
  assert.equal(none.context.hidden, false);
  assert.equal(score(none.slot), '4 of 6');
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    const broken = await mountReady({ repo: { load: async () => { throw new TypeError('Failed to fetch dynamically imported module'); } } });
    assert.equal(broken.context.hidden, false);
    assert.equal(score(broken.slot), '4 of 6');
  } finally {
    console.warn = warn;
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Repo tab/);
});

test('in the Repo tab, staff read why live ship moments are off right under the checklist\'s heading', async () => {
  const repo = repoModule();
  await mountReady({ viewer: teacher, server: spring({ settings: [200, SETTINGS({ githubShip: false })] }), repo });
  const box = repo.host(7).children[0];
  assert.deepEqual(box.children.slice(0, 2).map(node => node.className), ['ocs__section-title', 'ocs__callout']);
  assert.equal(shown(box.querySelector('.ocs__callout')), ENTRY.text.ship_off);
});

test('in the Repo tab, GitHub off or someone the route turns away hides the checklist and leaves the tab alone', async () => {
  const off = repoModule();
  const quiet = await mountReady({ server: spring({ settings: [200, SETTINGS({ githubReady: false, githubShip: false, githubTimelapse: false })] }), repo: off });
  assert.equal(off.host(7).children[0].hidden, true);
  assert.equal(off.host(7).hidden, false, 'the Repo tab\'s own place is the tab\'s');
  assert.deepEqual(paths(quiet.server), ['GET /api/calls/settings']);
  const refused = repoModule();
  await mountReady({ server: spring({ ready: [403, { reason: 'NOT_ON_THE_TEAM' }] }), repo: refused });
  assert.equal(refused.host(7).children[0].hidden, true);
});

test('in the Repo tab it reads GitHub when that tab comes into view, and destroy empties its place there', async () => {
  const watch = fakeIntersections();
  const server = spring();
  const repo = repoModule();
  const { handle } = await mountReady({ server, watch, repo });
  assert.deepEqual(paths(server), ['GET /api/calls/settings']);
  watch.show([repo.host(7).children[0]]);
  await settle();
  await settle();
  assert.deepEqual(paths(server), ['GET /api/calls/settings', 'GET /api/github/ready/7', 'GET /api/github/timelapse/7']);
  handle.destroy();
  assert.deepEqual(repo.host(7).children, []);
});

test('built in public: the team\'s commits week by week, landing once, with its totals', async () => {
  const { slot, motion } = await mountReady();
  const block = slot.querySelector('[data-ready-timelapse]');
  assert.equal(block.querySelector('h4').textContent, 'Built in public');
  const columns = block.querySelector('.ocs__columns');
  assert.equal(columns.querySelectorAll('.ocs__column').length, 4);
  assert.equal(columns.querySelectorAll('.ocs__column')[2].style.getPropertyValue('--ocs-value'), '1');
  assert.ok(columns.hasAttribute('data-changed'));
  assert.equal(columns.style.getPropertyValue('--ocs-delay'), '', 'in the team room the bars land at once: nothing comes in first');
  assert.ok(motion.calls.flap.some(call => call.text === '28'));
  motion.calls.flap.forEach(call => assert.equal(call.element.style.getPropertyValue('--ocs-delay'), '600ms', 'the totals turn over as the bars finish'));
  assert.equal(block.querySelector('.ocs__columns-axis').querySelectorAll('time').map(time => time.textContent).join(' '), 'Aug 31 Sep 21');
});

test('a chart with no commits yet says so, and a partial count says it counts the newest only', async () => {
  const empty = await mountReady({ server: spring({ timelapse: [200, TIMELAPSE({ weeks: [{ start: '2026-08-31', commits: 0 }], commits: 0, merged: 0 })] }) });
  assert.equal(empty.slot.querySelector('.ocs__columns'), null);
  assert.match(shown(empty.slot.querySelector('[data-ready-timelapse]')), /No commits since Sep 2 yet\. Your first push starts the chart\./);
  const partial = await mountReady({ server: spring({ timelapse: [200, TIMELAPSE({ partial: true })] }) });
  assert.match(shown(partial.slot.querySelector('[data-ready-timelapse]')), /Counts your newest commits only\./);
});

test('without githubTimelapse there is no chart and no read for it', async () => {
  const server = spring({ settings: [200, SETTINGS({ githubTimelapse: false })] });
  const { slot } = await mountReady({ server });
  assert.equal(slot.querySelector('[data-ready-timelapse]'), null);
  assert.equal(paths(server).includes('GET /api/github/timelapse/7'), false);
});

test('reduced motion: the chart is simply there', async () => {
  const { slot, motion } = await mountReady({ reduced: true });
  assert.equal(slot.querySelector('.ocs__columns').hasAttribute('data-changed'), false);
  assert.deepEqual(motion.calls.flap, []);
});

test('ShowcaseApi: the teachers\' switch for a class\'s TV slide', async () => {
  const server = fakeSpring((method, path, body) => (method === 'PUT' ? [200, { course: 'CSA', on: body.on }] : [200, { course: 'CSA', on: false }]));
  assert.deepEqual((await ShowcaseApi.slide(server.api, 'CSA')).data, { course: 'CSA', on: false });
  assert.deepEqual((await ShowcaseApi.setSlide(server.api, 'CSA', true)).data, { course: 'CSA', on: true });
  assert.deepEqual(server.calls.map(call => [call.method, call.path, call.body]), [
    ['GET', '/api/github/timelapse/course/CSA', null],
    ['PUT', '/api/github/timelapse/course/CSA', { on: true }],
  ]);
});

test('destroy stops watching and drawing', async () => {
  const watch = fakeIntersections();
  const server = spring();
  const { slot, handle } = await mountReady({ server, watch });
  handle.destroy();
  watch.show([slot]);
  await settle();
  assert.deepEqual(paths(server), ['GET /api/calls/settings']);
});
