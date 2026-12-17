// The phone clicker (/calls/clicker/?group=12, pages/clicker.md): a teacher runs the show from a
// phone or a second laptop. It opens the room from the address the Lineup panel gives it, reads
// the stage every two seconds (and once more on coming back to the tab), and shows who is on, who
// is next and the slot's time as a ring, timed by Spring's clock (serverTime), since a phone that
// isn't in the call has no room envelope. Big Previous, Next (Start before the show) and Blank keys
// (ocs__pad), and a presentation clicker's PageDown, PageUp and B, run it; a key pressed while
// another is on its way waits for that answer, so two quick Nexts skip a slot. Nothing animates
// on the device that pressed (MOTION-DIRECTION rule 7). The screen stays on while it runs, where
// the browser allows it. A Flask-only site, an address with no call and anyone who can't run the
// show send nothing more. See docs/stage.md.
import { CallDom } from './call-dom.js';
import { CallLink } from './call-link.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallShortcuts } from './call-shortcuts.js';
import { CallsApi } from './calls-api.js';
import { StageClient } from './stage-client.js';
import { StageModel } from './stage-model.js';

// What a presentation clicker sends. Arrows only when nothing has focus: they move inside controls.
const KEYS = Object.freeze({ PageDown: 'next', PageUp: 'previous', ArrowRight: 'next', ArrowLeft: 'previous', b: 'blank', B: 'blank', '.': 'blank' });
const ARROWS = new Set(['ArrowRight', 'ArrowLeft']);
const POLL_MS = 2000;
const POLL_JITTER_MS = 400;
// A read that fails this way means "try again": no network, too many requests, or Spring busy.
const BUSY = (status) => status === 0 || status === 429 || status >= 500;

/** CallClicker.start({root, stage, strings, config, motion, registry}) from the page's module script. */
export class CallClicker {
  static async start(options) {
    const clicker = new CallClicker(options);
    await clicker.begin();
    return clicker;
  }

  constructor({
    root, stage, strings, config, motion, registry = {}, search = globalThis.location?.search ?? '',
    timers = globalThis, fetch = null, wakeLock = globalThis.navigator?.wakeLock ?? null,
  }) {
    if (!root) throw new TypeError('CallClicker needs the page\'s root element');
    this.root = root;
    this.words = stage?.text ?? {};
    this.strings = strings;
    this.config = config ?? {};
    this.motion = motion ?? null;
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry ?? {});
    this.search = search;
    this.timers = timers;
    this.wakeLock = wakeLock;
    this.baseurl = String(this.config.baseurl ?? '').replace(/\/+$/, '');
    // A Flask-only site (spring: false in _config.yml) never calls Spring.
    this.api = this.config.springEnabled === false ? null : new CallsApi({ javaURI: this.config.javaURI, fetchOptions: this.config.fetchOptions, fetch });
    this.context = null;
    this.room = null;
    this.client = null;
    this.poller = null;
    this.stage = null;
    this.canRun = false;
    this.offset = 0; // Spring's clock minus this device's, in ms
    this.parts = null;
    this.problemKind = null; // 'lost' while reads fail, 'refused' after a key Spring turned down
    this.acting = false;
    this.queued = null;
    this.tickTimer = null;
    this.lock = null;
    this.destroyed = false;
    this.onKey = (event) => this.pressed(event);
    this.onVisible = () => this.stayAwake();
  }

  async begin() {
    if (!this.api) return this.stop(CallDom.callout(this.strings.text.turned_off));
    this.context = CallModel.contextFromQuery(new URLSearchParams(this.search));
    if (!this.context) {
      return this.stop(CallDom.callout(this.words.no_room), CallDom.links(CallDom.link(this.words.to_calls, `${this.baseurl}/calls/`)));
    }
    this.root.replaceChildren(this.header(this.words.page_title), CallDom.callout(this.strings.text.loading));
    try {
      this.room = this.context.callId ? await this.api.get(this.context.callId) : await this.api.open(this.context);
    } catch (error) {
      if (!this.destroyed) this.stop(CallDom.callout(this.reasonWords(error)), this.backLinks());
      return undefined;
    }
    if (this.destroyed) return undefined;
    this.client = new StageClient({ api: this.api, callId: this.room.id, timers: this.timers });
    const { Poller } = this.motion ?? {};
    if (typeof Poller !== 'function') throw new TypeError('CallClicker needs the motion kit\'s Poller');
    this.poller = new Poller(() => this.read(), { intervalMs: POLL_MS, jitterMs: POLL_JITTER_MS, timers: this.timers, document });
    this.poller.start();
    return undefined;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.poller?.stop();
    this.stopTicking();
    document.removeEventListener('keydown', this.onKey);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.parts?.problem?.release?.();
    this.parts?.listeners.forEach(([target, type, handler]) => target.removeEventListener(type, handler));
    this.client?.destroy();
    this.letSleep();
  }

  // ---- reading and pressing ----

  // One read of the stage, for the Poller: a busy Spring shows "Trying again" and backs off; anything
  // else Spring refuses (not in the group, no such call) stops the page with its reason.
  async read() {
    const sentAt = this.now();
    let answer;
    try {
      answer = await this.client.get();
    } catch (error) {
      if (this.destroyed) throw error;
      if (BUSY(error?.status ?? 0)) this.problem('lost', this.words.lost);
      else this.stop(CallDom.callout(this.reasonWords(error)), this.backLinks());
      throw error;
    }
    if (this.destroyed) return { status: 200 };
    if (this.problemKind === 'lost') this.problem(null);
    this.take(answer, sentAt);
    return { status: 200 };
  }

  // A stage from Spring, with its time: the first one decides whether this person runs the show.
  take(answer, sentAt) {
    const receivedAt = this.now();
    const sync = this.motion?.SyncedBeat;
    if (typeof answer?.serverTime === 'string' && sync) this.offset = sync.offset(answer.serverTime, receivedAt, receivedAt - sentAt);
    const first = this.parts === null;
    this.canRun = answer?.canRun === true;
    this.stage = answer?.stage && Array.isArray(answer.stage.lineup) ? answer.stage : null;
    if (!this.canRun) {
      this.poller?.stop();
      this.stop(CallDom.callout(this.words.not_moderator), this.backLinks());
      return;
    }
    if (first) this.build();
    this.render();
  }

  // A key or a press: Next is Start before the show. A press while one is on its way waits for it.
  request(intent) {
    if (!this.canRun || this.destroyed) return;
    if (this.acting) {
      this.queued = intent;
      return;
    }
    const action = this.actionFor(intent);
    if (action) this.send(action);
  }

  // What a key does now, or null when it would do nothing (Start with an empty lineup, Next after
  // the last slot, Previous on the first, Previous and Blank before Start).
  actionFor(intent) {
    const stage = this.stage;
    const total = stage?.lineup.length ?? 0;
    if (total === 0) return null;
    const started = stage.current >= 0;
    const over = started && stage.current >= total;
    if (intent === 'next') {
      if (!started) return 'start';
      return over ? null : 'next';
    }
    if (!started) return null;
    if (intent === 'previous' && stage.current === 0) return null;
    return intent;
  }

  async send(action) {
    this.acting = true;
    this.motion?.Haptics?.tap();
    const sentAt = this.now();
    try {
      const answer = await this.client.act(action);
      if (this.destroyed) return;
      this.problem(null);
      this.take(answer, sentAt);
    } catch (error) {
      if (this.destroyed) return;
      this.motion?.Haptics?.error();
      this.problem('refused', this.reasonWords(error));
    } finally {
      this.acting = false;
    }
    const queued = this.queued;
    this.queued = null;
    if (queued && !this.destroyed) this.request(queued);
  }

  pressed(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return;
    const intent = KEYS[event.key];
    if (!intent || CallShortcuts.typing(event.target)) return;
    if (ARROWS.has(event.key) && !CallClicker.nothingFocused(event.target)) return;
    event.preventDefault();
    this.request(intent);
  }

  static nothingFocused(target) {
    return !target || target === document || target === document.body || target === document.documentElement;
  }

  // ---- what shows ----

  header(title) {
    const header = CallDom.el('div', 'ocs__card-header');
    header.append(CallDom.el('h2', 'ocs__section-title', { text: title }));
    return header;
  }

  // The page ends here: a callout (and links) under the title, nothing running.
  stop(...nodes) {
    this.poller?.stop();
    this.stopTicking();
    document.removeEventListener('keydown', this.onKey);
    this.letSleep();
    this.parts?.problem?.release?.();
    this.parts?.listeners.forEach(([target, type, handler]) => target.removeEventListener(type, handler));
    this.parts = null;
    this.root.replaceChildren(this.header(this.room?.title || this.words.page_title), ...nodes);
    return undefined;
  }

  backLinks() {
    const href = CallClicker.backTo(this.context, this.room, this.baseurl);
    return href ? CallDom.links(CallDom.link(this.words.back, href)) : CallDom.links(CallDom.link(this.words.to_calls, `${this.baseurl}/calls/`));
  }

  /** The call this clicker runs: its group's, class's or conversation's address, else the call's own. */
  static backTo(context, room, baseurl = '') {
    if (context?.contextType === 'GROUP') return CallLink.forGroup(Number(context.contextKey), baseurl);
    if (context?.contextType === 'COURSE') return CallLink.forCourse(context.contextKey, baseurl);
    if (context?.contextType === 'DM') return CallLink.forDm(Number(context.contextKey), baseurl);
    const id = Number(room?.id ?? context?.callId);
    return Number.isSafeInteger(id) && id > 0 ? CallLink.forCall(id, baseurl) : null;
  }

  build() {
    const listeners = [];
    const key = (intent, letter, label) => {
      const button = CallDom.el('button', 'ocs__pad-key ocs__btn--press', { attrs: { type: 'button', 'data-stage': `key-${intent}` } });
      button.append(CallDom.el('b', '', { text: letter }), document.createTextNode(label));
      const press = () => {
        if (button.getAttribute('aria-disabled') !== 'true') this.request(intent);
      };
      button.addEventListener('click', press);
      listeners.push([button, 'click', press]);
      const item = CallDom.el('li');
      item.append(button);
      return { item, button };
    };
    const previous = key('previous', this.words.previous_key, this.words.previous);
    const next = key('next', this.words.next_key, this.words.next);
    const blank = key('blank', this.words.blank_key, this.words.blank);
    blank.button.setAttribute('aria-pressed', 'false');
    const pad = CallDom.el('ul', 'ocs__pad', { attrs: { 'aria-label': this.words.keys, 'data-stage': 'pad' } });
    pad.append(previous.item, next.item, blank.item);

    const clock = CallDom.el('time', 'ocs__countdown ocs__countdown--ring', { attrs: { 'data-stage': 'clock' } });
    const digits = CallDom.el('b', '', { attrs: { 'data-stage': 'digits' } });
    const small = CallDom.el('small', '', { text: this.words.ring_left });
    clock.append(digits, small);
    const status = CallDom.el('p', 'ocs__text', { attrs: { role: 'status', 'data-stage': 'status' } });
    const item = (term, hook) => {
      const holder = CallDom.el('div', 'ocs__readout-item');
      const value = CallDom.el('dd', '', { attrs: { 'data-stage': hook } });
      holder.append(CallDom.el('dt', '', { text: term }), value);
      return { holder, value };
    };
    const now = item(this.words.now, 'now');
    const upNext = item(this.words.up_next, 'next');
    const readout = CallDom.el('dl', 'ocs__readout ocs__readout--large', { attrs: { 'data-stage': 'readout' } });
    readout.append(now.holder, upNext.holder);
    const fill = CallDom.el('div', 'ocs__screen-fill ocs__stack', { attrs: { 'data-stage': 'stage' } });
    fill.append(clock, status, readout);
    const hint = CallDom.el('p', 'ocs__text', { text: this.words.hint, attrs: { 'data-stage': 'hint' } });

    const header = this.header(this.room?.title || this.words.page_title);
    this.root.replaceChildren(header, fill, pad, hint, this.backLinks());
    this.parts = {
      header, fill, clock, digits, small, status, readout, now: now.value, next: upNext.value, pad,
      keys: { previous: previous.button, next: next.button, blank: blank.button }, problem: null, listeners,
    };
    document.addEventListener('keydown', this.onKey);
    document.addEventListener('visibilitychange', this.onVisible);
    this.stayAwake();
  }

  render() {
    if (!this.parts || this.destroyed) return;
    this.stopTicking();
    const { parts } = this;
    const stage = this.stage;
    const lineup = stage?.lineup ?? [];
    const nowMs = this.serverNow();
    const phase = lineup.length ? StageModel.phase(stage, nowMs) : 'none';
    const index = stage?.current ?? -1;
    const onNow = StageModel.onNow(stage);
    const upNext = StageModel.upNext(stage);
    const name = (entry, at) => (entry ? StageModel.nameOf(entry, [], this.words.presenter, at) : this.words.nobody);
    CallClicker.write(parts.now, name(onNow, index));
    CallClicker.write(parts.next, phase === 'finished' ? this.words.nobody : name(upNext, index >= 0 ? index + 1 : 0));
    CallClicker.write(parts.status, this.statusWords(phase, nowMs));
    this.renderClock(phase, nowMs);
    this.renderReadout(phase);
    this.renderKeys();
    this.scheduleTick(phase);
  }

  statusWords(phase, nowMs) {
    if (phase === 'none') return this.words.empty;
    if (phase === 'building') return this.words.waiting;
    if (phase === 'finished') return this.words.finished;
    if (phase === 'blank') return this.words.blanked;
    if (phase === 'feedback') {
      const wait = Math.max(0, Math.ceil((Date.parse(this.stage.startedAt) - nowMs) / 1000));
      return CallModel.format(this.words.starts_in, { time: StageModel.format(wait) });
    }
    return '';
  }

  // Now and Up next while someone is on or coming: with nobody in the lineup, or once the show is
  // over, both would say None, so the words above say it alone.
  renderReadout(phase) {
    const { parts } = this;
    if (phase === 'none' || phase === 'finished') {
      parts.readout.remove();
      return;
    }
    if (!parts.fill.contains(parts.readout)) parts.fill.append(parts.readout);
  }

  // The ring: the slot's time left (all of it before Start and while the feedback QR is up), or how
  // far over; gone once the show is over. --ocs-countdown-left runs from 1 down to 0.
  renderClock(phase, nowMs) {
    const { parts } = this;
    const stage = this.stage;
    const show = phase !== 'none' && phase !== 'finished';
    if (!show) {
      parts.clock.remove();
      return;
    }
    if (!parts.fill.contains(parts.clock)) parts.fill.insertBefore(parts.clock, parts.fill.firstChild);
    let seconds = stage.lineup[0].minutes * 60;
    let left = 1;
    let over = false;
    let warn = false;
    if (phase !== 'building') {
      // The slot's clock starts at startedAt: during the feedback gap it holds the whole slot.
      const at = Math.max(nowMs, Date.parse(stage.startedAt) || nowMs);
      const time = StageModel.clock(stage.endsAt, at);
      seconds = time?.seconds ?? 0;
      over = time?.over === true;
      warn = time?.warn === true;
      left = over ? 0 : StageModel.left(stage.startedAt, stage.endsAt, at);
    }
    CallClicker.write(parts.digits, StageModel.format(seconds));
    CallClicker.write(parts.small, over ? this.words.ring_over : this.words.ring_left);
    parts.clock.setAttribute('datetime', `PT${over ? 0 : seconds}S`);
    parts.clock.classList.toggle('ocs__countdown--warn', warn && !over);
    parts.clock.classList.toggle('ocs__countdown--over', over);
    parts.clock.style.setProperty('--ocs-countdown-left', String(Math.round(left * 1000) / 1000));
  }

  renderKeys() {
    const { keys } = this.parts;
    const started = (this.stage?.current ?? -1) >= 0;
    CallDom.relabel(keys.next, started ? this.words.next : this.words.start);
    ['previous', 'next', 'blank'].forEach((intent) => {
      if (this.actionFor(intent)) keys[intent].removeAttribute('aria-disabled');
      else keys[intent].setAttribute('aria-disabled', 'true');
    });
    keys.blank.setAttribute('aria-pressed', String(Boolean(this.stage?.blank)));
  }

  // A banner under the title: 'lost' while reads fail, 'refused' with Spring's reason; null clears it.
  problem(kind, words = null) {
    if (!this.parts) return;
    const { parts } = this;
    if (parts.problem && (kind === null || this.problemKind !== kind || parts.problem.textContent !== words)) {
      parts.problem.release?.();
      parts.problem.remove();
      parts.problem = null;
      this.problemKind = null;
    }
    if (kind === null || parts.problem) return;
    const banner = CallDom.banner(words, { tone: 'warn' });
    banner.dataset.stage = 'problem';
    this.root.insertBefore(banner, parts.header.nextSibling);
    parts.problem = banner;
    this.problemKind = kind;
  }

  reasonWords(error) {
    const code = error?.reason ?? null;
    return this.registry.reason(code)?.text ?? CallModel.reasonText(code, this.strings);
  }

  // ---- the clock ----

  // The next tick: at the slot's start during the feedback gap, else at the next whole second.
  scheduleTick(phase) {
    if (this.destroyed || !['slot', 'blank', 'feedback'].includes(phase)) return;
    const stage = this.stage;
    const now = this.serverNow();
    const startedAt = Date.parse(stage.startedAt);
    let wait;
    if (phase === 'feedback' && startedAt > now) {
      wait = (startedAt - now) % 1000 || 1000;
    } else {
      const left = Date.parse(stage.endsAt) - now;
      if (!Number.isFinite(left)) return;
      wait = left > 0 ? (left % 1000 || 1000) : 1000 - (-left % 1000);
    }
    this.tickTimer = this.timers.setTimeout(() => {
      this.tickTimer = null;
      this.render();
    }, wait);
  }

  stopTicking() {
    if (this.tickTimer !== null) this.timers.clearTimeout(this.tickTimer);
    this.tickTimer = null;
  }

  // ---- the screen stays on ----

  // A phone that dims mid-show makes the teacher unlock it to press Next. The browser lets go of
  // the lock when the tab is hidden, so coming back asks again. A refusal (no HTTPS, battery
  // saver) leaves a clicker that works as before.
  async stayAwake() {
    if (this.destroyed || !this.parts || this.lock || typeof this.wakeLock?.request !== 'function') return;
    if (document.visibilityState === 'hidden') return;
    try {
      const lock = await this.wakeLock.request('screen');
      if (this.destroyed || !this.parts) {
        lock?.release?.();
        return;
      }
      this.lock = lock;
      lock?.addEventListener?.('release', () => {
        if (this.lock === lock) this.lock = null;
      });
    } catch {
      this.lock = null;
    }
  }

  letSleep() {
    const lock = this.lock;
    this.lock = null;
    lock?.release?.()?.catch?.(() => {});
  }

  // ---- helpers ----

  // Text only changes when it differs, so a screen reader hears a status once.
  static write(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  now() {
    return typeof this.timers.now === 'function' ? this.timers.now() : Date.now();
  }

  serverNow() {
    return StageModel.serverNow(this.offset, this.now());
  }
}
