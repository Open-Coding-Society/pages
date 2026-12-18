// Reads the call records Spring writes into a chat (its CallRecord.java) when a call in that
// group, DM or course starts and ends. Only Spring writes them, and a body is a record only when
// it is nothing but the marker:
//
//   [[call:started|<room id>|<GROUP, DM or COURSE>|<context key>]]
//   [[call:ended|<room id>|<type>|<key>|<started at>|<ended at>|<people>|<how many more>]]
//
// The key and each person's "name:roles" are URL-encoded, so no field can hold a | or a ].
// Pure: no DOM. message-log.js draws a record as a one-line note.

const RECORD_PATTERN = /^\s*\[\[call:([^[\]]*)\]\]\s*$/;
const CONTEXT_TYPES = new Set(['GROUP', 'DM', 'COURSE']);

// A field Spring URL-encoded; a broken escape leaves the text as it came rather than failing.
function decoded(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// Spring writes Java's Instant.toString(), which can carry microseconds; a Date keeps three digits.
function instant(value) {
  const time = new Date(String(value).replace(/(\.\d{3})\d+/, '$1'));
  return Number.isNaN(time.getTime()) ? null : time;
}

// "Ada%20Lovelace:ROLE_TEACHER%2CROLE_ADMIN,Grace:" → [{name: 'Ada Lovelace', roles: [...]}, {name: 'Grace', roles: []}].
// A name and its comma-joined roles are each encoded whole, so a bare , or : is always Spring's.
function people(field) {
  return field.split(',').filter(Boolean).map(part => {
    const [name, roles = ''] = part.split(':');
    return { name: decoded(name), roles: decoded(roles).split(',').filter(Boolean) };
  });
}

export class CallRecord {
  /**
   * A call record from a message's body, or null when the body is anything else.
   *
   * @param {string} body
   * @returns {null | {kind: 'started', roomId: number, contextType: string, contextKey: string}
   *   | {kind: 'ended', roomId: number, contextType: string, contextKey: string, startedAt: Date|null,
   *      endedAt: Date|null, people: Array<{name: string, roles: string[]}>, more: number}}
   */
  static parse(body) {
    const match = String(body ?? '').match(RECORD_PATTERN);
    if (!match) return null;
    const [kind, roomId, contextType, contextKey, ...rest] = match[1].split('|');
    const room = Number(roomId);
    if (!Number.isSafeInteger(room) || room < 1 || !CONTEXT_TYPES.has(contextType) || contextKey === undefined) return null;
    const base = { roomId: room, contextType, contextKey: decoded(contextKey) };
    if (kind === 'started' && rest.length === 0) return { kind, ...base };
    if (kind === 'ended' && rest.length === 4) {
      const more = Number(rest[3]);
      return {
        kind,
        ...base,
        startedAt: instant(rest[0]),
        endedAt: instant(rest[1]),
        people: people(rest[2]),
        more: Number.isSafeInteger(more) && more > 0 ? more : 0,
      };
    }
    return null;
  }

  /**
   * How long a call ran, in whole minutes (0 for under a minute), or null when a time is missing.
   *
   * @param {{startedAt: Date|null, endedAt: Date|null}} record an ended record
   */
  static minutes({ startedAt, endedAt }) {
    if (!startedAt || !endedAt || endedAt < startedAt) return null;
    return Math.round((endedAt - startedAt) / 60000);
  }
}
