// Reads the call's peer connections once a second while the page is visible and feeds
// CallNetwork: for someone else, the packets lost on the way to you and the pair's round trip; for
// you, what the far end reports it received from you. Both rooms list their connections the same
// way (room.connections()), so Galène and the mesh get the same cue.
import { CallNetwork } from './call-network.js';

/** new CallStats({room, network, onChange}); start(); stop(). onChange(weakIdentities) on a change. */
export class CallStats {
  static EVERY_MS = 1000;

  constructor({
    room, network = new CallNetwork(), onChange, now = () => Date.now(), document = globalThis.document ?? null,
    timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) },
  }) {
    this.room = room;
    this.network = network;
    this.onChange = onChange;
    this.now = now;
    this.document = document;
    this.timers = timers;
    this.totals = new Map(); // a connection -> its last inbound totals
    this.shown = '';
    this.timer = null;
    this.running = false;
    this.onVisibility = () => this.schedule();
  }

  /** {loss, rttMs, totals} from someone's inbound stats; before is the last totals. */
  static inbound(report, before = null) {
    const totals = { packetsLost: 0, packetsReceived: 0 };
    let rttMs = 0;
    report.forEach((stat) => {
      if (stat.type === 'inbound-rtp') {
        totals.packetsLost += Number(stat.packetsLost) || 0;
        totals.packetsReceived += Number(stat.packetsReceived) || 0;
      }
      if (stat.type === 'candidate-pair' && stat.nominated && stat.state === 'succeeded' && Number.isFinite(stat.currentRoundTripTime)) {
        rttMs = Math.max(rttMs, stat.currentRoundTripTime * 1000);
      }
    });
    return { loss: CallNetwork.lossBetween(before, totals), rttMs, totals };
  }

  /** {loss, rttMs} for what you send, as the far end reports it. */
  static outbound(report) {
    let loss = 0;
    let rttMs = 0;
    report.forEach((stat) => {
      if (stat.type !== 'remote-inbound-rtp') return;
      if (Number.isFinite(stat.fractionLost)) loss = Math.max(loss, stat.fractionLost);
      if (Number.isFinite(stat.roundTripTime)) rttMs = Math.max(rttMs, stat.roundTripTime * 1000);
    });
    return { loss, rttMs };
  }

  start() {
    this.running = true;
    this.document?.addEventListener?.('visibilitychange', this.onVisibility);
    this.schedule();
  }

  stop() {
    this.running = false;
    this.document?.removeEventListener?.('visibilitychange', this.onVisibility);
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
  }

  schedule() {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
    if (!this.running || this.document?.hidden) return;
    this.timer = this.timers.set(async () => {
      this.timer = null;
      await this.poll();
      this.schedule();
    }, CallStats.EVERY_MS);
  }

  /** One look at every connection. */
  async poll() {
    const at = this.now();
    const connections = this.room.connections?.() ?? [];
    await Promise.all(connections.map(async ({ identity, pc, self }) => {
      try {
        const report = await pc.getStats();
        if (self) {
          this.network.sample(identity, CallStats.outbound(report), at);
          return;
        }
        const sample = CallStats.inbound(report, this.totals.get(pc) ?? null);
        this.totals.set(pc, sample.totals);
        this.network.sample(identity, sample, at);
      } catch {
        // A connection that just closed has no stats; the next look skips it.
      }
    }));
    const weak = this.network.weak().sort();
    const shown = weak.join('\n');
    if (shown !== this.shown) {
      this.shown = shown;
      this.onChange?.(weak);
    }
  }
}
