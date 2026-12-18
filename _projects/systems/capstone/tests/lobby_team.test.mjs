// LobbyTeam (js/lobby-team.js): whether a call's lobby is a capstone team's, for the GitHub loop's lobby
// panels: a board call in a group is; another group call is when /capstone/teams.json lists the group.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answer } from '../../calls/tests/helpers.mjs';
import { LobbyTeam } from '../js/lobby-team.js';

const TEAMS = [{ group: 'OCS Comm and Cap', title: 'OCS Comms', url: '/capstone/2026/comm/#team-room' }];
const context = ({ purpose = 'board', contextType = 'GROUP', contextKey = '12', title = 'OCS Comm and Cap', teams = TEAMS, teamsUrl = '/capstone/teams.json' } = {}) => {
  const asked = [];
  return {
    asked,
    room: { id: 41, purpose, contextType, contextKey, title },
    links: { teams: teamsUrl },
    siteFetch: async url => { asked.push(url); return teams ? answer(200, teams) : answer(404); },
  };
};

test('a board call in a group is its team\'s, with the capstone entry when there is one', async () => {
  const found = await LobbyTeam.find(context());
  assert.deepEqual(found, { groupId: 12, team: TEAMS[0], name: 'OCS Comms' });
  const unlisted = await LobbyTeam.find(context({ title: 'Mentor hour' }));
  assert.deepEqual(unlisted, { groupId: 12, team: null, name: 'Mentor hour' });
});

test('another group call is a team\'s only when the capstone page lists its group', async () => {
  assert.equal((await LobbyTeam.find(context({ purpose: null })))?.groupId, 12);
  assert.equal(await LobbyTeam.find(context({ purpose: null, title: 'Study buddies' })), null);
  assert.equal(await LobbyTeam.find(context({ purpose: 'meeting', teamsUrl: null })), null, 'no capstone system built');
});

test('a course call, a DM, or a group id that isn\'t one is never a team\'s, and nothing is fetched', async () => {
  for (const options of [{ contextType: 'COURSE', contextKey: 'CSA' }, { contextType: 'DM' }, { contextKey: 'abc' }, { contextKey: '0' }]) {
    const lobby = context(options);
    assert.equal(await LobbyTeam.find(lobby), null);
    assert.deepEqual(lobby.asked, []);
  }
});
