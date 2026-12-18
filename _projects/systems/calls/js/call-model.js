// What the call page works out from plain values: which room a link names, the words for each
// answer Spring gives, labels and initials, and the order people show in. No DOM, no network.

// Spring's ids are positive whole numbers (CallRoomService's ID pattern), and a course is a
// class group name such as CSA (courses.class-groups), stored in capitals.
const ID = /^[1-9]\d*$/;
const COURSE = /^[A-Za-z0-9]{1,32}$/;
const PURPOSE = /^[a-z][a-z0-9-]{0,31}$/;
const PLACES = Object.freeze([['group', 'GROUP'], ['dm', 'DM'], ['course', 'COURSE']]);

// Spring's refusal reasons (CallApiRestController, CallModerationService, and the reason it sends
// someone out of a call with) and the data/calls.yml key that says each one.
const REASON_KEYS = Object.freeze({
  WAITING_FOR_SUPERVISOR: 'waiting_supervisor',
  WAITING_FOR_SECOND_ADULT: 'waiting_second_adult',
  PAUSED: 'paused_by_teacher',
  REMOVED: 'removed',
  NOT_A_MEMBER: 'not_a_member',
  CALL_NOT_FOUND: 'not_found',
  UNKNOWN_CONTEXT: 'not_found',
  MEDIA_UNAVAILABLE: 'unavailable',
  CALLS_UNAVAILABLE: 'unavailable',
  calls_disabled: 'unavailable',
  NOT_A_MODERATOR: 'not_a_moderator',
  PARTICIPANT_NOT_FOUND: 'participant_gone',
});
// Reasons to wait in the lobby: the safety rules, or a teacher's pause.
const WAITING = new Set(['WAITING_FOR_SUPERVISOR', 'WAITING_FOR_SECOND_ADULT', 'PAUSED']);

const own = (object, key) => object !== null && typeof object === 'object' && Object.hasOwn(object, key);

/** Pure helpers for the call page, used like Java's Math: CallModel.format(...). */
export class CallModel {
  /** What a camera is asked for, in the lobby and in the call: 540p, enough for a call's cells. */
  static CAMERA = Object.freeze({ width: Object.freeze({ ideal: 960 }), height: Object.freeze({ ideal: 540 }) });

  /**
   * What a shared screen is asked for: up to 30 frames a second (15 is plenty for slides and code),
   * never this tab or window itself (sharing the call into the call shows it inside itself, over and
   * over), and the browser may let the person switch what they share without stopping.
   */
  static SCREEN = Object.freeze({
    video: Object.freeze({ frameRate: Object.freeze({ ideal: 15, max: 30 }) }),
    audio: false,
    selfBrowserSurface: 'exclude',
    surfaceSwitching: 'include',
  });

  /** How long you've been in the call, as 4:05 or 1:02:09. */
  static elapsed(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = String(total % 60).padStart(2, '0');
    return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
  }

  /** A reaction's emoji, or null for one this site doesn't offer. */
  static reaction(key, strings) {
    return own(strings.reactions, key) ? strings.reactions[key] : null;
  }

  /**
   * The room a /calls/ link names: ?group=12, ?dm=34 or ?course=csa, with an optional
   * &purpose=standup. A link naming no place, two places or a malformed one gives null.
   * @param {URLSearchParams} params
   * @returns {{contextType: string, contextKey: string, purpose: string|null}|null}
   */
  static contextFromQuery(params) {
    const named = PLACES.filter(([param]) => params.has(param));
    if (named.length !== 1) return null;
    const [param, contextType] = named[0];
    const values = params.getAll(param);
    if (values.length !== 1) return null;
    const value = values[0];
    const valid = contextType === 'COURSE' ? COURSE.test(value) : ID.test(value) && Number.isSafeInteger(Number(value));
    if (!valid) return null;
    const purpose = params.get('purpose');
    return {
      contextType,
      contextKey: contextType === 'COURSE' ? value.toUpperCase() : value,
      purpose: purpose !== null && PURPOSE.test(purpose) ? purpose : null,
    };
  }

  /**
   * A purpose's entry in data/calls.yml; an unknown or missing one is the meeting.
   * @returns {{key: string, label: string, camera: boolean}}
   */
  static purposeView(purpose, strings) {
    const key = own(strings.purposes, purpose) ? purpose : 'meeting';
    const entry = strings.purposes[key];
    return { key, label: entry.label, camera: entry.camera !== false };
  }

  /**
   * Fills {name}-style placeholders from values in one pass, so a value that itself looks like a
   * placeholder stays as it is; a placeholder with no value stays too.
   */
  static format(template, values = {}) {
    return String(template).replace(/\{(\w+)\}/g, (match, key) => (own(values, key) ? String(values[key]) : match));
  }

  /** The words for a reason Spring gave, or the general "That didn't work" for one it may add later. */
  static reasonText(reason, strings) {
    const key = own(REASON_KEYS, reason) ? REASON_KEYS[reason] : 'refused';
    return strings.text[key];
  }

  /** Whether a refused token, or being sent out of a call, means "wait": the lobby keeps the preview and asks again. */
  static isWaiting(reason) {
    return WAITING.has(reason);
  }

  /** Initials for an avatar: the first letters of the first and last words. */
  static initials(name) {
    const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    const first = words[0][0];
    return (words.length > 1 ? first + words[words.length - 1][0] : first).toUpperCase();
  }

  /**
   * Labels for the roles Spring lists for someone in the room's people (CallDirectory), in the data
   * file's order. Roles without a label are left out.
   */
  static roleLabels(roles, strings) {
    if (!Array.isArray(roles)) return [];
    return Object.keys(strings.roles).filter((role) => roles.includes(role)).map((role) => strings.roles[role]);
  }

  /** How a person is named on the page: yours says (You) after it, or just You until Spring names you. */
  static nameOf(person, strings) {
    if (!person.isSelf) return person.name;
    return person.name ? `${person.name} (${strings.text.you})` : strings.text.you;
  }

  /** People with a raised hand first (in the order they raised it), then the rest by order(). */
  static handsFirst(people) {
    const raised = people.filter((person) => person.hand).sort((a, b) => (a.handSince ?? 0) - (b.handSince ?? 0));
    return [...raised, ...CallModel.order(people.filter((person) => !person.hand))];
  }

  /** People in a steady order, so cells don't jump around while people talk: by name, you last. */
  static order(people) {
    const byName = (a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' })
      || String(a.identity).localeCompare(String(b.identity));
    return [...people].sort((a, b) => Number(Boolean(a.isSelf)) - Number(Boolean(b.isSelf)) || byName(a, b));
  }

  /** A room's title: its group or course name, "Direct message" for a DM. */
  static title(room, strings) {
    if (!room) return strings.text.page_title;
    if (room.contextType === 'DM') return strings.text.dm_title;
    return room.title || strings.text.page_title;
  }
}
