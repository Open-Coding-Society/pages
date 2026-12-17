// What the guest pages read and say, with no page or network: the secret in the page's address
// fragment (#invite= for a guest speaker, #code= for a Demo Night door code), how a guest is named,
// and times in the visitor's own clock. Used by js/guest-page.js and js/watch-page.js.
import { CallModel } from './call-model.js';

// Spring's invite tokens are 32 random bytes in base64url (CallGuestKeys.token).
const TOKEN = /^[A-Za-z0-9_-]{16,256}$/;
// Door codes are 8 of CallGuestKeys.CODE_ALPHABET; people type them with spaces or dashes.
const CODE = /^[A-HJKMNP-Z2-9]{8}$/;
// Node and newer browsers put a narrow no-break space before AM and PM; words read better with a plain one.
const NARROW_SPACE = String.fromCharCode(0x202f);

export class GuestModel {
  /** How long a busy start waits before asking again: what Spring asked for (Retry-After), never less than the usual wait. */
  static busyWaitMs(retryAfter, usualSeconds) {
    return Math.max(Number(retryAfter) || 0, Number(usualSeconds) || 0) * 1000;
  }

  /**
   * The value of one key in a page's fragment (#invite=abc or #code=K7Q4PX9M), or null. A fragment
   * never goes to a server, so a secret there stays out of every log.
   */
  static fromHash(hash, key) {
    const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
    const value = params.get(key);
    return value === null ? null : value.trim();
  }

  /** The invite token in #invite=, when it has the shape Spring makes; null otherwise. */
  static inviteToken(hash) {
    const token = GuestModel.fromHash(hash, 'invite');
    return token && TOKEN.test(token) ? token : null;
  }

  /** A typed or linked door code as Spring made it (upper case, spaces and dashes left out), or null. */
  static doorCode(value) {
    const code = String(value ?? '').replace(/[\s-]/g, '').toUpperCase();
    return CODE.test(code) ? code : null;
  }

  /** "Guest · Dr. Rao (UCSD)": how the call shows a guest speaker. */
  static label({ guestName, organization }, words) {
    const name = String(guestName ?? '').trim();
    const org = String(organization ?? '').trim();
    return org ? CallModel.format(words.label_org, { name, organization: org }) : CallModel.format(words.label, { name });
  }

  /** "2:45 PM" in the visitor's time zone (or the one given), or '' for a time that isn't one. */
  static time(iso, { locale = 'en-US', timeZone = undefined } = {}) {
    return GuestModel.format(iso, { hour: 'numeric', minute: '2-digit' }, { locale, timeZone });
  }

  /** "Thursday, December 17". */
  static day(iso, { locale = 'en-US', timeZone = undefined } = {}) {
    return GuestModel.format(iso, { weekday: 'long', month: 'long', day: 'numeric' }, { locale, timeZone });
  }

  /** "Thursday, December 17, 2:00 PM to 2:45 PM": when a talk is. */
  static when({ startsAt, endsAt }, words, clock = {}) {
    const start = GuestModel.time(startsAt, clock);
    const end = GuestModel.time(endsAt, clock);
    if (!start || !end) return '';
    return CallModel.format(words.when, { day: GuestModel.day(startsAt, clock), start, end });
  }

  /** "Thu, Dec 17, 2:00 PM–2:45 PM": the same, short enough for a row in the call's tools column. */
  static whenShort({ startsAt, endsAt }, words, clock = {}) {
    const start = GuestModel.time(startsAt, clock);
    const end = GuestModel.time(endsAt, clock);
    if (!start || !end) return '';
    const { locale = 'en-US', timeZone = undefined } = clock;
    const day = GuestModel.format(startsAt, { weekday: 'short', month: 'short', day: 'numeric' }, { locale, timeZone });
    return CallModel.format(words.when_short, { day, start, end });
  }

  static format(iso, options, { locale, timeZone }) {
    const instant = Date.parse(iso);
    if (Number.isNaN(instant)) return '';
    return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(instant).split(NARROW_SPACE).join(' ');
  }
}
