// Where a room TV's feeds come from (CallDisplayHost's source: subscribe, refusal, pollAt).
// PairedSource is a TV nobody signed in to: it gets a pairing code, waits for a teacher to claim it
// (POST /api/calls/displays/pass every few seconds) and then polls its room's feed, both through the
// motion kit's Poller. Its device key lives in localStorage and only ever travels in an
// Authorization header, never in a URL, so no server log holds it. SessionSource is a teacher's own
// laptop opened with ?group= or ?course=: their sign-in reads the call itself.
//
// Every feed handed on has a kind: starting, pairing-off, unpaired (with a code, or a problem while
// one can't be had), paired, pairing-ended or refused, and a serverTime.
const KEY = 'ocs-display-key';
const VERSION = /^[A-Za-z0-9._-]{1,40}$/;
const RECHECK_MS = 60000; // pairing turned off, or too many screens pairing
const UNREACHABLE_MS = 15000;
const ENDED_HOLD_MS = 60000;
const FEED_MS = 5000; // until the feed says how often (sections.tv.pollSeconds)
const FEED_JITTER_MS = 500;
const SESSION_MS = 5000;
const PASS_SHARE_MS = 3000;
const PASS_MS = 2000; // Spring's calls.displays.pass-poll-seconds: a TV may take one pass this often, joining or not
const POLLED_KEY = 'ocs-display-last-poll';
const POLL_MARGIN_MS = 250; // a request takes a moment to reach Spring after the page notes sending it

/** Feed bookkeeping both sources share: listeners, the last feed and its server time. */
class FeedChannel {
  constructor(now) {
    this.now = now;
    this.listeners = new Set();
    this.last = null;
    this.offset = 0;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    if (this.last) fn(this.last);
    return () => this.listeners.delete(fn);
  }

  emit(feed) {
    const receivedAt = this.now();
    const serverTime = typeof feed.serverTime === 'string' && !Number.isNaN(Date.parse(feed.serverTime))
      ? feed.serverTime : new Date(receivedAt).toISOString();
    if (feed.serverTime === serverTime) this.offset = Date.parse(serverTime) - receivedAt;
    this.last = Object.freeze({ ...feed, serverTime, receivedAt });
    this.replay();
  }

  replay() {
    if (!this.last) return;
    [...this.listeners].forEach((fn) => fn(this.last));
  }
}

/** const source = new PairedSource({api, storage, Poller, timers, report}); source.start(). */
export class PairedSource {
  static KEY = KEY;

  constructor({ api, storage = globalThis.localStorage, Poller, timers = globalThis, document = globalThis.document, random = Math.random,
    now = () => Date.now(), report = () => ({ status: 'idle', soundBlocked: false }), version = 'room-tv' }) {
    if (!Poller) throw new TypeError('PairedSource needs the motion kit\'s Poller');
    if (!VERSION.test(version)) throw new TypeError(`PairedSource: ${version} is not a version Spring accepts`);
    this.api = api;
    this.storage = storage;
    this.Poller = Poller;
    this.timers = timers;
    this.document = document;
    this.random = random;
    this.now = now;
    this.report = report;
    this.version = version;
    this.channel = new FeedChannel(now);
    this.poller = null; // the one poll running: the pass, the feed or the pairing check
    this.timer = null; // a code's expiry, a retry or the pairing-ended minute
    this.startTimer = null; // a poll waiting out the rest of Spring's interval since the page before this one
    this.screen = null;
    this.media = null; // Spring's calls.media, from the public settings or the pass
    this.feedMs = FEED_MS;
    this.passShared = null; // {at, answer}: the pass answer the watch pass and the room's pass share
    this.stopped = false;
  }

  start() {
    this.stopped = false;
    this.channel.emit({ kind: 'starting' });
    if (this.key()) this.waitForClaim({ codeShown: false });
    else this.newCode();
  }

  subscribe(fn) {
    return this.channel.subscribe(fn);
  }

  /** Sends the last feed again, so a host that just mounted (or a module's moment that ended) sees it. */
  replay() {
    this.channel.replay();
  }

  /** Why this TV can't show its room, or null: PairedSource never needs a person, so always null. */
  refusal() {
    return null;
  }

  /** One extra feed poll at a server time (a feed's pollAgainAt). */
  pollAt(serverTimeIso) {
    if (this.screen) this.poller?.at(serverTimeIso, this.channel.offset);
  }

  /** A watch-only pass into the room's screen group (Galène, a live call): {url, group, token}, or null. */
  async watchPass() {
    return (await this.passAnswer())?.pass ?? null;
  }

  /** The room device's own pass into the room's call (a camera and mic), or null: Spring gives it only while it may. */
  async roomPass() {
    return (await this.passAnswer())?.roomPass ?? null;
  }

  // One answer from /displays/pass?join=1 serves the watch pass and the room's pass asked for within a moment of
  // each other (Spring lets a TV take a pass every few seconds).
  passAnswer() {
    if (this.passShared && this.now() - this.passShared.at < PASS_SHARE_MS) return this.passShared.answer;
    const answer = this.restFromPass().then(() => {
      this.markPolled('pass');
      return this.keyed().request('POST', '/displays/pass?join=1');
    });
    const shared = { at: this.now(), answer };
    this.passShared = shared;
    answer.catch(() => { if (this.passShared === shared) this.passShared = null; });
    return answer;
  }

  /** Resolves once Spring would take a pass again: the pairing check just before may be under two seconds old. */
  restFromPass() {
    const wait = this.untilMayPoll('pass', PASS_MS);
    return wait <= 0 ? Promise.resolve() : new Promise((resolve) => { this.timers.setTimeout(resolve, wait); });
  }

  stop() {
    this.stopped = true;
    this.halt();
  }

  // ---- getting a code ----

  async newCode() {
    this.halt();
    this.screen = null;
    let settings;
    try {
      settings = await this.api.publicSettings();
    } catch (error) {
      this.cannotGetCode(error);
      return;
    }
    if (this.stopped) return;
    this.media = typeof settings?.media === 'string' ? settings.media : this.media;
    if (settings?.features?.['display.pairing-enabled'] !== true) {
      this.pairingOff();
      return;
    }
    let code;
    try {
      code = await this.api.request('POST', '/displays/codes');
    } catch (error) {
      this.cannotGetCode(error);
      return;
    }
    if (this.stopped) return;
    this.storage.setItem(KEY, code.deviceKey);
    this.channel.emit({ kind: 'unpaired', media: this.media, code: { value: code.code, expiresAt: code.codeExpiresAt }, problem: null });
    const expires = Date.parse(code.codeExpiresAt) - this.now();
    this.timer = this.timers.setTimeout(() => this.newCode(), Math.max(1000, Number.isFinite(expires) ? expires : RECHECK_MS));
    this.waitForClaim({ codeShown: true, seconds: code.passPollSeconds });
  }

  cannotGetCode(error) {
    if (this.stopped) return;
    if (error?.status === 404) {
      this.pairingOff();
      return;
    }
    const busy = error?.status === 429;
    const wait = busy ? Math.max(RECHECK_MS, (Number(error.retryAfter) || 0) * 1000) : UNREACHABLE_MS;
    this.channel.emit({ kind: 'unpaired', media: this.media, code: null, problem: busy ? 'busy' : 'unreachable', retryInSeconds: Math.round(wait / 1000) });
    this.timer = this.timers.setTimeout(() => this.newCode(), wait);
  }

  pairingOff() {
    this.halt();
    this.channel.emit({ kind: 'pairing-off', media: this.media });
    // Looks once a minute: when a teacher turns pairing on, the TV gets its code (or its room) by itself.
    this.poll(async () => {
      const settings = await this.api.publicSettings();
      if (settings?.features?.['display.pairing-enabled'] === true) this.timers.setTimeout(() => this.start(), 0);
      return { status: 200 };
    }, { intervalMs: RECHECK_MS });
  }

  // ---- waiting for a teacher to claim it ----

  waitForClaim({ codeShown, seconds = 2 }) {
    const intervalMs = Math.max(1, Number(seconds) || 2) * 1000;
    this.poll(async () => {
      let answer;
      try {
        this.markPolled('pass');
        answer = await this.keyed().request('POST', '/displays/pass');
      } catch (error) {
        if (error?.status === 401) {
          // A key from before a reload has gone: a fresh code now. One Spring just gave out and
          // already refuses is something wrong on its side: try again after a pause, not in a loop.
          this.forget();
          this.halt();
          this.timer = this.timers.setTimeout(() => this.newCode(), codeShown ? UNREACHABLE_MS : 0);
          return { status: 200 };
        }
        if (error?.status === 404) {
          this.pairingOff();
          return { status: 200 };
        }
        throw error;
      }
      if (answer?.waiting === false) this.paired(answer);
      else if (!codeShown) this.newCode(); // a key from before a reload, with no code to show for it
      return { status: 200 };
    }, { intervalMs });
  }

  paired(answer) {
    this.halt();
    this.screen = answer.screen ?? null;
    this.media = answer.media ?? answer.room?.media ?? this.media;
    this.channel.emit({ kind: 'paired', media: this.media, connection: 'ok', screen: answer.screen ?? null, room: answer.room ?? null, features: {}, display: null, sections: {}, pollAgainAt: null });
    this.pollFeed();
  }

  // ---- the paired TV's feed ----

  pollFeed() {
    this.poll(() => this.feedOnce(), { intervalMs: this.feedMs, jitterMs: FEED_JITTER_MS, maxMs: 60000 }, 'feed');
  }

  async feedOnce() {
    const status = this.report() ?? {};
    let answer;
    try {
      answer = await this.keyed().request('POST', '/displays/feed', { status: status.status ?? 'idle', soundBlocked: status.soundBlocked === true, version: this.version });
    } catch (error) {
      this.feedFailed(error);
      throw error;
    }
    const { kind, ...rest } = answer ?? {};
    this.screen = rest.screen ?? this.screen;
    this.media = rest.room?.media ?? this.media;
    this.channel.emit({ ...rest, kind: 'paired', media: this.media, connection: 'ok', updatedAt: Date.parse(rest.serverTime) || this.now() });
    const pollSeconds = Number(rest.sections?.tv?.pollSeconds);
    if (Number.isFinite(pollSeconds) && pollSeconds >= 1 && pollSeconds * 1000 !== this.feedMs) {
      this.feedMs = pollSeconds * 1000;
      this.timers.setTimeout(() => { if (this.screen) this.pollFeed(); }, 0);
    }
    return { status: 200 };
  }

  feedFailed(error) {
    if (error?.status === 401) {
      const expires = Date.parse(this.screen?.expiresAt);
      this.forget();
      if (Number.isFinite(expires) && expires <= this.now()) this.pairingEnded(this.screen.expiresAt);
      else this.timers.setTimeout(() => this.newCode(), 0);
      return;
    }
    if (error?.status === 404) {
      this.timers.setTimeout(() => this.pairingOff(), 0);
      return;
    }
    if (error?.status === 409) {
      this.timers.setTimeout(() => this.waitForClaim({ codeShown: false }), 0);
      return;
    }
    // Spring asked the TV to slow down (a reload came within a feed interval of the last poll): the Poller waits
    // out Retry-After and the last board stays up, with no error shown.
    if (error?.status === 429) return;
    const last = this.channel.last;
    if (last?.kind === 'paired' && last.connection !== 'lost') {
      this.channel.emit({ ...last, connection: 'lost', serverTime: null, pollAgainAt: null });
    }
  }

  pairingEnded(endedAt) {
    this.halt();
    this.screen = null;
    this.channel.emit({ kind: 'pairing-ended', media: this.media, endedAt });
    this.timer = this.timers.setTimeout(() => this.newCode(), ENDED_HOLD_MS);
  }

  // ---- plumbing ----

  // kind names a poll Spring limits per screen ('feed'): the page remembers when it last sent one, so a reload
  // right after another waits out the rest of the interval instead of being refused.
  poll(fetchOnce, options, kind = null) {
    this.poller?.stop();
    this.clearStart();
    const sendOnce = kind ? () => { this.markPolled(kind); return fetchOnce(); } : fetchOnce;
    const poller = new this.Poller(sendOnce, { timers: this.timers, document: this.document, random: this.random, ...options });
    this.poller = poller;
    const wait = kind ? this.untilMayPoll(kind, options.intervalMs) : 0;
    if (wait <= 0) {
      poller.start();
      return;
    }
    this.startTimer = this.timers.setTimeout(() => {
      this.startTimer = null;
      if (this.poller === poller) poller.start();
    }, wait);
  }

  clearStart() {
    if (this.startTimer !== null) this.timers.clearTimeout(this.startTimer);
    this.startTimer = null;
  }

  /** How long until Spring would take a poll of this kind, from the time the last page sent one (0 when none or unknown). */
  untilMayPoll(kind, intervalMs) {
    let last;
    try {
      last = Number(this.storage.getItem(`${POLLED_KEY}:${kind}`));
    } catch {
      return 0;
    }
    const since = this.now() - last;
    if (!Number.isFinite(last) || last <= 0 || since < 0 || since >= intervalMs) return 0;
    return intervalMs - since + POLL_MARGIN_MS;
  }

  markPolled(kind) {
    try {
      this.storage.setItem(`${POLLED_KEY}:${kind}`, String(this.now()));
    } catch {
      // A browser that refuses storage just meets Spring's 429 once after a reload, which feedFailed waits out.
    }
  }

  halt() {
    this.poller?.stop();
    this.poller = null;
    this.clearStart();
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }

  key() {
    try {
      return this.storage.getItem(KEY);
    } catch {
      return null;
    }
  }

  forget() {
    try {
      this.storage.removeItem(KEY);
    } catch {
      // A browser that refuses storage starts again with a code each time.
    }
  }

  keyed() {
    return this.api.with({ headers: { Authorization: `Bearer ${this.key()}` } });
  }
}

/** const source = new SessionSource({api, context: {contextType, contextKey, purpose}, Poller}); source.start(). */
export class SessionSource {
  constructor({ api, context, Poller, timers = globalThis, document = globalThis.document, random = Math.random, now = () => Date.now(),
    timeZone = SessionSource.localZone(), watchPath = 'display' }) {
    this.api = api;
    this.watchPath = watchPath; // 'display' for a teacher's laptop, 'watch' for the lap screen
    this.context = context;
    this.Poller = Poller;
    this.timers = timers;
    this.document = document;
    this.random = random;
    this.timeZone = timeZone;
    this.channel = new FeedChannel(now);
    this.poller = null;
    this.roomId = null;
    this.features = {};
    this.why = null;
  }

  static localZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
    } catch {
      return null;
    }
  }

  async start() {
    this.channel.emit({ kind: 'starting' });
    let room;
    try {
      room = await this.api.open(this.context);
      const settings = await this.api.settings();
      this.features = settings?.features ?? {};
    } catch (error) {
      if (this.refused(error)) return;
      this.timers.setTimeout(() => this.start(), UNREACHABLE_MS);
      return;
    }
    this.roomId = room.id;
    this.emitRoom(room);
    this.poller = new this.Poller(async () => {
      try {
        this.emitRoom(await this.api.get(this.roomId));
      } catch (error) {
        if (this.refused(error)) this.stop();
        throw error;
      }
      return { status: 200 };
    }, { intervalMs: SESSION_MS, timers: this.timers, document: this.document, random: this.random });
    this.poller.start();
  }

  subscribe(fn) {
    return this.channel.subscribe(fn);
  }

  replay() {
    this.channel.replay();
  }

  /** signed-out, teacher-only or refused, or null while the room shows. */
  refusal() {
    return this.why;
  }

  pollAt(serverTimeIso) {
    this.poller?.at(serverTimeIso, this.channel.offset);
  }

  /** A watch-only pass into the room's screen group: POST /api/calls/{id}/display (a teacher's laptop) or /watch (the lap screen). */
  watchPass() {
    return this.api.request('POST', `/${this.roomId}/${this.watchPath}`);
  }

  stop() {
    this.poller?.stop();
    this.poller = null;
  }

  refused(error) {
    const status = error?.status;
    if (status === 401) this.why = 'signed-out';
    else if (error?.reason === 'NOT_A_MODERATOR') this.why = 'teacher-only';
    else if ([400, 403, 404].includes(status) && error?.reason !== 'calls_disabled') this.why = 'refused';
    else return false;
    this.channel.emit({ kind: 'refused', reason: this.why });
    return true;
  }

  emitRoom(view) {
    const people = view?.people && typeof view.people === 'object' ? view.people : {};
    const shown = Object.entries(people).filter(([, person]) => person?.onDisplay === true)
      .map(([identity, person]) => ({ identity, name: typeof person.name === 'string' ? person.name : '', allowed: true }));
    const course = view.contextType === 'COURSE' ? view.contextKey : null;
    const groupId = view.contextType === 'GROUP' ? Number(view.contextKey) : null;
    this.channel.emit({
      kind: 'paired',
      media: view.media,
      connection: 'ok',
      serverTime: view.serverTime,
      updatedAt: Date.parse(view.serverTime) || this.channel.now(),
      screen: null,
      room: { id: view.id, name: view.title, contextType: view.contextType, live: view.state === 'LIVE', media: view.media },
      features: this.features,
      display: { shown, max: this.features['display.max-shown'] ?? 4, asking: [], destinations: ['room-tv'] },
      sections: { tv: { groupId, course, schoolTimezone: this.timeZone, peopleCount: Number(view.participantCount) || 0 } },
      pollAgainAt: null,
    });
  }
}
