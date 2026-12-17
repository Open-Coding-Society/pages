// The mentor lounge (js/mentor-lounge.js) on the Messages fake DOM: a mentor's teams and calls, their
// tickets with Visit, the hours this month, and who the lounge is for. Run: node --test _projects/systems/help-desk/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom, fakeEvent, settle } from '../../messages/tests/fake-dom.mjs';
import { MentorLounge } from '../js/mentor-lounge.js';

const yaml = name => readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');
const EVIL = '<img src=x onerror=alert(1)>';

// The lounge on a fake API: a mentor of two teams, Comm's ticket waiting, Jarvis's call on.
function lounge(overrides = {}) {
  const calls = [];
  const record = (name, value) => async (...args) => {
    calls.push([name, ...args]);
    if (value instanceof Error) throw value;
    return typeof value === 'function' ? value(...args) : value;
  };
  const api = {
    me: record('me', { id: 3, uid: 'callmentor', name: 'Morgan Mentor', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_MENTOR' }] }),
    groupsOf: record('groupsOf', [{ id: 12, name: 'OCS Comm and Cap' }, { id: 13, name: 'Jarvis3000' }, { id: 20, name: 'CSA' }]),
    helpLine: record('helpLine', { course: null, waiting: 2, next: 'OCS Comm and Cap', teams: [
      { ticket: 7, team: 'OCS Comm and Cap', waitedMinutes: 6, requestId: 'r-7', groupId: 12 },
      { ticket: 9, team: 'Other Team', waitedMinutes: 2, requestId: 'r-9', groupId: 99 },
    ], visits: [] }),
    mentorHours: record('mentorHours', { hours: [], totals: { pendingMinutes: 12, approvedMinutes: 90, monthApprovedMinutes: 45 } }),
    liveCalls: record('liveCalls', [{ id: 5, title: 'Jarvis3000', contextType: 'GROUP', count: 3 }]),
    visit: record('visit', { ticket: 7, requestId: 'r-7', groupId: 12, team: 'OCS Comm and Cap', expiresAt: '2026-12-16T20:20:00Z', teacherHere: false }),
    ...overrides,
  };
  const teams = [{ group: 'OCS Comm and Cap', title: 'Comm', url: '/capstone/communication-system/#team-room' },
    { group: 'Jarvis3000', title: 'Jarvis', url: '/capstone/jarvis/#team-room' }];
  const fetchImpl = async () => ({ ok: true, json: async () => teams });
  const words = Object.fromEntries(yaml('lounge.yml').split('\n').filter(text => /^[a-z_]+: /.test(text))
    .map(text => text.match(/^([a-z_]+): (.*)$/).slice(1)).map(([key, value]) => [key, value.replace(/^'(.*)'$/, '$1')]));
  words.reasons = { ALREADY_VISITED: 'Another visit already answered that ticket.' };
  return { api, calls, fetchImpl, words };
}

async function openLounge(overrides) {
  installFakeDom();
  const root = document.createElement('div');
  document.body.append(root);
  const setup = lounge(overrides);
  const page = await MentorLounge.start({ root, api: setup.api, words: setup.words, baseurl: '/pages', teamsUrl: '/pages/capstone/teams.json', fetchImpl: setup.fetchImpl });
  await settle();
  return { root, page, ...setup };
}

test('the lounge shows a mentor’s teams with their calls, only their tickets, and their hours this month', async () => {
  const { root } = await openLounge();
  const cards = root.querySelectorAll('.ocs__hub-card');
  assert.deepEqual(cards.map(card => card.querySelector('.ocs__hub-card-title').textContent), ['Jarvis3000', 'OCS Comm and Cap']);
  assert.equal(cards[0].getAttribute('href'), '/pages/capstone/jarvis/#team-room');
  assert.equal(cards[0].querySelector('.ocs__status-pill').textContent, 'Call on · 3 in it');
  assert.equal(cards[1].querySelector('.ocs__status-pill').textContent, 'No call right now');
  const rows = root.querySelectorAll('.ocs__board-row');
  assert.deepEqual(rows.map(row => row.querySelector('.ocs__board-what').textContent), ['OCS Comm and Cap'], 'another team’s ticket isn’t this mentor’s');
  assert.deepEqual(root.querySelectorAll('dd').map(dd => dd.textContent), ['45 min', '12 min']);
});

test('each part of the lounge is a card with its title first, the way Calls home lays out its bands', async () => {
  const { root } = await openLounge();
  const sections = root.children.filter(node => node.tagName === 'SECTION');
  assert.equal(sections.length, 3);
  sections.forEach(section => {
    assert.ok(section.className.split(' ').includes('ocs__card'), 'a card encloses the part, so its title sits with it');
    const first = section.children[0];
    assert.equal(first.tagName, 'H3');
    assert.ok(first.className.split(' ').includes('ocs__section-title'));
  });
  const [, line] = sections;
  assert.equal(line.children[1].hidden, true, 'the visit notice takes no room until there is a visit');
  assert.equal(line.children[1].className, '', 'a grammar class that sets display (ocs__stack) would beat the hidden attribute');
});

test('Visit opens the visit, says the mentor waits for a teacher, and the ticket leaves', async () => {
  const { root, calls } = await openLounge();
  const visit = root.querySelector('.ocs__board-row').querySelector('button');
  assert.equal(visit.getAttribute('aria-label'), 'Visit OCS Comm and Cap, help line #7');
  visit.dispatchEvent(fakeEvent('click', { target: visit }));
  await settle();
  assert.deepEqual(calls.filter(call => call[0] === 'visit').map(call => call[1]).slice(0, 1), ['r-7']);
  assert.match(root.querySelector('.ocs__callout').textContent, /Wait in the team call’s lobby until a teacher joins/);
  assert.equal(root.querySelector('.ocs__callout').querySelector('a').getAttribute('href'), '/pages/capstone/communication-system/#team-room');
  // The Visit button leaves with its row, so focus goes to the next step, which reads the sentence with it.
  const link = root.querySelector('.ocs__callout').querySelector('a');
  assert.equal(document.activeElement, link);
  const said = root.querySelector('.ocs__callout').querySelectorAll('p').find(node => node.id && node.id === link.getAttribute('aria-describedby'));
  assert.match(said.textContent, /Wait in the team call’s lobby until a teacher joins/);
});

test('a visited ticket leaves the board: the kit’s leave takes it out, or it goes at once without the kit', async () => {
  const { root } = await openLounge();
  const visit = root.querySelector('.ocs__board-row').querySelector('button');
  visit.dispatchEvent(fakeEvent('click', { target: visit }));
  await settle();
  assert.equal(root.querySelectorAll('.ocs__board-row').length, 0, 'without the kit the row goes at once');
  assert.match(root.textContent, /None of your teams is waiting\./, 'the last ticket gone, the line says so');

  installFakeDom();
  const host = document.createElement('div');
  document.body.append(host);
  const setup = lounge();
  const left = [];
  const motion = { Motion: { leave(element) { left.push(element); element.remove(); return Promise.resolve(); } } };
  await MentorLounge.start({ root: host, api: setup.api, words: setup.words, baseurl: '/pages', teamsUrl: '/pages/capstone/teams.json', fetchImpl: setup.fetchImpl, motion });
  await settle();
  const row = host.querySelector('.ocs__board-row');
  row.querySelector('button').dispatchEvent(fakeEvent('click', { target: row.querySelector('button') }));
  await settle();
  assert.deepEqual(left, [row], 'the kit’s leave takes the row out, so it leaves no gap');
  assert.equal(host.querySelectorAll('.ocs__board-row').length, 0);
});

test('a refused visit is said in words and the button comes back', async () => {
  const refusal = Object.assign(new Error('The Help Desk answered HTTP 409.'), { status: 409, reason: 'ALREADY_VISITED' });
  const { root } = await openLounge({ visit: async () => { throw refusal; } });
  const visit = root.querySelector('.ocs__board-row').querySelector('button');
  visit.dispatchEvent(fakeEvent('click', { target: visit }));
  await settle();
  assert.equal(visit.disabled, false);
  assert.match(root.textContent, /Another visit already answered that ticket/);
});

test('the lounge is for mentors, and a visitor who isn’t signed in is asked to sign in', async () => {
  const student = await openLounge({ me: async () => ({ id: 1, uid: 'callstudent1', roles: ['ROLE_STUDENT'] }) });
  assert.match(student.root.textContent, /The lounge is for mentors/);
  assert.equal(student.calls.filter(call => call[0] !== 'me').length, 0, 'nothing else is asked');
  const visitor = await openLounge({ me: async () => { throw new Error('401'); } });
  assert.match(visitor.root.textContent, /Sign in to see your teams/);
});

test('the lounge sets team names as text', async () => {
  const { root } = await openLounge({
    groupsOf: async () => [{ id: 12, name: EVIL }],
    helpLine: async () => ({ waiting: 1, next: EVIL, teams: [{ ticket: 7, team: EVIL, waitedMinutes: 1, requestId: 'r', groupId: 12 }], visits: [] }),
  });
  assert.equal(root.querySelectorAll('img').length, 0);
});
