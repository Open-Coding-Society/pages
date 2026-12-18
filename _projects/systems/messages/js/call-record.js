// Reads the call records Spring writes into a chat (its CallRecord.java) when a call in that
// group, DM or course starts and ends. Only Spring writes them, and a body is a record only when
// it is nothing but the marker:
//
//   [[call:started|<room id>|<GROUP, DM or COURSE>|<context key>]]
//   [[call:ended|<room id>|<type>|<key>|<started at>|<ended at>|<people>|<how many more>]]
//   either one may end with |<purpose>, a call made for one (board: a mentor hour)
//
// The key and each person's "name:roles" are URL-encoded, so no field can hold a | or a ].
// Pure: no DOM. record-markers.js reads a chat's records through it and record-notes.js draws them.

const RECORD_PATTERN = /^\s*\[\[call:([^[\]]*)\]\]\s*$/;
const CONTEXT_TYPES = new Set(['GROUP', 'DM', 'COURSE']);
// A call's purpose as the call page takes it (CallModel.contextFromQuery's &purpose=).
const PURPOSE = /^[a-z][a-z0-9-]{0,31}$/;
// What a strict read asks of each field: exactly what Spring writes. A group's or DM's key is its
// Spring id, a course's its class group's name (courses.class-groups), as the call page takes them.
const EXACT = Object.freeze({
  id: /^[1-9]\d*$/,
  keys: Object.freeze({ GROUP: /^[1-9]\d*$/, DM: /^[1-9]\d*$/, COURSE: /^[A-Za-z0-9]{1,32}$/ }),
  time: /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/,
  count: /^(0|[1-9]\d*)$/,
});

// A field Spring URL-encoded. A broken escape leaves the text as it came, or, read strictly,
// gives null.
function decoded(value, strict) {
  try {
    return decodeURIComponent(value);
  } catch {
    return strict ? null : value;
  }
}

// Spring writes Java's Instant.toString(), which can carry microseconds; a Date keeps three digits.
function instant(value, strict) {
  if (strict && !EXACT.time.test(value)) return null;
  const time = new Date(String(value).replace(/(\.\d{3})\d+/, '$1'));
  return Number.isNaN(time.getTime()) ? null : time;
}

// "Ada%20Lovelace:ROLE_TEACHER%2CROLE_ADMIN,Grace:" → [{name: 'Ada Lovelace', roles: [...]}, {name: 'Grace', roles: []}].
// A name and its comma-joined roles are each encoded whole, so a bare , or : is always Spring's.
// Read strictly, every entry needs its colon and readable escapes, or the list is null.
function people(field, strict) {
  const list = [];
  for (const part of field.split(',').filter(Boolean)) {
    const colon = part.indexOf(':');
    if (strict && colon < 0) return null;
    const name = decoded(colon < 0 ? part : part.slice(0, colon), strict);
    const roles = decoded(colon < 0 ? '' : part.slice(colon + 1), strict);
    if (name === null || roles === null) return null;
    list.push({ name, roles: roles.split(',').filter(Boolean) });
  }
  return list;
}

export class CallRecord {
  /**
   * A call record from a message's body, or null when the body is anything else.
   *
   * By default a record whose times, people or count can't be read still reads, with what can't be
   * read left out (null times, no more). strict: true reads it only when every field is exactly as
   * Spring writes it; record-markers.js reads a chat that way, so anything else stays a message.
   *
   * @param {string} body
   * @param {{strict?: boolean}} [options]
   * @returns {null | {kind: 'started', roomId: number, contextType: string, contextKey: string, purpose?: string}
   *   | {kind: 'ended', roomId: number, contextType: string, contextKey: string, purpose?: string,
   *      startedAt: Date|null, endedAt: Date|null, people: Array<{name: string, roles: string[]}>, more: number}}
   */
  static parse(body, { strict = false } = {}) {
    const match = String(body ?? '').match(RECORD_PATTERN);
    if (!match) return null;
    const fields = match[1].split('|');
    const kind = fields[0];
    const length = kind === 'started' ? 4 : kind === 'ended' ? 8 : 0;
    if (!length) return null;
    const purpose = fields.length === length + 1 && PURPOSE.test(fields[length]) ? fields.pop() : null;
    if (fields.length !== length) return null;
    const [, roomId, contextType, encodedKey, ...rest] = fields;
    const room = Number(roomId);
    if (!Number.isSafeInteger(room) || room < 1 || !CONTEXT_TYPES.has(contextType)) return null;
    const contextKey = decoded(encodedKey, strict);
    if (strict && (!EXACT.id.test(roomId) || contextKey === null || !EXACT.keys[contextType].test(contextKey)
      || (contextType !== 'COURSE' && !Number.isSafeInteger(Number(contextKey))))) return null;
    const base = { roomId: room, contextType, contextKey, ...(purpose ? { purpose } : {}) };
    if (kind === 'started') return { kind, ...base };
    const startedAt = instant(rest[0], strict);
    const endedAt = instant(rest[1], strict);
    const attended = people(rest[2], strict);
    const more = Number(rest[3]);
    if (strict && (!startedAt || !endedAt || !attended || !EXACT.count.test(rest[3]))) return null;
    return {
      kind,
      ...base,
      startedAt,
      endedAt,
      people: attended || [],
      more: Number.isSafeInteger(more) && more > 0 ? more : 0,
    };
  }

  /**
   * How long a call ran, in whole minutes counted down (0 for under a minute, as the call page
   * counts), or null when a time is missing or the clocks disagree.
   *
   * @param {{startedAt: Date|null, endedAt: Date|null}} record an ended record
   */
  static minutes({ startedAt, endedAt }) {
    if (!startedAt || !endedAt || endedAt < startedAt) return null;
    return Math.floor((endedAt - startedAt) / 60000);
  }
}
