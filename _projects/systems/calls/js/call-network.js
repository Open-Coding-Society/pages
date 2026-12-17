// The "Weak connection" cue: a tile is weak once its packet loss has stayed over 5% or its round
// trip over 400 ms for 5 seconds, and well again after 5 good seconds, so one bad second doesn't
// flicker the word. Samples come from CallStats; this class keeps only the timing.

/** new CallNetwork(); sample(identity, {loss, rttMs}, at) returns whether that tile is weak now. */
export class CallNetwork {
  static LOSS = 0.05;

  static RTT_MS = 400;

  static HOLD_MS = 5000;

  constructor() {
    this.tiles = new Map(); // identity -> {badSince, goodSince, weak}
  }

  sample(identity, { loss = 0, rttMs = 0 }, at) {
    const tile = this.tiles.get(identity) ?? { badSince: null, goodSince: null, weak: false };
    if (loss > CallNetwork.LOSS || rttMs > CallNetwork.RTT_MS) {
      tile.goodSince = null;
      tile.badSince ??= at;
      if (at - tile.badSince >= CallNetwork.HOLD_MS) tile.weak = true;
    } else {
      tile.badSince = null;
      tile.goodSince ??= at;
      if (at - tile.goodSince >= CallNetwork.HOLD_MS) tile.weak = false;
    }
    this.tiles.set(identity, tile);
    return tile.weak;
  }

  isWeak(identity) {
    return this.tiles.get(identity)?.weak === true;
  }

  /** Every weak tile's identity. */
  weak() {
    return [...this.tiles].filter(([, tile]) => tile.weak).map(([identity]) => identity);
  }

  /** Someone left: their timing goes with them. */
  forget(identity) {
    this.tiles.delete(identity);
  }

  /** The share of packets lost between two inbound totals ({packetsLost, packetsReceived}). */
  static lossBetween(before, now) {
    if (!before || !now) return 0;
    const lost = Math.max(0, now.packetsLost - before.packetsLost);
    const received = Math.max(0, now.packetsReceived - before.packetsReceived);
    return lost + received > 0 ? lost / (lost + received) : 0;
  }
}
