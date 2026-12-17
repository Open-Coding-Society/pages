// A student's Allow before their screen goes on a TV or a watcher's screen (Spring's ASK_FIRST, the
// only consent mode): who is asked and who is shown come from the envelope's display section, and
// the answer goes to Spring. The asking UI is room-tv's; this is what it reads and calls.

import { CallState } from './call-state.js';

/** CallConsent.isAsking(state, identity); new CallConsent({api, callId}).allow(). */
export class CallConsent {
  constructor({ api, callId }) {
    this.api = api;
    this.callId = callId;
  }

  /** Allow: {pass} into the screen group under Galène (the share-only connection uses it), null under mesh. */
  allow() {
    return this.api.allowDisplay(this.callId);
  }

  /** Not now, or Take my screen off. */
  leave() {
    return this.api.leaveDisplay(this.callId);
  }

  /** Whether a moderator asked this person to show their screen and they haven't answered. */
  static isAsking(state, identity) {
    const asking = CallConsent.display(state)?.asking;
    return Array.isArray(asking) && asking.includes(identity);
  }

  /** Whether this person's screen is on the display now (only ever after their Allow). */
  static isShown(state, identity) {
    const shown = CallConsent.display(state)?.shown;
    return Array.isArray(shown) && shown.some((entry) => entry?.identity === identity && entry.allowed === true);
  }

  /** Where a shown screen goes now: room-tv and watcher kinds. */
  static destinations(state) {
    const destinations = CallConsent.display(state)?.destinations;
    return Array.isArray(destinations) ? destinations.filter((kind) => typeof kind === 'string') : [];
  }

  static display(state) {
    const display = CallState.sectionOf(state, 'display');
    return display !== null && typeof display === 'object' ? display : null;
  }
}
