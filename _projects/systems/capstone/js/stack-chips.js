// Stack chips (docs/github-loop.md): a team repo's top three languages, from the kit's repo route
// (GET /api/github/repo/{groupId}, which names them in GitHub's order), as small neutral pills, so a
// mentor sees which teams use their stack. As a team room section (data/team_room_sections/stack.yml)
// they sit right under the room's title; the mentor lounge puts them on its team cards. A repo the
// viewer can't read (not on the team, no repo, GitHub off or out of reach) shows nothing at all.
import { GitHubBrief } from './github-brief.js';
import { LoopDom } from './loop-dom.js';

const MOST = 3;

/** StackChips.mount(slot, context) as a team room section; StackChips.node(languages, words) for a card. */
export class StackChips {
  static MOST = MOST;

  /** The chips for a list of languages (the first three names), or null when there are none. */
  static node(languages, words = {}) {
    const names = (Array.isArray(languages) ? languages : []).filter(name => typeof name === 'string' && name.trim()).slice(0, MOST);
    if (!names.length) return null;
    const row = LoopDom.el('p', 'ocs__links', { attrs: { 'data-loop': 'stack', 'aria-label': LoopDom.fill(words.label, { languages: names.join(', ') }) } });
    row.append(...names.map(name => LoopDom.pill(name, 'neutral')));
    return row;
  }

  /** A team's chips, read through the kit's repo route; null when there is nothing to show. */
  static async forTeam(connection, groupId, words) {
    try {
      const repo = await GitHubBrief.repo(connection, groupId);
      return StackChips.node(repo?.languages, words);
    } catch {
      return null;
    }
  }

  static mount(slot, context) {
    const section = new StackChips(slot, context);
    section.load();
    return section;
  }

  constructor(slot, { texts = {}, group, api, hide = () => {} }) {
    this.slot = slot;
    this.words = texts;
    this.group = group;
    this.connection = GitHubBrief.connection(api);
    this.hide = hide;
    this.destroyed = false;
  }

  async load() {
    // The band takes no room until the chips are there.
    this.hide(true);
    if (!this.connection) return;
    const chips = await StackChips.forTeam(this.connection, this.group.id, this.words);
    if (this.destroyed || !chips) return;
    this.slot.replaceChildren(chips);
    this.hide(false);
  }

  update() {}

  destroy() {
    this.destroyed = true;
    this.slot.replaceChildren();
  }
}
