// A call's start and end as Spring writes them into the call's chat (Spring's CallRecord). Only
// Spring writes these: it refuses a message or an edit that holds one. A message whose whole body
// is one of them reads as a record; anything else, or anything malformed, reads as none.
//
//   [[call:started|<room id>|<GROUP, DM or COURSE>|<context key>]]
//   [[call:ended|<room id>|<type>|<key>|<started at>|<ended at>|<people>|<how many more>]]
//
// People are name:roles, first to join first, joined with commas; each name and its
// comma-separated roles is URL-encoded, so no name can end the marker or add a field.

const RECORD = /^\s*\[\[call:([^[\]]*)\]\]\s*$/;
const ID = /^[1-9]\d*$/;
const COUNT = /^(0|[1-9]\d*)$/;
// A group's or DM's Spring id, or a course's class group name (courses.class-groups), as the
// call page's links take them (CallModel.contextFromQuery).
const KEYS = Object.freeze({ GROUP: ID, DM: ID, COURSE: /^[A-Za-z0-9]{1,32}$/ });

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** Reads Spring's call records, used like Java's Math: CallRecord.parse(body). */
export class CallRecord {
  /**
   * The record a message's body is, or null.
   * @returns {{kind: 'started', roomId: number, contextType: string, contextKey: string}
   *   | {kind: 'ended', roomId: number, contextType: string, contextKey: string, startedAt: Date,
   *      endedAt: Date, people: {name: string, roles: string[]}[], more: number} | null}
   */
  static parse(body) {
    const match = RECORD.exec(typeof body === 'string' ? body : '');
    if (!match) return null;
    const fields = match[1].split('|');
    const [kind, roomId, contextType, encodedKey] = fields;
    const room = CallRecord.place(roomId, contextType, encodedKey);
    if (!room) return null;
    if (kind === 'started' && fields.length === 4) return { kind, ...room };
    if (kind !== 'ended' || fields.length !== 8) return null;
    const startedAt = CallRecord.time(fields[4]);
    const endedAt = CallRecord.time(fields[5]);
    const people = CallRecord.people(fields[6]);
    if (!startedAt || !endedAt || !people || !COUNT.test(fields[7])) return null;
    return { kind, ...room, startedAt, endedAt, people, more: Number(fields[7]) };
  }

  /** Whether a body is one whole record. */
  static isRecord(body) {
    return CallRecord.parse(body) !== null;
  }

  // The room and the place its call page is, or null.
  static place(roomId, contextType, encodedKey) {
    if (!ID.test(roomId ?? '') || !Number.isSafeInteger(Number(roomId)) || !own(KEYS, contextType ?? '')) return null;
    const contextKey = CallRecord.decode(encodedKey);
    if (contextKey === null || !KEYS[contextType].test(contextKey)) return null;
    if (contextType !== 'COURSE' && !Number.isSafeInteger(Number(contextKey))) return null;
    return { roomId: Number(roomId), contextType, contextKey };
  }

  // An ISO time Spring wrote (Instant.toString), or null.
  static time(text) {
    if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(text)) return null;
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  // name:roles entries, or null when one is malformed.
  static people(text) {
    if (text === '') return [];
    const people = [];
    for (const entry of text.split(',')) {
      const colon = entry.indexOf(':');
      if (colon < 0) return null;
      const name = CallRecord.decode(entry.slice(0, colon));
      const roles = CallRecord.decode(entry.slice(colon + 1));
      if (name === null || roles === null) return null;
      people.push({ name, roles: roles.split(',').filter(Boolean) });
    }
    return people;
  }

  static decode(value) {
    try {
      return decodeURIComponent(value ?? '');
    } catch {
      return null;
    }
  }
}
