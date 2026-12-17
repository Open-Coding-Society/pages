// The records a chat keeps: lines that say what happened rather than what someone said. Each is a
// marker at the start of a message, read here and drawn by record-notes.js.
//
//   [[call:started|<room id>|<GROUP, DM or COURSE>|<context key>]]
//   [[call:ended|<room id>|<type>|<key>|<started at>|<ended at>|<people>|<how many more>]]
//   either one may end with |<purpose>, a call made for one (board: a mentor hour)
//   [[agenda]] <words>             an item for the team's next mentor call (/agenda)
//   [[ask]] <words>                a question for the mentor (/ask)
//   [[ask:answered|<message id>]]  marks that question answered (Mentor Hour writes it)
//   [[minutes]]\n<Label: text lines> a mentor call's minutes, one line per section
//   [[<kind>(:<sub>)(|<field>)…]] <words>  any other kind, such as [[notes|17]]
//
// Only Spring writes a call's record (Spring's CallRecord): it refuses a person's message or edit
// that holds one, so a call record is the whole message and is read strictly. People are
// name:roles, first to join first; each name and its comma-separated roles is URL-encoded, so no
// name can end the marker or add a field. The other kinds are ordinary messages whose body starts
// with their marker, after a thread's or a reply's marker if it has one.
//
// Everything a record shows is text: describe() and textOf() return plain strings, and minutes
// are read as text lines, never as HTML.

const CALL_RECORD = /^\s*\[\[call:([^[\]]*)\]\]\s*$/;
const LEADING = /^\s*\[\[(?:thread|reply):[^\]]*\]\]/;
const MARKER = /^\s*\[\[([a-z][a-z0-9-]{0,31})(?::([a-z][a-z0-9-]{0,31}))?((?:\|[^[\]|]*)*)\]\]/;
const KIND = /^[a-z][a-z0-9-]{0,31}(?::[a-z][a-z0-9-]{0,31})?$/;
const MESSAGE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const ID = /^[1-9]\d*$/;
const COUNT = /^(0|[1-9]\d*)$/;
// A call's purpose as the call page takes it (CallModel.contextFromQuery's &purpose=).
const PURPOSE = /^[a-z][a-z0-9-]{0,31}$/;
// The purposes whose calls a record names; any other reads as a call.
const PURPOSE_WORDS = Object.freeze({ board: ['mentorHourStarted', 'mentorHourEnded'] });
// A group's or DM's Spring id, or a course's class group name (courses.class-groups), as the
// call page's links take them (CallModel.contextFromQuery).
const PLACES = Object.freeze({ GROUP: ID, DM: ID, COURSE: /^[A-Za-z0-9]{1,32}$/ });
// The chat's other markers, which are never records.
const NOT_RECORDS = new Set(['reply', 'thread', 'files', 'code', 'pin', 'unpin', 'event', 'lesson']);
// The kinds this module reads itself; another system can't take their names.
const BUILT_IN = new Set(['call:started', 'call:ended', 'agenda', 'ask', 'ask:answered', 'minutes']);
const LABELS = Object.freeze({ agenda: 'agendaNote', ask: 'askNote', 'ask:answered': 'answerNote', minutes: 'minutesNote' });
const ENTITIES = Object.freeze({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' });
const SEPARATOR = ' · ';

const registry = new Map();

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (slot, name) => (own(values, name) ? String(values[name]) : slot));

function decode(value) {
  try {
    return decodeURIComponent(value ?? '');
  } catch {
    return null;
  }
}

// &amp;, &lt;, &#60;, &#x3c; and the rest, as the characters they stand for. The result is only
// ever put in a text node, so a decoded "<" stays a character.
function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (entity, name) => {
    if (name[0] !== '#') return own(ENTITIES, name.toLowerCase()) ? ENTITIES[name.toLowerCase()] : entity;
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

function time(text) {
  if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(text)) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

function place(roomId, contextType, encodedKey) {
  if (!ID.test(roomId ?? '') || !Number.isSafeInteger(Number(roomId)) || !own(PLACES, contextType ?? '')) return null;
  const contextKey = decode(encodedKey);
  if (contextKey === null || !PLACES[contextType].test(contextKey)) return null;
  if (contextType !== 'COURSE' && !Number.isSafeInteger(Number(contextKey))) return null;
  return { roomId: Number(roomId), contextType, contextKey };
}

// name:roles entries, or null when one is malformed.
function people(text) {
  if (text === '') return [];
  const list = [];
  for (const entry of text.split(',')) {
    const colon = entry.indexOf(':');
    if (colon < 0) return null;
    const name = decode(entry.slice(0, colon));
    const roles = decode(entry.slice(colon + 1));
    if (name === null || roles === null) return null;
    list.push({ name, roles: roles.split(',').filter(Boolean) });
  }
  return list;
}

// A call's record, read as strictly as Spring writes it, or null. A purpose, when there is one,
// is one more field after the rest.
function callRecord(text) {
  const match = CALL_RECORD.exec(text);
  if (!match) return null;
  const fields = match[1].split('|');
  const [state, roomId, contextType, encodedKey] = fields;
  const room = place(roomId, contextType, encodedKey);
  if (!room) return null;
  const length = state === 'started' ? 4 : 8;
  if (fields.length === length + 1) {
    if (!PURPOSE.test(fields[length])) return null;
    room.purpose = fields.pop();
  }
  const args = fields.slice(1);
  if (state === 'started' && fields.length === 4) return { kind: 'call:started', args, body: '', call: room };
  if (state !== 'ended' || fields.length !== 8) return null;
  const startedAt = time(fields[4]);
  const endedAt = time(fields[5]);
  const attended = people(fields[6]);
  if (!startedAt || !endedAt || !attended || !COUNT.test(fields[7])) return null;
  return { kind: 'call:ended', args, body: '', call: { ...room, startedAt, endedAt, people: attended, more: Number(fields[7]) } };
}

/**
 * Reads the records in a chat, used like Java's Math: RecordMarkers.parse(body).
 */
export class RecordMarkers {
  /** What records say, worded for /dm. message-log.js lays a host's wording over these. */
  static TEXTS = Object.freeze({
    callStarted: 'Call started',
    callEnded: 'Call ended',
    mentorHourStarted: 'Mentor hour started',
    mentorHourEnded: 'Mentor hour ended',
    callJoin: 'Join',
    callOver: 'Ended',
    callMinutes: 'Minutes',
    durationShort: 'less than a minute',
    durationMinutes: '{minutes} min',
    durationHours: '{hours} h {minutes} min',
    durationWholeHours: '{hours} h',
    onePerson: '1 person',
    manyPeople: '{count} people',
    twoNames: '{first} and {second}',
    someNames: '{names} and {last}',
    moreNames: '{names} and {count} more',
    agendaNote: 'Agenda',
    askNote: 'Question for our mentor',
    askAnswered: 'Answered',
    answerNote: 'Answer',
    minutesNote: 'Minutes',
  });

  /**
   * The record a message's body holds, or null.
   * @param {string} text a message's body as stored
   * @returns {{kind: string, args: string[], body: string, call?: object}|null} kind is the
   *   marker's name ('call:ended', 'agenda', 'notes'), args its |fields, body the HTML after it.
   *   A call record adds call: {roomId, contextType, contextKey, purpose?} and, once ended,
   *   startedAt, endedAt (Dates), people [{name, roles}] and more (how many Spring left out).
   */
  static parse(text) {
    if (typeof text !== 'string') return null;
    const call = callRecord(text);
    if (call) return call;
    let rest = text;
    for (let leading = LEADING.exec(rest); leading; leading = LEADING.exec(rest)) rest = rest.slice(leading[0].length);
    const match = MARKER.exec(rest);
    if (!match) return null;
    const [whole, name, sub, fields] = match;
    if (NOT_RECORDS.has(name) || name === 'call') return null;
    const kind = sub ? `${name}:${sub}` : name;
    const args = fields ? fields.slice(1).split('|') : [];
    if (kind === 'ask:answered' && (args.length !== 1 || !MESSAGE_ID.test(args[0]))) return null;
    return { kind, args, body: rest.slice(whole.length).trim() };
  }

  /** Whether a body is a record. */
  static isRecord(text) {
    return RecordMarkers.parse(text) !== null;
  }

  /**
   * Names a kind another system writes, so its line reads its way. label is the pill's words
   * (a string, or label(record) giving one); render(record, context), when given, returns the
   * Nodes that follow the pill instead of the record's words. Whatever it draws must keep
   * people's words as text (textContent or text nodes).
   */
  static register(kind, { label, render } = {}) {
    if (typeof kind !== 'string' || !KIND.test(kind)) {
      throw new TypeError(`RecordMarkers.register: a kind is a lower-case word, optionally word:word, not ${JSON.stringify(kind)}`);
    }
    const name = kind.split(':')[0];
    if (BUILT_IN.has(kind) || NOT_RECORDS.has(name) || name === 'call') {
      throw new TypeError(`RecordMarkers.register: ${kind} is the chat's own`);
    }
    if (label !== undefined && typeof label !== 'string' && typeof label !== 'function') {
      throw new TypeError('RecordMarkers.register: label must be words or a function that gives them');
    }
    if (render !== undefined && typeof render !== 'function') {
      throw new TypeError('RecordMarkers.register: render must be a function');
    }
    registry.set(kind, Object.freeze({ label, render }));
  }

  /** @returns {{label, render}|null} what register() was given for a kind */
  static registered(kind) {
    return registry.get(kind) || null;
  }

  /** Forgets a kind register() named (for tests, and a page that leaves). */
  static unregister(kind) {
    registry.delete(kind);
  }

  /**
   * The words on a record's pill: its registered label, the chat's own word for a built-in
   * kind, or the kind as written.
   */
  static labelOf(record, texts = {}) {
    if (!record) return '';
    const entry = registry.get(record.kind);
    if (typeof entry?.label === 'function') {
      try {
        return String(entry.label(record) ?? record.kind);
      } catch (error) {
        console.warn(`Messages: the ${record.kind} record's label failed`, error);
        return record.kind;
      }
    }
    if (typeof entry?.label === 'string') return entry.label;
    if (own(LABELS, record.kind)) return RecordMarkers.words(texts)[LABELS[record.kind]];
    return record.kind;
  }

  /** The wording records use: a host's strings over TEXTS. */
  static words(texts = {}) {
    const merged = { ...RecordMarkers.TEXTS };
    Object.keys(merged).forEach(key => {
      if (texts && typeof texts[key] === 'string') merged[key] = texts[key];
    });
    return merged;
  }

  /**
   * A record as one line of plain text, for a reply's quote, a search result or a preview. A
   * record that shows nothing of its own (a bare "answered" mark) gives ''.
   */
  static describe(record, texts = {}) {
    if (!record) return '';
    if (record.kind === 'call:started') return RecordMarkers.callLabel(record, texts);
    if (record.kind === 'call:ended') {
      const { startedAt, endedAt, people: attended, more } = record.call;
      const parts = [RecordMarkers.callLabel(record, texts), RecordMarkers.duration(startedAt, endedAt, texts)];
      const total = attended.length + more;
      const names = RecordMarkers.names(attended, more, texts);
      if (total) parts.push(names ? `${RecordMarkers.peopleCount(total, texts)}: ${names}` : RecordMarkers.peopleCount(total, texts));
      return parts.join(SEPARATOR);
    }
    const words = record.kind === 'minutes'
      ? RecordMarkers.minutesLines(record.body).map(line => (line.label ? `${line.label}: ${line.text}` : line.text)).join(SEPARATOR)
      : RecordMarkers.textOf(record.body);
    if (record.kind === 'ask:answered' && !words) return '';
    const label = RecordMarkers.labelOf(record, texts);
    return words ? `${label}${SEPARATOR}${words}` : label;
  }

  /** "Call started" or "Call ended", or "Mentor hour …" for a call made for a mentor hour. */
  static callLabel(record, texts = {}) {
    const t = RecordMarkers.words(texts);
    const purpose = record?.call?.purpose;
    const [started, ended] = Object.hasOwn(PURPOSE_WORDS, purpose ?? '') ? PURPOSE_WORDS[purpose] : ['callStarted', 'callEnded'];
    return t[record?.kind === 'call:ended' ? ended : started];
  }

  /**
   * A note's own marker as written ("[[agenda]]", "[[reflection|3]]") and the words after it, so
   * an edit can change the words and keep the marker; null for anything else, a call's record
   * and minutes (lines the editor can't hold) included.
   */
  static splitNote(html) {
    const record = RecordMarkers.parse(html);
    if (!record || record.kind.startsWith('call:') || record.kind === 'minutes') return null;
    const match = MARKER.exec(String(html));
    if (!match) return null;
    return { marker: match[0].trim(), html: String(html).slice(match[0].length).trim() };
  }

  /**
   * A search excerpt (Spring's cut of a message's text, with "..." where it cut) that holds a
   * record: the record's line, or, when the cut went through a call's record, its label. null
   * when the excerpt holds no record, so the caller strips any other marker.
   */
  static excerpt(text, texts = {}) {
    const raw = String(text ?? '');
    const whole = RecordMarkers.plainText(raw.replace(/^\.\.\./, '').replace(/\.\.\.$/, ''), texts);
    if (whole !== null) return whole;
    const shown = /call:(started|ended)\|/.exec(raw);
    if (shown) return RecordMarkers.callLabel({ kind: `call:${shown[1]}` }, texts);
    // Only a record's tail survived the cut: its fields, then "]]". A start ends with its place.
    if (!/^\.\.\.[^[\]]*\|[^[\]]*\]\]\s*$/.test(raw)) return null;
    const started = /\|(?:GROUP|DM|COURSE)\|[^|[\]]*\]\]\s*$/.test(raw);
    return RecordMarkers.callLabel({ kind: started ? 'call:started' : 'call:ended' }, texts);
  }

  /** The plain-text line for a body that is a record, or null when it isn't one. */
  static plainText(body, texts = {}) {
    const record = RecordMarkers.parse(body);
    return record ? RecordMarkers.describe(record, texts) : null;
  }

  /**
   * HTML as one line of plain text: tags dropped, entities read. For a note's words, which the
   * composer sends as HTML; the result goes into the page only as text.
   */
  static textOf(html) {
    return decodeEntities(String(html ?? '')
      .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, ' ')
      .replace(/<[^>]*>/g, ''))
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Minutes, read as text lines: "Label: text" (a label of up to 40 characters before a colon
   * and a space) or plain words. Never parsed as HTML: markup stays the words it is.
   * @returns {Array<{label: string, text: string}>}
   */
  static minutesLines(body) {
    return String(body ?? '').split(/\r?\n/)
      .map(line => decodeEntities(line.trim()).replace(/\s+/g, ' '))
      .filter(Boolean)
      .map(line => {
        const labelled = /^([^:]{1,40}):(?:\s+(.*))?$/.exec(line);
        return labelled && labelled[1].trim()
          ? { label: labelled[1].trim(), text: (labelled[2] || '').trim() }
          : { label: '', text: line };
      });
  }

  /** How long a call ran: "42 min", "1 h 5 min", or "less than a minute". */
  static duration(startedAt, endedAt, texts = {}) {
    const t = RecordMarkers.words(texts);
    const minutes = Math.floor(Math.max(0, endedAt - startedAt) / 60000);
    if (!Number.isFinite(minutes) || minutes < 1) return t.durationShort;
    if (minutes < 60) return fill(t.durationMinutes, { minutes });
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? fill(t.durationHours, { hours, minutes: rest }) : fill(t.durationWholeHours, { hours });
  }

  /** "1 person" or "5 people". */
  static peopleCount(count, texts = {}) {
    const t = RecordMarkers.words(texts);
    return count === 1 ? t.onePerson : fill(t.manyPeople, { count });
  }

  /**
   * A few of the people in a call: all of them up to three, otherwise the first two and how many
   * more, counting the ones Spring left out of the record.
   */
  static names(attended, more = 0, texts = {}) {
    const t = RecordMarkers.words(texts);
    const all = (attended || []).map(person => person.name);
    if (!all.length) return '';
    if (!more && all.length === 1) return all[0];
    if (!more && all.length === 2) return fill(t.twoNames, { first: all[0], second: all[1] });
    if (!more && all.length === 3) return fill(t.someNames, { names: all.slice(0, 2).join(', '), last: all[2] });
    const shown = all.slice(0, 2);
    return fill(t.moreNames, { names: shown.join(', '), count: all.length + more - shown.length });
  }
}
