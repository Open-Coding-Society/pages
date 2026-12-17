// The readout when the call is over for this page: why (left, dropped, removed, ended for
// everyone), how long it lasted and how many were in it, then the way on: Rejoin when coming back
// makes sense, the chat in Messages, and a capstone team's room (from /capstone/teams.json). These
// links open in the same tab: the call is over, nothing is lost by leaving.
import { CallDom } from './call-dom.js';
import { CallLink } from './call-link.js';
import { CallModel } from './call-model.js';

// How each way a call ends reads, and whether Rejoin makes sense after it.
const ENDINGS = Object.freeze({
  left: Object.freeze({ key: 'left', rejoin: true }),
  lost: Object.freeze({ key: 'disconnected', rejoin: true }),
  removed: Object.freeze({ key: 'removed', rejoin: false }),
  ended: Object.freeze({ key: 'ended', rejoin: false }),
});

/** CallEnding.nodes({...}) gives the readout's elements; CallEnding.teamRoom(...) finds a team's room. */
export class CallEnding {
  static ENDINGS = ENDINGS;

  /**
   * reason: left | lost | removed | ended; words: what to say (a reason file's line or the glossary);
   * startedAt/endedAt in ms; people: the most who were in at once; context: the room's place.
   */
  static nodes({
    strings, reason, words = null, chatLabel = null, search, startedAt = null, endedAt = null, people = 0, context = null, baseurl = '',
  }) {
    const t = strings.text;
    const ending = ENDINGS[reason] ?? ENDINGS.lost;
    const parts = [CallDom.callout(words ?? t[ending.key])];
    if (startedAt !== null && endedAt !== null && people > 0) parts.push(CallEnding.readout(t, startedAt, endedAt, people));
    const links = [];
    if (ending.rejoin) links.push(CallDom.link(t.rejoin, search || '?', 'ocs__btn accent fill', 'rejoin'));
    const chat = CallEnding.chatLink(context, baseurl);
    if (chat) links.push(CallDom.link(chatLabel ?? t.back_to_chat, chat, 'ocs__btn', 'back-to-chat'));
    // The links row is there even when empty, so a team room found later has its place.
    const row = CallDom.links(...links);
    row.setAttribute('data-call', 'ended-links');
    parts.push(row);
    return parts;
  }

  /** The chat in Messages for a group's or DM's call (null for a course's). */
  static chatLink(context, baseurl = '') {
    return context ? CallLink.toChat(context, baseurl) : null;
  }

  // Length and people, as the grammar's readout.
  static readout(t, startedAt, endedAt, people) {
    const minutes = Math.max(1, Math.round((endedAt - startedAt) / 60000));
    const readout = CallDom.el('dl', 'ocs__readout', { attrs: { 'data-call': 'ended-readout' } });
    [[t.call_length, CallModel.format(t.minutes, { count: minutes })], [t.people, String(people)]].forEach(([term, value]) => {
      const item = CallDom.el('div', 'ocs__readout-item');
      item.append(CallDom.el('dt', '', { text: term }), CallDom.el('dd', '', { text: value }));
      readout.appendChild(item);
    });
    return readout;
  }

  /**
   * A capstone team's room: /capstone/teams.json lists [{group, title, url}] by the exact Messages
   * group name, which is the room's title for a group call. Fetched only when the page was given
   * the URL (the capstone system is built); null on any trouble.
   */
  static async teamRoom({ teamsUrl, room, fetch = globalThis.fetch }) {
    if (!teamsUrl || room?.contextType !== 'GROUP' || typeof room.title !== 'string') return null;
    try {
      const response = await fetch(teamsUrl, { credentials: 'same-origin' });
      if (!response.ok) return null;
      const teams = JSON.parse(await response.text());
      const team = Array.isArray(teams) ? teams.find((entry) => entry?.group === room.title) : null;
      return typeof team?.url === 'string' && team.url.startsWith('/') && !team.url.startsWith('//') ? team.url : null;
    } catch {
      return null;
    }
  }
}
