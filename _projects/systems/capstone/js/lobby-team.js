// Whether a call's lobby is a capstone team's (docs/github-loop.md), for the GitHub loop's lobby panels
// (Previously on, Your standup): a board call in a group is its team's; another group call is when
// /capstone/teams.json lists the group by its exact Messages name, which is the room's title. Anything
// else, a course call or a DM, is nobody's team, and nothing is fetched for it.
import { GitHubBrief } from './github-brief.js';

/** LobbyTeam.find(context) gives { groupId, team, name } for a team's lobby, else null. */
export class LobbyTeam {
  /**
   * @param {object} context a call panel's: room {purpose, contextType, contextKey, title}, links.teams,
   *   siteFetch
   */
  static async find(context = {}) {
    const room = context.room ?? {};
    const groupId = Number(room.contextKey);
    if (room.contextType !== 'GROUP' || !Number.isSafeInteger(groupId) || groupId <= 0 || !/^\d+$/.test(String(room.contextKey))) return null;
    const team = await GitHubBrief.team({ teamsUrl: context.links?.teams, group: room.title, fetch: context.siteFetch ?? undefined });
    if (room.purpose !== 'board' && !team) return null;
    return { groupId, team, name: team?.title || room.title || null };
  }
}
