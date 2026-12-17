// Moments that happen on every screen at once (a broadcast going live, a quiz question opening)
// carry a server time. This reads the server's clock from a response and runs a moment at a
// server time, so a TV and a phone flip together however far their own clocks drift.

export class SyncedBeat {
  // Milliseconds to add to this device's clock to read the server's: the response's serverTime,
  // half the round trip later (the server stamped it on the way back), minus when it arrived.
  static offset(serverTimeIso, receivedAt = Date.now(), roundTripMs = 0) {
    const server = Date.parse(serverTimeIso);
    if (Number.isNaN(server)) return 0;
    return Math.round(server + roundTripMs / 2 - receivedAt);
  }

  // Runs fn('on-time') at the server time startsAt, or at once when that time has come. When more
  // than lateMs have already passed it runs fn('late'), so the caller can skip the big entrance
  // and just show the new state. Returns a function that cancels a moment still waiting.
  static at(startsAtIso, offset, fn, { lateMs = 1000, timers = globalThis } = {}) {
    const now = typeof timers.now === 'function' ? timers.now() : Date.now();
    const starts = Date.parse(startsAtIso);
    const wait = Number.isNaN(starts) ? 0 : starts - (now + (Number(offset) || 0));
    if (wait > 0) {
      const timer = timers.setTimeout(() => fn('on-time'), wait);
      return () => timers.clearTimeout(timer);
    }
    fn(-wait > lateMs ? 'late' : 'on-time');
    return () => {};
  }
}
