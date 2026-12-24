// /calls/: the page a group's, DM's or course's call happens on. It asks Spring for the room the
// link names, shows the lobby, gets a pass (waiting, and asking again, while the safety
// rules say a teacher has to be there first or a teacher has paused you), then runs the call with
// the room's chat and people beside it. When Spring sends you out to wait, the page goes back to the
// lobby. The video goes one of two ways, as Spring says (the room's and the pass's media): straight
// between the browsers (MeshRoom, the default, which needs no other server) or through Galène
// (CallRoom). A Flask-only site sends nothing. The page script imports config.js, rich-text.js,
// Messages' conversation-embed.js and chat-socket.js with {{ site.baseurl }} and hands them in, so
// the modules here only import each other.
import { CallConfirm } from './call-confirm.js';
import { CallControls } from './call-controls.js';
import { CallDom } from './call-dom.js';
import { CallLobby } from './call-lobby.js';
import { CallModel } from './call-model.js';
import { CallPeople } from './call-people.js';
import { CallRoom } from './call-room.js';
import { CallStage } from './call-stage.js';
import { CallsApi, CallsApiError } from './calls-api.js';
import { GaleneScript } from './galene-script.js';
import { MeshRoom } from './mesh-room.js';

// Refused joins the page can try again from the lobby, rather than refusing the whole page.
const RETRY_IN_LOBBY = new Set(['ROOM_FULL', 'PASS_REJECTED', 'MEDIA_UNAVAILABLE', 'NETWORK']);

// Zoom's shortcuts, by the key's place on the keyboard (Alt changes the letter it types on a Mac).
const SHORTCUTS = Object.freeze({ KeyA: 'microphone', KeyV: 'camera', KeyS: 'screen', KeyY: 'hand' });
// How long "Ada raised their hand." stays up.
const HAND_NOTICE_MS = 6000;

// How each way a call ends reads, and whether Rejoin makes sense after it.
const ENDINGS = Object.freeze({
  left: { key: 'left', rejoin: true },
  lost: { key: 'disconnected', rejoin: true },
  removed: { key: 'removed', rejoin: false },
  ended: { key: 'ended', rejoin: false },
});

/**
 * const page = await CallPage.start({root, strings, config, richText, embed});
 * page.state is 'unavailable', 'no-room', 'signed-out', 'refused', 'lobby', 'waiting', 'ready'
 * or 'ended'; page.destroy() leaves the call and takes back everything the page started.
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
    now = () => Date.now(), keyTarget = globalThis.document ?? null,
  }) {
    this.root = root;
    this.strings = strings;
    this.t = strings.text;
    this.config = config;
    this.richText = richText;
    this.embed = embed;
    this.search = search;
    this.devices = navigator?.mediaDevices ?? null;
    this.canShare = typeof this.devices?.getDisplayMedia === 'function';
    this.MediaStream = MediaStream;
    this.timers = timers;
    this.api = config.springEnabled === false ? null : new CallsApi({ javaURI: config.javaURI, fetchOptions: config.fetchOptions, fetch });
    this.baseurl = String(config.baseurl ?? '').replace(/\/+$/, '');
    this.loadGalene = loadGalene ?? (() => GaleneScript.load(this.baseurl));
    this.createSocket = createSocket; // Messages' createChatSocket, for a mesh call's messages from Spring
    this.RTCPeerConnection = RTCPeerConnection;
    this.meshTimers = meshTimers;
    this.now = now;
    this.keyTarget = keyTarget;
    this.onKey = (event) => this.shortcut(event);
    this.ticking = null; // the call timer's next tick
    this.hands = new Set(); // whose hands were up at the last redraw, to say who just raised one
    this.handNotice = null;
    this.state = 'loading';
    this.notices = new Map(); // kind -> its callout
    this.retry = null;
    this.waits = 0; // numbers each watch on the room while waiting, so only the newest one acts
    this.joining = false;
    this.connecting = null; // the call whose connection is on its way
    this.destroyed = false;
  }

  async begin() {
    // A Flask-only site (spring: false in _config.yml) never calls Spring.
    if (!this.api) return this.stop('unavailable', CallDom.callout(this.t.turned_off));
    this.context = CallModel.contextFromQuery(new URLSearchParams(this.search));
    if (!this.context) return this.stop('no-room', CallDom.callout(this.t.no_room), this.links(CallDom.link(this.t.to_messages, `${this.baseurl}/dm`)));
    this.root.replaceChildren(CallDom.callout(this.t.loading));
    try {
      this.room = await this.api.open(this.context);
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

  // The lobby asks for the camera and microphone; wants is what you had on in a call you were sent out of.
  openLobby(wants = null) {
    this.lobby = new CallLobby({
      root: this.main,
      strings: this.strings,
      devices: this.devices,
      purpose: CallModel.purposeView(this.room.purpose ?? this.context.purpose, this.strings),
      wants,
      onJoin: () => this.join(),
    });
    return this.lobby.start();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopWaiting();
    this.confirm?.destroy();
    this.lobby?.destroy();
    this.lobby = null;
    this.teardownCall();
    this.connecting?.disconnect(); // a join still on its way
    this.call?.disconnect();
    this.chat?.destroy();
    this.chat = null;
    this.root.replaceChildren();
  }

  // The page: the room's name, notices, then the call (or lobby) beside its people and chat.
  layout() {
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h1', '', { text: CallModel.title(this.room, this.strings) }));
    const purpose = CallModel.purposeView(this.room.purpose, this.strings);
    if (purpose.key !== 'meeting') header.appendChild(CallDom.pill(purpose.label));
    this.noticeArea = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'notices' } });
    this.main = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'main' } });
    this.aside = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'aside' } });
    const split = CallDom.el('div', 'ocs__split ocs__split--aside-end');
    split.append(this.main, this.aside);
    // Everyone else's sound plays from here; it is a plain wrapper, so `hidden` holds.
    this.sink = CallDom.el('div', '', { attrs: { hidden: '', 'data-call': 'sound' } });
    const page = CallDom.el('section', 'ocs__stack');
    page.append(header, this.noticeArea, split, this.sink);
    this.root.replaceChildren(page);
    this.confirm = new CallConfirm({ root: this.root, strings: this.strings });
  }

  // A group's or DM's own chat, through Messages' embed; a course call has none.
  async mountChat() {
    const { contextType, contextKey } = this.context;
    if (contextType === 'COURSE' || !this.embed) return;
    const card = CallDom.el('div', 'ocs__card ocs__stack', { attrs: { 'data-call': 'chat' } });
    const holder = CallDom.el('div');
    card.append(CallDom.el('h2', 'ocs__section-title', { text: this.t.chat }), holder);
    this.aside.appendChild(card);
    // tall: the messages get the window's height beside the call, down to the message box.
    const options = { config: this.config, richText: this.richText, heading: '', tall: true };
    try {
      this.chat = contextType === 'GROUP'
        ? await this.embed.mountGroupChat(holder, { ...options, groupId: Number(contextKey) })
        : await this.embed.mountConversation(holder, { ...options, conversationId: Number(contextKey) });
    } catch (error) {
      console.warn('Calls: the chat beside the call could not open', error);
      card.remove();
    }
    if (this.destroyed) this.chat?.destroy();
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

  joinRefused(error) {
    const reason = error instanceof CallsApiError ? error.reason : null;
    if (RETRY_IN_LOBBY.has(reason)) {
      // The call is full, or a pass or the server didn't work out: say so and let Join try again.
      this.lobby.setStatus(reason === 'ROOM_FULL' ? this.t.room_full : CallModel.reasonText('MEDIA_UNAVAILABLE', this.strings));
      this.lobby.setBusy(false);
      this.state = 'lobby';
      return;
    }
    if (CallModel.isWaiting(reason)) {
      // The safety rules: a mentor or a minor waits until a teacher (or a second adult) is in. Or a
      // teacher paused you, and you wait until one resumes you.
      this.lobby.setStatus(CallModel.reasonText(reason, this.strings));
      // Nothing is in flight while waiting: the toggles and Join (which asks again now) stay usable.
      this.lobby.setBusy(false);
      this.state = 'waiting';
      this.waitForChange();
      return;
    }
    if (error instanceof CallsApiError && [401, 403, 404].includes(error.status) && reason !== 'calls_disabled') {
      this.refuse(error);
      return;
    }
    // Spring or Galène can't be reached right now: say so and let Join try again.
    this.lobby.setStatus(CallModel.reasonText(reason ?? 'MEDIA_UNAVAILABLE', this.strings));
    this.lobby.setBusy(false);
    this.state = 'lobby';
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
      this.lobby.setStatus(this.t.unavailable);
      this.lobby.setBusy(false);
      this.state = 'lobby';
      return;
    } finally {
      this.connecting = null;
    }
    this.call = call;
    if (this.destroyed) {
      call.disconnect();
      return;
    }
    this.lobby.handOver();
    this.lobby.destroy();
    this.lobby = null;
    this.controls = new CallControls({
      root: this.main,
      strings: this.strings,
      canShare: this.canShare,
      canReact: Boolean(call.canReact),
      onMic: () => this.toggle('microphone'),
      onCamera: () => this.toggle('camera'),
      onShare: () => this.toggle('screen'),
      onHand: () => this.toggle('hand'),
      onReact: (reaction) => this.react(reaction),
      onLeave: () => this.call?.disconnect(),
    });
    this.stage = new CallStage({ root: this.main, strings: this.strings, timers: this.timers, onStopShare: () => this.toggle('screen') });
    this.people = new CallPeople({
      root: this.aside,
      strings: this.strings,
      canModerate: Boolean(token.canModerate),
      onAction: (action, person) => this.moderate(action, person),
      onEnd: () => this.endForAll(),
    });
    // The card lands after the chat, which is already in the column: the chat comes first, so its
    // message box is on a laptop screen, and people below it.
    this.state = 'ready';
    this.hands = new Set();
    this.startTimer();
    this.keyTarget?.addEventListener?.('keydown', this.onKey);
    // Spring may have sent you out while the page was still putting the call up.
    if (call.ended) {
      this.callEnded(call.ending);
      return;
    }
    this.redraw();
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
    if (event.type === 'reaction') {
      this.stage?.react(event.identity, event.reaction);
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
    this.lobby.setStatus(CallModel.reasonText(why, this.strings));
    this.state = 'waiting';
    this.waitForChange();
  }

  redraw() {
    if (!this.stage || !this.call) return;
    const snapshot = this.call.snapshot();
    const self = snapshot.people.find((person) => person.isSelf);
    if (!self) return;
    this.controls.render({
      count: snapshot.people.length, micOn: self.micOn, cameraOn: self.cameraOn, sharing: Boolean(self.screen), hand: Boolean(self.hand),
    });
    this.sayRaisedHands(snapshot.people);
    this.stage.render(snapshot);
    this.people.render(snapshot);
    if (snapshot.audioBlocked && !this.notices.has('audio')) this.notice('audio', this.soundNotice());
    if (!snapshot.audioBlocked) this.notice('audio', null);
  }

  // Browsers hold back sound a page starts without a click; this is the click.
  soundNotice() {
    const callout = CallDom.callout(`${this.t.audio_blocked} `);
    const button = CallDom.button(this.t.start_audio, 'ocs__btn small accent fill', { hook: 'start-audio' });
    // Stays pressable until the sound plays: redraw() takes the notice away once it does.
    button.addEventListener('click', () => {
      this.call?.startAudio().catch((error) => console.warn('Calls: the sound could not start', error));
    });
    callout.appendChild(button);
    return callout;
  }

  async toggle(device) {
    if (!this.call || !this.stage) return;
    const snapshot = this.call.snapshot();
    const self = snapshot.people.find((person) => person.isSelf);
    if (!self) return;
    this.notice('error', null);
    if (device === 'hand') {
      if (this.call.canReact) this.call.setHand(!self.hand);
      this.redraw();
      return;
    }
    try {
      if (device === 'microphone') await this.call.setMicrophone(!self.micOn);
      if (device === 'camera') await this.call.setCamera(!self.cameraOn);
      if (device === 'screen') await this.call.setScreenShare(!self.screen);
    } catch (error) {
      console.warn(`Calls: the ${device} did not switch`, error);
      this.notice('error', CallDom.callout(device === 'screen' ? this.t.share_failed : this.t.device_failed));
    }
    this.redraw();
  }

  // A reaction shows on your own cell at once (the call's reaction event), and goes to the others.
  async react(reaction) {
    try {
      await this.call?.react(reaction);
    } catch (error) {
      console.warn('Calls: the reaction was not sent', error);
    }
  }

  // "Ada raised their hand." for a few seconds, for each hand that went up since the last redraw (not yours).
  sayRaisedHands(people) {
    const up = new Set(people.filter((person) => person.hand).map((person) => person.identity));
    const raised = people.filter((person) => person.hand && !person.isSelf && !this.hands.has(person.identity));
    this.hands = up;
    if (!raised.length) return;
    const text = raised.map((person) => CallModel.format(this.t.raised_hand, { name: person.name })).join(' ');
    this.notice('hand', CallDom.callout(`✋ ${text}`));
    if (this.handNotice !== null) this.timers.clear(this.handNotice);
    this.handNotice = this.timers.set(() => {
      this.handNotice = null;
      this.notice('hand', null);
    }, HAND_NOTICE_MS);
  }

  // How long you've been in this call, on the toolbar, every second.
  startTimer() {
    const since = this.now();
    const tick = () => {
      if (!this.controls) return;
      this.controls.tick(this.now() - since);
      this.ticking = this.timers.set(tick, 1000);
    };
    tick();
  }

  // Alt+A, Alt+V, Alt+S and Alt+Y, as in Zoom; never while typing (the chat beside the call).
  shortcut(event) {
    if (!event?.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(SHORTCUTS, event.code ?? '')) return;
    const target = event.target;
    if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName)) return;
    const device = SHORTCUTS[event.code];
    if (device === 'screen' && !this.canShare) return;
    if (device === 'hand' && !this.call?.canReact) return;
    event.preventDefault?.();
    this.toggle(device);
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

  // The call is over for this page: say why, keep the chat, offer Rejoin when coming back makes sense.
  ended(reason) {
    const ending = ENDINGS[reason] ?? ENDINGS.lost;
    this.teardownCall();
    this.notices.forEach((callout) => callout.remove());
    this.notices.clear();
    const parts = [CallDom.callout(this.t[ending.key])];
    if (ending.rejoin) parts.push(this.links(CallDom.link(this.t.rejoin, this.search || '?', 'ocs__btn accent fill', 'rejoin')));
    this.main.replaceChildren(...parts);
    this.state = 'ended';
  }

  teardownCall() {
    this.keyTarget?.removeEventListener?.('keydown', this.onKey);
    if (this.ticking !== null) this.timers.clear(this.ticking);
    this.ticking = null;
    if (this.handNotice !== null) this.timers.clear(this.handNotice);
    this.handNotice = null;
    this.notice('hand', null);
    this.confirm?.close(false);
    this.controls?.destroy();
    this.stage?.destroy();
    this.people?.destroy();
    this.controls = null;
    this.stage = null;
    this.people = null;
  }

  // Why the room or the token was refused, as the page's only content.
  refuse(error) {
    const status = error instanceof CallsApiError ? error.status : 0;
    const reason = error instanceof CallsApiError ? error.reason : null;
    if (status === 401) {
      this.stop('signed-out', CallDom.callout(this.t.signed_out), this.links(CallDom.link(this.t.sign_in, `${this.baseurl}/login`)));
      return;
    }
    if ((status === 403 || status === 404 || status === 400) && reason !== 'calls_disabled') {
      this.stop('refused', CallDom.callout(CallModel.reasonText(reason, this.strings)));
      return;
    }
    this.stop('unavailable', CallDom.callout(this.t.unavailable), this.links(CallDom.link(this.t.try_again, this.search || '?')));
  }

  stop(state, ...nodes) {
    this.lobby?.destroy();
    this.lobby = null;
    this.chat?.destroy();
    this.chat = null;
    this.root.replaceChildren(...nodes);
    this.state = state;
  }

  links(...children) {
    const row = CallDom.el('p', 'ocs__links');
    row.append(...children);
    return row;
  }

  // One callout per kind of notice ('audio', 'error'); null takes it away.
  notice(kind, callout) {
    this.notices.get(kind)?.remove();
    this.notices.delete(kind);
    if (!callout || !this.noticeArea) return;
    this.notices.set(kind, callout);
    this.noticeArea.appendChild(callout);
  }
}
