// One call on Galène for the call page. It joins with Spring's pass, sends the lobby's camera and
// microphone as one stream, plays everyone else's sound from a hidden element the page owns, and
// turns protocol.js's callbacks into a few plain events the page redraws on. It is handed Galène's
// ServerConnection, the browser's media devices and MediaStream (fakes in the tests) instead of
// reading globals.
//
// Who someone is comes from Spring: it is the only operator in the room, and it sets the room's
// "people" (identity -> name, roles, paused), which Galène hands to every page. A connection Spring
// hasn't listed (its own, or someone it is sending out) shows nobody. A person's own data only says
// whether their microphone is muted.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { RoomEvents, RoomPeople } from './room-events.js';

// The camera and microphone go up as one stream, Galène's "camera". Turning the camera on or off
// sends a new stream under the same local id, which replaces the old one for everyone.
const CAMERA_ID = 'camera';

// How Spring's reason for sending this page out reads (CallModerationService, GaleneModerators).
// The waiting reasons (CallModel.isWaiting) send the page back to its lobby.
const SENT_OUT = Object.freeze({ REMOVED: 'removed', ENDED: 'ended' });

const CALLBACKS = Object.freeze(['onconnected', 'onjoined', 'onuser', 'ondownstream', 'onusermessage', 'onchat', 'onclose']);

const own = (object, key) => object !== null && typeof object === 'object' && Object.hasOwn(object, key);

/**
 * A call in progress. onChange({type}) fires with 'people' (someone came, went, talked or switched
 * something, or Spring changed the room's people), 'audio' (the browser held the sound back or let
 * it go), 'device' (the lobby's camera and microphone couldn't be sent) and, last of all,
 * {type: 'disconnected', reason, why}: reason is 'left', 'lost', 'removed', 'ended' or 'waiting',
 * and why is the reason Spring sent this page out with (PAUSED, WAITING_FOR_SUPERVISOR...) or null.
 */
export class CallRoom {
  // Galène's own client marks a speaker this way (galene.js's activity detection): it reads each
  // stream's audio energy every 200 ms, counts above 0.2 squared as talking, and stops 700 ms later.
  static SPEAKING = Object.freeze({ every: 200, energy: 0.04, holdMs: 700 });

  /**
   * share is a stream for a share-only connection (openShareOnly): it sends only that screen and
   * receives nothing.
   */
  constructor({ ServerConnection, devices, MediaStream, audioSink, onChange, now = () => Date.now(), share = null }) {
    this.ServerConnection = ServerConnection;
    this.devices = devices;
    this.MediaStream = MediaStream;
    this.audioSink = audioSink;
    this.onChange = onChange;
    this.now = now;
    this.sc = null;
    this.listed = {}; // the room's people, as Spring last set them
    this.tracks = { audio: null, video: null }; // what the camera stream sends
    this.camera = null; // that stream
    this.screen = null; // the screen share's stream
    this.busy = new Set(); // 'audio', 'video' or 'screen' while the browser is asked for it
    this.audioElements = new Map(); // a stream from someone -> its <audio> in the sink
    this.audioBlocked = false;
    this.speakers = new Map(); // a Galène id -> when they were last heard
    this.kickedWith = null;
    this.connected = false;
    this.leaving = false;
    this.ended = false;
    this.ending = null; // {reason, why} once the call is over
    this.events = new RoomEvents('CallRoom');
    this.share = share;
    this.shares = new Set(); // share-only connections this page opened
  }

  /** Listens to the room: 'state', 'people', 'relay', 'fast' or 'caption'; returns the way to stop. */
  on(event, fn) {
    return this.events.on(event, fn);
  }

  /**
   * Joins with Spring's pass (url, group and token from POST /api/calls/{id}/token), then sends the
   * lobby's tracks; either may be null. Rejects if Galène can't be reached or refuses the pass.
   */
  connect(url, group, token, { audio = null, video = null } = {}) {
    return new Promise((resolve, reject) => {
      const sc = new this.ServerConnection();
      this.sc = sc;
      // A join that never happened: let go of Galène and say why, without a 'disconnected'.
      const fail = (error) => {
        if (this.connected) return;
        this.unhook();
        sc.close();
        reject(error);
      };
      // Galène answers a join with "joined" and then adds you as a user; protocol.js can count your
      // streams only once you are one, so they go up then.
      const begin = () => {
        try {
          this.start(audio, video);
        } catch (error) {
          fail(error);
          return;
        }
        this.connected = true;
        resolve();
      };
      sc.onconnected = () => {
        sc.join(group, undefined, { type: 'token', token }).catch(fail);
      };
      sc.onjoined = (kind, joinedGroup, permissions, status, data, error, message) => {
        if (kind === 'fail') {
          fail(new Error(`Galène refused the pass: ${message || error || 'no reason given'}`));
          return;
        }
        if (kind === 'leave' && this.connected) {
          sc.close(); // Galène took the page out of the room; onclose ends the call
          return;
        }
        if (kind === 'join' || kind === 'change') this.roomData(data);
        this.changed('people');
      };
      sc.onuser = (id, kind) => {
        if (kind === 'add' && id === sc.id && !this.connected) begin();
        this.changed('people');
      };
      sc.ondownstream = (c) => this.receive(c);
      sc.onusermessage = (id, dest, username, time, privileged, kind, error, message) => {
        // Only an operator's message counts, and Spring is the room's only operator.
        if (kind === 'kicked' && privileged) this.kickedWith = typeof message === 'string' ? message : null;
        if (kind === 'ocs-relay' && privileged) {
          const relayed = RoomPeople.relayMessage(message);
          if (relayed) this.events.emit('relay', relayed);
        }
        if (kind === 'ocs-fast' && id !== sc.id) {
          const fast = RoomPeople.fastMessage(message, username);
          if (fast) this.events.emit('fast', fast);
        }
      };
      // The caption service writes chat lines of kind caption; pages never send them. Galène keeps
      // them in the group's chat history and replays them on join: history marks those. protocol.js
      // passes the sender's id (source) after the line's own id.
      sc.onchat = (id, source, dest, username, time, privileged, history, kind, message) => {
        if (kind === 'caption' && typeof message === 'string') this.events.emit('caption', { from: username, text: message, time, history: history === true });
      };
      sc.onclose = () => {
        if (!this.connected) {
          fail(new Error('Could not reach the call server'));
          return;
        }
        this.finish(this.endingFor(this.kickedWith));
      };
      sc.connect(url);
    });
  }

  /** Turns the microphone on or off: mutes it at once, or asks the browser for one the lobby didn't have. */
  async setMicrophone(on) {
    if (this.busy.has('audio')) return;
    if (!this.tracks.audio && on) {
      const track = await this.ask('audio');
      if (!track) return;
      this.tracks.audio = track;
      this.sendCamera();
    } else if (this.tracks.audio) {
      this.tracks.audio.enabled = on;
      if (on && !this.camera) this.sendCamera(); // Galène dropped the stream it went in
    }
    this.tellMuted(!on);
    this.changed('people');
  }

  /** Turns the camera on or off; rejects if the browser won't allow it. */
  async setCamera(on) {
    if (this.busy.has('video')) return;
    if (on === Boolean(this.tracks.video)) {
      // The camera is open but Galène dropped its stream: send it again.
      if (on && !this.camera) {
        this.sendCamera();
        this.changed('people');
      }
      return;
    }
    if (on) {
      const track = await this.ask('video');
      if (!track) return;
      this.tracks.video = track;
    } else {
      this.tracks.video.stop(); // the camera's light goes off
      this.tracks.video = null;
    }
    try {
      this.sendCamera();
    } catch (error) {
      if (on) {
        this.tracks.video.stop(); // it isn't being sent, so the camera's light goes off
        this.tracks.video = null;
      }
      throw error;
    }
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
      // Tab or system sound rides along where the browser offers it (Chrome, Edge); elsewhere it is picture only.
      const tracks = CallRoom.captureTracks(await this.devices.getDisplayMedia({ video: true, audio: true }));
      if (this.ended) {
        tracks.forEach((track) => track.stop());
        return;
      }
      // The browser's own Stop sharing bar ends the track.
      tracks.forEach((track) => { track.onended = () => this.stopScreen(); });
      try {
        this.screen = this.publish('screenshare', tracks);
      } catch (error) {
        CallRoom.stopTracks(tracks); // the browser stops sharing the screen
        throw error;
      }
      this.changed('people');
    } finally {
      this.busy.delete('screen');
    }
  }

  /**
   * Sends a fast frame {channel, data} to everyone in the call as a Galène user message (an empty
   * dest reaches the whole group); false when it can't, so CallRelay sends it through Spring.
   */
  /**
   * The call's peer connections for CallStats: your camera's (self: true, read for what the server
   * received) and each camera you receive, by whose it is.
   */
  connections() {
    if (!this.sc || !this.connected || this.ended) return [];
    const mine = Object.values(this.sc.up).filter((c) => c.label === 'camera' && c.pc)
      .map((c) => ({ identity: this.sc.username, pc: c.pc, self: true }));
    const theirs = Object.values(this.sc.down).filter((c) => c.label === 'camera' && c.pc && this.sc.users[c.source])
      .map((c) => ({ identity: this.sc.users[c.source].username, pc: c.pc, self: false }));
    return [...mine, ...theirs];
  }

  sendFast(channel, data) {
    if (!this.connected || this.ended) return false;
    try {
      this.sc.userMessage('ocs-fast', '', { channel, data }, true);
      return true;
    } catch (error) {
      console.warn('Calls: a fast message could not be sent, so it goes through Spring', error);
      return false;
    }
  }

  /**
   * A second connection of the same person that only sends a screen: under Galène, the presenter's
   * connection into the room's screen group with the pass from Allow ({url, group, token}). It ends
   * with this call.
   */
  async openShareOnly(pass, stream) {
    if (!this.connected || this.ended) throw new Error('Join the call first');
    const share = new CallRoom({
      ServerConnection: this.ServerConnection, devices: this.devices, MediaStream: this.MediaStream, audioSink: null,
      onChange: () => {}, now: this.now, share: stream,
    });
    await share.connect(pass.url, pass.group, pass.token);
    this.shares.add(share);
    return share;
  }

  /** Plays the call's sound after the browser held it back; call it from a click. */
  async startAudio() {
    await Promise.all([...this.audioElements.values()].map((element) => element.play()));
    this.setBlocked(false);
  }

  /**
   * Who is in the call and what they send, as plain values for the page to draw: people (you
   * first), paused (people a moderator paused, waiting in their lobby), screens, and whether the
   * browser is holding back the sound.
   */
  snapshot() {
    if (!this.sc?.username) return { people: [], paused: [], screens: [], audioBlocked: false, supervisorPresent: false };
    const people = [this.selfView(), ...this.othersInCall()];
    return {
      people,
      paused: this.pausedPeople(),
      screens: people.filter((person) => person.screen)
        .map((person) => ({ identity: person.identity, name: person.name, isSelf: person.isSelf, stream: person.screen, onDisplay: person.onDisplay })),
      audioBlocked: this.audioBlocked,
      supervisorPresent: RoomPeople.supervisorPresent(this.listed),
    };
  }

  /**
   * What you were sending: an unmuted microphone and a camera. It still answers after the call ends,
   * so a lobby you are sent back to can open them again.
   */
  sending() {
    return { audio: Boolean(this.tracks.audio?.enabled), video: Boolean(this.tracks.video) };
  }

  /** Leaves the call. The page calls it when the person presses Leave or the page goes away. */
  async disconnect() {
    if (!this.sc || this.ended) return;
    this.leaving = true;
    this.sc.close();
    if (this.connected) this.finish({ reason: 'left', why: null });
  }

  /** The room's people from Galène's group data, or none when Spring hasn't set them. */
  static peopleIn(data) {
    const people = data?.people;
    return people !== null && typeof people === 'object' && !Array.isArray(people) ? people : {};
  }

  // Spring's group data: the room's people, and the whole envelope when it has a seq.
  roomData(data) {
    const people = CallRoom.peopleIn(data);
    const changed = JSON.stringify(people) !== JSON.stringify(this.listed);
    this.listed = people;
    if (RoomPeople.isEnvelope(data)) this.events.emit('state', data);
    if (changed) this.events.emit('people', people);
  }

  // Once Galène has added you: ask for everyone's sound and video, then send the lobby's camera and
  // microphone. It throws only when the request can't be sent, before it takes the lobby's tracks.
  // A share-only connection asks for nothing and sends only its screen.
  start(audio, video) {
    if (this.share) {
      this.sc.request({});
      this.screen = this.publish('screenshare', CallRoom.captureTracks(this.share));
      return;
    }
    this.sc.request({ '': ['audio', 'video'] });
    this.tracks = { audio, video };
    try {
      this.sendCamera();
    } catch (error) {
      console.warn('Calls: your camera and microphone could not be sent', error);
      [audio, video].forEach((track) => track?.stop());
      this.tracks = { audio: null, video: null };
      this.camera = null;
      this.changed('device');
    }
  }

  // Sends what the camera stream should carry now, or closes it when there is nothing to send.
  sendCamera() {
    const tracks = [this.tracks.audio, this.tracks.video].filter(Boolean);
    if (tracks.length === 0) {
      const camera = this.camera;
      this.camera = null;
      camera?.close();
      return;
    }
    const previous = this.camera;
    try {
      this.camera = this.publish('camera', tracks, CAMERA_ID);
    } catch (error) {
      // protocol.js closes the stream being replaced only once the new one exists, so it may still be up.
      this.camera = previous && this.sc.up[previous.id] === previous ? previous : null;
      throw error;
    }
  }

  // One stream to Galène; protocol.js negotiates it once its tracks are added. A stream that can't
  // be set up is closed again rather than left half made.
  publish(label, tracks, localId = undefined) {
    const c = this.sc.newUpStream(localId);
    try {
      c.label = label;
      const stream = new this.MediaStream(tracks);
      c.setStream(stream);
      tracks.forEach((track) => c.pc.addTransceiver(track, { direction: 'sendonly', streams: [stream] }));
    } catch (error) {
      c.close();
      throw error;
    }
    c.onerror = (error) => console.warn(`Calls: Galène refused your ${label}`, error);
    c.onclose = (replace) => {
      if (!replace) this.upClosed(c);
    };
    return c;
  }

  // One of this page's streams closed without being replaced: Galène dropped it, or the call ended.
  upClosed(c) {
    if (this.camera === c) this.camera = null;
    if (this.screen === c) {
      this.screen = null;
      CallRoom.stopTracks(c.stream.getTracks());
    }
    this.changed('people');
  }

  stopScreen() {
    const screen = this.screen;
    if (!screen) return;
    this.screen = null;
    CallRoom.stopTracks(screen.stream.getTracks());
    screen.close();
  }

  /** A capture's picture and, when the browser gave it, its sound. */
  static captureTracks(stream) {
    return stream.getTracks().filter((track) => track.kind === 'video' || track.kind === 'audio');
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

  // Galène deletes a key set to null, so an unmuted person's data has no muted at all.
  tellMuted(muted) {
    try {
      this.sc.userAction('setdata', this.sc.id, { muted: muted ? true : null });
    } catch (error) {
      console.warn('Calls: the room could not be told your microphone is muted', error);
    }
  }

  // A stream from someone in the call: their camera and microphone, or their screen.
  receive(c) {
    c.ondowntrack = () => {
      this.play(c);
      this.changed('people');
    };
    c.onclose = () => {
      this.silence(c);
      if (c.label === 'camera') this.speakers.delete(c.source);
      this.changed('people');
    };
    c.onerror = (error) => console.warn('Calls: a stream from the call failed', error);
    if (c.label === 'camera') {
      c.onstats = (stats) => this.heard(c, stats);
      c.setStatsInterval(CallRoom.SPEAKING.every);
    }
  }

  // Their sound plays from an <audio> in the sink; every <video> on the page is muted.
  play(c) {
    if (!['camera', 'screenshare'].includes(c.label) || this.audioElements.has(c) || !c.stream?.getAudioTracks().length) return;
    const element = CallDom.el('audio', '', { attrs: { autoplay: '' } });
    element.srcObject = c.stream;
    this.audioSink.appendChild(element);
    this.audioElements.set(c, element);
    element.play().catch((error) => {
      // NotAllowedError: the browser holds back sound a page starts without a click.
      if (error?.name === 'NotAllowedError') this.setBlocked(true);
      else if (!this.ended) console.warn('Calls: someone\'s sound could not play', error);
    });
  }

  silence(c) {
    const element = this.audioElements.get(c);
    if (!element) return;
    element.srcObject = null;
    element.remove();
    this.audioElements.delete(c);
  }

  setBlocked(blocked) {
    if (this.audioBlocked === blocked) return;
    this.audioBlocked = blocked;
    this.changed('audio');
  }

  // protocol.js reports each received audio track's energy since its last look.
  heard(c, stats) {
    if (this.ended || !c.stream) return;
    const loud = c.stream.getAudioTracks()
      .some((track) => (stats?.[track.id]?.['inbound-rtp']?.audioEnergy ?? 0) > CallRoom.SPEAKING.energy);
    const now = this.now();
    const was = this.speakers.has(c.source);
    if (loud) this.speakers.set(c.source, now);
    else if (was && now - this.speakers.get(c.source) > CallRoom.SPEAKING.holdMs) this.speakers.delete(c.source);
    if (was !== this.speakers.has(c.source)) this.changed('people');
  }

  // Spring's entry for someone in the room's people, or null when it hasn't listed them.
  entry(identity) {
    return RoomPeople.entry(this.listed, identity);
  }

  selfView() {
    const identity = this.sc.username;
    const entry = this.entry(identity);
    const { audio, video } = this.tracks;
    const cameraOn = Boolean(video && this.camera);
    return {
      identity,
      name: entry?.name ?? '',
      roles: entry?.roles ?? [],
      isSelf: true,
      speaking: false,
      micOn: Boolean(audio?.enabled && this.camera),
      cameraOn,
      camera: cameraOn ? this.camera.stream : null,
      screen: this.screen?.stream ?? null,
      paused: false,
      onDisplay: entry?.onDisplay ?? false,
      supervisor: entry?.supervisor ?? false,
    };
  }

  // Everyone else Spring lists as in the call, once each: someone in two tabs shows by the tab with a camera.
  othersInCall() {
    const byIdentity = new Map();
    Object.entries(this.sc.users).forEach(([id, user]) => {
      // You, here or in another tab.
      if (id === this.sc.id || user.username === this.sc.username) return;
      const entry = this.entry(user.username);
      // A service (the caption bot, a room device) is in the call but has no tile.
      if (!entry || entry.paused || entry.service) return;
      const view = this.otherView(id, user, entry);
      const seen = byIdentity.get(view.identity);
      if (!seen || (!seen.camera && view.camera)) byIdentity.set(view.identity, view);
    });
    return [...byIdentity.values()];
  }

  otherView(id, user, entry) {
    const streamOf = (label) => Object.values(this.sc.down).find((c) => c.source === id && c.label === label && c.stream);
    const video = (c) => (c && c.stream.getVideoTracks().length > 0 ? c.stream : null);
    const camera = streamOf('camera');
    return {
      identity: user.username,
      name: entry.name,
      roles: entry.roles,
      isSelf: false,
      speaking: this.speakers.has(id),
      micOn: Boolean(camera?.stream.getAudioTracks().length) && user.data?.muted !== true,
      cameraOn: Boolean(video(camera)),
      camera: video(camera),
      screen: video(streamOf('screenshare')),
      paused: false,
      onDisplay: entry.onDisplay,
      supervisor: entry.supervisor,
    };
  }

  // People a moderator paused: Spring sent them to their lobby and lists them as paused.
  pausedPeople() {
    return Object.keys(this.listed)
      .filter((identity) => identity !== this.sc.username)
      .map((identity) => [identity, this.entry(identity)])
      .filter(([, entry]) => entry?.paused)
      .map(([identity, entry]) => ({ identity, name: entry.name, roles: entry.roles, isSelf: false, paused: true }));
  }

  // How the call ended for this page, from the reason Spring sent it out with, if it did.
  endingFor(kick) {
    if (this.leaving) return { reason: 'left', why: null };
    if (kick && own(SENT_OUT, kick)) return { reason: SENT_OUT[kick], why: kick };
    if (kick && CallModel.isWaiting(kick)) return { reason: 'waiting', why: kick };
    return { reason: 'lost', why: kick };
  }

  // The end of the call, once, however it ended: no handlers, no tracks, no sound left behind.
  finish(ending) {
    if (this.ended) return;
    this.ended = true;
    this.ending = ending;
    this.unhook();
    this.shares.forEach((share) => share.disconnect());
    this.shares.clear();
    Object.values(this.sc.down).forEach((c) => {
      c.setStatsInterval(0);
      c.onstats = null;
      c.ondowntrack = null;
    });
    [...this.audioElements.keys()].forEach((c) => this.silence(c));
    this.stopScreen();
    [this.tracks.audio, this.tracks.video].forEach((track) => track?.stop());
    this.onChange({ type: 'disconnected', ...ending });
    this.events.clear();
  }

  unhook() {
    CALLBACKS.forEach((name) => { this.sc[name] = null; });
  }

  changed(type) {
    if (!this.ended) this.onChange({ type });
  }
}
