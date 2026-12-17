// What the broadcast console, the room TV's takeover and the student station read from Spring's
// answers (mvc/calls/broadcast in the Spring repo), with no DOM: which sources work on this school's
// setup, whether Go live is ready and why not, the countdown to the server's startsAt, Cancel's
// window, each screen's state, and a station request's state. Words come from data/broadcasts.yml.
import { CallModel } from './call-model.js';

const KINDS = Object.freeze(['CARD', 'SCREEN', 'CAMERA', 'ENCODER']);
const MEDIA = new Set(['SCREEN', 'CAMERA', 'ENCODER']);
// A screen or camera is captured in this browser before Go live; an encoder streams after it.
const CAPTURED_HERE = new Set(['SCREEN', 'CAMERA']);
const SOURCE_WORDS = Object.freeze({ CARD: ['card', 'card_line'], SCREEN: ['screen', 'screen_line'], CAMERA: ['camera', 'camera_line'], ENCODER: ['encoder', 'encoder_line'] });
const SCREEN_TONES = Object.freeze({ SHOWING: 'good', STARTING: 'warn', OFFLINE: 'bad' });
const REQUEST_TONES = Object.freeze({ WAITING: 'warn', APPROVED: 'good', LIVE: 'good', DECLINED: 'bad', CANCELLED: 'neutral', ENDED: 'neutral' });
const REQUEST_LINES = Object.freeze({
  WAITING: 'station_waiting', APPROVED: 'station_approved', LIVE: 'station_live', DECLINED: 'station_declined', CANCELLED: 'station_cancelled', ENDED: 'station_ended',
});

/** Broadcasts' rules, used like Java's Math: BroadcastModel.whyNot(draft, limits). */
export class BroadcastModel {
  static KINDS = KINDS;

  /** Whether a broadcast of this kind carries a picture, and so needs Galène and the release box. */
  static needsReleases(kind) {
    return MEDIA.has(kind);
  }

  /** The four sources in order: {kind, available, reason, title, line}, the line saying why one is off. */
  static sources(overview, words) {
    const text = words.text;
    return KINDS.map((kind) => {
      const source = overview?.sources?.[kind];
      const available = source?.available === true;
      const reason = available ? null : (source?.reason ?? 'BROADCASTS_OFF');
      const [title, line] = SOURCE_WORDS[kind];
      return { kind, available, reason, title: text[title], line: available ? text[line] : (reason === 'INGEST_OFF' ? text.encoder_off : text.needs_media_server) };
    });
  }

  /** Spring strips a line's ends before it counts it (CallBroadcastService.cleanTitle), so the console does too. */
  static clean(text) {
    return String(text ?? '').trim();
  }

  /** "27/40" for the counter under a field. */
  static count(text, limit) {
    return `${BroadcastModel.clean(text).length}/${limit}`;
  }

  /** A card's problems: {title, body}, each null, 'needs_title' or 'too_long'. */
  static cardIssues(card, limits) {
    const title = BroadcastModel.clean(card?.title);
    const body = BroadcastModel.clean(card?.body);
    return {
      title: !title ? 'needs_title' : (title.length > limits.titleLength ? 'too_long' : null),
      body: body.length > limits.cardLength ? 'too_long' : null,
    };
  }

  /**
   * The first thing keeping Go live off, as a words key, or null when it is ready. draft is
   * {kind, source, card, screens, releases, captured, busy}: captured says a screen or camera is on
   * in this browser, busy that another broadcast of this teacher's is counting down or on air.
   */
  static whyNot(draft, limits) {
    if (!draft.source?.available) return 'why_not_available';
    if (draft.busy) return 'why_not_busy';
    const issues = BroadcastModel.cardIssues(draft.card, limits);
    if (issues.title === 'needs_title') return 'why_not_title';
    if (issues.title || issues.body) return 'why_not_long';
    if (CAPTURED_HERE.has(draft.kind) && !draft.captured) return 'why_not_source';
    if (!draft.screens?.length) return 'why_not_screens';
    if (BroadcastModel.needsReleases(draft.kind) && !draft.releases) return 'why_not_releases';
    return null;
  }

  /** The server's time now, from this device's clock and the offset from the server's last answer. */
  static serverNow(offset, now = Date.now()) {
    return now + (Number(offset) || 0);
  }

  /** Whole seconds left until startsAt on the server's clock, rounded up ("On air in 6"), never below 0. */
  static secondsLeft(startsAtIso, offset, now = Date.now()) {
    const starts = Date.parse(startsAtIso);
    if (Number.isNaN(starts)) return 0;
    return Math.max(0, Math.ceil((starts - BroadcastModel.serverNow(offset, now)) / 1000));
  }

  /**
   * Where a broadcast is: counting (Cancel still offered), locked (the TVs are about to check, so
   * only End), live, or ended (ended or cancelled).
   */
  static phase(broadcast, offset, now = Date.now()) {
    if (broadcast.state === 'ENDED' || broadcast.state === 'CANCELLED') return 'ended';
    const serverNow = BroadcastModel.serverNow(offset, now);
    if (serverNow >= Date.parse(broadcast.startsAt)) return 'live';
    if (serverNow >= Date.parse(broadcast.cancelUntil)) return 'locked';
    return 'counting';
  }

  /** Cancel is offered until cancelUntil (startsAt − 2 s): after that the TVs may already have it. */
  static canCancel(broadcast, offset, now = Date.now()) {
    return BroadcastModel.serverNow(offset, now) < Date.parse(broadcast.cancelUntil);
  }

  /** How long it has been on air: "12:34", or "1:02:03" past an hour. */
  static elapsed(startsAtIso, offset, now = Date.now()) {
    const seconds = Math.max(0, Math.floor((BroadcastModel.serverNow(offset, now) - Date.parse(startsAtIso)) / 1000)) || 0;
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = String(seconds % 60).padStart(2, '0');
    return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
  }

  /** A broadcast's screens as status rows: {id, name, room, label, tone, sound}. time formats an instant ("9:02"). */
  static screenRows(broadcast, words, time) {
    const text = words.text;
    return (broadcast?.screens ?? []).map((screen) => {
      let label = text.offline;
      if (screen.state === 'SHOWING') label = text.showing;
      else if (screen.state === 'STARTING') label = text.starting_state;
      else if (screen.offlineSince) label = CallModel.format(text.offline_since, { time: time(screen.offlineSince) });
      return {
        id: screen.id, name: screen.name, room: screen.room, label, tone: SCREEN_TONES[screen.state] ?? 'bad', sound: screen.soundBlocked ? text.sound_off : null,
      };
    });
  }

  /** "1 of 2 showing". */
  static showingLine(broadcast, words) {
    return CallModel.format(words.text.showing_count, { shown: broadcast?.showing ?? 0, count: broadcast?.screens?.length ?? 0 });
  }

  /** What a broadcast that is over says: cancelled, its source gone, its time up, or the screens that showed it. */
  static endedLine(broadcast, words, limits = {}) {
    const text = words.text;
    if (broadcast.endedBecause === 'CANCELLED') return text.cancelled;
    if (broadcast.endedBecause === 'SOURCE_GONE') return text.ended_source;
    if (broadcast.endedBecause === 'TIME_UP') return CallModel.format(text.ended_time, { minutes: limits.maxMinutes ?? '' });
    const shown = Number(broadcast.showing) || 0;
    if (shown === 0) return text.ended_on_none;
    if (shown === 1) return text.ended_on_one;
    return CallModel.format(text.ended_on, { count: shown });
  }

  /** The TV's band: "On air · Teacher broadcast" or "On air · Student TV", a role and never a name. */
  static band(broadcast, words) {
    const text = words.text;
    return `${text.on_air} · ${broadcast?.band === 'STUDENT' ? text.band_student : text.band_teacher}`;
  }

  /** A live broadcast in the console's list: whose it is, then the rooms it is on (three at most). */
  static whereLine(broadcast, words) {
    const text = words.text;
    let whose = broadcast?.band === 'STUDENT' ? text.band_student : text.band_teacher;
    if (broadcast?.mine) whose = text.live_by_you;
    const rooms = [...new Set((broadcast?.screens ?? []).map((screen) => String(screen.room ?? '')).filter(Boolean))];
    if (rooms.length === 0) return whose;
    const shown = rooms.slice(0, 3).join(', ');
    const more = rooms.length > 3 ? ` ${CallModel.format(text.more_rooms, { count: rooms.length - 3 })}` : '';
    return `${whose} · ${shown}${more}`;
  }

  /** Screens grouped by room, rooms in name order: [{room, screens}]. */
  static byRoom(screens) {
    const rooms = new Map();
    (screens ?? []).forEach((screen) => {
      const room = String(screen.room ?? '');
      if (!rooms.has(room)) rooms.set(room, []);
      rooms.get(room).push(screen);
    });
    return [...rooms.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([room, list]) => ({ room, screens: list }));
  }

  /** The screens still chosen once a new answer lists them; the first answer chooses every one online. */
  static keepChosen(chosen, screens) {
    const list = screens ?? [];
    if (chosen === null || chosen === undefined) return new Set(list.filter((screen) => screen.online).map((screen) => screen.id));
    const ids = new Set(list.map((screen) => screen.id));
    return new Set([...chosen].filter((id) => ids.has(id)));
  }

  /** A station request's pill tone. */
  static requestTone(state) {
    return REQUEST_TONES[state] ?? 'neutral';
  }

  /** The student's line for their request's state. */
  static requestLine(state, words) {
    return words.text[REQUEST_LINES[state] ?? 'station_waiting'];
  }

  /** The reason code in a CallsApiError, or NETWORK when nothing answered. */
  static reasonOf(error) {
    if (!error || !Number(error.status) || typeof error.reason !== 'string') return 'NETWORK';
    return error.reason;
  }
}
