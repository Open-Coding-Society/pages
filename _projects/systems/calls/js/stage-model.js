// The run of show's arithmetic, with no page and no network: the slot clock against the server's
// time, over time, the warn minute, who is on and next, moving a slot, the lineup Spring takes and
// the finished readout. The lineup panel, the presenter cue, the clicker and the room TV share it,
// so a laptop, a phone and the TV say the same time. Spring's stage is in docs/stage.md.

// Spring's limits (CallStageService): minutes 1..60, labels up to 60 characters, a feedback page
// is a path on this site of at most 120 characters.
const MIN_MINUTES = 1;
const MAX_MINUTES = 60;
const MAX_LABEL = 60;
const TOPIC = /^\/[A-Za-z0-9._~%/-]{0,119}$/;
const ID = /^[A-Za-z0-9_-]{1,16}$/;
const IDENTITY = /^[A-Za-z0-9_-]{1,64}$/;
// The countdown warns from 0:59 and flaps its digits on a TV in the last ten seconds (MOTION 5.5).
const WARN_SECONDS = 59;
const LAST_SECONDS = 10;

const time = (iso) => (typeof iso === 'string' ? Date.parse(iso) : Number.NaN);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Used like Java's Math: StageModel.clock(endsAt, now). */
export class StageModel {
  static MIN_MINUTES = MIN_MINUTES;
  static MAX_MINUTES = MAX_MINUTES;

  /**
   * A slot's clock at nowMs (the server's time): {seconds, over, warn, lastTen, text}. Time left
   * counts a part of a second as a second, so 0:01 shows until the slot ends; from then the slot
   * is over, counting up from +0:01. Null without an end time.
   */
  static clock(endsAtIso, nowMs) {
    const ends = time(endsAtIso);
    if (!Number.isFinite(ends)) return null;
    const left = ends - nowMs;
    if (left > 0) {
      const seconds = Math.ceil(left / 1000);
      return { seconds, over: false, warn: seconds <= WARN_SECONDS, lastTen: seconds <= LAST_SECONDS, text: StageModel.format(seconds) };
    }
    const seconds = Math.floor(-left / 1000) + 1;
    return { seconds, over: true, warn: false, lastTen: false, text: `+${StageModel.format(seconds)}` };
  }

  /** 272 seconds as "4:32". */
  static format(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  }

  /** How much of the slot is left, 1 down to 0, for the ring's --ocs-countdown-left. */
  static left(startedAtIso, endsAtIso, nowMs) {
    return 1 - StageModel.elapsed(startedAtIso, endsAtIso, nowMs);
  }

  /** How much of the slot has gone, 0 up to 1, for the progress bar. */
  static elapsed(startedAtIso, endsAtIso, nowMs) {
    const started = time(startedAtIso);
    const ends = time(endsAtIso);
    if (!Number.isFinite(started) || !Number.isFinite(ends) || ends <= started) return 0;
    return clamp((nowMs - started) / (ends - started), 0, 1);
  }

  /**
   * Where the show is: none (no stage), building (a lineup, not started), slot, feedback (the QR
   * between slots), blank (the teacher took the stage off the TV) or finished.
   */
  static phase(stage, nowMs) {
    if (!stage || typeof stage !== 'object') return 'none';
    if (stage.finished) return 'finished';
    const total = Array.isArray(stage.lineup) ? stage.lineup.length : Number(stage.total) || 0;
    if (!(stage.current >= 0) || stage.current >= total) return 'building';
    if (stage.blank) return 'blank';
    if (stage.feedback && nowMs < time(stage.feedback.until)) return 'feedback';
    return 'slot';
  }

  /** The slot on now, or null before Start and after the last. */
  static onNow(stage) {
    const lineup = stage?.lineup;
    if (!Array.isArray(lineup) || !(stage.current >= 0) || stage.current >= lineup.length) return null;
    return lineup[stage.current];
  }

  /** The slot after the one on now (the first before Start), or null. */
  static upNext(stage) {
    const lineup = stage?.lineup;
    if (!Array.isArray(lineup)) return null;
    const index = stage.current >= 0 ? stage.current + 1 : 0;
    return index < lineup.length ? lineup[index] : null;
  }

  /**
   * What a laptop calls a slot: its label, else the person's name from the call, else its place
   * ("Presenter 2", from the words), for someone who has left.
   */
  static nameOf(entry, people, presenterWords, index) {
    if (entry?.label) return entry.label;
    const person = (people ?? []).find((each) => each.identity === entry?.identity);
    if (person?.name) return person.name;
    return StageModel.place(presenterWords, index + 1);
  }

  /** What the TV calls a slot ({label, position} in its feed): the label, or its place. */
  static tvName(slot, presenterWords) {
    if (slot?.label) return slot.label;
    return StageModel.place(presenterWords, slot?.position ?? 1);
  }

  static place(words, position) {
    return String(words ?? '').replace('{n}', String(position));
  }

  /**
   * The finished readout's numbers in whole minutes: {slots, plannedMinutes, ranMinutes, difference}
   * (difference is ran minus planned, positive when the show ran over; under half a minute is 0).
   */
  static finishedNumbers(finished) {
    if (!finished || typeof finished !== 'object') return null;
    const planned = Number(finished.plannedSeconds) || 0;
    const ran = Number(finished.ranSeconds) || 0;
    return {
      slots: Number(finished.slots) || 0,
      plannedMinutes: Math.round(planned / 60),
      ranMinutes: Math.round(ran / 60),
      difference: Math.round((ran - planned) / 60),
    };
  }

  /** "2 min over", "1 min under" or "Right on time", from the module's words. */
  static differenceWords(difference, words) {
    if (difference === 0) return words.on_time;
    const size = Math.abs(difference);
    const key = difference > 0 ? 'over' : 'under';
    if (size === 1 && words[`${key}_one`]) return words[`${key}_one`];
    return String(words[key]).replace('{n}', String(size));
  }

  /** Whole minutes between 1 and 60; anything that isn't a number is the fallback. */
  static minutes(value, fallback = 5) {
    const number = Number(value);
    if (!Number.isFinite(number)) return clamp(Math.round(Number(fallback) || 5), MIN_MINUTES, MAX_MINUTES);
    return clamp(Math.round(number), MIN_MINUTES, MAX_MINUTES);
  }

  /** A copy of the lineup with one slot moved up (-1) or down (+1); at an end nothing moves. */
  static move(lineup, index, delta) {
    const copy = [...lineup];
    const target = index + delta;
    if (index < 0 || index >= copy.length || target < 0 || target >= copy.length) return copy;
    const [entry] = copy.splice(index, 1);
    copy.splice(target, 0, entry);
    return copy;
  }

  /** The lineup as PUT .../stage/lineup takes it: [{id, label, identity, minutes, topic}]. */
  static requests(lineup) {
    return (lineup ?? []).map((entry) => {
      // Spring refuses control characters (\p{Cntrl}) in a label, so a pasted tab or line break is a space.
      const label = typeof entry.label === 'string' ? entry.label.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, MAX_LABEL).trim() : '';
      return {
        id: typeof entry.id === 'string' && ID.test(entry.id) ? entry.id : null,
        label: label || null,
        identity: typeof entry.identity === 'string' && IDENTITY.test(entry.identity) ? entry.identity : null,
        minutes: StageModel.minutes(entry.minutes),
        topic: StageModel.topic(entry.topic),
      };
    });
  }

  /** A slot's feedback page: a path on this site (/capstone/comet/), else null. */
  static topic(value) {
    if (typeof value !== 'string' || !TOPIC.test(value) || value.includes('//') || value.includes('..')) return null;
    return value;
  }

  /** A team's feedback page from its link: the page without its #part (a /capstone/teams.json link
   * lands on the team room, /capstone/comet/#team-room), checked as a topic. */
  static pageTopic(url) {
    return typeof url === 'string' ? StageModel.topic(url.split('#')[0]) : null;
  }

  /** The server's time now, from this device's clock and the offset to the server's. */
  static serverNow(offsetMs, nowMs = Date.now()) {
    return nowMs + (Number(offsetMs) || 0);
  }

  /** Milliseconds until a server time, 0 once it has come. */
  static waitFor(iso, offsetMs, nowMs = Date.now()) {
    const due = time(iso);
    if (!Number.isFinite(due)) return 0;
    return Math.max(0, due - StageModel.serverNow(offsetMs, nowMs));
  }
}
