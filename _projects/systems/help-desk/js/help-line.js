// The help line: a capstone team's Help Desk requests, numbered and named by team only, so a mentor,
// a lounge or a room TV can show who is waiting without showing a student's name or problem.
// Spring keeps the line (/api/calls/help-line, docs/help-line.md); these are its pure helpers.

const STAFF = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);

/** Helpers for the help line, used like Java's Math: HelpLine.summary(...). */
export class HelpLine {
  /** The role names a person has, whether Spring sent them as strings or as {name} objects. */
  static roles(person) {
    const roles = Array.isArray(person?.roles) ? person.roles : [];
    return roles.map(role => (typeof role === 'string' ? role : role?.name)).filter(name => typeof name === 'string');
  }

  /** Whether this person is a mentor (and not staff), as Spring's MentorRules reads it. */
  static isMentor(person) {
    const roles = HelpLine.roles(person);
    return roles.includes('ROLE_MENTOR') && !roles.some(role => STAFF.includes(role));
  }

  /** Whether this person is a student who may put a request on a team's line (not a mentor or staff). */
  static isStudent(person) {
    const roles = HelpLine.roles(person);
    return roles.includes('ROLE_STUDENT') && !roles.includes('ROLE_MENTOR') && !roles.some(role => STAFF.includes(role));
  }

  /**
   * The capstone teams among a person's groups: [{groupId, name, url}] by name. groups is Spring's
   * GET /api/groups/person/{id}; teams is /capstone/teams.json ([{group, title, url}]).
   */
  static teamsFor(groups, teams) {
    const byName = new Map((Array.isArray(teams) ? teams : [])
      .filter(team => typeof team?.group === 'string')
      .map(team => [team.group, team]));
    return (Array.isArray(groups) ? groups : [])
      .filter(group => Number.isInteger(Number(group?.id)) && byName.has(group?.name))
      .map(group => ({ groupId: Number(group.id), name: group.name, url: byName.get(group.name).url ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** "3 waiting · Jarvis3000 next", or the empty line's words when no team waits. */
  static summary(queue, words) {
    const waiting = Number(queue?.waiting) || 0;
    if (!waiting) return words.empty;
    const count = HelpLine.fill(words.waiting, { count: waiting });
    return queue.next ? `${count} · ${HelpLine.fill(words.next, { team: queue.next })}` : count;
  }

  /** A refusal's sentence: the words for Spring's reason, or the general one. */
  static reasonText(reason, words) {
    const reasons = words?.reasons ?? {};
    return (reason && reasons[reason]) || words?.error || '';
  }

  /** The Help Desk API error's Spring reason, or its status for a refusal without one. */
  static reasonOf(error) {
    return typeof error?.reason === 'string' && error.reason ? error.reason : '';
  }

  /** {key} filled from values; unknown keys stay as they are. */
  static fill(template, values = {}) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
  }
}
