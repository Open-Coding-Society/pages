// Board in the room: the team's board (from /capstone/teams.json, or a pasted link) drawn by Kanban's own module in
// the call once someone opens it; a personal board says why it can't show; Show on the TV sends column names, counts and card titles only
// on the relay's board channel; Stop takes it off; leaving the call unmounts the board.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallBoard } from '../js/call-board.js';

const TEXT = {
  title: 'Board', idle: 'Put the team’s board in the call, and on the TV.', link_label: 'Board link', open: 'Open the board', open_team: 'Open the team’s board',
  not_board: 'That isn’t a GitHub project board or a repository’s issues.', personal: 'GitHub only shows a personal board’s cards to people signed in to GitHub. Move the board to an organization to show it here.',
  no_template: 'This page can’t draw boards. Open it on GitHub instead.', open_github: 'Open on GitHub', show_tv: 'Show on the TV', stop_tv: 'Take it off the TV', on_tv: 'On the TV', change: 'Use another board',
};
const TEAM_BOARD = 'https://github.com/orgs/ocs-demo/projects/3';

function fakeKanban(document, log) {
  return {
    parseBoardUrl: (url) => (url.includes('/users/') ? { personal: true, url } : url.startsWith('https://github.com/orgs/') ? { personal: false, url } : null),
    createKanbanSection: ({ url, title }) => {
      log.created.push({ url, title });
      const section = document.createElement('section');
      section.setAttribute('data-ocs-kanban', '');
      const board = document.createElement('ul');
      board.className = 'ocs__kanban-board';
      [['To do', ['Week view', 'Login page', 'Dark mode']], ['Done', []]].forEach(([name, cards]) => {
        const column = document.createElement('li');
        column.className = 'ocs__kanban-column';
        const heading = document.createElement('div');
        const strong = document.createElement('strong');
        strong.textContent = name;
        const pill = document.createElement('b');
        pill.className = 'ocs__status-pill ocs__status-pill--neutral';
        pill.textContent = String(cards.length + (name === 'To do' ? 4 : 0));
        heading.append(strong, pill);
        column.appendChild(heading);
        cards.forEach((title) => {
          const card = document.createElement('a');
          card.className = 'ocs__kanban-item';
          const words = document.createElement('div');
          words.className = 'ocs__kanban-name';
          words.textContent = title;
          const people = document.createElement('div');
          people.className = 'ocs__kanban-note';
          people.textContent = 'callstudent1-gh';
          card.append(words, people);
          column.appendChild(card);
        });
        board.appendChild(column);
      });
      section.appendChild(board);
      return section;
    },
    mountKanbanBoard: () => {
      log.mounted += 1;
      return { refresh() {}, unmount() { log.unmounted += 1; } };
    },
  };
}

async function mount({ teams = [], board = null, sends = 'ok', canModerate = true, stage = null } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const log = { created: [], mounted: 0, unmounted: 0 };
  const relayed = [];
  const sections = { board, stage };
  const state = { section: (name) => sections[name] ?? null, get: () => ({ sections }) };
  const handle = CallBoard.mount(slot, {
    text: TEXT, room: { id: 41, canModerate, title: 'OCS Comm and Cap' }, state, kanban: fakeKanban(document, log), self: { identity: 'id-ada', roles: [] },
    links: { teams: '/capstone/teams.json' }, siteFetch: async () => ({ ok: true, json: async () => teams }),
    relay: { send: async (channel, payload) => { if (sends !== 'ok') throw Object.assign(new Error(sends), { reason: sends }); relayed.push({ channel, payload }); } },
    reasonWords: (code) => `words for ${code}`,
  });
  handle.update(state);
  await settle();
  await settle();
  const set = async (value) => { sections.board = value; handle.update(state); await settle(); };
  const openTeam = async () => {
    slot.querySelector('[data-call="board-team"]').click();
    await settle();
    await settle();
  };
  return { slot, handle, log, relayed, set, openTeam };
}

// Every laptop in a call would otherwise ask GitHub for the board as it joins, out of the 60 requests an hour a school's
// network gets without a token; the UI Builder's board block waits for a click for the same reason.
test('the team’s board from the capstone page waits for a click, so joining asks GitHub nothing', async () => {
  const panel = await mount({ teams: [{ group: 'Another team', title: 'X', url: '/x', board: 'https://github.com/orgs/x/projects/1' }, { group: 'OCS Comm and Cap', title: 'Comm and Cap', url: '/capstone/comm', board: TEAM_BOARD }] });
  assert.deepEqual(panel.log.created, []);
  assert.equal(panel.log.mounted, 0);
  assert.ok(panel.slot.querySelector('[data-ocs-kanban]') === null);
  assert.equal(panel.slot.querySelector('[data-call="board-team"]').textContent.trim(), 'Open the team’s board');
  await panel.openTeam();
  assert.deepEqual(panel.log.created, [{ url: TEAM_BOARD, title: 'Comm and Cap' }]);
  assert.equal(panel.log.mounted, 1);
  assert.ok(panel.slot.querySelector('[data-ocs-kanban]'));
  panel.slot.querySelector('[data-call="board-change"]').click();
  await settle();
  assert.ok(panel.slot.querySelector('[data-call="board-team"]'), 'Use another board offers the team’s board again');
});

test('without one, a pasted link opens; a personal board says why it can’t, and other links are refused', async () => {
  const panel = await mount();
  assert.ok(panel.slot.querySelector('[data-call="board-team"]') === null, 'no team board, no offer');
  const open = (url) => { panel.slot.querySelector('[data-call="board-link"]').value = url; panel.slot.querySelector('[data-call="board-open"]').click(); };
  open('https://github.com/users/ada/projects/2');
  await settle();
  assert.equal(panel.log.created.length, 0);
  assert.match(panel.slot.textContent, /Move the board to an organization/);
  open('https://example.com/board');
  await settle();
  assert.match(panel.slot.textContent, /isn’t a GitHub project board/);
  open(TEAM_BOARD);
  await settle();
  assert.equal(panel.log.created.length, 1);
});

test('Show on the TV sends names, counts and titles only; Stop takes it off', async () => {
  const panel = await mount({ teams: [{ group: 'OCS Comm and Cap', title: 'Comm and Cap', url: '/c', board: TEAM_BOARD }] });
  await panel.openTeam();
  panel.slot.querySelector('[data-call="board-show"]').click();
  await settle();
  assert.deepEqual(panel.relayed, [{ channel: 'board', payload: { title: 'Comm and Cap', columns: [{ name: 'To do', count: 7, titles: ['Week view', 'Login page', 'Dark mode'] }, { name: 'Done', count: 0, titles: [] }] } }]);
  assert.doesNotMatch(JSON.stringify(panel.relayed), /callstudent1-gh/);
  await panel.set({ title: 'Comm and Cap', by: 'id-teacher' });
  assert.match(panel.slot.textContent, /On the TV/);
  panel.slot.querySelector('[data-call="board-stop"]').click();
  await settle();
  assert.deepEqual(panel.relayed.at(-1), { channel: 'board', payload: { stopped: true } });
});

// The TV's header already names the team: a board named like the call goes without its name, and the TV says its
// own words for a board instead of the team's name twice.
test('a board named like the call goes to the TV without its name', async () => {
  const panel = await mount({ teams: [{ group: 'OCS Comm and Cap', title: ' ocs comm and CAP ', url: '/c', board: TEAM_BOARD }] });
  await panel.openTeam();
  panel.slot.querySelector('[data-call="board-show"]').click();
  await settle();
  assert.equal(panel.relayed[0].payload.title, '');
});

test('a refused post says so in words', async () => {
  const panel = await mount({ teams: [{ group: 'OCS Comm and Cap', title: 'Comm and Cap', url: '/c', board: TEAM_BOARD }], sends: 'NOT_ALLOWED' });
  await panel.openTeam();
  panel.slot.querySelector('[data-call="board-show"]').click();
  await settle();
  assert.match(panel.slot.textContent, /words for NOT_ALLOWED/);
});

test('leaving the call unmounts the board', async () => {
  const panel = await mount({ teams: [{ group: 'OCS Comm and Cap', title: 'Comm and Cap', url: '/c', board: TEAM_BOARD }] });
  await panel.openTeam();
  panel.handle.destroy();
  assert.equal(panel.log.unmounted, 1);
});

test('everyone reads the board here; the presenter on stage or a moderator puts it on the TV', async () => {
  const teams = [{ group: 'OCS Comm and Cap', title: 'Comm and Cap', url: '/c', board: TEAM_BOARD }];
  const member = await mount({ teams, canModerate: false });
  await member.openTeam();
  assert.ok(member.slot.querySelector('[data-ocs-kanban]'));
  assert.ok(member.slot.querySelector('[data-call="board-show"]') === null);
  const presenter = await mount({ teams, canModerate: false, stage: { lineup: [{ identity: 'id-ada' }], current: 0 } });
  await presenter.openTeam();
  assert.ok(presenter.slot.querySelector('[data-call="board-show"]'));
});

test('the board link box is the grammar’s input', async () => {
  const panel = await mount();
  assert.ok(panel.slot.querySelector('[data-call="board-link"]').className.split(' ').includes('ocs__input'));
});
