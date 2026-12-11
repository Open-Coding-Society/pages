// /calls/: the page a group's, DM's or course's call happens on. It asks Spring for the room the
// link names, shows the lobby, gets a pass for Galène (waiting, and asking again, while the safety
// rules say a teacher has to be there first or a teacher has paused you), then runs the call with
// the room's chat and people beside it. The chat is the one Spring writes the call's start and end
// into (the room's chat: the group's, the DM's, or a course's class group's), drawn by CallNotes.
// When Spring sends you out to wait, the page goes back to the lobby. A Flask-only site sends
// nothing. The page script imports config.js, rich-text.js and Messages' conversation-embed.js
// with {{ site.baseurl }} and hands them in, so the modules here only import each other.
import { CallConfirm } from './call-confirm.js';
import { CallControls } from './call-controls.js';
import { CallDom } from './call-dom.js';
import { CallLink } from './call-link.js';
import { CallLobby } from './call-lobby.js';
import { CallModel } from './call-model.js';
import { CallNotes } from './call-notes.js';
import { CallPeople } from './call-people.js';
import { CallRoom } from './call-room.js';
import { CallStage } from './call-stage.js';
import { CallsApi, CallsApiError } from './calls-api.js';
import { GaleneScript } from './galene-script.js';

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
      this.ServerConnection = await this.loadGalene();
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

  // The chat that keeps the call's record, through Messages' embed: Spring names it (room.chat),
  // and a Spring that doesn't gets a group's or DM's own chat. A course with no class group has none.
  async mountChat() {
    const own = this.context.contextType === 'COURSE' ? null : this.context;
    const { contextType, contextKey } = this.room.chat === undefined ? (own ?? {}) : (this.room.chat ?? {});
    if (!['GROUP', 'DM'].includes(contextType) || !this.embed) return;
    const card = CallDom.el('div', 'ocs__card ocs__stack', { attrs: { 'data-call': 'chat' } });
    const holder = CallDom.el('div');
    card.append(CallDom.el('h2', 'ocs__section-title', { text: this.t.chat }), holder);
    this.aside.appendChild(card);
    // You are on this call, so its start offers no Join here.
    const notes = new CallNotes({ strings: this.strings, baseurl: this.baseurl, join: false });
    const options = { config: this.config, richText: this.richText, heading: '', notes };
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
    const call = new CallRoom({
      ServerConnection: this.ServerConnection,
      devices: this.devices,
      MediaStream: this.MediaStream,
      audioSink: this.sink,
      onChange: (event) => this.changed(call, event),
    });
    this.connecting = call;
    try {
      await call.connect(token.url, token.group, token.token, this.lobby.tracks());
    } catch (error) {
      if (this.destroyed) return; // the page let go of the join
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
      onMic: () => this.toggle('microphone'),
      onCamera: () => this.toggle('camera'),
      onShare: () => this.toggle('screen'),
      onLeave: () => this.call?.disconnect(),
    });
    const canModerate = Boolean(token.canModerate);
    this.stage = new CallStage({
      root: this.main,
      strings: this.strings,
      canModerate,
      onDisplay: (screen) => this.moderate(screen.onDisplay ? 'hide' : 'show', screen),
    });
    this.people = new CallPeople({
      root: this.aside,
      strings: this.strings,
      canModerate,
      displayUrl: canModerate ? this.displayUrl() : null,
      onAction: (action, person) => this.moderate(action, person),
      onEnd: () => this.endForAll(),
    });
    this.aside.insertBefore(this.people.card, this.aside.firstChild);
    this.state = 'ready';
    // Spring may have sent you out while the page was still putting the call up.
    if (call.ended) {
      this.callEnded(call.ending);
      return;
    }
    this.redraw();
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
    this.lobby.setStatus(CallModel.reasonText(why, this.strings));
    this.state = 'waiting';
    this.waitForChange();
  }

  redraw() {
    if (!this.stage || !this.call) return;
    const snapshot = this.call.snapshot();
    const self = snapshot.people.find((person) => person.isSelf);
    if (!self) return;
    this.controls.render({ count: snapshot.people.length, micOn: self.micOn, cameraOn: self.cameraOn, sharing: Boolean(self.screen) });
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
    const snapshot = this.call.snapshot();
    const self = snapshot.people.find((person) => person.isSelf);
    this.notice('error', null);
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

  // The room display for this call's group or course; a DM call has none.
  displayUrl() {
    const place = { contextType: this.room.contextType ?? this.context.contextType, contextKey: this.room.contextKey ?? this.context.contextKey };
    return place.contextType === 'DM' ? null : CallLink.forDisplay(place, this.baseurl);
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
