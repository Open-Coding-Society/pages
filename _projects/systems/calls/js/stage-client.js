// The stage's routes on Spring (CallStageApiRestController), over the page's CallsApi:
// GET /api/calls/{id}/stage, PUT .../stage/lineup and POST .../stage/{action}. A teacher edits the
// lineup in quick steps (Move up, Move up, a minute more), so a save waits for a second without
// edits and keeps a second after the last save, one at a time so Spring applies them in order.
// A plain 429 waits five seconds (or Spring's Retry-After) and sends the newest lineup again.
import { CallsApiError } from './calls-api.js';
import { StageModel } from './stage-model.js';

const ACTIONS = Object.freeze(['start', 'next', 'previous', 'blank', 'clear']);
const QUIET_MS = 1000;
const BACK_OFF_MS = 5000;

/** const stage = new StageClient({api, callId}); await stage.save(lineup); await stage.act('next'). */
export class StageClient {
  static ACTIONS = ACTIONS;

  constructor({ api, callId, timers = globalThis, quietMs = QUIET_MS, backOffMs = BACK_OFF_MS }) {
    this.api = api;
    this.callId = callId;
    this.timers = timers;
    this.quietMs = quietMs;
    this.backOffMs = backOffMs;
    this.pending = null; // the newest lineup not sent yet
    this.waiting = []; // {resolve, reject} for every save that pending carries
    this.timer = null;
    this.sending = null; // the save on its way
    this.lastSent = Number.NEGATIVE_INFINITY;
    this.lastEdit = Number.NEGATIVE_INFINITY;
    this.holdUntil = 0; // a 429's back-off
    this.destroyed = false;
  }

  /** {canRun, stage}: whether you may run the show, and the stage (null when the call has none). */
  get() {
    return this.api.request('GET', `/${this.callId}/stage`);
  }

  /** Start, next, previous, blank or clear; a lineup still waiting is saved first. */
  act(action) {
    if (!ACTIONS.includes(action)) throw new TypeError(`StageClient: the stage has no action called ${String(action)}`);
    return this.flush().then(() => this.api.request('POST', `/${this.callId}/stage/${action}`));
  }

  /**
   * Saves the lineup a second after the last edit. Resolves with Spring's {canRun, stage} from the
   * save that carried it (or a newer lineup), rejects with its CallsApiError, or gives null once
   * the panel has closed.
   */
  save(lineup) {
    return new Promise((resolve, reject) => {
      if (this.destroyed) {
        resolve(null);
        return;
      }
      this.pending = StageModel.requests(lineup);
      this.waiting.push({ resolve, reject });
      this.lastEdit = this.now();
      this.schedule(this.lastEdit + this.quietMs);
    });
  }

  /** Sends a waiting lineup as soon as the spacing allows; resolves when nothing is waiting. */
  async flush() {
    while (!this.destroyed && (this.pending !== null || this.sending)) {
      if (this.sending) {
        // eslint-disable-next-line no-await-in-loop -- saves go one at a time
        await this.sending.catch(() => {});
      } else {
        const carried = new Promise((resolve, reject) => { this.waiting.push({ resolve, reject }); });
        this.schedule(this.now());
        // eslint-disable-next-line no-await-in-loop -- this lineup has to be in before the action
        await carried.catch(() => {});
      }
    }
  }

  destroy() {
    this.destroyed = true;
    this.clearTimer();
    this.pending = null;
    this.waiting.splice(0).forEach(({ resolve }) => resolve(null));
  }

  // The next send: no sooner than `wanted`, a second after the last save and after a back-off.
  schedule(wanted) {
    if (this.sending) return; // the save on its way schedules the next one when it answers
    this.clearTimer();
    const at = Math.max(wanted, this.lastSent + this.quietMs, this.holdUntil);
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      this.send();
    }, Math.max(0, at - this.now()));
  }

  send() {
    if (this.destroyed || this.pending === null) return;
    const lineup = this.pending;
    const waiting = this.waiting.splice(0);
    this.pending = null;
    this.lastSent = this.now();
    this.sending = this.api.request('PUT', `/${this.callId}/stage/lineup`, lineup);
    this.sending.then((reply) => {
      this.sending = null;
      waiting.forEach(({ resolve }) => resolve(reply));
      this.next();
    }, (error) => {
      this.sending = null;
      if (error instanceof CallsApiError && error.status === 429 && !this.destroyed) {
        // Spring is busy: keep the newest lineup (an edit made meanwhile wins) and try again later.
        if (this.pending === null) this.pending = lineup;
        this.waiting.unshift(...waiting);
        this.holdUntil = this.now() + (error.retryAfter > 0 ? error.retryAfter * 1000 : this.backOffMs);
        this.schedule(this.holdUntil);
        return;
      }
      waiting.forEach(({ reject }) => reject(error));
      this.next();
    });
  }

  // After a save answers: the next lineup, if one came meanwhile, a second after its last edit.
  next() {
    if (this.pending !== null && !this.destroyed) this.schedule(this.lastEdit + this.quietMs);
  }

  clearTimer() {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }

  now() {
    return typeof this.timers.now === 'function' ? this.timers.now() : Date.now();
  }
}
