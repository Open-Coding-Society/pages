// "Open the room" in a calendar event's details: the call room of the event's group, for a viewer in
// that group, or of a class (a class group's event is the course's room, whoever looks). The page
// passes the calls kit's CallLink (loaded by the site's address only when calls are on), so no
// /calls/ address is built here; Spring still decides who may join when the call page opens.

// Spring's class groups (courses.class-groups): their room is the course's call, as Calls home says.
const CLASS_GROUPS = Object.freeze(['CSSE', 'CSP', 'CSA', 'CSH']);

/** CalendarRoomLink.room(event, myGroups) gives {contextType, contextKey} or null. */
export class CalendarRoomLink {
  /**
   * The room for an event ({groupName, period}) from the viewer's own groups ([{id, name, course}]):
   * a class group's name gives the course; a group the viewer is in gives its id, the one whose
   * course is the event's period when two of the viewer's groups share the name.
   */
  static room(event, myGroups) {
    const name = String(event?.groupName ?? '').trim();
    if (!name) return null;
    const course = name.toUpperCase();
    if (CLASS_GROUPS.includes(course)) return { contextType: 'COURSE', contextKey: course };
    const period = String(event?.period ?? '').trim().toUpperCase();
    const named = (Array.isArray(myGroups) ? myGroups : [])
      .filter((group) => String(group?.name ?? '').trim() === name && Number.isSafeInteger(group?.id) && group.id > 0);
    const match = named.find((group) => String(group.course ?? '').trim().toUpperCase() === period) ?? named[0];
    return match ? { contextType: 'GROUP', contextKey: String(match.id) } : null;
  }

  /** The room's call page, from CallLink (forGroup or forCourse); a DM has no calendar room. */
  static href(room, CallLink, baseurl = '') {
    if (room?.contextType === 'GROUP') return CallLink.forGroup(Number(room.contextKey), baseurl);
    if (room?.contextType === 'COURSE') return CallLink.forCourse(room.contextKey, baseurl);
    throw new TypeError(`CalendarRoomLink: a calendar event's room is a group's or a course's, not ${JSON.stringify(room)}`);
  }
}
