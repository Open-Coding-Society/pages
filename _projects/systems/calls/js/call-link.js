// Where another system links to start a call: Messages' Call link in a group or DM. The link is
// the whole invitation; Spring decides who may join when the page opens it.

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

  /** The call of a class, by its course code (CSA, CSP, ...): letters and digits only. */
  static forCourse(code, baseurl = '') {
    if (typeof code !== 'string' || !/^[A-Za-z0-9]{1,32}$/.test(code)) {
      throw new TypeError(`CallLink: a course code must be letters and digits, not ${String(code)}`);
    }
    return `${CallLink.base(baseurl)}/calls/?course=${code}`;
  }

  /**
   * The call a record in a chat names (Spring's GROUP, DM or COURSE and its key, the key as text),
   * or null when it names no call this page can open.
   */
  static forContext(contextType, contextKey, baseurl = '') {
    try {
      if (contextType === 'GROUP') return CallLink.forGroup(Number(contextKey), baseurl);
      if (contextType === 'DM') return CallLink.forDm(Number(contextKey), baseurl);
      if (contextType === 'COURSE') return CallLink.forCourse(contextKey, baseurl);
    } catch {
      return null; // a key Spring would never write: no link rather than a broken one
    }
    return null;
  }

  static base(baseurl) {
    return String(baseurl ?? '').replace(/\/+$/, '');
  }

  static id(value) {
    if (!Number.isSafeInteger(value) || value < 1) throw new TypeError(`CallLink: an id must be a positive whole number, not ${String(value)}`);
    return value;
  }
}
