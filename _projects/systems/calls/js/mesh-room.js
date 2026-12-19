// One call the browsers carry themselves (Spring's calls.media=mesh): your camera and microphone go
// straight to every other page in the call, one MeshPeer each, and Spring only passes the messages
// they need to find each other. It does the same job as CallRoom does on Galène, with the same
// methods and events, so the call page, lobby, stage, controls and people list work unchanged.
//
// Spring stays in charge of who is there: a page joins with its one-use pass (POST .../mesh/join),
// hears Spring on its own inbox on the chat socket (/topic/call-mesh/<inbox>: the room's people,
// who came and went, what each page sends, and being sent out), says it is still there every few
// seconds, and shows only the people Spring lists. A page joining calls everyone already there;
// they answer, so nobody is called before its inbox works (hello, below).
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { MeshPeer } from './mesh-peer.js';

const TOPIC = '/topic/call-mesh/';
// How Spring's reason for sending this page out reads, as in CallRoom.
const SENT_OUT = Object.freeze({ REMOVED: 'removed', ENDED: 'ended' });
// How long the page waits for its inbox to answer hello, and how often it asks.
const HELLO = Object.freeze({ every: 1000, tries: 5 });
// Heartbeats that may fail in a row (a network blip) before the page counts itself as out.
const MISSED_BEATS = 2;

const own = (object, key) => object !== null && typeof object === 'object' && Object.hasOwn(object, key);

/**
 * A mesh call. onChange({type}) fires with 'people', 'audio' and 'device' as CallRoom's does,
 * {type: 'reaction', identity, reaction} when someone (you too) reacts, and last of all {type: 'disconnected', reason, why}, reason being 'left', 'lost', 'removed', 'ended'
 * or 'waiting'.
 */
export class MeshRoom {
  // A remote microphone counts as talking above this level (0 to 1), and stops 700 ms after it drops.
  static SPEAKING = Object.freeze({ every: 200, level: 0.04, holdMs: 700 });

  /** A mesh call carries raised hands and reactions (through Spring); CallRoom on Galène doesn't. */
  get canReact() {
    return true;
  }

  constructor({
    api, callId, createSocket, socketURI, RTCPeerConnection, iceServers = [], devices, MediaStream, audioSink,
    onChange, now = () => Date.now(),
    timers = { every: (fn, ms) => setInterval(fn, ms), stop: (id) => clearInterval(id), set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) },
    windowTarget = globalThis.window ?? null,
  }) {
    this.api = api;
    this.callId = callId;
    this.createSocket = createSocket;
    this.socketURI = socketURI;
    this.RTCPeerConnection = RTCPeerConnection;
    this.iceServers = iceServers;
    this.devices = devices;
    this.MediaStream = MediaStream;
    this.audioSink = audioSink;
    this.onChange = onChange;
    this.now = now;
    this.timers = timers;
    this.windowTarget = windowTarget;
    this.socket = null;
    this.connection = null;
    this.identity = null;
    this.listed = {}; // the room's people, as Spring last set them
    this.pages = new Map(); // another page's connection -> {identity, state}
    this.peers = new Map(); // another page's connection -> its MeshPeer
    this.tracks = { audio: null, video: null };
    this.camera = null; // the stream your camera and microphone go in
    this.screen = null; // your shared screen's stream
    this.hand = false; // whether your hand is raised
    this.handSince = new Map(); // a connection (yours too) -> when this page saw its hand go up
    this.busy = new Set();
    this.audioElements = new Map(); // a stream from someone -> its <audio> in the sink
    this.audioBlocked = false;
    this.speakers = new Map(); // a connection -> when it was last heard
    this.outbox = Promise.resolve(); // signals go to Spring one at a time, so they arrive in order
    this.heartbeat = null;
    this.speaking = null;
    this.missedBeats = 0;
    this.helloWaiter = null;
    this.connected = false;
    this.leaving = false;
    this.ended = false;
    this.ending = null;
    this.onPageHide = () => this.leaveQuietly();
  }

  /**
   * Joins with Spring's pass, then calls everyone already in the call with the lobby's tracks
   * (either may be null). Rejects with Spring's CallsApiError when the join is refused (its reason
   * says why), or an Error when the chat socket can't be reached.
   */
  async connect(url, group, token, { audio = null, video = null } = {}) {
    this.socket = this.createSocket(this.socketURI, { onClose: () => this.lost() });
    if (!(await this.socket.connect())) {
      this.socket = null;
      throw new Error('Could not reach the call server');
    }
    let joined;
    try {
      joined = await this.api.meshJoin(this.callId, token);
    } catch (error) {
      this.socket?.disconnect();
      this.socket = null;
      throw error;
    }
    this.connection = joined.connection;
    if (this.ended) {
      // The page let go of the join while it was on its way: leave the call it just got into.
      this.api.meshLeave(this.callId, this.connection).catch(() => {});
      throw new Error('The join was abandoned');
    }
    this.identity = joined.identity;
    this.listed = MeshRoom.peopleIn(joined.people);
    this.socket.follow(`${TOPIC}${joined.inbox}`, (frame) => this.frame(frame));
    try {
      await this.sayHello();
      if (this.ended) throw new Error('The join was abandoned');
    } catch (error) {
      this.api.meshLeave(this.callId, this.connection).catch(() => {});
      this.socket?.disconnect();
      this.socket = null;
      throw error;
    }
    this.start(audio, video, joined);
    this.connected = true;
    this.changed('people');
  }

  /** Turns the microphone on or off: mutes it at once, or asks the browser for one the lobby didn't have. */
  async setMicrophone(on) {
    if (this.busy.has('audio')) return;
    if (!this.tracks.audio && on) {
      const track = await this.ask('audio');
      if (!track) return;
      this.tracks.audio = track;
      this.camera.addTrack(track);
      this.sendTracks();
    } else if (this.tracks.audio) {
      this.tracks.audio.enabled = on;
    }
    this.tellState();
    this.changed('people');
  }

  /** Turns the camera on or off; rejects if the browser won't allow it. */
  async setCamera(on) {
    if (this.busy.has('video') || on === Boolean(this.tracks.video)) return;
    if (on) {
      const track = await this.ask('video');
      if (!track) return;
      this.tracks.video = track;
      this.camera.addTrack(track);
    } else {
      this.camera.removeTrack(this.tracks.video);
      this.tracks.video.stop(); // the camera's light goes off
      this.tracks.video = null;
    }
    this.sendTracks();
    this.tellState();
    this.changed('people');
  }

  /** Starts or stops sharing a screen; rejects if the person cancels the browser's picker. */
  async setScreenShare(on) {
    if (!on) {
      this.stopScreen();
      return;
    }
    if (this.screen || this.busy.has('screen')) return;
    this.busy.add('screen');
    try {
      const tracks = (await this.devices.getDisplayMedia(CallModel.SCREEN)).getVideoTracks();
      if (this.ended) {
        tracks.forEach((track) => track.stop());
        return;
      }
      // The browser's own Stop sharing bar ends the track. 'detail' keeps text sharp: the browser
      // lowers the frame rate before the resolution when the network is slow.
      tracks.forEach((track) => {
        track.onended = () => this.stopScreen();
        if ('contentHint' in track) track.contentHint = 'detail';
      });
      this.screen = new this.MediaStream(tracks);
      this.sendTracks();
      this.tellState();
      this.changed('people');
    } finally {
      this.busy.delete('screen');
    }
  }

  /** Raises or lowers your hand. */
  setHand(on) {
    if (this.ended || this.hand === Boolean(on)) return;
    this.hand = Boolean(on);
    this.noteHand(this.connection, this.hand);
    this.tellState();
    this.changed('people');
  }

  /** Sends a reaction (a key of data/calls.yml's reactions) for everyone to see on your tile. */
  async react(reaction) {
    if (this.ended || !this.connection) return;
    this.changed('reaction', { identity: this.identity, reaction });
    await this.api.meshReact(this.callId, this.connection, reaction);
  }

  /** Plays the call's sound after the browser held it back; call it from a click. */
  async startAudio() {
    await Promise.all([...this.audioElements.values()].map((element) => element.play()));
    this.setBlocked(false);
  }

  /** Who is in the call and what they send, in the shape CallRoom.snapshot gives. */
  snapshot() {
    if (!this.connected && !this.ended) return { people: [], paused: [], screens: [], audioBlocked: false };
    const people = [this.selfView(), ...this.othersInCall()];
    return {
      people,
      paused: this.pausedPeople(),
      screens: people.filter((person) => person.screen)
        .map((person) => ({ identity: person.identity, name: person.name, isSelf: person.isSelf, stream: person.screen })),
      audioBlocked: this.audioBlocked,
    };
  }

  /** What you were sending, so a lobby you are sent back to can open the same again. */
  sending() {
    return { audio: Boolean(this.tracks.audio?.enabled), video: Boolean(this.tracks.video) };
  }

  /** Leaves the call (Leave, or the page going away). */
  async disconnect() {
    if (this.ended) return;
    this.leaving = true;
    if (this.connection) this.api.meshLeave(this.callId, this.connection).catch(() => {});
    this.finish({ reason: 'left', why: null });
  }

  /** The room's people from a join or a people frame, or none. */
  static peopleIn(people) {
    return people !== null && typeof people === 'object' && !Array.isArray(people) ? people : {};
  }

  // ---- Joining ----

  // Spring answers hello on the page's inbox; until it does, the subscription may not be in place.
  sayHello() {
    return new Promise((resolve, reject) => {
      let tries = 0;
      let timer = null;
      const ask = () => {
        if (tries >= HELLO.tries) {
          this.helloWaiter = null;
          reject(new Error('The call server did not answer'));
          return;
        }
        tries += 1;
        this.api.meshHello(this.callId, this.connection).catch(() => {});
        timer = this.timers.set(ask, HELLO.every);
      };
      this.helloWaiter = () => {
        this.timers.clear(timer);
        this.helloWaiter = null;
        resolve();
      };
      ask();
    });
  }

  // In the call: your camera stream, everyone already there called, and the heartbeat and speaker watch started.
  start(audio, video, joined) {
    this.tracks = { audio, video };
    this.camera = new this.MediaStream([audio, video].filter(Boolean));
    (joined.peers ?? []).forEach((peer) => {
      if (typeof peer?.connection !== 'string' || typeof peer.identity !== 'string') return;
      const state = MeshRoom.stateOf(peer.state);
      this.pages.set(peer.connection, { identity: peer.identity, state });
      this.noteHand(peer.connection, state.hand);
      this.peerFor(peer.connection, peer.identity).call(this.wanted());
    });
    this.tellState();
    const every = Math.max(2, Number(joined.heartbeatSeconds) || 10) * 1000;
    this.heartbeat = this.timers.every(() => this.beat(), every);
    this.speaking = this.timers.every(() => this.listen(), MeshRoom.SPEAKING.every);
    this.windowTarget?.addEventListener?.('pagehide', this.onPageHide);
  }

  // ---- What Spring sends ----

  frame(frame) {
    if (this.ended || !frame || typeof frame.type !== 'string') return;
    switch (frame.type) {
      case 'hello':
        this.helloWaiter?.();
        return;
      case 'people':
        this.listed = MeshRoom.peopleIn(frame.people);
        break;
      case 'peer-joined':
        if (typeof frame.connection === 'string' && typeof frame.identity === 'string') {
          const state = MeshRoom.stateOf(frame.state);
          this.pages.set(frame.connection, { identity: frame.identity, state });
          this.noteHand(frame.connection, state.hand);
        }
        break;
      case 'peer-left':
        this.forget(frame.connection);
        break;
      case 'state':
        if (this.pages.has(frame.connection)) {
          const state = MeshRoom.stateOf(frame.state);
          this.pages.get(frame.connection).state = state;
          this.noteHand(frame.connection, state.hand);
        }
        break;
      case 'reaction':
        if (this.pages.has(frame.connection) && typeof frame.reaction === 'string') {
          this.changed('reaction', { identity: this.pages.get(frame.connection).identity, reaction: frame.reaction });
        }
        return;
      case 'signal':
        this.signalled(frame);
        return;
      case 'kicked':
        this.finish(this.endingFor(typeof frame.reason === 'string' ? frame.reason : null));
        return;
      default:
        return;
    }
    this.changed('people');
  }

  // An offer, answer or candidate from another page; the first offer from a newcomer makes its peer.
  signalled({ from, identity, signal }) {
    if (typeof from !== 'string' || from === this.connection || !signal || typeof signal !== 'object') return;
    if (!this.pages.has(from) && typeof identity === 'string') this.pages.set(from, { identity, state: MeshRoom.stateOf(null) });
    const page = this.pages.get(from);
    if (!page) return;
    let peer = this.peers.get(from);
    if (!peer) {
      peer = this.peerFor(from, page.identity);
      peer.wanted = this.wanted(); // sent with the answer (MeshPeer.receive)
    }
    peer.receive(signal);
  }

  peerFor(connection, identity) {
    const peer = new MeshPeer({
      id: connection,
      identity,
      polite: this.connection < connection,
      RTCPeerConnection: this.RTCPeerConnection,
      iceServers: this.iceServers,
      send: (signal) => this.signal(connection, signal),
      onChange: () => {
        this.playFrom(peer);
        this.changed('people');
      },
    });
    this.peers.set(connection, peer);
    return peer;
  }

  // Passes a signal to Spring, one after another so the other page gets them in order.
  signal(to, signal) {
    this.outbox = this.outbox
      .then(() => (this.ended ? null : this.api.meshSignal(this.callId, this.connection, to, signal)))
      .catch((error) => {
        if (!this.ended) console.warn('Calls: a connection message could not be sent', error);
      });
  }

  forget(connection) {
    const peer = this.peers.get(connection);
    if (peer) {
      peer.streams.forEach((stream) => this.silence(stream));
      peer.close();
    }
    this.peers.delete(connection);
    this.pages.delete(connection);
    this.speakers.delete(connection);
    this.handSince.delete(connection);
  }

  // ---- What this page sends ----

  wanted() {
    const list = [];
    if (this.tracks.audio) list.push({ track: this.tracks.audio, stream: this.camera });
    if (this.tracks.video) list.push({ track: this.tracks.video, stream: this.camera });
    this.screen?.getVideoTracks().forEach((track) => list.push({ track, stream: this.screen }));
    return list;
  }

  sendTracks() {
    const wanted = this.wanted();
    this.peers.forEach((peer) => peer.setTracks(wanted));
  }

  // Tells the others whether you are muted and which of your streams is the camera and which the screen.
  tellState() {
    if (!this.connection || this.ended) return;
    this.api.meshState(this.callId, {
      connection: this.connection,
      muted: !this.tracks.audio?.enabled,
      camera: this.tracks.video ? this.camera.id : null,
      screen: this.screen?.id ?? null,
      hand: this.hand,
    }).catch((error) => console.warn('Calls: the call could not be told what you are sending', error));
  }

  stopScreen() {
    const screen = this.screen;
    if (!screen) return;
    this.screen = null;
    MeshRoom.stopTracks(screen.getTracks());
    this.sendTracks();
    this.tellState();
    this.changed('people');
  }

  // When each hand went up, so the people list can show raised hands in the order they were raised.
  noteHand(connection, up) {
    if (!up) this.handSince.delete(connection);
    else if (!this.handSince.has(connection)) this.handSince.set(connection, this.now());
  }

  static stopTracks(tracks) {
    tracks.forEach((track) => {
      track.onended = null;
      track.stop();
    });
  }

  // A camera or microphone from the browser, or null if the call ended while it was asked.
  async ask(kind) {
    this.busy.add(kind);
    try {
      const stream = await this.devices.getUserMedia(kind === 'audio' ? { audio: true } : { video: CallModel.CAMERA });
      const [track] = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
      if (!track) throw new Error(`The browser gave no ${kind === 'audio' ? 'microphone' : 'camera'}`);
      if (!this.ended) return track;
      track.stop();
      return null;
    } finally {
      this.busy.delete(kind);
    }
  }

  // ---- Staying in the call ----

  async beat() {
    if (this.ended) return;
    try {
      await this.api.meshBeat(this.callId, this.connection);
      this.missedBeats = 0;
    } catch (error) {
      // 404: Spring no longer has this page in the call (it restarted, or the page went quiet too long).
      if (error?.status === 404 || ++this.missedBeats > MISSED_BEATS) this.lost();
    }
  }

  // Sent out quietly as the tab closes: fetch's keepalive lets the leave finish after the page is gone.
  leaveQuietly() {
    if (this.ended || !this.connection) return;
    this.api.meshLeave(this.callId, this.connection, { keepalive: true }).catch(() => {});
  }

  lost() {
    if (this.connected && !this.ended) this.finish({ reason: 'lost', why: null });
  }

  // ---- Sound and who is talking ----

  // Their sound plays from an <audio> in the sink; every <video> on the page is muted.
  playFrom(peer) {
    peer.streams.forEach((stream) => {
      if (this.audioElements.has(stream) || stream.getAudioTracks().length === 0) return;
      const element = CallDom.el('audio', '', { attrs: { autoplay: '' } });
      element.srcObject = stream;
      this.audioSink.appendChild(element);
      this.audioElements.set(stream, element);
      element.play?.()?.catch?.((error) => {
        if (error?.name === 'NotAllowedError') this.setBlocked(true);
        else if (!this.ended) console.warn('Calls: someone\'s sound could not play', error);
      });
    });
  }

  silence(stream) {
    const element = this.audioElements.get(stream);
    if (!element) return;
    element.srcObject = null;
    element.remove();
    this.audioElements.delete(stream);
  }

  setBlocked(blocked) {
    if (this.audioBlocked === blocked) return;
    this.audioBlocked = blocked;
    this.changed('audio');
  }

  // Reads each connection's incoming sound level, which the browser keeps for every receiver.
  listen() {
    if (this.ended) return;
    const now = this.now();
    let changed = false;
    this.peers.forEach((peer, connection) => {
      const level = (peer.pc.getReceivers?.() ?? [])
        .filter((receiver) => receiver.track?.kind === 'audio')
        .map((receiver) => receiver.getSynchronizationSources?.()?.[0]?.audioLevel ?? 0)
        .reduce((a, b) => Math.max(a, b), 0);
      const was = this.speakers.has(connection);
      if (level > MeshRoom.SPEAKING.level) this.speakers.set(connection, now);
      else if (was && now - this.speakers.get(connection) > MeshRoom.SPEAKING.holdMs) this.speakers.delete(connection);
      changed ||= was !== this.speakers.has(connection);
    });
    if (changed) this.changed('people');
  }

  // ---- The snapshot's pieces ----

  entry(identity) {
    const entry = own(this.listed, identity) ? this.listed[identity] : null;
    if (entry === null || typeof entry !== 'object') return null;
    return {
      name: typeof entry.name === 'string' ? entry.name : '',
      roles: Array.isArray(entry.roles) ? entry.roles.filter((role) => typeof role === 'string') : [],
      paused: entry.paused === true,
    };
  }

  selfView() {
    const entry = this.entry(this.identity);
    const cameraOn = Boolean(this.tracks.video);
    return {
      identity: this.identity,
      name: entry?.name ?? '',
      roles: entry?.roles ?? [],
      isSelf: true,
      speaking: false,
      micOn: Boolean(this.tracks.audio?.enabled),
      cameraOn,
      camera: cameraOn ? this.camera : null,
      screen: this.screen,
      hand: this.hand,
      handSince: this.handSince.get(this.connection) ?? null,
      paused: false,
    };
  }

  // Everyone else Spring lists as in the call, once each: someone in two tabs shows by the tab with a camera.
  othersInCall() {
    const byIdentity = new Map();
    this.pages.forEach((page, connection) => {
      if (page.identity === this.identity) return; // you, in another tab
      const entry = this.entry(page.identity);
      if (!entry || entry.paused) return;
      const view = this.otherView(connection, page, entry);
      const seen = byIdentity.get(view.identity);
      if (!seen || (!seen.camera && view.camera)) byIdentity.set(view.identity, view);
    });
    return [...byIdentity.values()];
  }

  otherView(connection, page, entry) {
    const streams = this.peers.get(connection)?.streams ?? new Map();
    const withVideo = (id) => {
      const stream = id ? streams.get(id) : null;
      return stream && stream.getVideoTracks().some((track) => track.readyState !== 'ended') ? stream : null;
    };
    const voice = [...streams.values()].find((stream) => stream.id !== page.state.screen && stream.getAudioTracks().length > 0);
    const camera = withVideo(page.state.camera);
    return {
      identity: page.identity,
      name: entry.name,
      roles: entry.roles,
      isSelf: false,
      speaking: this.speakers.has(connection),
      micOn: Boolean(voice) && page.state.muted !== true,
      cameraOn: Boolean(camera),
      camera,
      screen: withVideo(page.state.screen),
      hand: page.state.hand,
      handSince: this.handSince.get(connection) ?? null,
      paused: false,
    };
  }

  pausedPeople() {
    return Object.keys(this.listed)
      .filter((identity) => identity !== this.identity)
      .map((identity) => [identity, this.entry(identity)])
      .filter(([, entry]) => entry?.paused)
      .map(([identity, entry]) => ({ identity, name: entry.name, roles: entry.roles, isSelf: false, paused: true }));
  }

  static stateOf(state) {
    const id = (value) => (typeof value === 'string' && value ? value : null);
    return { muted: state?.muted === true, camera: id(state?.camera), screen: id(state?.screen), hand: state?.hand === true };
  }

  // ---- The end ----

  endingFor(kick) {
    if (this.leaving) return { reason: 'left', why: null };
    if (kick && own(SENT_OUT, kick)) return { reason: SENT_OUT[kick], why: kick };
    if (kick && CallModel.isWaiting(kick)) return { reason: 'waiting', why: kick };
    return { reason: 'lost', why: kick };
  }

  // The end of the call, once, however it ended: no peers, timers, tracks or sound left behind.
  finish(ending) {
    if (this.ended) return;
    this.ended = true;
    this.ending = ending;
    if (this.heartbeat !== null) this.timers.stop(this.heartbeat);
    if (this.speaking !== null) this.timers.stop(this.speaking);
    this.windowTarget?.removeEventListener?.('pagehide', this.onPageHide);
    [...this.peers.keys()].forEach((connection) => this.forget(connection));
    [...this.audioElements.keys()].forEach((stream) => this.silence(stream));
    if (this.screen) MeshRoom.stopTracks(this.screen.getTracks());
    this.screen = null;
    [this.tracks.audio, this.tracks.video].forEach((track) => track?.stop());
    this.socket?.disconnect();
    this.socket = null;
    this.onChange({ type: 'disconnected', ...ending });
  }

  changed(type, details = {}) {
    if (!this.ended) this.onChange({ type, ...details });
  }
}
