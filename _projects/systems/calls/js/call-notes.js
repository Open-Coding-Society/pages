// The lines a chat shows for a call's start and end, which Spring writes into the call's chat
// (CallRecord). Messages' log hands each message to draw() and shows what it returns as one line,
// the way it shows a pin; it hides a record when no CallNotes is given. Every word is
// data/calls.yml's. A start offers Join while the chat holds no end for that call after it, so only
// a call still on offers it; the chat beside a call (join: false) offers none.
import { CallLink } from './call-link.js';
import { CallModel } from './call-model.js';
import { CallRecord } from './call-record.js';

const MINUTE = 60 * 1000;
const LINKS = Object.freeze({
  GROUP: (key, baseurl) => CallLink.forGroup(Number(key), baseurl),
  DM: (key, baseurl) => CallLink.forDm(Number(key), baseurl),
  COURSE: (key, baseurl) => CallLink.forCourse(key, baseurl),
});

/** new CallNotes({strings, baseurl, join}); Messages' log calls notes.draw(message, {name, log}). */
export class CallNotes {
  constructor({ strings, baseurl = '', join = true }) {
    this.strings = strings;
    this.t = strings.text;
    this.baseurl = baseurl;
    this.join = join;
  }

  /**
   * The line's parts for a message that is a call's record, or null for any other message.
   * name is how the log names the message's sender (its "You" for yours); log is the log's element,
   * where a call's earlier Join is taken away.
   * @returns {Node[]|null}
   */
  draw(message, { name = '', log = null } = {}) {
    const record = CallRecord.parse(message?.body);
    if (!record) return null;
    CallNotes.dropJoins(log, record.roomId);
    const glyph = document.createElement('i');
    glyph.className = 'fas fa-video';
    glyph.setAttribute('aria-hidden', 'true');
    if (record.kind === 'ended') return [glyph, ` ${this.ended(record)}`];
    const parts = [glyph, ` ${this.started(name, message.sentAt)}`];
    if (this.join) parts.push(' ', this.joinLink(record));
    return parts;
  }

  started(name, sentAt) {
    const when = sentAt ? new Date(sentAt) : null;
    if (!when || Number.isNaN(when.getTime())) return CallModel.format(this.t.record_started_untimed, { name });
    return CallModel.format(this.t.record_started, { name, time: CallNotes.timeOfDay(when) });
  }

  ended(record) {
    const ended = CallModel.format(this.t.record_ended, {
      time: CallNotes.timeOfDay(record.endedAt),
      duration: this.duration(record.endedAt - record.startedAt),
    });
    const listed = record.people.map((person) => this.person(person)).join(', ');
    if (!listed && record.more === 0) return ended;
    const people = record.more > 0 ? CallModel.format(this.t.record_more, { people: listed, count: record.more }) : listed;
    return `${ended} ${CallModel.format(this.t.record_people, { people })}`;
  }

  // A name, with its role labels (Teacher, Mentor) when it has any.
  person({ name, roles }) {
    const labels = CallModel.roleLabels(roles, this.strings);
    return labels.length ? CallModel.format(this.t.record_role, { name, roles: labels.join(', ') }) : name;
  }

  duration(ms) {
    if (!(ms >= MINUTE)) return this.t.duration_short;
    const minutes = Math.round(ms / MINUTE);
    if (minutes < 60) return CallModel.format(this.t.duration_minutes, { minutes });
    return CallModel.format(this.t.duration_hours, { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
  }

  joinLink(record) {
    const link = document.createElement('a');
    link.className = 'chat-system-link';
    link.setAttribute('href', LINKS[record.contextType](record.contextKey, this.baseurl));
    link.setAttribute('data-call-join', String(record.roomId));
    link.textContent = this.t.join;
    return link;
  }

  // A call's newer line takes Join off its older start in the same log: the call ended, or a
  // newer start is the one to join.
  static dropJoins(log, roomId) {
    log?.querySelectorAll?.(`[data-call-join="${roomId}"]`).forEach((link) => link.remove());
  }

  static timeOfDay(date) {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
}
