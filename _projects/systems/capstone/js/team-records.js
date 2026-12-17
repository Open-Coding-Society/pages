// The records in a capstone team's chat: the lines Spring writes when the team's call starts and
// ends, and the notes the team writes (agenda items, questions, minutes, other systems' kinds).
// Messages' RecordMarkers reads each message; the page hands it in, so this module imports nothing
// from Messages. Read once with GET /api/groups/chat/{id}/messages (the whole history) and shared by
// the room's Now, Last call and Timeline sections.

const byTime = (a, b) => a.at - b.at || String(a.key).localeCompare(String(b.key), undefined, { numeric: true });

/** const records = await TeamRecords.read(api, { groupId, RecordMarkers }); records.lastEnded() */
export class TeamRecords {
  /**
   * @param {Array} entries [{key, id, at, author, record}], oldest first
   * @param {number} groupId the team's group
   */
  constructor(entries, groupId) {
    this.entries = Object.freeze([...entries].sort(byTime));
    this.groupId = groupId;
    this.keys = new Set(this.entries.map(entry => entry.key));
  }

  /** Reads the team chat once; rejects with the status Spring answered (0 when it never did). */
  static async read(api, { groupId, RecordMarkers }) {
    const answer = await api.request('GET', `/api/groups/chat/${encodeURIComponent(groupId)}/messages`);
    if (!answer.ok) {
      const error = new Error(`Team room: the team chat answered HTTP ${answer.status}`);
      error.status = answer.status;
      throw error;
    }
    if (!Array.isArray(answer.data)) throw new Error('Team room: the team chat is not a list of messages');
    return TeamRecords.fromMessages(answer.data, { groupId, RecordMarkers });
  }

  /**
   * The records among Spring's saved messages ({id, author, message, date}). A call record for
   * another place, or a message with no readable time, is left out.
   */
  static fromMessages(messages, { groupId, RecordMarkers }) {
    const entries = [];
    (Array.isArray(messages) ? messages : []).forEach(raw => {
      const record = RecordMarkers.parse(raw?.message);
      if (!record) return;
      if (record.call && !(record.call.contextType === 'GROUP' && record.call.contextKey === String(groupId))) return;
      const at = new Date(raw.date);
      if (Number.isNaN(at.getTime())) return;
      const id = raw.id === undefined || raw.id === null ? '' : String(raw.id);
      entries.push(Object.freeze({
        key: id || `${raw.author ?? ''}|${raw.date}|${raw.message}`,
        id,
        at,
        author: typeof raw.author === 'string' ? raw.author : '',
        record,
      }));
    });
    return new TeamRecords(entries, groupId);
  }

  /** Newest first, as the timeline shows them. */
  newestFirst() {
    return [...this.entries].reverse();
  }

  /** The records newer than a time; all of them when there is none. */
  since(time) {
    if (!(time instanceof Date) || Number.isNaN(time.getTime())) return [...this.entries];
    return this.entries.filter(entry => entry.at > time);
  }

  /** The team's call room (Spring keeps one per group), from its newest call record, or null. */
  roomId() {
    const call = this.#calls().at(-1);
    return call ? call.record.call.roomId : null;
  }

  /**
   * The call the records say is running: the newest start of the team's room with no end after it,
   * as { entry, roomId, startedAt, purpose }, or null. Spring's live list has the last word.
   */
  openCall() {
    const calls = this.#calls();
    const last = calls.at(-1);
    if (!last || last.record.kind !== 'call:started') return null;
    return { entry: last, roomId: last.record.call.roomId, startedAt: last.at, purpose: last.record.call.purpose ?? null };
  }

  /** The newest call:ended record, or null. */
  lastEnded() {
    return this.#calls().filter(entry => entry.record.kind === 'call:ended').at(-1) ?? null;
  }

  /**
   * A call's minutes: the first [[minutes]] written after the call started and before the next call
   * started (a mentor hour posts them as it ends, so they can come just before the end line), as
   * Messages links an end line to its minutes. null when there are none.
   */
  minutesFor(ended) {
    if (!ended?.record?.call) return null;
    const start = ended.record.call.startedAt;
    const next = this.entries.find(entry => entry.record.kind === 'call:started' && entry.at > ended.at);
    return this.entries.find(entry => entry.record.kind === 'minutes'
      && entry.at >= start && (!next || entry.at < next.at)) ?? null;
  }

  #calls() {
    return this.entries.filter(entry => entry.record.kind === 'call:started' || entry.record.kind === 'call:ended');
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The room's day and time words in the reader's time zone (the tests pin locale and timeZone):
 * TeamDates.dayLabel(at, { now, words }) gives "Today", "Yesterday", "Monday" or "Wed, Dec 2".
 */
export class TeamDates {
  /** A time's calendar day where the reader is, as YYYY-MM-DD. */
  static dayKey(date, { timeZone } = {}) {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  }

  /** Today where the reader is, as YYYY-MM-DD (a calendar date, as Spring's calendar keeps them). */
  static today({ now = new Date(), timeZone } = {}) {
    return TeamDates.dayKey(now, { timeZone });
  }

  /** A YYYY-MM-DD date some days later. */
  static addDays(date, days) {
    const [year, month, day] = date.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
  }

  /** "9:05 AM" */
  static time(date, { locale, timeZone } = {}) {
    return new Intl.DateTimeFormat(locale, { timeZone, hour: 'numeric', minute: '2-digit' }).format(date);
  }

  /** A past time's day: Today, Yesterday, the weekday within the last week, then the date. */
  static dayLabel(date, { now = new Date(), locale, timeZone, words = {} } = {}) {
    const key = TeamDates.dayKey(date, { timeZone });
    if (key === TeamDates.dayKey(now, { timeZone })) return words.today ?? key;
    if (key === TeamDates.dayKey(new Date(now - DAY_MS), { timeZone })) return words.yesterday ?? key;
    if (now - date < 6 * DAY_MS) return new Intl.DateTimeFormat(locale, { timeZone, weekday: 'long' }).format(date);
    const sameYear = key.slice(0, 4) === TeamDates.dayKey(now, { timeZone }).slice(0, 4);
    return new Intl.DateTimeFormat(locale, {
      timeZone, weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }),
    }).format(date);
  }

  /** A calendar date (YYYY-MM-DD, no time): Today, Tomorrow, then "Fri, Dec 18". */
  static dateLabel(date, { now = new Date(), locale, timeZone, words = {} } = {}) {
    const today = TeamDates.today({ now, timeZone });
    if (date === today) return words.today ?? date;
    if (date === TeamDates.addDays(today, 1)) return words.tomorrow ?? date;
    const [year, month, day] = date.split('-').map(Number);
    // Noon UTC formatted in UTC: the same calendar day wherever the reader is.
    return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
      .format(new Date(Date.UTC(year, month - 1, day, 12)));
  }

  /** When the last visit was, for "3 new since …": a time today, a weekday this week, else a date. */
  static since(date, { now = new Date(), locale, timeZone } = {}) {
    if (TeamDates.dayKey(date, { timeZone }) === TeamDates.dayKey(now, { timeZone })) return TeamDates.time(date, { locale, timeZone });
    if (now - date < 6 * DAY_MS) return new Intl.DateTimeFormat(locale, { timeZone, weekday: 'long' }).format(date);
    return new Intl.DateTimeFormat(locale, { timeZone, month: 'short', day: 'numeric' }).format(date);
  }
}
