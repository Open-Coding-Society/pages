import { TeamChatAccess } from './team-chat-access.js';

// The sections of a capstone Team Room, as _includes/team-room-sections.html hands them to the page:
// every system's data/team_room_sections/<id>.yml, as [{system, id, entry}]. A system adds a section
// with one file and never edits the room (README "Team Room" has the fields and the module contract).

const PLACEMENTS = Object.freeze(['band', 'tab', 'timeline-header']);
const AUDIENCES = Object.freeze(['everyone', 'team', 'mentors', 'staff', 'students']);
const LOOKS = Object.freeze(['card', 'tint', 'outline', 'plain']);
// A module is a .js file under the system's own published folder, never another system's or a URL.
const MODULE = /^assets\/js\/projects\/([a-z0-9-]+)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.js$/;
const CLASS = /^[A-Z][A-Za-z0-9]*$/;
const ID = /^[a-z][a-z0-9-]{0,31}$/;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * const sections = TeamRoomSections.from(raw, { warn });
 * sections.for(viewer, group).layout({ phone }) gives { bands, tabs, header }.
 */
export class TeamRoomSections {
  static PLACEMENTS = PLACEMENTS;
  static AUDIENCES = AUDIENCES;
  static LOOKS = LOOKS;

  constructor(entries) {
    this.entries = Object.freeze([...entries]);
  }

  /** The page's sections; a malformed file is left out with a warning, so one system can't break the room. */
  static from(raw, { warn = message => console.warn(message) } = {}) {
    const entries = (Array.isArray(raw) ? raw : [])
      .map(item => TeamRoomSections.entry(item, warn))
      .filter(Boolean)
      .sort(TeamRoomSections.order);
    return new TeamRoomSections(entries);
  }

  /** The sections this person sees in this group's room. */
  for(viewer, group) {
    return new TeamRoomSections(this.entries.filter(entry => TeamRoomSections.inAudience(entry.audience, viewer, group)));
  }

  /**
   * Where each section goes. A laptop shows every band and tab section as a band, in order. A phone
   * keeps the bands and puts the tab sections in tabs, ordered by tab_order (Chat's is 0), then order.
   * The timeline's header sections are apart on both.
   */
  layout({ phone = false } = {}) {
    const header = this.entries.filter(entry => entry.placement === 'timeline-header');
    if (!phone) return { bands: this.entries.filter(entry => entry.placement !== 'timeline-header'), tabs: [], header };
    const tabs = this.entries.filter(entry => entry.placement === 'tab')
      .sort((a, b) => a.tabOrder - b.tabOrder || TeamRoomSections.order(a, b));
    return { bands: this.entries.filter(entry => entry.placement === 'band'), tabs, header };
  }

  /** Whether a section is for this person: everyone, the team's members, mentors, staff or students. */
  static inAudience(audience, viewer, group) {
    const staff = TeamChatAccess.isStaff(viewer);
    const mentor = TeamChatAccess.isMentor(viewer);
    switch (audience) {
      case 'everyone': return true;
      case 'team': return TeamChatAccess.isMember(viewer, group);
      case 'mentors': return mentor;
      case 'staff': return staff;
      case 'students': return TeamChatAccess.isMember(viewer, group) && !mentor && !staff;
      default: return false;
    }
  }

  static entry(item, warn) {
    const system = item?.system;
    const entry = item?.entry;
    if (typeof system !== 'string' || !isObject(entry)) {
      warn('Team room: a section is not a system\'s file and is left out');
      return null;
    }
    const id = typeof entry.id === 'string' ? entry.id : String(item.id ?? '');
    const problem = TeamRoomSections.problem({ ...entry, id }, system);
    if (problem) {
      warn(`Team room: ${system}'s section ${id || '(no id)'} ${problem} and is left out`);
      return null;
    }
    const order = Number.isFinite(entry.order) ? entry.order : 100;
    return Object.freeze({
      system,
      id,
      order,
      tabOrder: Number.isFinite(entry.tab_order) ? entry.tab_order : order,
      placement: entry.placement,
      module: entry.module,
      class: entry.class,
      audience: entry.audience ?? 'everyone',
      look: entry.look ?? 'card',
      lazy: entry.lazy === true,
      text: Object.freeze(isObject(entry.text) ? { ...entry.text } : {}),
    });
  }

  // What is wrong with a file, in words for the warning, or '' when nothing is.
  static problem(entry, system) {
    if (!ID.test(entry.id)) return 'has no id';
    const module = typeof entry.module === 'string' ? MODULE.exec(entry.module) : null;
    if (!module || module[1] !== system) return 'names no module of its own';
    if (typeof entry.class !== 'string' || !CLASS.test(entry.class)) return 'names no class';
    if (!PLACEMENTS.includes(entry.placement)) return `has no placement (${PLACEMENTS.join(', ')})`;
    if (entry.audience !== undefined && !AUDIENCES.includes(entry.audience)) return `has an unknown audience (${AUDIENCES.join(', ')})`;
    if (entry.lazy !== undefined && typeof entry.lazy !== 'boolean') return 'has a lazy that is not true or false';
    if (entry.lazy && entry.placement === 'timeline-header') return 'is a header section, which can\'t be lazy';
    if (entry.look !== undefined && !LOOKS.includes(entry.look)) return `has an unknown look (${LOOKS.join(', ')})`;
    return '';
  }

  static order(a, b) {
    return a.order - b.order || a.system.localeCompare(b.system) || a.id.localeCompare(b.id);
  }
}
