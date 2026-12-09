// Where another system links to start a call: Messages' Call link in a group or DM, and Join on a
// call's start in a chat (CallNotes). The link is the whole invitation; Spring decides who may join
// when the page opens it.

/** CallLink.forGroup(12, baseurl) gives '/calls/?group=12' under the site's baseurl. */
export class CallLink {
  /** The call of a group, by its Spring id. */
  static forGroup(groupId, baseurl = '') {
    return `${CallLink.base(baseurl)}/calls/?group=${CallLink.id(groupId)}`;
  }

  /** The call of a direct message conversation, by its Spring id. */
  static forDm(conversationId, baseurl = '') {
    return `${CallLink.base(baseurl)}/calls/?dm=${CallLink.id(conversationId)}`;
  }

  /** A course's call, by its class group's name (courses.class-groups), such as CSA. */
  static forCourse(course, baseurl = '') {
    return `${CallLink.base(baseurl)}/calls/?course=${CallLink.course(course)}`;
  }

  /**
   * The room display (/calls/display/) of a group's or a course's call, from the room's place
   * ({contextType, contextKey}, as Spring and CallModel.contextFromQuery name it). A DM has none:
   * it is between two people, not a room a class watches.
   */
  static forDisplay(context, baseurl = '') {
    const base = `${CallLink.base(baseurl)}/calls/display/`;
    if (context?.contextType === 'GROUP') return `${base}?group=${CallLink.id(CallLink.number(context.contextKey))}`;
    if (context?.contextType === 'COURSE') return `${base}?course=${CallLink.course(context.contextKey)}`;
    throw new TypeError(`CallLink: a room display is a group's or a course's, not ${JSON.stringify(context)}`);
  }

  static course(value) {
    if (typeof value !== 'string' || !/^[A-Za-z0-9]{1,32}$/.test(value)) {
      throw new TypeError(`CallLink: a course is a class group's name, not ${String(value)}`);
    }
    return value;
  }

  // A key from a link or from Spring is a string of digits; anything else is left for id() to refuse.
  static number(value) {
    return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : value;
  }

  static base(baseurl) {
    return String(baseurl ?? '').replace(/\/+$/, '');
  }

  static id(value) {
    if (!Number.isSafeInteger(value) || value < 1) throw new TypeError(`CallLink: an id must be a positive whole number, not ${String(value)}`);
    return value;
  }
}
