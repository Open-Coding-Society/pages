// A capstone team's chat, read for a mentor hour: the newest minutes, the questions still waiting
// for the mentor, and the team's last call. Messages' RecordMarkers reads each message (the page
// hands it in, so this module imports nothing from Messages), and everything it gives back is
// plain text: minutes are text lines and a question's words are read with tags dropped.
import { CallsApi } from './calls-api.js';

// Spring keeps a chat oldest first; a message whose time can't be read sorts by its id.
const byTime = (a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id), undefined, { numeric: true });

/** const briefing = await CallChatReader.read(api, { groupId, RecordMarkers }); briefing.asks */
export class CallChatReader {
  /**
   * Reads the group's chat once (GET /api/groups/chat/{id}/messages) as the person signed in. A
   * refusal comes back as Spring's CallsApiError.
   */
  static async read(api, { groupId, RecordMarkers }) {
    CallChatReader.check(RecordMarkers);
    const messages = await api.request('GET', `${api.javaURI}/api/groups/chat/${CallsApi.id(groupId)}/messages`, undefined, { absolute: true });
    return CallChatReader.fromMessages(messages, { groupId, RecordMarkers });
  }

  /**
   * The briefing in Spring's saved messages ({id, author, message, date}):
   * minutes {id, author, at, lines: [{label, text}]} or null; asks [{id, text, author, at}], the
   * oldest open question first; lastCall {roomId, purpose, startedAt, endedAt, count} or null.
   */
  static fromMessages(messages, { groupId, RecordMarkers }) {
    CallChatReader.check(RecordMarkers);
    const entries = (Array.isArray(messages) ? messages : [])
      .map((raw) => CallChatReader.entry(raw, RecordMarkers))
      .filter(Boolean)
      .sort(byTime);
    let minutes = null;
    let lastCall = null;
    const asks = new Map();
    const answered = new Set();
    entries.forEach(({ id, author, at, record }) => {
      if (record.kind === 'minutes') {
        const lines = RecordMarkers.minutesLines(record.body);
        if (lines.length) minutes = { id, author, at, lines };
      } else if (record.kind === 'ask') {
        const text = RecordMarkers.textOf(record.body);
        if (id && text) asks.set(id, { id, text, author, at });
      } else if (record.kind === 'ask:answered') {
        answered.add(record.args[0]);
      } else if (record.kind === 'call:ended' && CallChatReader.ofGroup(record.call, groupId)) {
        const { roomId, purpose = null, startedAt, endedAt, people, more } = record.call;
        lastCall = { roomId, purpose, startedAt, endedAt, count: people.length + more };
      }
      // Any other kind (an agenda item, another system's note, a call start) isn't in a briefing.
    });
    return { minutes, asks: [...asks.values()].filter((ask) => !answered.has(ask.id)), lastCall };
  }

  // One saved message as {id, author, at, record}, or null when it holds no record or no time.
  static entry(raw, RecordMarkers) {
    const record = RecordMarkers.parse(raw?.message);
    if (!record) return null;
    const at = new Date(raw.date);
    if (Number.isNaN(at.getTime())) return null;
    const id = raw.id === undefined || raw.id === null ? '' : String(raw.id);
    return { id, author: typeof raw.author === 'string' ? raw.author : '', at, record };
  }

  // A call record names its place: only this team's group counts.
  static ofGroup(call, groupId) {
    return call?.contextType === 'GROUP' && call.contextKey === String(groupId);
  }

  static check(RecordMarkers) {
    if (typeof RecordMarkers?.parse !== 'function' || typeof RecordMarkers?.minutesLines !== 'function') {
      throw new TypeError('CallChatReader: the page hands in Messages\' RecordMarkers as context.records.RecordMarkers');
    }
  }
}
