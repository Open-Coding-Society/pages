// App messages in a call: a raised hand, a reaction, a pointer, a code edit. send() posts through
// Spring (POST /api/calls/relay), which checks the channel, the sender and the pace, and delivers to
// everyone in the call or one person. fast() rides the call's own channel (a data channel per mesh
// peer, a Galène user message) for things that must feel instant, and falls back to send() when the
// room can't. on(channel) hears both, from either room class.
import { CallsApiError } from './calls-api.js';

// The site-wide rate filter answers a plain-text 429 without Retry-After: wait this long.
const FILTER_PAUSE_MS = 5000;

/** const relay = new CallRelay({api, callId}); relay.attach(room); relay.on('react', fn). */
export class CallRelay {
  constructor({ api, callId, now = () => Date.now(), warn = (message, error) => console.warn(message, error) }) {
    this.api = api;
    this.callId = callId;
    this.now = now;
    this.warn = warn;
    this.room = null;
    this.stops = [];
    this.listeners = new Map(); // channel -> Set of functions
    this.pausedUntil = 0;
  }

  /** Listens to a room class's relay and fast events. */
  attach(room) {
    this.room = room;
    this.stops.push(room.on('relay', (message) => this.heard(message, false)));
    this.stops.push(room.on('fast', (message) => this.heard(message, true)));
  }

  /** Through Spring; rejects with CallsApiError (its reason is a reasons file: SLOW_DOWN, NOT_ALLOWED...). */
  async send(channel, payload, { to = null } = {}) {
    const wait = this.pausedUntil - this.now();
    if (wait > 0) throw new CallsApiError(429, 'SLOW_DOWN', Math.ceil(wait / 1000));
    try {
      await this.api.relay(this.callId, channel, payload, to);
    } catch (error) {
      if (error instanceof CallsApiError && error.status === 429) {
        const ms = error.reason === 'SLOW_DOWN' && Number.isFinite(error.retryAfter) ? error.retryAfter * 1000 : FILTER_PAUSE_MS;
        this.pausedUntil = this.now() + ms;
      }
      throw error;
    }
  }

  /** Over the call's own channel when the room can carry it, otherwise through Spring. */
  async fast(channel, payload) {
    if (this.room?.sendFast?.(channel, payload)) return;
    await this.send(channel, payload);
  }

  /** Calls fn({channel, from, data, sentAt, fast}) for each message on a channel; returns unsubscribe. */
  on(channel, fn) {
    if (!this.listeners.has(channel)) this.listeners.set(channel, new Set());
    this.listeners.get(channel).add(fn);
    return () => this.listeners.get(channel)?.delete(fn);
  }

  /** Stops listening to the room (the call ended). */
  destroy() {
    this.stops.splice(0).forEach((stop) => stop());
    this.listeners.clear();
    this.room = null;
  }

  heard(message, fast) {
    if (message === null || typeof message !== 'object' || typeof message.channel !== 'string') return;
    const listeners = this.listeners.get(message.channel);
    if (!listeners) return;
    const delivered = { channel: message.channel, from: message.from ?? null, data: message.data ?? null, sentAt: message.sentAt ?? null, fast };
    listeners.forEach((fn) => {
      try {
        fn(delivered);
      } catch (error) {
        this.warn(`Calls: a listener of the ${message.channel} channel failed`, error);
      }
    });
  }
}
