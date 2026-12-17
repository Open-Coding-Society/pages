// The "Team room" link in a group's header (team-room-link.js): a capstone team's group links to
// its room page, from /capstone/teams.json read once per page and matched by the group's exact
// name. No file, a failed read, no entry or a link off the site means no link.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom, settle } from './fake-dom.mjs';

const { document } = installFakeDom();

const { TeamRoomLink } = await import('../js/team-room-link.js');

const TEAMS = [
  { group: 'OCS Comm and Cap', title: 'Communication and Capstone', url: '/pages/capstone/2026/comm-and-cap/' },
  { group: 'Jarvis3000', title: 'Jarvis3000', url: '/pages/capstone/jarvis3000/' },
  { group: 'Bad Link', title: 'x', url: 'javascript:alert(1)' },
  { group: 'Off Site', title: 'x', url: 'https://example.com/room' },
  { group: 'Protocol Relative', title: 'x', url: '//example.com/room' },
];

function makeLink(options = {}) {
  const link = document.createElement('a');
  link.className = 'dm__action hidden';
  const reads = [];
  const room = new TeamRoomLink({
    link,
    teamsUrl: '/pages/capstone/teams.json',
    readJson: async url => { reads.push(url); return TEAMS; },
    ...options,
  });
  return { link, room, reads };
}

const shown = link => !link.classList.contains('hidden');

test('a group a capstone team chats in links to its room; any other conversation shows no link', async () => {
  const { link, room } = makeLink();
  await room.show('group', 'OCS Comm and Cap');
  assert.equal(shown(link), true);
  assert.equal(link.getAttribute('href'), '/pages/capstone/2026/comm-and-cap/');
  assert.equal(link.getAttribute('title'), 'Communication and Capstone');

  await room.show('group', 'ocs comm and cap');
  assert.equal(shown(link), false, 'names match exactly, as the capstone plugin checks them');
  await room.show('dm', 'OCS Comm and Cap');
  assert.equal(shown(link), false);
  await room.show('group', 'CSA');
  assert.equal(shown(link), false);
  room.hide();
  assert.equal(shown(link), false);
});

test('the file is read once for the page, however many groups open', async () => {
  const { room, reads } = makeLink();
  await room.show('group', 'Jarvis3000');
  await room.show('group', 'CSA');
  await room.show('group', 'OCS Comm and Cap');
  assert.deepEqual(reads, ['/pages/capstone/teams.json']);
});

test('without the file\'s address (no capstone system on the site) nothing is read and no link shows', async () => {
  const { link, room, reads } = makeLink({ teamsUrl: null });
  await room.show('group', 'OCS Comm and Cap');
  assert.deepEqual(reads, []);
  assert.equal(shown(link), false);
});

test('a read that fails shows no link and is not tried again', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  let reads = 0;
  const { link, room } = makeLink({ readJson: async () => { reads += 1; throw new Error('GET /pages/capstone/teams.json answered HTTP 404'); } });
  await room.show('group', 'OCS Comm and Cap');
  await room.show('group', 'OCS Comm and Cap');
  assert.equal(shown(link), false);
  assert.equal(reads, 1);
  assert.equal(warn.mock.callCount(), 1);
});

test('a link that leaves the site, or isn\'t a link at all, is never offered', async () => {
  const { link, room } = makeLink();
  for (const name of ['Bad Link', 'Off Site', 'Protocol Relative']) {
    await room.show('group', name);
    assert.equal(shown(link), false, name);
  }
  assert.deepEqual(TeamRoomLink.roomsFrom({ not: 'a list' }), new Map());
  assert.deepEqual(TeamRoomLink.roomsFrom([null, { group: 7, url: '/x/' }, { group: 'A', url: '/a/' }]),
    new Map([['A', { url: '/a/', title: '' }]]));
});

test('an answer that comes after another conversation opened leaves that one alone', async () => {
  let answer;
  const { link, room } = makeLink({ readJson: () => new Promise(resolve => { answer = resolve; }) });
  const first = room.show('group', 'OCS Comm and Cap');
  room.show('dm', 'Grace Hopper');
  await settle();
  answer(TEAMS);
  await first;
  await settle();
  assert.equal(shown(link), false);
});

test('a page without the link in its markup still opens conversations', async () => {
  const room = new TeamRoomLink({ link: null, teamsUrl: '/capstone/teams.json', readJson: async () => TEAMS });
  await room.show('group', 'OCS Comm and Cap');
  room.hide();
});
