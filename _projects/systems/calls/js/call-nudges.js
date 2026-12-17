// "You're muted": when your mic is off and your voice stays over the line for 2 seconds, the page
// says so once, then not again for a minute (and not for a minute after you dismiss it). The level
// comes from the lobby's analyser on your own microphone, read only while you are muted.

/** new CallNudges({onNudge}); level(value, {muted}, at) about ten times a second; dismiss(at). */
export class CallNudges {
  static LINE = 0.06;

  static TALK_MS = 2000;

  static QUIET_MS = 60000;

  constructor({ onNudge }) {
    this.onNudge = onNudge;
    this.talkingSince = null;
    this.lastShown = -Infinity;
  }

  level(value, { muted }, at) {
    if (!muted || value <= CallNudges.LINE) {
      this.talkingSince = null;
      return;
    }
    this.talkingSince ??= at;
    if (at - this.talkingSince < CallNudges.TALK_MS || at - this.lastShown < CallNudges.QUIET_MS) return;
    this.lastShown = at;
    this.talkingSince = null;
    this.onNudge();
  }

  /** The person closed it: quiet for the minute. */
  dismiss(at) {
    this.lastShown = at;
  }
}
