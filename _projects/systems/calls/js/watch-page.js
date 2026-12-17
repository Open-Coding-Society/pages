// Demo Night's booth guests (/calls/watch/?event=<slug>#code=<code>, pages/watch.md): a visitor at the
// door gets a code from a teacher (the Booth guests panel) and watches the booths' shared screens on
// their phone or laptop. The code comes from the page's fragment or is typed; it travels only as a
// Bearer key (never in an address) to POST /api/calls/guests/booths, which lists the event's booths:
// live or not, a teacher there or not, a screen showing, and how many guests watch (counted, never
// named). Watch asks POST /api/calls/guests/watch {roomId} for a watch-only pass into that booth's
// shown screens (the ones its students allowed onto the room TV), and the page shows them with no
// sound and no student's name. Spring gives a pass only while a teacher is connected, and sends booth
// guests out when the last teacher leaves; the page then says why. Galène only: under mesh the page
// lists the booths with one line instead of Watch. Words: data/guests.yml (watch). See docs/guests.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallsApi, CallsApiError } from './calls-api.js';
import { ScreenWatch } from './display-shown.js';
import { GaleneScript } from './galene-script.js';
import { GuestModel } from './guest-model.js';

const REFRESH_MS = 10000;
const REFRESH_JITTER_MS = 2000;
const MAX_WAIT_MS = 60000;
const BUSY = (status) => status === 0 || status === 429 || status >= 500;

/** WatchPage.start({root, strings, words, config, motion, registry}) from pages/watch.md. */
export class WatchPage {
  static async start(options) {
    const page = new WatchPage(options);
    await page.begin();
    return page;
  }

  constructor({
    root, strings, words, config, motion = null, registry = {}, hash = globalThis.location?.hash ?? '',
    loadGalene = null, fetch = null, timers = globalThis, random = Math.random, document = globalThis.document,
    locale = 'en-US', timeZone = undefined,
  }) {
    this.root = root;
    this.strings = strings;
    this.t = strings.text;
    this.words = words.watch;
    this.baseurl = config.baseurl ?? '';
    this.motion = motion;
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry ?? {});
    this.hash = hash;
    this.loadGalene = loadGalene ?? (() => GaleneScript.load(this.baseurl));
    this.timers = timers;
    this.random = random;
    this.document = document;
    this.clock = { locale, timeZone };
    // A Flask-only site never calls Spring. A booth guest isn't signed in, so no cookie goes: the door
    // code is all Spring needs.
    this.api = config.springEnabled === false
      ? null
      : new CallsApi({ javaURI: config.javaURI, fetchOptions: { ...config.fetchOptions, credentials: 'omit' }, fetch });
    this.state = 'loading';
    this.media = 'mesh';
    this.code = null;
    this.guestApi = null;
    this.data = null; // the last booths answer
    this.refresher = null;
    this.watching = null; // {watch, booth, panes: Map}
    this.lastWatched = null; // the booth a guest was sent out of, to say why
    this.ServerConnection = null;
    this.banners = new Map();
    this.listeners = [];
    this.clearFailure = null;
    this.restart = null; // a timer before starting again, after a busy school's 429
    this.destroyed = false;
  }

  async begin() {
    this.stopRestart();
    if (!this.api) return this.show('unavailable', CallDom.callout(this.t.turned_off));
    this.show('loading', CallDom.callout(this.words.checking));
    let settings;
    try {
      settings = await this.api.publicSettings();
    } catch (error) {
      return this.destroyed ? undefined : this.trouble(error);
    }
    if (this.destroyed) return undefined;
    if (settings?.features?.['guests.watch-enabled'] !== true) return this.show('off', CallDom.callout(this.words.turned_off));
    this.media = settings.media === 'galene' ? 'galene' : 'mesh';
    this.layout();
    const code = GuestModel.doorCode(GuestModel.fromHash(this.hash, 'code'));
    if (!code) {
      this.askForCode();
      return undefined;
    }
    this.useCode(code);
    return undefined;
  }

  // The page's only content (with its title), for a state with no booths.
  show(state, ...nodes) {
    this.state = state;
    this.root.replaceChildren(this.title(), ...nodes);
    return undefined;
  }

  title() {
    return CallDom.el('h2', 'ocs__section-title', { text: this.words.page_title, attrs: { id: 'watch-title' } });
  }

  // Spring could not be reached, or was busy: say so, with Try again. A busy school is asked again by
  // itself after the wait it sent (Retry-After), as the busy words say.
  trouble(error) {
    const busy = error instanceof CallsApiError && error.status === 429;
    const again = CallDom.button(this.t.try_again, 'ocs__btn medium accent fill', { hook: 'try-again' });
    this.listen(again, 'click', () => this.begin());
    if (busy) this.restart = this.timers.setTimeout(() => this.begin(), GuestModel.busyWaitMs(error.retryAfter, this.strings.wait_retry_seconds));
    return this.show('trouble', CallDom.callout(busy ? this.words.busy : this.t.unavailable), CallDom.links(again));
  }

  stopRestart() {
    if (this.restart !== null) this.timers.clearTimeout(this.restart);
    this.restart = null;
  }

  layout() {
    const about = CallDom.el('div', 'ocs__stack');
    this.until = CallDom.el('p', 'ocs__text', { attrs: { 'data-call': 'watch-until', hidden: '' } });
    about.append(this.title(), this.until);
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(about);
    this.notices = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'notices' } });
    this.body = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'watch-body' } });
    this.root.replaceChildren(header, this.notices, this.body);
  }

  listen(element, type, handler) {
    element.addEventListener(type, handler);
    this.listeners.push([element, type, handler]);
  }

  /** One banner per kind, kept while its words stay the same; null takes it away. */
  notice(kind, options) {
    if (!this.notices) return;
    const old = this.banners.get(kind);
    if (options && old?.text === options.text) return;
    if (old) {
      old.banner.release();
      old.banner.remove();
      this.banners.delete(kind);
    }
    if (!options) return;
    const banner = CallDom.banner(options.text, { tone: options.tone ?? null, hook: `notice-${kind}` });
    this.notices.appendChild(banner);
    this.banners.set(kind, { banner, text: options.text });
  }

  // The door code field: typed codes are read the way people type them (spaces, dashes, lower case).
  askForCode() {
    this.stopRefreshing();
    this.state = 'code';
    this.until.hidden = true;
    const form = CallDom.el('form', 'ocs__card ocs__stack', { attrs: { 'data-call': 'watch-code-form', novalidate: '' } });
    const field = CallDom.el('div', 'ocs__field');
    const input = CallDom.el('input', 'ocs__input', {
      attrs: {
        id: 'watchCode', type: 'text', name: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
        maxlength: '12', 'aria-describedby': 'watchCodeHint', 'data-call': 'watch-code',
      },
    });
    field.append(
      CallDom.el('label', 'ocs__label', { text: this.words.code_label, attrs: { for: 'watchCode' } }),
      input,
      CallDom.el('small', '', { text: this.words.code_hint, attrs: { id: 'watchCodeHint' } }),
    );
    const open = CallDom.el('button', 'ocs__btn medium accent fill', { text: this.words.open, attrs: { type: 'submit', 'data-call': 'watch-open' } });
    form.append(field, CallDom.links(open));
    this.body.replaceChildren(form);
    this.codeForm = { form, field, input, open };
    this.listen(form, 'submit', (event) => {
      event?.preventDefault?.();
      this.typed();
    });
    this.listen(open, 'click', (event) => {
      event?.preventDefault?.();
      this.typed();
    });
    this.listen(input, 'input', () => this.clearCodeFailure());
  }

  async typed() {
    if (!this.codeForm || this.opening) return;
    const code = GuestModel.doorCode(this.codeForm.input.value);
    if (!code) {
      this.codeFailed();
      return;
    }
    this.useCode(code);
  }

  codeFailed() {
    const { field, input } = this.codeForm;
    this.clearCodeFailure();
    const Feedback = this.motion?.Feedback;
    if (Feedback) {
      this.clearFailure = Feedback.failed(field, { message: this.words.code_gone, field: input });
      Feedback.nudge(input);
    } else {
      input.setAttribute('aria-invalid', 'true');
      field.appendChild(CallDom.el('small', '', { text: this.words.code_gone }));
    }
  }

  clearCodeFailure() {
    this.clearFailure?.();
    this.clearFailure = null;
  }

  // A code to try: the booths read with it as the Bearer key, then again every REFRESH_MS.
  useCode(code) {
    this.code = code;
    this.guestApi = this.api.with({ headers: { Authorization: `Bearer ${code}` } });
    if (this.codeForm) this.restoreOpen = this.motion?.Feedback?.pending(this.codeForm.open, this.words.opening) ?? null;
    this.opening = true;
    this.startRefreshing();
  }

  startRefreshing() {
    const { Poller } = this.motion ?? {};
    if (typeof Poller !== 'function') throw new TypeError('WatchPage needs the motion kit\'s Poller');
    this.stopRefreshing();
    this.refresher = new Poller(() => this.readBooths(), {
      intervalMs: REFRESH_MS, jitterMs: REFRESH_JITTER_MS, maxMs: MAX_WAIT_MS, timers: this.timers, document: this.document, random: this.random,
    });
    this.refresher.start();
  }

  stopRefreshing() {
    this.refresher?.stop();
    this.refresher = null;
  }

  /** A refused code: Spring's 401 CODE_EXPIRED, or Spring Security turning a key it doesn't know away. */
  static codeGone(error) {
    return error instanceof CallsApiError && (error.status === 401 || (error.status === 403 && !error.reason));
  }

  // One read of the booths, for the Poller.
  async readBooths() {
    let data;
    try {
      data = await this.guestApi.request('POST', '/guests/booths');
    } catch (error) {
      if (this.destroyed) return { status: 200 };
      this.opened();
      if (WatchPage.codeGone(error)) {
        this.codeEnded();
        return { status: error.status };
      }
      if (error?.reason === 'GUESTS_OFF') {
        this.stopRefreshing();
        this.show('off', CallDom.callout(this.words.turned_off));
        return { status: error.status };
      }
      const status = Number(error?.status) || 0;
      if (BUSY(status)) {
        this.notice('busy', { text: this.words.busy, tone: 'warn' });
        throw error;
      }
      return { status };
    }
    if (this.destroyed || this.watching) return { status: 200 };
    this.opened();
    this.notice('busy', null);
    this.listBooths(data);
    this.explainStop(data?.booths ?? []);
    return { status: 200 };
  }

  opened() {
    this.opening = false;
    this.restoreOpen?.();
    this.restoreOpen = null;
  }

  // The code ended (or was never right): back to the field, keeping what was typed, saying so, and
  // no more asking with it.
  codeEnded() {
    this.stopRefreshing();
    this.stopWatching();
    this.code = null;
    this.guestApi = null;
    this.data = null;
    this.lastWatched = null;
    if (this.codeForm) this.state = 'code';
    else this.askForCode();
    this.codeFailed();
  }

  listBooths(data) {
    this.data = data;
    this.clearCodeFailure();
    this.codeForm = null;
    const time = GuestModel.time(data?.expiresAt, this.clock);
    this.until.hidden = !time;
    this.until.textContent = time ? CallModel.format(this.words.until, { time }) : '';
    const booths = Array.isArray(data?.booths) ? data.booths : [];
    const mesh = (data?.media ?? this.media) !== 'galene';
    const parts = [];
    if (mesh) parts.push(CallDom.el('p', 'ocs__callout', { text: this.words.mesh, attrs: { 'data-call': 'watch-mesh' } }));
    if (!booths.length) parts.push(CallDom.callout(this.words.none));
    const grid = CallDom.el('div', 'ocs__grid ocs__grid--card', { attrs: { 'data-call': 'booths', 'aria-label': this.words.booths } });
    grid.append(...booths.map((booth) => this.card(booth, { mesh, max: Number(data?.maxPerRoom) || Infinity })));
    parts.push(grid);
    this.body.replaceChildren(...parts);
    this.state = 'booths';
  }

  card(booth, { mesh, max }) {
    const cell = CallDom.el('div', 'ocs__grid-cell', { attrs: { 'data-booth': String(booth.roomId) } });
    cell.appendChild(CallDom.el('h3', 'ocs__section-title', { text: booth.title ?? '' }));
    const pills = [];
    if (booth.live) {
      const live = CallDom.pill(this.words.live, 'good');
      live.classList.add('ocs__status-pill--live');
      pills.push(live, booth.teacher ? CallDom.pill(this.words.teacher, 'good') : CallDom.pill(this.words.no_teacher, 'warn'));
      if (booth.showing) pills.push(CallDom.pill(this.words.showing, 'neutral'));
    } else {
      pills.push(CallDom.pill(this.words.not_live, 'neutral'));
    }
    cell.appendChild(CallDom.links(...pills));
    const watching = Number(booth.watching) || 0;
    const full = watching >= max;
    if (watching > 0) {
      const count = watching === 1 ? this.words.watching_one : CallModel.format(this.words.watching_many, { count: watching });
      cell.appendChild(CallDom.el('p', 'ocs__text', { text: full ? `${count} · ${this.words.full}` : count }));
    }
    if (mesh) return cell;
    const button = CallDom.button(this.words.watch, 'ocs__btn small accent fill', {
      hook: 'watch', icon: 'fa-eye', attrs: { 'aria-label': CallModel.format(this.words.watch_label, { title: booth.title ?? '' }) },
    });
    button.disabled = !booth.live || !booth.teacher || full;
    this.listen(button, 'click', () => this.watch(booth, button));
    cell.appendChild(CallDom.links(button));
    return cell;
  }

  // A guest sent out of a booth, explained from the booths read after it: the teacher left, or it
  // just stopped (Watch on the card starts it again).
  explainStop(booths) {
    if (this.lastWatched === null) return;
    const booth = booths.find((each) => each.roomId === this.lastWatched);
    this.lastWatched = null;
    this.notice('stopped', { text: booth && !booth.teacher ? this.words.teacher_left : this.words.stopped, tone: 'warn' });
  }

  async watch(booth, button) {
    if (this.watching || !this.guestApi) return;
    this.notice('watch', null);
    this.notice('stopped', null);
    const restore = this.motion?.Feedback?.pending(button, this.words.connecting) ?? null;
    this.stopRefreshing();
    let pass;
    try {
      pass = await this.guestApi.request('POST', '/guests/watch', { roomId: booth.roomId });
    } catch (error) {
      restore?.();
      if (this.destroyed) return;
      if (WatchPage.codeGone(error)) {
        this.codeEnded();
        return;
      }
      this.notice('watch', { text: this.refusalWords(error), tone: 'warn' });
      this.startRefreshing();
      return;
    }
    if (this.destroyed) return;
    try {
      if (!this.ServerConnection) this.ServerConnection = await this.loadGalene();
      if (this.destroyed) return;
      const watch = new ScreenWatch({ ServerConnection: this.ServerConnection, onChange: (event) => this.watchChanged(watch, event) });
      this.watching = { watch, booth, panes: new Map() };
      this.showWatching(booth);
      await watch.connect(pass);
      this.drawScreens();
    } catch (error) {
      console.warn('Calls: the booth could not be watched', error);
      if (this.destroyed) return;
      this.stopWatching();
      this.notice('watch', { text: this.words.stopped, tone: 'warn' });
      this.backToBooths();
    }
  }

  refusalWords(error) {
    const reason = error instanceof CallsApiError ? error.reason : null;
    if (reason === 'WAITING_FOR_SUPERVISOR') return this.words.no_teacher_now;
    if (reason === 'MEDIA_UNAVAILABLE') return this.words.mesh;
    return this.registry.reason(reason)?.text ?? CallModel.reasonText(reason, this.strings);
  }

  showWatching(booth) {
    this.state = 'watching';
    const view = CallDom.el('section', 'ocs__stack', { attrs: { 'data-call': 'watching', 'aria-labelledby': 'watchBoothTitle' } });
    const header = CallDom.el('div', 'ocs__card-header');
    const back = CallDom.button(this.words.back, 'ocs__btn small', { hook: 'watch-back', icon: 'fa-arrow-left' });
    this.listen(back, 'click', () => this.back());
    header.append(CallDom.el('h3', 'ocs__section-title', { text: booth.title ?? '', attrs: { id: 'watchBoothTitle' } }), CallDom.links(back));
    // One under another at their own shape, like a call's shared screens (ocs__panes fills a height
    // this page doesn't give).
    this.screens = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'screens', 'aria-label': CallModel.format(this.words.screens, { title: booth.title ?? '' }), hidden: '' } });
    this.nothing = CallDom.el('p', 'ocs__callout', { text: this.words.nothing_shown, attrs: { 'data-call': 'nothing-shown', role: 'status' } });
    view.append(header, CallDom.el('p', 'ocs__text', { text: this.words.sound_off }), this.screens, this.nothing);
    this.body.replaceChildren(view);
  }

  watchChanged(watch, event) {
    if (this.destroyed || this.watching?.watch !== watch) return;
    if (event.type === 'disconnected') {
      // Spring sent the guest out (the teacher left, the code ended) or the connection dropped.
      this.lastWatched = this.watching.booth.roomId;
      this.watching = null;
      this.backToBooths();
      return;
    }
    this.drawScreens();
  }

  // Every shared screen in the booth's screen group, labelled by number: never by whose it is.
  drawScreens() {
    if (!this.watching) return;
    const { watch, panes } = this.watching;
    const shared = Object.values(watch.sc?.down ?? {})
      .filter((stream) => stream.label === 'screenshare' && stream.stream?.getVideoTracks?.().length > 0);
    const ids = new Set(shared.map((stream) => stream.id));
    [...panes.keys()].filter((id) => !ids.has(id)).forEach((id) => {
      const pane = panes.get(id);
      pane.querySelector('video').srcObject = null;
      pane.remove();
      panes.delete(id);
    });
    shared.forEach((stream, index) => {
      let pane = panes.get(stream.id);
      if (!pane) {
        pane = CallDom.el('figure', 'ocs__pane');
        pane.style.setProperty?.('--ocs-pane-name', `ocs-pane-${String(stream.id).replace(/[^A-Za-z0-9-]/g, '')}`);
        const video = CallDom.el('video', 'ocs__pane-media', { attrs: { autoplay: '', playsinline: '', muted: '' } });
        video.muted = true;
        video.srcObject = stream.stream;
        video.play?.()?.catch?.(() => {});
        pane.append(video, CallDom.el('figcaption', 'ocs__pane-label'));
        panes.set(stream.id, pane);
        this.screens.appendChild(pane);
      }
      const label = CallModel.format(this.words.screen_label, { n: index + 1 });
      pane.querySelector('figcaption').replaceChildren(CallDom.el('b', '', { text: label }));
      pane.querySelector('video').setAttribute('aria-label', label);
    });
    const count = panes.size;
    this.screens.hidden = count === 0;
    this.nothing.hidden = count > 0;
  }

  back() {
    this.stopWatching();
    this.backToBooths();
  }

  stopWatching() {
    const watching = this.watching;
    this.watching = null;
    if (!watching) return;
    watching.panes.forEach((pane) => { pane.querySelector('video').srcObject = null; });
    watching.watch.disconnect();
  }

  // The list again from what was last read, then fresh booths at once (which explain a stop).
  backToBooths() {
    if (this.destroyed || !this.guestApi) return;
    if (this.data) this.listBooths(this.data);
    this.startRefreshing();
  }

  destroy() {
    this.destroyed = true;
    this.stopRestart();
    this.stopRefreshing();
    this.stopWatching();
    this.clearCodeFailure();
    this.restoreOpen?.();
    this.listeners.forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.listeners = [];
    [...this.banners.keys()].forEach((kind) => this.notice(kind, null));
  }
}
