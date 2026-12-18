// /calls/: the page a group's, DM's or course's call happens on, and Calls home when the link names
// no room. It asks Spring for the room the link names, shows the lobby, gets a pass (waiting, and
// asking again, while the safety rules say a teacher has to be there first or a teacher has paused
// you), then runs the call with the room's chat, people and tools beside it. When Spring sends you
// out to wait, the page goes back to the lobby. The video goes one of two ways, as Spring says (the
// room's and the pass's media): straight between the browsers (MeshRoom, the default, which needs
// no other server) or through Galène (CallRoom). A Flask-only site sends nothing. The page script
// imports config.js, rich-text.js, the motion kit, Messages' conversation-embed.js and
// chat-socket.js with {{ site.baseurl }} and hands them in, so the modules here only import each other.
import { CallConfirm } from './call-confirm.js';
import { CallDom } from './call-dom.js';
import { CallEnding } from './call-ending.js';
import { CallLinkGuard } from './call-link-guard.js';
import { CallLobby } from './call-lobby.js';
import { CallModel } from './call-model.js';
import { CallPanelHost } from './call-panel-host.js';
import { CallRegistry } from './call-registry.js';
import { CallRoom } from './call-room.js';
import { CallSession } from './call-session.js';
import { CallSettings } from './call-settings.js';
import { CallView } from './call-view.js';
import { CallsApi, CallsApiError } from './calls-api.js';
import { CallsHome } from './calls-home.js';
import { GaleneScript } from './galene-script.js';
import { MeshRoom } from './mesh-room.js';
import { CallWakeLock } from './call-wake-lock.js';

// A link that names any of these is a room's link; one that names none opens Calls home.
const PLACES = Object.freeze(['group', 'dm', 'course', 'call']);
// The waits that end when a teacher (or a second adult) comes in: going in after one is the admitted moment.
const SUPERVISOR_WAITS = new Set(['WAITING_FOR_SUPERVISOR', 'WAITING_FOR_SECOND_ADULT']);

/**
 * const page = await CallPage.start({root, strings, config, richText, embed, motion, registry});
 * page.state is 'unavailable', 'no-room', 'home', 'signed-out', 'refused', 'lobby', 'waiting',
 * 'ready' or 'ended'; page.destroy() leaves the call and takes back everything the page started.
 */
export class CallPage {
  static async start(options) {
    const page = new CallPage(options);
    await page.begin();
    return page;
  }

  constructor({
    root, strings, config, richText = null, embed = null, search = globalThis.location?.search ?? '',
    navigator = globalThis.navigator, loadGalene = null, MediaStream = globalThis.MediaStream, fetch = null,
    timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) },
    createSocket = null, RTCPeerConnection = globalThis.RTCPeerConnection, meshTimers = undefined,
    motion = null, registry = null, importModule = (url) => import(url), teamsUrl = null, upcomingUrl = null, records = null,
    AudioContext = globalThis.AudioContext ?? null, windowTarget = globalThis.window ?? null,
    MutationObserver = globalThis.MutationObserver ?? null, now = () => Date.now(),
  }) {
    this.root = root;
    this.strings = strings;
    this.t = strings.text;
    this.config = config;
    this.richText = richText;
    this.embed = embed;
    this.search = search;
    this.devices = navigator?.mediaDevices ?? null;
    this.userAgent = navigator?.userAgent ?? '';
    this.canShare = typeof this.devices?.getDisplayMedia === 'function';
    this.MediaStream = MediaStream;
    this.timers = timers;
    this.api = config.springEnabled === false ? null : new CallsApi({ javaURI: config.javaURI, fetchOptions: config.fetchOptions, fetch });
    this.siteFetch = fetch ?? ((url, init) => globalThis.fetch(url, init));
    this.baseurl = String(config.baseurl ?? '').replace(/\/+$/, '');
    this.loadGalene = loadGalene ?? (() => GaleneScript.load(this.baseurl));
    this.createSocket = createSocket; // Messages' createChatSocket, for a mesh call's messages from Spring
    this.RTCPeerConnection = RTCPeerConnection;
    this.meshTimers = meshTimers;
    this.motion = motion;
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry ?? {});
    this.importModule = importModule;
    this.teamsUrl = teamsUrl; // /capstone/teams.json, only when the capstone system is built
    this.records = records; // Messages' { RecordMarkers, AgendaNotes }, for panels that read a team chat
    this.upcomingUrl = upcomingUrl; // /events/upcoming.json, only when the events system is built
    this.AudioContext = AudioContext;
    this.windowTarget = windowTarget;
    this.wake = new CallWakeLock({ navigator, document: globalThis.document });
    this.MutationObserver = MutationObserver;
    this.now = now;
    this.settings = CallSettings.none();
    this.state = 'loading';
    this.notices = new Map(); // kind -> its callout
    this.retry = null;
    this.waits = 0; // numbers each watch on the room while waiting, so only the newest one acts
    this.waitingFor = null; // the reason the page waits (WAITING_FOR_SUPERVISOR, PAUSED...)
    this.joining = false;
    this.connecting = null; // the call whose connection is on its way
    this.destroyed = false;
    this.unread = 0;
    this.sharing = false;
    this.most = 0; // the most people in the call at once, for the ended readout
    this.startedAt = null;
  }

  async begin() {
    // A Flask-only site (spring: false in _config.yml) never calls Spring.
    if (!this.api) return this.stop('unavailable', CallDom.callout(this.t.turned_off));
    const params = new URLSearchParams(this.search);
    this.context = CallModel.contextFromQuery(params);
    if (!this.context && !PLACES.some((place) => params.has(place))) return this.openHome();
    if (!this.context) return this.stop('no-room', CallDom.callout(this.t.no_room), CallDom.links(CallDom.link(this.t.to_messages, `${this.baseurl}/dm`)));
    this.root.replaceChildren(CallDom.callout(this.t.loading));
    try {
      const [room, settings] = await Promise.all([this.openRoom(), CallSettings.load(this.api)]);
      this.room = room;
      this.settings = settings;
      if (this.destroyed) return undefined;
      // Galène's client loads only when Galène carries the video.
      if (!this.isMesh()) this.ServerConnection = await this.loadGalene();
    } catch (error) {
      if (!this.destroyed) this.refuse(error);
      return undefined;
    }
    if (this.destroyed) return undefined;
    this.layout();
    await this.mountChat();
    if (this.destroyed) return undefined;
    await this.openLobby();
    // A Join pressed while the devices were opening may already be on its way.
    if (!this.destroyed && this.state === 'loading') this.state = 'lobby';
    return undefined;
  }

  // ?call=41 (Calls home's Live now) names a running room by its id; anything else opens the place's room.
  async openRoom() {
    if (!this.context.callId) return this.api.open(this.context);
    const room = await this.api.get(this.context.callId);
    this.context = { contextType: room.contextType, contextKey: room.contextKey, purpose: room.purpose ?? this.context.purpose, event: this.context.event };
    return room;
  }

  // /calls/ with no room: what is live, the rooms you can start, what is coming up, and the tools.
  async openHome() {
    this.state = 'home';
    this.home = new CallsHome({
      root: this.root, strings: this.strings, api: this.api, baseurl: this.baseurl, registry: this.registry,
      upcomingUrl: this.upcomingUrl, fetch: this.siteFetch, motion: this.motion, timers: this.timers,
    });
    await this.home.start();
    return undefined;
  }

  // The lobby asks for the camera and microphone; wants is what you had on in a call you were sent out of.
  openLobby(wants = null) {
    this.lobby = new CallLobby({
      root: this.main,
      strings: this.strings,
      devices: this.devices,
      purpose: CallModel.purposeView(this.room.purpose ?? this.context.purpose, this.strings),
      wants,
      onJoin: () => this.join(),
      joinSlot: this.view.joinSlot,
      reasonFor: (code) => this.registry.reason(code),
      AudioContext: this.AudioContext,
      userAgent: this.userAgent,
      motion: this.motion,
    });
    this.view.inCall(false);
    this.mountLobbyPanels(this.lobby);
    return this.lobby.start();
  }

  // Other systems' lobby notes (a briefing, the room TV's state), in the background: Join never waits.
  async mountLobbyPanels(lobby) {
    const host = await CallPanelHost.mount({ registry: this.registry, slots: { lobby: lobby.slot }, context: this.panelContext(null), importModule: this.importModule });
    if (this.lobby === lobby && !this.destroyed) this.lobbyPanels = host;
    else host.destroy();
  }

  closeLobby() {
    this.lobbyPanels?.destroy();
    this.lobbyPanels = null;
    this.lobby?.destroy();
    this.lobby = null;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopWaiting();
    this.confirm?.destroy();
    this.closeLobby();
    this.teardownCall();
    this.connecting?.disconnect(); // a join still on its way
    this.call?.disconnect();
    this.chatWatch?.disconnect();
    this.chat?.destroy();
    this.chat = null;
    this.home?.destroy();
    this.guard?.destroy();
    this.view?.destroy();
    this.wake.destroy();
    this.listenToNetwork(false);
    this.root.replaceChildren();
  }

  // The page: the room's name and actions, notices, then the call (or lobby) beside its chat, people and tools.
  layout() {
    this.view = new CallView({ root: this.root, strings: this.strings, motion: this.motion }).build({
      room: this.room,
      purpose: CallModel.purposeView(this.room.purpose ?? this.context.purpose, this.strings),
      event: this.context.event,
      baseurl: this.baseurl,
      hasChat: this.hasChat(),
    });
    this.view.onTab = (id) => {
      if (id === 'chat') this.setUnread(0);
    };
    this.main = this.view.main;
    this.sink = this.view.sink;
    this.confirm = new CallConfirm({ root: this.root, strings: this.strings });
    this.guard = new CallLinkGuard({ root: this.root, strings: this.strings, windowTarget: this.windowTarget ?? globalThis });
  }

  hasChat() {
    return this.context.contextType !== 'COURSE' && Boolean(this.embed);
  }

  // A group's or DM's own chat, through Messages' embed; a course call has none.
  async mountChat() {
    if (!this.hasChat()) return;
    const { contextType, contextKey } = this.context;
    const card = CallDom.el('div', 'ocs__card ocs__stack', { attrs: { 'data-call': 'chat' } });
    const holder = CallDom.el('div');
    card.append(holder);
    this.view.placeChat(card);
    const options = { config: this.config, richText: this.richText, heading: '' };
    try {
      this.chat = contextType === 'GROUP'
        ? await this.embed.mountGroupChat(holder, { ...options, groupId: Number(contextKey) })
        : await this.embed.mountConversation(holder, { ...options, conversationId: Number(contextKey) });
    } catch (error) {
      console.warn('Calls: the chat beside the call could not open', error);
      this.view.placeChat(null);
      card.remove();
      return;
    }
    if (this.destroyed) {
      this.chat?.destroy();
      return;
    }
    this.watchChat(holder);
  }

  // New chat lines while People or Tools is open count on the Chat tab ("Chat 3"). Messages draws
  // each line as a .chat-msg row; the history it loads first doesn't count.
  watchChat(holder) {
    if (typeof this.MutationObserver !== 'function') return;
    this.chatWatch = new this.MutationObserver((changes) => {
      if (this.state !== 'ready' || this.view.tabs.selected === 'chat') return;
      const added = changes.flatMap((change) => [...change.addedNodes]).filter((node) => node.classList?.contains('chat-msg')).length;
      if (added) this.setUnread(this.unread + added);
    });
    this.chatWatch.observe(holder, { childList: true, subtree: true });
  }

  setUnread(count) {
    this.unread = count;
    this.view.setUnread(count);
  }

  async join() {
    if (this.joining || this.destroyed) return;
    this.stopWaiting();
    this.joining = true;
    this.lobby.setBusy(true);
    try {
      const token = await this.api.token(this.room.id);
      if (!this.destroyed) await this.enter(token);
    } catch (error) {
      if (!this.destroyed) this.joinRefused(error);
    } finally {
      this.joining = false;
    }
  }

  // A reason's words: its file in data/reasons (or another system's), else the glossary's line.
  reasonWords(code) {
    return this.registry.reason(code)?.text ?? CallModel.reasonText(code, this.strings);
  }

  joinRefused(error) {
    const reason = error instanceof CallsApiError ? error.reason : null;
    if (this.registry.retryInLobby(reason)) {
      // The call is full, or a pass or the server didn't work out: say so and let Join try again.
      this.backInLobby(this.reasonWords(reason));
      return;
    }
    if (CallModel.isWaiting(reason)) {
      // The safety rules: a mentor or a minor waits until a teacher (or a second adult) is in. Or a
      // teacher paused you, and you wait until one resumes you.
      this.waitIn(reason);
      return;
    }
    if (error instanceof CallsApiError && [401, 403, 404].includes(error.status) && reason !== 'calls_disabled') {
      this.refuse(error);
      return;
    }
    // Spring or Galène can't be reached right now: say so and let Join try again.
    this.backInLobby(this.reasonWords(reason ?? 'MEDIA_UNAVAILABLE'));
  }

  backInLobby(words) {
    this.lobby.setStatus(words);
    this.lobby.setBusy(false);
    this.state = 'lobby';
  }

  // Waiting: the lobby says why. A pause keeps Join off under the PAUSED banner, which says why (the
  // lobby doesn't say it again), until a teacher resumes you; a wait for a teacher keeps Join usable
  // (it asks again now).
  waitIn(reason) {
    this.waitingFor = reason;
    const paused = reason === 'PAUSED';
    this.lobby.setStatus(paused ? '' : this.reasonWords(reason));
    this.lobby.setBusy(false);
    this.lobby.setPaused(paused);
    this.view.banner('paused', paused ? { text: this.reasonWords('PAUSED'), tone: this.registry.reason('PAUSED')?.tone ?? 'warn' } : null, this.motion);
    this.view.setStatus(SUPERVISOR_WAITS.has(reason) ? 'waiting' : null);
    this.state = 'waiting';
    this.waitForChange();
  }

  // Every refused token shows as a red 403 line in the browser's console, so while someone waits
  // the page looks at the room instead (a 200), and asks for a token again only when someone has
  // come or gone, Spring can't say, or wait_looks_per_try looks have passed. While the room says a
  // teacher paused you, only a Resume lets you in, so it looks more often and asks only once the
  // room stops saying so.
  async waitForChange() {
    const wait = this.waits;
    const before = await this.lookAtRoom();
    if (this.destroyed || wait !== this.waits) return;
    let looks = 0;
    const next = (room) => this.timers.set(look, (room?.paused ? this.strings.pause_retry_seconds : this.strings.wait_retry_seconds) * 1000);
    const look = async () => {
      this.retry = null;
      const now = await this.lookAtRoom();
      if (this.destroyed || wait !== this.waits) return;
      if (now?.paused) {
        this.retry = next(now);
        return;
      }
      looks += 1;
      if (now === null || before === null || before.paused || now.count !== before.count || looks >= this.strings.wait_looks_per_try) {
        this.join();
        return;
      }
      this.retry = next(now);
    };
    this.retry = next(before);
  }

  // A join (pressed, or the watch's own) ends the watch before it.
  stopWaiting() {
    this.waits += 1;
    if (this.retry !== null) this.timers.clear(this.retry);
    this.retry = null;
  }

  // How many are in the call, and whether a teacher paused you; null when Spring can't say.
  async lookAtRoom() {
    try {
      const room = await this.api.get(this.room.id);
      return { count: room.participantCount, paused: room.paused === true };
    } catch {
      return null;
    }
  }

  async enter(token) {
    // The camera and microphone the lobby is still opening go with you, not after you.
    await this.lobby.ready;
    if (this.destroyed) return;
    const call = this.newCall(token, (event) => this.changed(call, event));
    this.connecting = call;
    try {
      await call.connect(token.url, token.group, token.token, this.lobby.tracks());
    } catch (error) {
      if (this.destroyed) return; // the page let go of the join
      if (error instanceof CallsApiError) {
        // Spring refused the mesh join itself: removed, paused, waiting for a teacher, or full.
        this.joinRefused(error);
        return;
      }
      console.warn('Calls: could not connect to the call', error);
      this.backInLobby(this.t.unavailable);
      return;
    } finally {
      this.connecting = null;
    }
    this.call = call;
    if (this.destroyed) {
      call.disconnect();
      return;
    }
    // A mentor or student let in after waiting for a teacher: the words first, then the preview
    // becomes their own tile (MOTION 5.7). Anyone else goes straight in.
    const admitted = SUPERVISOR_WAITS.has(this.waitingFor);
    this.waitingFor = null;
    if (admitted) {
      this.lobby.setStatus(this.t.admitted);
      this.motion?.Toasts.show(this.t.admitted);
      this.motion?.SoundCues.play('admit');
    }
    const goIn = () => this.startCall(call, token, admitted);
    if (admitted && this.motion) await this.motion.Motion.transition(goIn, { types: ['ocs-admit'] });
    else goIn();
  }

  // The lobby hands its tracks to the call and goes; the call's stage, toolbar, people and tools come.
  startCall(call, token, admitted = false) {
    const voice = this.lobby.voice();
    const speaker = this.lobby.speaker();
    this.lobby.handOver();
    this.closeLobby();
    this.view.banner('paused', null);
    this.media = this.isMesh(token) ? 'mesh' : 'galene';
    this.session = new CallSession({
      view: this.view,
      call,
      api: this.api,
      room: this.room,
      token,
      media: this.media,
      strings: this.strings,
      motion: this.motion,
      registry: this.registry,
      settings: this.settings,
      baseurl: this.baseurl,
      canShare: this.canShare,
      voice,
      importModule: this.importModule,
      context: this.panelContext(token),
      enterTiles: admitted,
      AudioContext: this.AudioContext,
      timers: this.timers,
      actions: {
        toggle: (device) => this.toggle(device),
        leave: () => this.leave(),
        moderate: (action, person) => this.moderate(action, person),
        endForAll: () => this.endForAll(),
        refused: (error) => this.problem(error),
      },
    }).start();
    this.view.inCall(true);
    this.useSpeaker(speaker);
    this.guard.live(true);
    this.guard.refresh();
    this.view.liveTitle(true);
    this.listenToNetwork(true);
    this.startedAt = this.now();
    this.most = 0;
    this.state = 'ready';
    // Spring may have sent you out while the page was still putting the call up.
    if (call.ended) {
      this.callEnded(call.ending);
      return;
    }
    this.redraw();
  }

  // What a panel gets (README.md, "Call panels"); the session adds the stage, state and relay.
  panelContext(token) {
    return {
      baseurl: this.baseurl,
      api: this.api,
      room: {
        id: this.room.id, canModerate: Boolean(token?.canModerate), media: token ? (this.isMesh(token) ? 'mesh' : 'galene') : (this.room.media ?? this.settings.media),
        purpose: this.room.purpose ?? null, contextType: this.room.contextType ?? null, contextKey: this.room.contextKey ?? null, title: this.room.title ?? null,
      },
      self: { identity: null, roles: [] },
      settings: this.settings,
      strings: this.strings,
      motion: this.motion,
      toasts: this.motion?.Toasts ?? null,
      links: {
        toChat: () => CallEnding.chatLink(this.context, this.baseurl),
        event: this.context.event,
        upcoming: this.upcomingUrl, // /events/upcoming.json, only when the Events system is built
        teams: this.teamsUrl, // /capstone/teams.json, only when the Capstone system is built
      },
      siteFetch: this.siteFetch,
      reason: (code) => this.registry.reason(code),
      origin: globalThis.location?.origin ?? null,
      records: this.records,
      reasonWords: (code) => this.reasonWords(code),
      state: null,
      relay: null,
      stage: null,
    };
  }

  // Sound goes to the speaker picked in the lobby, where the browser can choose one (setSinkId).
  useSpeaker(deviceId) {
    this.speakerWatch?.disconnect();
    if (!deviceId) return;
    const apply = () => this.sink.querySelectorAll('audio').forEach((audio) => audio.setSinkId?.(deviceId).catch?.(() => {}));
    apply();
    if (typeof this.MutationObserver !== 'function') return;
    this.speakerWatch = new this.MutationObserver(apply);
    this.speakerWatch.observe(this.sink, { childList: true });
  }

  // The browser lost its network: a banner until it is back, then one toast.
  listenToNetwork(on) {
    const target = this.windowTarget;
    if (!target?.addEventListener) return;
    if (on && !this.onOffline) {
      this.onOffline = () => {
        if (this.state === 'ready') this.view.banner('reconnecting', { text: this.t.reconnecting, tone: 'warn' });
      };
      this.onOnline = () => {
        if (!this.view.banners.has('reconnecting')) return;
        this.view.banner('reconnecting', null, this.motion);
        if (this.state === 'ready') this.motion?.Toasts.show(this.t.back_in);
      };
      target.addEventListener('offline', this.onOffline);
      target.addEventListener('online', this.onOnline);
    }
    if (!on && this.onOffline) {
      target.removeEventListener('offline', this.onOffline);
      target.removeEventListener('online', this.onOnline);
      this.onOffline = null;
      this.onOnline = null;
    }
  }

  // Whether the browsers carry this room's video themselves (Spring's calls.media=mesh).
  isMesh(token = null) {
    return (token?.media ?? this.room?.media) === 'mesh';
  }

  // The call for this pass: MeshRoom when the browsers carry the video, CallRoom on Galène.
  newCall(token, onChange) {
    const shared = { devices: this.devices, MediaStream: this.MediaStream, audioSink: this.sink, onChange };
    if (!this.isMesh(token)) return new CallRoom({ ServerConnection: this.ServerConnection, ...shared });
    return new MeshRoom({
      ...shared,
      api: this.api,
      callId: this.room.id,
      createSocket: this.createSocket,
      socketURI: this.config.javaWebSocketURI ?? this.config.javaURI,
      RTCPeerConnection: this.RTCPeerConnection,
      iceServers: Array.isArray(token.iceServers) ? token.iceServers : [],
      ...(this.meshTimers ? { timers: this.meshTimers } : {}),
    });
  }

  // A call's events; one that ends while still connecting is enter()'s to handle.
  changed(call, event) {
    if (this.destroyed || (call !== this.call && call !== this.connecting)) return;
    if (event.type === 'disconnected') {
      if (call === this.call) this.callEnded(event);
      return;
    }
    if (event.type === 'device') this.notice('error', CallDom.callout(this.t.device_failed));
    this.redraw();
  }

  // Sent out to wait (a teacher's pause, or the safety rules) goes back to the lobby; anything else ends the call here.
  callEnded({ reason, why = null }) {
    if (reason === 'waiting') {
      this.backToLobby(why);
      return;
    }
    this.ended(reason);
  }

  // The lobby again, with your camera and microphone as you had them, saying why and waiting to go back in.
  backToLobby(why) {
    const had = this.call.sending();
    this.teardownCall();
    this.call = null;
    this.notice('audio', null);
    this.notice('error', null);
    this.openLobby(had);
    this.waitIn(why);
  }

  redraw() {
    if (!this.session || !this.call) return;
    const snapshot = this.call.snapshot();
    const self = snapshot.people.find((person) => person.isSelf);
    if (!self) return;
    this.session.redraw();
    this.most = Math.max(this.most, snapshot.people.length);
    this.view.setStatus(snapshot.supervisorPresent ? 'teacher' : 'live');
    this.sharingChanged(Boolean(self.screen));
    if (snapshot.audioBlocked && !this.notices.has('audio')) this.notice('audio', this.soundNotice());
    if (!snapshot.audioBlocked) this.notice('audio', null);
  }

  // Sharing your screen says so once when it starts and once when it stops (from the toolbar or the browser's own bar).
  sharingChanged(sharing) {
    if (sharing === this.sharing) return;
    this.sharing = sharing;
    this.wake.hold(sharing); // the presenter's laptop stays awake
    this.motion?.Toasts.show(sharing ? this.t.sharing_started : this.t.sharing_stopped);
  }

  // Browsers hold back sound a page starts without a click; this is the click (AUTOPLAY_BLOCKED).
  soundNotice() {
    const reason = this.registry.reason('AUTOPLAY_BLOCKED');
    const callout = CallDom.callout(`${reason?.text ?? this.t.audio_blocked} `);
    const button = CallDom.button(reason?.action?.label ?? this.t.start_audio, 'ocs__btn small accent fill', { hook: 'start-audio' });
    // Stays pressable until the sound plays: redraw() takes the notice away once it does.
    button.addEventListener('click', () => {
      this.call?.startAudio().catch((error) => console.warn('Calls: the sound could not start', error));
    });
    callout.appendChild(button);
    return callout;
  }

  async toggle(device) {
    if (!this.call) return;
    const snapshot = this.call.snapshot();
    const self = snapshot.people.find((person) => person.isSelf);
    this.notice('error', null);
    const button = this.session?.controls?.[{ microphone: 'mic', camera: 'camera', screen: 'share' }[device]] ?? null;
    // Only a share waits on the browser long enough to show it is working.
    const restore = device === 'screen' && button && this.motion ? this.motion.Feedback.pending(button, this.t.share) : null;
    try {
      if (device === 'microphone') await this.call.setMicrophone(!self.micOn);
      if (device === 'camera') await this.call.setCamera(!self.cameraOn);
      if (device === 'screen') await this.call.setScreenShare(!self.screen);
    } catch (error) {
      console.warn(`Calls: the ${device} did not switch`, error);
      this.notice('error', CallDom.callout(device === 'screen' ? this.t.share_failed : this.t.device_failed));
    } finally {
      restore?.();
    }
    this.redraw();
  }

  // Leave asks first when a panel would lose something, such as minutes not yet posted
  // (CallPanelHost.beforeLeave); Cancel keeps the call.
  async leave() {
    const question = this.session?.panels?.beforeLeave() ?? null;
    if (question && !(await this.confirm.ask(question))) return;
    this.call?.disconnect();
  }

  // A refusal from the room's relay (too fast, not allowed): its reason file's line, as an alert toast.
  problem(error) {
    const reason = error instanceof CallsApiError ? error.reason : null;
    const words = this.reasonWords(reason);
    if (this.motion) this.motion.Toasts.show(words, { tone: 'bad' });
    else this.notice('error', CallDom.callout(words));
  }

  async moderate(action, person) {
    this.notice('error', null);
    if (action === 'remove') {
      const sure = await this.confirm.ask({
        title: CallModel.format(this.t.remove_title, { name: person.name }), text: this.t.remove_text, confirm: this.t.remove,
      });
      if (!sure) return;
    }
    try {
      await this.api[action](this.room.id, person.identity);
    } catch (error) {
      const reason = error instanceof CallsApiError ? error.reason : null;
      // 409 WAITING_FOR_SUPERVISOR on Resume is about the other person: the rules keep them paused.
      const words = action === 'resume' && CallModel.isWaiting(reason) ? this.t.stays_paused : CallModel.reasonText(reason, this.strings);
      this.notice('error', CallDom.callout(words));
    }
  }

  async endForAll() {
    const sure = await this.confirm.ask({ title: this.t.end_title, text: this.t.end_text, confirm: this.t.end_for_all });
    if (!sure) return;
    try {
      await this.api.end(this.room.id);
    } catch (error) {
      this.notice('error', CallDom.callout(CallModel.reasonText(error instanceof CallsApiError ? error.reason : null, this.strings)));
    }
  }

  // The call is over for this page: say why, how long and how many, keep the chat, and offer the way on.
  ended(reason) {
    const endedAt = this.now();
    this.teardownCall();
    this.notices.forEach((callout) => callout.remove());
    this.notices.clear();
    const removed = reason === 'removed';
    const parts = CallEnding.nodes({
      strings: this.strings,
      reason,
      words: removed ? this.reasonWords('REMOVED') : null,
      chatLabel: removed ? this.registry.reason('REMOVED')?.action?.label ?? null : null,
      search: this.search,
      startedAt: this.startedAt,
      endedAt,
      people: this.most,
      context: this.context,
      baseurl: this.baseurl,
    });
    this.main.replaceChildren(...parts);
    this.state = 'ended';
    // A capstone team's room, from /capstone/teams.json, joins the links when it answers.
    CallEnding.teamRoom({ teamsUrl: this.teamsUrl, room: this.room, fetch: this.siteFetch }).then((url) => {
      if (!url || this.destroyed || this.state !== 'ended') return;
      const row = this.main.querySelector('[data-call="ended-links"]');
      row?.appendChild(CallDom.link(this.t.team_room, `${this.baseurl}${url}`, 'ocs__btn', 'team-room'));
    });
  }

  teardownCall() {
    this.confirm?.close(false);
    this.session?.destroy();
    this.session = null;
    this.speakerWatch?.disconnect();
    this.speakerWatch = null;
    this.guard?.live(false);
    this.view?.liveTitle(false);
    this.view?.banner('reconnecting', null);
    this.view?.inCall(false);
    this.view?.setStatus(null);
    this.listenToNetwork(false);
    this.sharing = false;
    this.wake.hold(false);
    this.setUnread(0);
  }

  // Why the room or the token was refused, as the page's only content.
  refuse(error) {
    const status = error instanceof CallsApiError ? error.status : 0;
    const reason = error instanceof CallsApiError ? error.reason : null;
    if (status === 401) {
      this.stop('signed-out', CallDom.callout(this.t.signed_out), CallDom.links(CallDom.link(this.t.sign_in, `${this.baseurl}/login`)));
      return;
    }
    if ((status === 403 || status === 404 || status === 400) && reason !== 'calls_disabled') {
      this.stop('refused', CallDom.callout(this.reasonWords(reason)));
      return;
    }
    this.stop('unavailable', CallDom.callout(this.t.unavailable), CallDom.links(CallDom.link(this.t.try_again, this.search || '?')));
  }

  stop(state, ...nodes) {
    this.closeLobby();
    this.chat?.destroy();
    this.chat = null;
    this.root.replaceChildren(CallView.plain(this.strings, ...nodes));
    this.state = state;
  }

  // One callout per kind of notice ('audio', 'error'); null takes it away.
  notice(kind, callout) {
    const old = this.notices.get(kind);
    if (old) this.view?.dropNotice(old);
    this.notices.delete(kind);
    if (!callout || !this.view) return;
    this.notices.set(kind, callout);
    this.view.addNotice(callout);
  }
}
