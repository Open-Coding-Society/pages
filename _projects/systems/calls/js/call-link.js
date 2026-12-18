// Where another system links to a call: Messages' Call link in a group or DM, a class's room, a live
// call on Calls home, a room's TV, and a calendar event made from a call. The link is the whole
// invitation; Spring decides who may join when the page opens it. Other systems call these and never
// build /calls/ addresses themselves.

// A purpose is a plain word (Spring's calls.purposes), and an event is this site's event page.
const PURPOSE = /^[a-z][a-z0-9-]{0,31}$/;
const EVENT = /^\/events\/(?:[A-Za-z0-9_-]+\/?)*$/;

/** CallLink.forGroup(12, baseurl, {purpose: 'standup'}) gives '/calls/?group=12&purpose=standup'. */
export class CallLink {
  /** The call of a group, by its Spring id. */
  static forGroup(groupId, baseurl = '', options = {}) {
    return CallLink.page(baseurl, `group=${CallLink.id(groupId)}`, options);
  }

  /** The call of a direct message conversation, by its Spring id. */
  static forDm(conversationId, baseurl = '', options = {}) {
    return CallLink.page(baseurl, `dm=${CallLink.id(conversationId)}`, options);
  }

  /** A course's call, by its class group's name (courses.class-groups), such as CSA. */
  static forCourse(course, baseurl = '', options = {}) {
    return CallLink.page(baseurl, `course=${CallLink.course(course)}`, options);
  }

  /** A call already running, by its Spring id (GET /api/calls/live lists them without their room). */
  static forCall(callId, baseurl = '', options = {}) {
    return CallLink.page(baseurl, `call=${CallLink.id(callId)}`, options);
  }

  /**
   * The chat a group's or DM's call belongs to, in Messages (/dm?group=12, /dm?dm=34), for "Back to
   * the chat"; null for a course call (its chat is the class's own page) or a malformed place.
   */
  static toChat(context, baseurl = '') {
    const kind = { GROUP: 'group', DM: 'dm' }[context?.contextType];
    const id = CallLink.number(context?.contextKey);
    if (!kind || !Number.isSafeInteger(id) || id < 1) return null;
    return `${CallLink.base(baseurl)}/dm?${kind}=${id}`;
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

  /**
   * The calendar's Add New Event window filled in with a group's or a course's call, from the room's
   * place: calendarUrl is the calendar page, which takes the call's link as the event's linked doc
   * (?doc=) and the title (?title=), as for a doc page's Add to Calendar. The call's class rides along
   * for the calendar's Group box: a group's id (?groupId=) or a course's class group (?group=). A DM is
   * between two people, not a class's event.
   */
  static forCalendar(context, title, calendarUrl, baseurl = '') {
    if (typeof calendarUrl !== 'string' || !calendarUrl) {
      throw new TypeError(`CallLink: the calendar page's address is needed, not ${String(calendarUrl)}`);
    }
    let call;
    let group;
    if (context?.contextType === 'GROUP') {
      const groupId = CallLink.id(CallLink.number(context.contextKey));
      call = CallLink.forGroup(groupId, baseurl);
      group = `groupId=${groupId}`;
    } else if (context?.contextType === 'COURSE') {
      call = CallLink.forCourse(context.contextKey, baseurl);
      group = `group=${encodeURIComponent(context.contextKey)}`;
    } else {
      throw new TypeError(`CallLink: a calendar event is a group's or a course's call, not ${JSON.stringify(context)}`);
    }
    return `${calendarUrl}?doc=${encodeURIComponent(call)}&title=${encodeURIComponent(String(title ?? ''))}&${group}`;
  }

  /** Whether a value is this site's event page path, the only place an event link may point. */
  static isEventPath(value) {
    return typeof value === 'string' && EVENT.test(value) && !value.includes('//');
  }

  // /calls/?<place> with the options a link may carry: what the call is for and the event it belongs to.
  static page(baseurl, place, { purpose = null, event = null } = {}) {
    let query = place;
    if (purpose !== null) {
      if (typeof purpose !== 'string' || !PURPOSE.test(purpose)) throw new TypeError(`CallLink: a purpose is a plain word, not ${String(purpose)}`);
      query += `&purpose=${purpose}`;
    }
    if (event !== null) {
      if (!CallLink.isEventPath(event)) throw new TypeError(`CallLink: an event is a site path under /events/, not ${String(event)}`);
      query += `&event=${encodeURIComponent(event)}`;
    }
    return `${CallLink.base(baseurl)}/calls/?${query}`;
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

  /**
   * The call a record in a chat names (Spring's GROUP, DM or COURSE and its key, the key as text),
   * or null when it names no call this page can open.
   */
  static forContext(contextType, contextKey, baseurl = '') {
    try {
      if (contextType === 'GROUP') return CallLink.forGroup(CallLink.number(contextKey), baseurl);
      if (contextType === 'DM') return CallLink.forDm(CallLink.number(contextKey), baseurl);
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
