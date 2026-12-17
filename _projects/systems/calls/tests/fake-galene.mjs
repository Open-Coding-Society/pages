// A stand-in for Galène's browser client (protocol.js from galene-1.2.2, window.ServerConnection)
// and for the browser's camera, microphone and screen: the parts the calls modules use, with the
// same callbacks, arguments and order as protocol.js, plus helpers a test drives the room with
// (Spring lists who is in, someone joins or speaks, Spring sends this page out).

let ids = 0;
const nextId = (prefix) => {
  ids += 1;
  return `${prefix}-${ids}`;
};

/** A MediaStreamTrack: stop() ends it, end() is the browser ending it (Stop sharing). */
export class FakeTrack {
  constructor(kind, label = kind) {
    this.id = nextId('track');
    this.kind = kind;
    this.label = label;
    this.enabled = true;
    this.readyState = 'live';
    this.stopped = false;
    this.onended = null;
  }

  stop() {
    this.stopped = true;
    this.readyState = 'ended';
  }

  end() {
    this.stop();
    if (this.onended) this.onended();
  }
}

export class FakeMediaStream {
  constructor(tracks = []) {
    this.id = nextId('stream');
    this.tracks = [...tracks];
  }

  getTracks() { return [...this.tracks]; }

  getAudioTracks() { return this.tracks.filter((track) => track.kind === 'audio'); }

  getVideoTracks() { return this.tracks.filter((track) => track.kind === 'video'); }

  addTrack(track) {
    if (!this.tracks.includes(track)) this.tracks.push(track);
  }

  removeTrack(track) {
    this.tracks = this.tracks.filter((each) => each !== track);
  }
}

class FakePeerConnection {
  constructor(galene) {
    this.galene = galene;
    this.transceivers = [];
    this.closed = false;
  }

  addTransceiver(track, init) {
    if (this.galene.failures.transceiver) throw this.galene.failures.transceiver;
    const transceiver = { sender: { track }, receiver: { track: null }, direction: init.direction, streams: init.streams };
    this.transceivers.push(transceiver);
    return transceiver;
  }

  getTransceivers() { return [...this.transceivers]; }

  close() { this.closed = true; }
}

// protocol.js's Stream: an up stream this page sends, or a down stream it receives.
class FakeStream {
  constructor(sc, localId, up) {
    this.sc = sc;
    this.galene = sc.galene;
    this.id = nextId(up ? 'up' : 'down');
    this.localId = localId || nextId('local');
    this.up = up;
    this.label = null;
    this.source = null;
    this.username = null;
    this.stream = null;
    this.replace = null;
    this.pc = new FakePeerConnection(sc.galene);
    this.statsInterval = 0;
    this.userdata = {};
    this.onclose = null;
    this.onerror = null;
    this.ondowntrack = null;
    this.onstats = null;
    this.closed = false;
  }

  setStream(stream) {
    this.stream = stream;
    this.sc.recompute(this.sc.id);
  }

  setStatsInterval(ms) {
    this.statsInterval = ms;
  }

  // Like protocol.js: a closed stream has no sc, and closing it again only warns (galene.warnings).
  close(replace) {
    if (!this.sc) {
      this.galene.warnings.push(`Closing closed stream ${this.id}`);
      return;
    }
    this.closed = true;
    this.statsInterval = 0;
    this.pc.close();
    const list = this.up ? this.sc.up : this.sc.down;
    if (list[this.id] === this) delete list[this.id];
    else this.galene.warnings.push(`Closing unknown stream ${this.id}`);
    this.sc.recompute(this.up ? this.sc.id : this.source);
    if (this.onclose) this.onclose.call(this, replace);
    this.sc = null;
  }
}

/**
 * One fake Galène. `failures` makes devices, the connection, the pass, the request, a stream or the
 * sound fail; with `holdDevices`, the camera and microphone open only when the test calls
 * galene.release(), like a browser waiting on its permission prompt, and with `holdJoins` Galène
 * answers a join only when the test calls galene.answerJoins(). galene.connections lists every
 * ServerConnection made, newest last.
 */
export function createFakeGalene({ failures = {}, holdDevices = false, holdJoins = false, identity = 'me-id' } = {}) {
  const galene = {
    failures: {
      camera: null, microphone: null, screen: null, connect: null, join: null, request: null, upstream: null, transceiver: null, audio: null, userMessage: null, ...failures,
    },
    identity,
    connections: [],
    previews: [], // every camera and microphone track handed out, in order
    screens: [], // every screen track handed out
    asked: [], // what getUserMedia was asked for
    held: [],
    joins: [], // join answers held back with holdJoins
    plays: 0,
    warnings: [], // what protocol.js would warn about: closing a stream twice, a stream for a user it doesn't know
  };
  galene.release = () => { galene.held.splice(0).forEach((open) => open()); };
  galene.answerJoins = () => { galene.joins.splice(0).forEach((answer) => answer()); };

  class ServerConnection {
    constructor() {
      this.galene = galene;
      this.id = nextId('conn');
      this.group = null;
      this.username = null;
      this.users = {};
      this.up = {};
      this.down = {};
      this.permissions = [];
      this.socket = null;
      this.sent = []; // every message the page sent
      this.closes = 0;
      this.people = {}; // the room's group data, as Spring last set it
      this.onconnected = null;
      this.onerror = null;
      this.onclose = null;
      this.onpeerconnection = null;
      this.onuser = null;
      this.onjoined = null;
      this.ondownstream = null;
      this.onchat = null;
      this.onusermessage = null;
      galene.connections.push(this);
    }

    connect(url) {
      if (this.socket) throw new Error('Attempting to connect stale connection');
      this.url = url;
      this.socket = 'opening';
      queueMicrotask(() => {
        if (galene.failures.connect) {
          this.socketClosed(1006, '');
          return;
        }
        this.socket = 'open';
        if (this.onconnected) this.onconnected.call(this);
      });
    }

    send(message) {
      if (this.socket !== 'open') throw new Error('Connection is not open');
      this.sent.push(message);
    }

    // Galène answers a join with "joined", then a "user" add for everyone, this page included.
    async join(group, username, credentials, data) {
      const message = { type: 'join', kind: 'join', group, username, data };
      if (typeof credentials === 'string') message.password = credentials;
      else if (credentials?.type === 'password') message.password = credentials.password;
      else if (credentials?.type === 'token') message.token = credentials.token;
      else throw new Error(`Unknown credentials type ${credentials?.type}`);
      this.send(message);
      const answer = () => {
        if (this.socket !== 'open') return;
        if (galene.failures.join) {
          this.call('onjoined', 'fail', group, [], {}, {}, 'not authorised', galene.failures.join);
          return;
        }
        this.group = group;
        this.username = galene.identity;
        this.permissions = ['present'];
        this.call('onjoined', 'join', group, ['present'], {}, { people: this.people }, null, null);
        this.addUser(this.id, galene.identity);
      };
      if (holdJoins) galene.joins.push(answer);
      else queueMicrotask(answer);
    }

    request(what) {
      if (galene.failures.request) throw galene.failures.request;
      this.send({ type: 'request', request: what });
    }

    newUpStream(localId) {
      if (galene.failures.upstream) throw galene.failures.upstream;
      const old = localId ? Object.values(this.up).find((c) => c.localId === localId) : null;
      if (old) old.close(true);
      const c = new FakeStream(this, localId, true);
      if (old) c.replace = old.id;
      c.username = this.username;
      this.up[c.id] = c;
      return c;
    }

    userMessage(kind, dest, value, noecho) {
      if (galene.failures.userMessage) throw galene.failures.userMessage;
      this.send({ type: 'usermessage', kind, dest, value, noecho });
    }

    userAction(kind, dest, value) {
      this.send({ type: 'useraction', kind, dest, value });
      if (kind !== 'setdata' || dest !== this.id || !this.users[this.id]) return;
      const data = { ...this.users[this.id].data };
      Object.entries(value).forEach(([key, item]) => {
        if (item === null) delete data[key];
        else data[key] = item;
      });
      this.users[this.id].data = data;
      this.call('onuser', this.id, 'change');
    }

    close() {
      this.closes += 1;
      if (!this.socket) return;
      this.socket = null;
      queueMicrotask(() => this.socketClosed(1000, 'Close requested by client'));
    }

    // protocol.js's socket.onclose: every stream closes, every user goes, then onclose.
    socketClosed(code, reason) {
      this.socket = null;
      this.permissions = [];
      Object.values(this.up).forEach((c) => c.close());
      Object.values(this.down).forEach((c) => c.close());
      Object.keys(this.users).forEach((id) => {
        delete this.users[id];
        this.call('onuser', id, 'delete');
      });
      if (this.group) this.call('onjoined', 'leave', this.group, [], {}, {}, '', '');
      this.group = null;
      this.username = null;
      this.call('onclose', code, reason);
    }

    // protocol.js's recomputeUserStreams, then onuser 'change' when it changed.
    recompute(id) {
      const user = this.users[id];
      if (!user) {
        galene.warnings.push('recomputing streams for unknown user');
        return;
      }
      const streams = {};
      Object.values(id === this.id ? this.up : this.down).forEach((c) => {
        if (!c.stream || (id !== this.id && c.source !== id)) return;
        streams[c.label] = streams[c.label] || {};
        c.stream.getTracks().forEach((track) => { streams[c.label][track.kind] = true; });
      });
      const changed = JSON.stringify(streams) !== JSON.stringify(user.streams);
      user.streams = streams;
      if (changed) this.call('onuser', id, 'change');
    }

    addUser(id, username, data = {}) {
      this.users[id] = { username, permissions: [], data, streams: {} };
      this.call('onuser', id, 'add');
    }

    call(callback, ...args) {
      if (this[callback]) this[callback].call(this, ...args);
    }

    // What a test does to the room.

    /** Spring sets the room's people (identity -> {name, roles, paused}); Galène hands it to every page. */
    list(people) {
      this.people = people;
      this.call('onjoined', 'change', this.group, this.permissions, {}, { people }, null, null);
    }

    /** Someone comes in, Spring lists them, and their camera and microphone arrive. Returns their Galène id. */
    someoneJoins({ identity: who, name = who, roles = [], camera = true, microphone = true, muted = false, listed = true }) {
      const id = nextId('user');
      this.addUser(id, who, muted ? { muted: true } : {});
      if (listed) this.list({ ...this.people, [who]: { name, roles, paused: false } });
      const kinds = [...(microphone ? ['audio'] : []), ...(camera ? ['video'] : [])];
      if (kinds.length) this.offer(id, 'camera', kinds);
      return id;
    }

    /** A stream from someone: ondownstream, then ondowntrack for each track, as protocol.js does. */
    offer(source, label, kinds, replace = null) {
      const old = replace ? this.down[replace] : null;
      if (old) old.close(true);
      const c = new FakeStream(this, old?.localId, false);
      c.label = label;
      c.source = source;
      c.username = this.users[source]?.username ?? null;
      if (old) c.replace = old.id;
      this.down[c.id] = c;
      this.call('ondownstream', c);
      const stream = new FakeMediaStream(kinds.map((kind) => new FakeTrack(kind)));
      stream.getTracks().forEach((track) => {
        c.stream = stream;
        this.recompute(source);
        if (c.ondowntrack) c.ondowntrack.call(c, track, {}, stream);
      });
      return c;
    }

    /** Their streams with this label, newest last. */
    streamsOf(source, label) {
      return Object.values(this.down).filter((c) => c.source === source && c.label === label);
    }

    /** They leave: their streams close, they go, and Spring lists the room without them. */
    leaves(source) {
      const who = this.users[source]?.username;
      Object.values(this.down).filter((c) => c.source === source).forEach((c) => c.close());
      delete this.users[source];
      this.call('onuser', source, 'delete');
      const people = { ...this.people };
      delete people[who];
      this.list(people);
    }

    /** Their own data changes, as a setdata of theirs reaches this page. */
    setUserData(source, data) {
      this.users[source].data = data;
      this.call('onuser', source, 'change');
    }

    /** The audio energy their camera stream reports (protocol.js's onstats). */
    speak(source, energy) {
      this.streamsOf(source, 'camera').forEach((c) => {
        const stats = Object.fromEntries(c.stream.getAudioTracks().map((track) => [track.id, { 'inbound-rtp': { audioEnergy: energy } }]));
        if (c.onstats) c.onstats.call(c, stats);
      });
    }

    /** An operator (Spring) sends this page out with a reason: a "kicked" message, then the socket closes. */
    kick(reason, { privileged = true } = {}) {
      this.call('onusermessage', 'spring-conn', this.id, 'spring', new Date(), privileged, 'kicked', null, reason);
      this.socketClosed(1000, '');
    }

    /** Spring changes the room's group data: the whole envelope, its keys at the top level. */
    setGroupData(data) {
      this.people = data.people ?? this.people;
      this.call('onjoined', 'change', this.group, this.permissions, {}, data, null, null);
    }

    /** Spring relays an app message (POST /api/calls/relay): a usermessage of kind ocs-relay from its connection. */
    relayFromSpring(message, { privileged = true } = {}) {
      this.call('onusermessage', 'spring-conn', this.id, 'spring', new Date(), privileged, 'ocs-relay', null, message);
    }

    /** Someone's page sends a fast frame: a usermessage of kind ocs-fast to everyone. */
    fastFrom(source, value) {
      this.call('onusermessage', source, '', this.users[source]?.username ?? null, new Date(), false, 'ocs-fast', null, value);
    }

    /** The caption service writes a line: a chat message of kind caption; history: Galène replays it on join. */
    caption(username, text, { kind = 'caption', history = false } = {}) {
      // protocol.js's order: the line's id, then its sender's (source), dest, username, time, privileged, history, kind.
      this.call('onchat', 'caption-line', 'captions-conn', '', username, new Date(), false, history, kind, text);
    }

    /** Galène drops one of this page's streams (an "abort", as when it can't take the offer). */
    abortUp(label) {
      Object.values(this.up).filter((c) => c.label === label).forEach((c) => c.close());
    }

    /** The network goes. */
    drop() {
      this.socketClosed(1006, '');
    }
  }

  const devices = {
    async getUserMedia(constraints) {
      galene.asked.push(constraints);
      const kind = constraints.audio ? 'audio' : 'video';
      if (holdDevices) await new Promise((resolve) => galene.held.push(resolve));
      const failure = galene.failures[kind === 'audio' ? 'microphone' : 'camera'];
      if (failure) throw failure;
      const track = new FakeTrack(kind);
      galene.previews.push(track);
      return new FakeMediaStream([track]);
    },
    async getDisplayMedia() {
      if (galene.failures.screen) throw galene.failures.screen;
      const track = new FakeTrack('video', 'screen');
      galene.screens.push(track);
      return new FakeMediaStream([track]);
    },
  };

  return { galene, ServerConnection, devices, MediaStream: FakeMediaStream };
}

/**
 * The fake DOM's elements have no play(); this gives <audio> one that counts plays and fails with
 * galene.failures.audio, the way a browser holds back sound a page starts without a click.
 */
export function allowPlayback(document, galene) {
  const prototype = Object.getPrototypeOf(document.createElement('audio'));
  prototype.play = function play() {
    galene.plays += 1;
    return galene.failures.audio ? Promise.reject(galene.failures.audio) : Promise.resolve();
  };
}

/** A DOMException-like error, as getUserMedia rejects with. */
export function mediaError(name = 'NotAllowedError') {
  return Object.assign(new Error(name), { name });
}
