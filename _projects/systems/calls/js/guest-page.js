// A guest speaker's page (/calls/guest/#invite=<token>, pages/guest.md): someone from outside the
// school whom a teacher invited for one talk. It reads the school's public settings and the invite
// (POST /api/calls/guests/invite-info), checks the guest's camera and microphone in the lobby, and
// joins with the invite (POST /api/calls/guests/join). Galène lets the guest in with a present pass;
// under mesh the browsers connect through the guest mesh routes, with the key Spring hands out in an
// Authorization header. With no teacher connected Spring answers 409 WAITING_FOR_SUPERVISOR: the lobby
// says so and asks again (the motion kit's Poller) until a teacher comes. When the last teacher
// leaves, Spring sends the guest back to the lobby to wait; when the invite's time is up it sends them
// out for good. The token and the key only ever travel in a request's body or header, never in an
// address. Words: data/guests.yml (guest) and the glossary. See docs/guests.md.
import { CallDom } from './call-dom.js';
import { CallLobby } from './call-lobby.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallRoom } from './call-room.js';
import { CallsApi, CallsApiError } from './calls-api.js';
import { GaleneScript } from './galene-script.js';
import { GuestCallView } from './guest-call-view.js';
import { GuestModel } from './guest-model.js';
import { MeshRoom } from './mesh-room.js';

// Refusals that mean "not yet": the lobby says why and asks again.
const WAITS = new Set(['WAITING_FOR_SUPERVISOR', 'PAUSED', 'INVITE_EARLY']);
// No answer, too fast, or a server in trouble: the Poller waits longer (and honours Retry-After).
const BUSY = (status) => status === 0 || status === 429 || status >= 500;
const PHONE_WIDTH = 768;
const MAX_WAIT_MS = 60000;
// The guest hears their time is nearly up this long before the invite ends.
const ENDS_SOON_MS = 5 * 60 * 1000;
const PILLS = Object.freeze({
  waiting: 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting',
  early: 'ocs__status-pill ocs__status-pill--neutral ocs__status-pill--waiting',
  teacher: 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live',
  live: 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live',
});

/** GuestPage.start({root, strings, words, config, motion, registry, createSocket}) from pages/guest.md. */
export class GuestPage {
  static async start(options) {
    const page = new GuestPage(options);
    await page.begin();
    return page;
  }

  constructor({
    root, strings, words, config, motion = null, registry = {}, hash = globalThis.location?.hash ?? '',
    navigator = globalThis.navigator, loadGalene = null, MediaStream = globalThis.MediaStream, fetch = null,
    createSocket = null, RTCPeerConnection = globalThis.RTCPeerConnection, timers = globalThis, now = () => Date.now(),
    locale = 'en-US', timeZone = undefined, AudioContext = globalThis.AudioContext ?? null, document = globalThis.document,
  }) {
    this.root = root;
    this.strings = strings;
    this.t = strings.text;
    this.words = words.guest;
    this.config = config;
    this.baseurl = config.baseurl ?? '';
    this.motion = motion;
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry ?? {});
    this.hash = hash;
    this.devices = navigator?.mediaDevices ?? null;
    this.userAgent = navigator?.userAgent ?? '';
    this.canShare = typeof this.devices?.getDisplayMedia === 'function';
    this.loadGalene = loadGalene ?? (() => GaleneScript.load(this.baseurl));
    this.MediaStream = MediaStream;
    this.createSocket = createSocket; // Messages' createChatSocket: a mesh call's messages from Spring
    this.RTCPeerConnection = RTCPeerConnection;
    this.timers = timers;
    this.now = now;
    this.clock = { locale, timeZone };
    this.AudioContext = AudioContext;
    this.document = document;
    // A Flask-only site (spring: false in _config.yml) never calls Spring. A guest isn't signed in, so
    // no cookie goes: the invite is all Spring needs, and a teacher trying the link sends no sign-in.
    this.api = config.springEnabled === false
      ? null
      : new CallsApi({ javaURI: config.javaURI, fetchOptions: { ...config.fetchOptions, credentials: 'omit' }, fetch });
    this.state = 'loading';
    this.token = null;
    this.info = null;
    this.media = 'mesh';
    this.ServerConnection = null;
    this.lobby = null;
    this.asking = null; // the Poller that asks to join while the guest waits
    this.retry = null; // a timer before asking again, after being sent back to the lobby
    this.restart = null; // a timer before starting again, after a busy school's 429
    this.waitingFor = null;
    this.connecting = null;
    this.call = null;
    this.view = null;
    this.speakerId = null;
    this.speakerSet = new WeakSet();
    this.endsSoon = null;
    this.notices = null;
    this.banners = new Map(); // kind -> {banner, text}
    this.releases = [];
    this.destroyed = false;
  }

  async begin() {
    this.stopRestart();
    if (!this.api) return this.show('unavailable', CallDom.callout(this.t.turned_off));
    this.token = GuestModel.inviteToken(this.hash);
    if (!this.token) return this.show('no-invite', CallDom.callout(this.words.no_invite));
    this.show('loading', CallDom.callout(this.words.checking));
    let settings;
    try {
      settings = await this.api.publicSettings();
    } catch (error) {
      return this.destroyed ? undefined : this.trouble(error);
    }
    if (this.destroyed) return undefined;
    if (settings?.features?.['guests.speakers-enabled'] !== true) return this.show('off', CallDom.callout(this.words.turned_off));
    try {
      this.info = await this.api.request('POST', '/guests/invite-info', { token: this.token });
    } catch (error) {
      return this.destroyed ? undefined : this.inviteRefused(error);
    }
    if (this.destroyed) return undefined;
    const media = this.info?.media ?? settings.media;
    this.media = media === 'galene' ? 'galene' : 'mesh';
    this.layout();
    await this.openLobby();
    return undefined;
  }

  // The page's only content, under its heading, for a state with nothing to join.
  show(state, ...nodes) {
    this.state = state;
    this.root.replaceChildren(this.title(), ...nodes);
    return undefined;
  }

  // The heading the page's main is labelled by (aria-labelledby="guest-title").
  title() {
    return CallDom.el('h2', 'ocs__section-title', { text: this.words.page_title, attrs: { id: 'guest-title' } });
  }

  // Spring could not be reached, or was busy: say so, with Try again. A busy school is asked again by
  // itself after the wait it sent (Retry-After), as the busy words say.
  trouble(error) {
    const busy = error instanceof CallsApiError && error.status === 429;
    const again = CallDom.button(this.t.try_again, 'ocs__btn medium accent fill', { hook: 'try-again' });
    const run = () => {
      again.removeEventListener('click', run);
      this.begin();
    };
    again.addEventListener('click', run);
    this.releases.push(() => again.removeEventListener('click', run));
    if (busy) this.restart = this.timers.setTimeout(run, GuestModel.busyWaitMs(error.retryAfter, this.strings.wait_retry_seconds));
    return this.show('trouble', CallDom.callout(busy ? this.words.busy : this.t.unavailable), CallDom.links(again));
  }

  stopRestart() {
    if (this.restart !== null) this.timers.clearTimeout(this.restart);
    this.restart = null;
  }

  // An ended, revoked or wrong invite all read the same, so a link can't be probed.
  inviteRefused(error) {
    const reason = error instanceof CallsApiError ? error.reason : null;
    if (reason === 'GUESTS_OFF') return this.show('off', CallDom.callout(this.words.turned_off));
    if (reason === 'INVITE_EXPIRED' || error?.status === 401 || error?.status === 404) return this.show('invalid', CallDom.callout(this.words.invite_gone));
    return this.trouble(error);
  }

  // The talk's title, how the call names the guest and when it is; the status pills; the notices; the body.
  layout() {
    const about = CallDom.el('div', 'ocs__stack');
    about.append(
      CallDom.el('h2', 'ocs__section-title', { text: this.info.title || this.words.page_title, attrs: { id: 'guest-title', 'data-call': 'guest-title' } }),
      CallDom.el('p', 'ocs__text', { text: GuestModel.label(this.info, this.words), attrs: { 'data-call': 'guest-label' } }),
      CallDom.el('p', 'ocs__text', { text: GuestModel.when(this.info, this.words, this.clock), attrs: { 'data-call': 'guest-when' } }),
    );
    this.status = CallDom.el('div', 'ocs__links', { attrs: { 'data-call': 'guest-status' } });
    this.pill = CallDom.pill('', null);
    const header = CallDom.el('div', 'ocs__card-header');
    header.append(about, this.status);
    this.notices = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'notices' } });
    this.body = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'guest-body' } });
    // The call's sound plays from audio elements the room puts here.
    this.sink = CallDom.el('div', '', { attrs: { hidden: '', 'data-call': 'sound' } });
    this.root.replaceChildren(header, this.notices, this.body, this.sink);
  }

  /** null takes the pill away; kind is waiting, early, teacher or live. */
  setPill(kind, text = null) {
    if (!this.pill) return;
    if (!kind) {
      this.pill.remove();
      return;
    }
    this.pill.className = PILLS[kind];
    this.pill.textContent = text ?? { waiting: this.t.waiting_pill, teacher: this.t.teacher_in, live: this.t.live }[kind];
    if (this.pill.parentNode !== this.status) this.status.insertBefore(this.pill, this.status.firstChild);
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
    const banner = CallDom.banner(options.text, { tone: options.tone ?? null, action: options.action ?? null, hook: `notice-${kind}` });
    this.notices.appendChild(banner);
    this.banners.set(kind, { banner, text: options.text });
  }

  clearNotices() {
    [...this.banners.keys()].forEach((kind) => this.notice(kind, null));
  }

  // The lobby: the guest's preview, Mic and Camera, the device pickers and Join. wants is what the
  // guest had on in a call they were sent back from.
  openLobby(wants = null) {
    this.lobby = new CallLobby({
      root: this.body,
      strings: this.strings,
      devices: this.devices,
      purpose: { camera: true },
      wants,
      onJoin: () => this.join(),
      reasonFor: (code) => this.registry.reason(code),
      AudioContext: this.AudioContext,
      userAgent: this.userAgent,
      motion: this.motion,
      timers: { every: (fn, ms) => this.timers.setInterval(fn, ms), stop: (id) => this.timers.clearInterval(id) },
    });
    this.state = 'lobby';
    return this.lobby.start();
  }

  closeLobby() {
    this.lobby?.destroy();
    this.lobby = null;
  }

  // Join: Galène's client first when Galène carries the video, then ask until Spring lets the guest in.
  async join() {
    if (!this.lobby || this.destroyed) return;
    this.lobby.setBusy(true);
    this.notice('trouble', null);
    if (this.media === 'galene' && !this.ServerConnection) {
      try {
        this.ServerConnection = await this.loadGalene();
      } catch (error) {
        console.warn('Calls: Galène\'s client did not load for the guest', error);
        this.lobby?.setBusy(false);
        this.lobby?.setStatus(this.t.unavailable);
        return;
      }
    }
    if (this.destroyed || !this.lobby) return;
    this.startAsking();
  }

  // Asks now, then every wait_retry_seconds while Spring says to wait (longer while it is busy).
  startAsking() {
    const { Poller } = this.motion ?? {};
    if (typeof Poller !== 'function') throw new TypeError('GuestPage needs the motion kit\'s Poller');
    this.stopAsking();
    this.asking = new Poller(() => this.askToJoin(), {
      intervalMs: this.strings.wait_retry_seconds * 1000,
      maxMs: MAX_WAIT_MS,
      timers: this.timers,
      document: this.document,
    });
    this.asking.start();
  }

  stopAsking() {
    this.asking?.stop();
    this.asking = null;
    if (this.retry !== null) this.timers.clearTimeout(this.retry);
    this.retry = null;
  }

  // Back in the lobby after being sent out to wait: ask again after a wait, not at once.
  askLater() {
    this.stopAsking();
    this.retry = this.timers.setTimeout(() => {
      this.retry = null;
      if (!this.destroyed && this.lobby) this.startAsking();
    }, this.strings.wait_retry_seconds * 1000);
  }

  // One ask, for the Poller: a pass goes in; a wait keeps the Poller's pace; a busy Spring is thrown
  // back to it so it waits longer; anything else stops asking.
  async askToJoin() {
    let pass;
    try {
      pass = await this.api.request('POST', '/guests/join', { token: this.token });
    } catch (error) {
      if (this.destroyed) return { status: 200 };
      return this.joinRefused(error);
    }
    if (this.destroyed || !this.lobby) return { status: 200 };
    this.stopAsking();
    this.enter(pass);
    return { status: 200 };
  }

  joinRefused(error) {
    const reason = error instanceof CallsApiError ? error.reason : null;
    const status = Number(error?.status) || 0;
    if (WAITS.has(reason)) {
      this.waitIn(reason);
      return { status };
    }
    if (BUSY(status)) {
      this.lobby?.setStatus(status === 429 || status === 0 ? this.words.busy : this.reasonWords(reason));
      throw error;
    }
    this.stopAsking();
    if (reason === 'INVITE_EXPIRED' || reason === 'GUESTS_OFF') {
      this.ended(reason === 'GUESTS_OFF' ? this.words.turned_off : this.words.invite_gone, { rejoin: false });
      return { status };
    }
    this.lobby?.setBusy(false);
    this.lobby?.setStatus(this.reasonWords(reason));
    this.state = 'lobby';
    return { status };
  }

  // Waiting for a teacher, for a paused guest's resume, or for the doors to open: the lobby says
  // which, Join stays pressable (it asks again at once), and the header shows a pill.
  waitIn(reason) {
    this.waitingFor = reason;
    this.state = 'waiting';
    if (!this.lobby) return;
    this.lobby.setBusy(false);
    if (reason === 'INVITE_EARLY') {
      const time = GuestModel.time(this.info.opensAt, this.clock);
      this.lobby.setStatus(CallModel.format(this.words.opens_at, { time }));
      this.setPill('early', CallModel.format(this.words.early_pill, { time }));
      return;
    }
    this.lobby.setStatus(this.reasonWords(reason));
    this.setPill('waiting');
  }

  async enter(pass) {
    if (!this.lobby) return;
    this.state = 'joining';
    this.lobby.setBusy(true);
    // The camera and microphone the lobby is still opening go with the guest, not after.
    await this.lobby.ready;
    if (this.destroyed || !this.lobby) return;
    let call = null;
    try {
      if (pass.media !== 'mesh' && !this.ServerConnection) this.ServerConnection = await this.loadGalene();
      call = this.newCall(pass);
      this.connecting = call;
      await call.connect(pass.url, pass.group, pass.token, this.lobby.tracks());
    } catch (error) {
      this.connecting = null;
      if (this.destroyed || !this.lobby) return;
      this.cannotConnect(error);
      return;
    }
    this.connecting = null;
    if (this.destroyed) {
      call.disconnect();
      return;
    }
    this.call = call;
    // Let in after waiting for a teacher: the words first, then the preview becomes the guest's tile.
    const admitted = this.waitingFor !== null;
    this.waitingFor = null;
    if (admitted) {
      this.lobby.setStatus(this.t.admitted);
      this.motion?.SoundCues?.play('admit');
    }
    const goIn = () => this.startCall(call, pass, admitted);
    if (admitted && this.motion?.Motion) await this.motion.Motion.transition(goIn, { types: ['ocs-admit'] });
    else goIn();
  }

  // Under mesh Spring can still refuse the connection itself (the teacher left a moment ago).
  cannotConnect(error) {
    const reason = error instanceof CallsApiError ? error.reason : null;
    if (WAITS.has(reason)) {
      this.waitIn(reason);
      this.askLater();
      return;
    }
    if (reason === 'INVITE_EXPIRED') {
      this.ended(this.words.over, { rejoin: false });
      return;
    }
    console.warn('Calls: the guest could not connect to the call', error);
    this.lobby.setBusy(false);
    this.lobby.setStatus(error instanceof CallsApiError ? this.reasonWords(reason) : this.t.unavailable);
    this.state = 'lobby';
  }

  newCall(pass) {
    let call = null;
    const shared = { devices: this.devices, MediaStream: this.MediaStream, audioSink: this.sink, onChange: (event) => this.changed(call, event) };
    if (pass.media !== 'mesh') {
      call = new CallRoom({ ServerConnection: this.ServerConnection, ...shared });
      return call;
    }
    // The guest mesh routes, with the key in a header: CallsApi's routeBase and headers (calls-api.js).
    const api = this.api.with({ routeBase: `${this.config.javaURI}/api/calls/guests/mesh`, headers: { Authorization: `Bearer ${pass.key}` } });
    call = new MeshRoom({
      ...shared,
      api,
      callId: pass.callId,
      createSocket: this.createSocket,
      socketURI: this.config.javaWebSocketURI ?? this.config.javaURI,
      RTCPeerConnection: this.RTCPeerConnection,
      iceServers: Array.isArray(pass.iceServers) ? pass.iceServers : [],
      timers: {
        every: (fn, ms) => this.timers.setInterval(fn, ms),
        stop: (id) => this.timers.clearInterval(id),
        set: (fn, ms) => this.timers.setTimeout(fn, ms),
        clear: (id) => this.timers.clearTimeout(id),
      },
    });
    return call;
  }

  // The lobby hands its tracks to the call and goes; the stage and the toolbar come.
  startCall(call, pass, admitted) {
    this.speakerId = this.lobby.speaker();
    this.lobby.handOver();
    this.closeLobby();
    this.notice('sent-back', null);
    this.view = new GuestCallView({
      root: this.body,
      switchSlot: this.status,
      strings: this.strings,
      motion: this.motion,
      canShare: this.canShare,
      phone: (this.document?.documentElement?.clientWidth ?? 1024) <= PHONE_WIDTH,
      enterFirst: admitted,
      pauseVideoFrom: call.pauseVideoFrom ? (identity, paused) => call.pauseVideoFrom(identity, paused) : null,
      onMic: () => this.toggle('microphone'),
      onCamera: () => this.toggle('camera'),
      onShare: () => this.toggle('screen'),
      onLeave: () => this.leave(),
    });
    this.state = 'ready';
    this.warnBeforeTheEnd(pass.endsAt ?? this.info.endsAt);
    // Spring may have sent the guest out while the page was putting the call up.
    if (call.ended) {
      this.callEnded(call.ending);
      return;
    }
    this.redraw();
  }

  // "Your time ends at 2:45 PM." five minutes before the invite ends (Spring sends the guest out then).
  warnBeforeTheEnd(endsAt) {
    const end = Date.parse(endsAt);
    if (Number.isNaN(end)) return;
    const show = () => {
      this.endsSoon = null;
      this.notice('ends-soon', { text: CallModel.format(this.words.ends_at, { time: GuestModel.time(endsAt, this.clock) }), tone: 'warn' });
    };
    const wait = end - ENDS_SOON_MS - this.now();
    if (wait <= 0) show();
    else this.endsSoon = this.timers.setTimeout(show, wait);
  }

  changed(call, event) {
    if (this.destroyed || (call !== this.call && call !== this.connecting)) return;
    if (event.type === 'disconnected') {
      if (call === this.call) this.callEnded(event);
      return;
    }
    if (event.type === 'device') this.notice('device', { text: this.t.device_failed, tone: 'warn' });
    this.redraw();
  }

  redraw() {
    if (!this.call || !this.view) return;
    const snapshot = this.call.snapshot();
    if (!this.view.render(snapshot)) return;
    this.setPill(snapshot.supervisorPresent ? 'teacher' : 'live');
    // Browsers hold back sound a page starts without a click; this is the click (AUTOPLAY_BLOCKED).
    if (snapshot.audioBlocked) {
      const reason = this.registry.reason('AUTOPLAY_BLOCKED');
      const run = () => this.call?.startAudio().catch((error) => console.warn('Calls: the sound could not start', error));
      this.notice('audio', { text: reason?.text ?? this.t.audio_blocked, tone: 'warn', action: { label: reason?.action?.label ?? this.t.start_audio, run, hook: 'start-audio' } });
    } else {
      this.notice('audio', null);
    }
    this.useSpeaker();
  }

  // The speaker the guest picked in the lobby, for every voice that has come since.
  useSpeaker() {
    if (!this.speakerId) return;
    this.sink.querySelectorAll('audio').forEach((audio) => {
      if (this.speakerSet.has(audio)) return;
      this.speakerSet.add(audio);
      audio.setSinkId?.(this.speakerId)?.catch?.(() => {});
    });
  }

  async toggle(device) {
    if (!this.call) return;
    const self = this.call.snapshot().people.find((person) => person.isSelf);
    if (!self) return;
    this.notice('device', null);
    const button = this.view?.button(device) ?? null;
    // Only a share waits on the browser long enough to show it is working.
    const restore = device === 'screen' && button && this.motion?.Feedback ? this.motion.Feedback.pending(button, this.t.share) : null;
    try {
      if (device === 'microphone') await this.call.setMicrophone(!self.micOn);
      if (device === 'camera') await this.call.setCamera(!self.cameraOn);
      if (device === 'screen') await this.call.setScreenShare(!self.screen);
    } catch (error) {
      console.warn(`Calls: the guest's ${device} did not switch`, error);
      this.notice('device', { text: device === 'screen' ? this.t.share_failed : this.t.device_failed, tone: 'warn' });
    } finally {
      restore?.();
    }
    this.redraw();
  }

  leave() {
    this.call?.disconnect();
  }

  // Sent out to wait goes back to the lobby; the end of the invite, the end of the call or a
  // removal ends the page; leaving or a dropped connection offers Rejoin.
  callEnded({ reason, why = null }) {
    if (reason === 'waiting') {
      this.backToLobby(why);
      return;
    }
    if (why === 'INVITE_EXPIRED') this.ended(this.words.over, { rejoin: false });
    else if (reason === 'ended') this.ended(this.words.call_ended, { rejoin: false });
    else if (reason === 'removed') this.ended(this.reasonWords('REMOVED'), { rejoin: false });
    else if (reason === 'left') this.ended(this.words.left, { rejoin: true });
    else this.ended(this.words.lost, { rejoin: true });
  }

  // The lobby again, with the camera and microphone as the guest had them, waiting to go back in.
  backToLobby(why) {
    const had = this.call.sending();
    this.teardownCall();
    if (why === 'WAITING_FOR_SUPERVISOR') this.notice('sent-back', { text: this.words.sent_back, tone: 'warn' });
    this.openLobby(had);
    this.waitIn(why);
    this.askLater();
  }

  ended(text, { rejoin }) {
    this.stopAsking();
    this.teardownCall();
    this.closeLobby();
    this.clearNotices();
    this.setPill(null);
    const card = CallDom.el('div', 'ocs__card ocs__stack', { attrs: { 'data-call': 'ended' } });
    card.appendChild(CallDom.callout(text));
    if (rejoin) {
      const again = CallDom.button(this.words.rejoin, 'ocs__btn medium accent fill', { hook: 'rejoin' });
      const run = () => {
        again.removeEventListener('click', run);
        this.rejoin();
      };
      again.addEventListener('click', run);
      this.releases.push(() => again.removeEventListener('click', run));
      card.appendChild(CallDom.links(again));
    }
    this.body.replaceChildren(card);
    this.state = 'ended';
  }

  rejoin() {
    if (this.destroyed) return;
    this.body.replaceChildren();
    this.openLobby();
  }

  teardownCall() {
    if (this.endsSoon !== null) this.timers.clearTimeout(this.endsSoon);
    this.endsSoon = null;
    this.notice('ends-soon', null);
    this.notice('audio', null);
    this.view?.destroy();
    this.view = null;
    this.call = null;
  }

  reasonWords(code) {
    return this.registry.reason(code)?.text ?? CallModel.reasonText(code, this.strings);
  }

  destroy() {
    this.destroyed = true;
    this.stopAsking();
    this.stopRestart();
    const call = this.call ?? this.connecting;
    this.teardownCall();
    call?.disconnect();
    this.connecting = null;
    this.closeLobby();
    this.clearNotices();
    this.releases.forEach((release) => release());
    this.releases = [];
  }
}
