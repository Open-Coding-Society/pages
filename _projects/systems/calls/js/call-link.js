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
    if (typeof course !== 'string' || !/^[A-Za-z0-9]{1,32}$/.test(course)) {
      throw new TypeError(`CallLink: a course is a class group's name, not ${String(course)}`);
    }
    return `${CallLink.base(baseurl)}/calls/?course=${course}`;
  }

  static base(baseurl) {
    return String(baseurl ?? '').replace(/\/+$/, '');
  }

  static id(value) {
    if (!Number.isSafeInteger(value) || value < 1) throw new TypeError(`CallLink: an id must be a positive whole number, not ${String(value)}`);
    return value;
  }
}
