// The room TV page (/calls/display/, pages/display.md). It picks its source (a teacher's own laptop
// with ?group= or ?course= reads the call through their sign-in; anything else is a TV that pairs
// with a code), mounts the kit's CallDisplayHost with every system's room TV modules
// (data/display_modules/) and keeps the page's own line (connecting, pairing off, a refusal) under
// them. The TV's times read in the school's timezone from its feed, it reloads itself at 03:45
// school time, keeps the screen awake, finds its motion tier, and tells Spring in every feed poll
// what it shows (showing, starting or idle).
import { CallDisplayHost } from './call-display-host.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallSettings } from './call-settings.js';
import { CallsApi } from './calls-api.js';
import { PairedSource, SessionSource } from './display-source.js';

const NARROW_SPACE = String.fromCharCode(0x202f);
const REQUEST_TIMEOUT_MS = 15000;
const VERSION = 'room-tv.1';

/** Times on a screen, in one timezone (the school's once the feed says it), and a tick each minute. */
export class ScreenClock {
  constructor({ timers = globalThis, timeZone = null, locale = 'en-US' } = {}) {
    this.timers = timers;
    this.locale = locale;
    this.timeZone = ScreenClock.validZone(timeZone);
    this.listeners = new Set();
    this.timer = null;
  }

  static validZone(timeZone) {
    if (typeof timeZone !== 'string' || !timeZone) return undefined;
    try {
      new Intl.DateTimeFormat('en-US', { timeZone }).format(0);
      return timeZone;
    } catch {
      return undefined;
    }
  }

  now() {
    return typeof this.timers.now === 'function' ? this.timers.now() : Date.now();
  }

  setZone(timeZone) {
    const zone = ScreenClock.validZone(timeZone);
    if (zone === undefined || zone === this.timeZone) return false;
    this.timeZone = zone;
    this.listeners.forEach((fn) => fn(this.now()));
    return true;
  }

  /** "4:00 PM" */
  time(value) {
    return this.format(value, { hour: 'numeric', minute: '2-digit' });
  }

  /** "Wed" */
  weekday(value) {
    return this.format(value, { weekday: 'short' });
  }

  /** "Dec 18" */
  monthDay(value) {
    return this.format(value, { month: 'short', day: 'numeric' });
  }

  /** "Thu, Dec 10" */
  date(value) {
    return this.format(value, { weekday: 'short', month: 'short', day: 'numeric' });
  }

  /** The calendar day an instant falls on here, "2026-12-16". */
  dayKey(value) {
    const parts = this.parts(value, { year: 'numeric', month: '2-digit', day: '2-digit' });
    return `${parts.year}-${parts.month}-${parts.day}`;
  }

  /** The instant a wall time (date "2026-12-18", time "13:30") has in a timezone (the school's by default). */
  wall(date, time = '00:00', timeZone = this.timeZone) {
    const [year, month, day] = String(date).split('-').map(Number);
    const [hour, minute] = String(time || '00:00').split(':').map(Number);
    if (![year, month, day, hour, minute].every(Number.isFinite)) return NaN;
    const guess = Date.UTC(year, month - 1, day, hour, minute);
    const zone = ScreenClock.validZone(timeZone);
    // The zone's offset at the guess, then at the corrected time (a DST change between the two).
    let instant = guess - this.offsetAt(guess, zone);
    instant = guess - this.offsetAt(instant, zone);
    return instant;
  }

  offsetAt(instant, timeZone) {
    if (!timeZone) return -new Date(instant).getTimezoneOffset() * 60000;
    const parts = this.parts(instant, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }, timeZone);
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
    return asUtc - Math.floor(instant / 1000) * 1000;
  }

  /** fn(now) at every minute's turn; returns a function that stops it. */
  onMinute(fn) {
    this.listeners.add(fn);
    if (this.timer === null) this.schedule();
    return () => {
      this.listeners.delete(fn);
      if (!this.listeners.size && this.timer !== null) {
        this.timers.clearTimeout(this.timer);
        this.timer = null;
      }
    };
  }

  schedule() {
    const now = this.now();
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      const at = this.now();
      [...this.listeners].forEach((fn) => fn(at));
      if (this.listeners.size) this.schedule();
    }, 60000 - (now % 60000) || 60000);
  }

  format(value, options) {
    const instant = typeof value === 'number' ? value : Date.parse(value);
    if (!Number.isFinite(instant)) return '';
    return new Intl.DateTimeFormat(this.locale, { ...options, timeZone: this.timeZone }).format(instant).split(NARROW_SPACE).join(' ');
  }

  parts(value, options, timeZone = this.timeZone) {
    const instant = typeof value === 'number' ? value : Date.parse(value);
    const out = {};
    new Intl.DateTimeFormat('en-US', { ...options, timeZone }).formatToParts(instant).forEach((part) => {
      if (part.type !== 'literal') out[part.type] = /^\d+$/.test(part.value) ? Number(part.value) : part.value;
    });
    if (options.year === 'numeric' && options.month === '2-digit') {
      out.month = String(out.month).padStart(2, '0');
      out.day = String(out.day).padStart(2, '0');
    }
    return out;
  }
}

/** DisplayPage.start({root, baseurl, javaURI, fetchOptions, motion, strings, registry, upcomingUrl, siteTitle}). */
export class DisplayPage {
  static VERSION = VERSION;

  constructor({ root, baseurl = '', javaURI, fetchOptions, motion, strings, registry, upcomingUrl = null, siteTitle = '',
    location = globalThis.location, storage = globalThis.localStorage, timers = globalThis, navigator = globalThis.navigator,
    fetch = null, importModule = (url) => import(url) }) {
    this.root = root;
    this.baseurl = baseurl;
    this.motion = motion;
    this.words = strings?.tv ?? {};
    this.registry = CallRegistry.from(registry ?? {});
    this.upcomingUrl = upcomingUrl;
    this.siteTitle = siteTitle;
    this.location = location;
    this.storage = storage;
    this.timers = timers;
    this.navigator = navigator;
    this.importModule = importModule;
    this.api = new CallsApi({ javaURI, fetchOptions, fetch: DisplayPage.timed(fetch ?? ((url, init) => globalThis.fetch(url, init)), REQUEST_TIMEOUT_MS) });
    this.clock = new ScreenClock({ timers });
    this.claimUrl = `${location?.origin ?? ''}${baseurl}/calls/display/claim/`;
    this.status = root.querySelector('[data-display-status]');
    this.statusLink = null;
    this.host = null;
    this.hostKey = null;
    this.mounting = Promise.resolve();
    this.tvStatus = { status: 'idle', soundBlocked: false };
    this.reloadTimer = null;
    this.reloadAt = null;
    this.source = this.pickSource();
  }

  static async start(options) {
    const page = new DisplayPage(options);
    page.run();
    return page;
  }

  /** A teacher's laptop opened for a room reads the call; anything else pairs with a code. */
  pickSource() {
    const context = CallModel.contextFromQuery(new URLSearchParams(this.location?.search ?? ''));
    if (context && context.contextType !== 'DM') {
      return new SessionSource({ api: this.api, context, Poller: this.motion.Poller, timers: this.timers });
    }
    return new PairedSource({
      api: this.api, storage: this.storage, Poller: this.motion.Poller, timers: this.timers,
      report: () => this.tvStatus, version: VERSION,
    });
  }

  run() {
    this.motion.Motion.probe();
    this.stopClock = this.clock.onMinute(() => this.drawClock());
    this.drawClock();
    this.source.subscribe((feed) => this.onFeed(feed));
    this.source.start();
    this.keepAwake();
    this.keys = (event) => this.onKey(event);
    globalThis.document?.addEventListener?.('keydown', this.keys);
  }

  // ---- what the page itself shows under the layers ----

  onFeed(feed) {
    const tv = feed.sections?.tv;
    if (tv?.schoolTimezone && this.clock.setZone(tv.schoolTimezone)) this.drawClock();
    if (tv?.reloadAt) this.scheduleReload(tv.reloadAt);
    this.drawStatus(feed);
    // Until Spring has said which media it runs, an unpaired TV mounts as CallSettings.none() reads it
    // (mesh, every feature off), so one that can't reach OCS says when it will try again.
    const media = typeof feed.media === 'string' ? feed.media : (feed.kind === 'unpaired' ? 'mesh' : null);
    if (media) this.mountFor(media, feed.features ?? {});
  }

  drawStatus(feed) {
    if (!this.status) return;
    let words = null;
    let link = null;
    if (feed.kind === 'starting') words = this.words.connecting;
    else if (feed.kind === 'pairing-off') words = this.words.pairing_off;
    else if (feed.kind === 'refused') {
      words = this.words[{ 'signed-out': 'signed_out', 'teacher-only': 'teacher_only' }[feed.reason] ?? 'refused'];
      if (feed.reason === 'signed-out') link = CallDom.link(this.words.sign_in, `${this.baseurl}/login`);
    }
    if (words === null) return;
    this.status.textContent = words;
    this.statusLink?.remove();
    this.statusLink = null;
    if (link) {
      this.statusLink = CallDom.links(link);
      const after = Array.prototype.indexOf.call(this.root.childNodes, this.status) + 1;
      this.root.insertBefore(this.statusLink, this.root.childNodes[after] ?? null);
    }
  }

  drawClock() {
    const clock = this.root.querySelector('.ocs__clock');
    if (!clock) return;
    const now = this.clock.now();
    clock.textContent = this.clock.time(now);
    clock.setAttribute('datetime', new Date(now).toISOString());
  }

  // ---- the layers ----

  // The host is mounted for one media and the settings its modules ask for; when either changes it is
  // mounted again over the old one (which goes once the new one has the last feed), so the TV is
  // never blank between them.
  mountFor(media, features) {
    const settings = new CallSettings({ media, features });
    const watched = this.registry.entries('display_modules').map((entry) => entry.setting).filter(Boolean);
    const key = JSON.stringify([media, watched.map((setting) => settings.value(setting))]);
    if (key === this.hostKey) return;
    this.hostKey = key;
    this.mounting = this.mounting.then(async () => {
      if (key !== this.hostKey) return;
      const old = this.host;
      this.host = await CallDisplayHost.mount({
        registry: this.registry, root: this.root, source: this.source, motion: this.motion, importModule: this.importModule,
        context: {
          baseurl: this.baseurl, media, settings, siteTitle: this.siteTitle, claimUrl: this.claimUrl, clock: this.clock,
          timers: this.timers, upcomingUrl: this.upcomingUrl, source: this.source,
          refresh: () => this.source.replay(),
          reportStatus: (status, { soundBlocked = false } = {}) => { this.tvStatus = { status, soundBlocked }; },
        },
      });
      old?.destroy();
    }).catch((error) => console.warn('Calls: the room TV\'s layers could not load', error));
  }

  // ---- a TV left on all day ----

  // 03:45 in the school's timezone (Spring sends the instant): a fresh page every morning.
  scheduleReload(at) {
    if (at === this.reloadAt) return;
    const wait = Date.parse(at) - this.clock.now();
    if (!Number.isFinite(wait) || wait <= 0) return;
    this.reloadAt = at;
    if (this.reloadTimer !== null) this.timers.clearTimeout(this.reloadTimer);
    this.reloadTimer = this.timers.setTimeout(() => this.location.reload(), wait);
  }

  // A TV's screen saver would hide the room; the lock goes when the tab is hidden, so ask again.
  keepAwake() {
    const ask = () => this.navigator?.wakeLock?.request?.('screen').catch?.(() => {});
    ask();
    globalThis.document?.addEventListener?.('visibilitychange', () => {
      if (globalThis.document.visibilityState === 'visible') ask();
    });
  }

  // A TV remote's OK button: full screen (browsers allow it from a key press).
  onKey(event) {
    if (event.key !== 'Enter') return;
    const root = globalThis.document?.documentElement;
    if (!globalThis.document?.fullscreenElement && typeof root?.requestFullscreen === 'function') {
      event.preventDefault?.();
      root.requestFullscreen().catch?.(() => {});
    }
  }

  /** fetch that gives up after ms, so a TV never waits on a hung request. */
  static timed(fetch, ms) {
    return (url, init = {}) => {
      if (typeof AbortController !== 'function') return fetch(url, init);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ms);
      return Promise.resolve(fetch(url, { ...init, signal: controller.signal })).finally(() => clearTimeout(timer));
    };
  }
}
