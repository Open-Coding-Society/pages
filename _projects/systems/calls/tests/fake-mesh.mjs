// Stand-ins for a mesh call (MeshRoom): the browser's RTCPeerConnection, Messages' chat socket and
// the mesh half of CallsApi, with helpers a test drives the call with (Spring sends a frame, another
// page sends a track or a candidate, a heartbeat is refused).
import { FakeMediaStream, FakeTrack } from './fake-galene.mjs';

let descriptions = 0;

/** RTCPeerConnection's signalling states and the calls MeshPeer makes, with negotiationneeded as a browser fires it. */
export class FakeRTCPeerConnection {
  static made = [];

  constructor(config) {
    this.config = config;
    this.signalingState = 'stable';
    this.connectionState = 'new';
    this.localDescription = null;
    this.remoteDescription = null;
    this.senders = [];
    this.candidates = [];
    this.receivers = [];
    this.closed = false;
    this.restarts = 0;
    this.needed = false;
    FakeRTCPeerConnection.made.push(this);
  }

  addTrack(track, stream) {
    const sender = {
      track,
      stream,
      parameters: { encodings: [{}] },
      getParameters() { return structuredClone(this.parameters); },
      async setParameters(parameters) { this.parameters = parameters; },
      async replaceTrack(next) { this.track = next; this.replaced = (this.replaced ?? 0) + 1; },
    };
    this.senders.push(sender);
    // A track added while answering an offer goes in the answer, on a line the offer made: no new offer.
    if (this.signalingState !== 'have-remote-offer') this.negotiate();
    return sender;
  }

  addTransceiver(kind, init) {
    const transceiver = { kind, direction: init.direction };
    this.transceivers = [...(this.transceivers ?? []), transceiver];
    this.negotiate();
    return transceiver;
  }

  removeTrack(sender) {
    sender.track = null;
    this.negotiate();
  }

  /** The tracks this connection sends now. */
  sending() {
    return this.senders.filter((sender) => sender.track).map((sender) => sender.track);
  }

  async setLocalDescription(description = null) {
    const type = description?.type ?? (this.signalingState === 'have-remote-offer' ? 'answer' : 'offer');
    descriptions += 1;
    this.localDescription = { type, sdp: `sdp-${descriptions}`, toJSON() { return { type: this.type, sdp: this.sdp }; } };
    this.signalingState = type === 'offer' ? 'have-local-offer' : 'stable';
  }

  async setRemoteDescription(description) {
    this.remoteDescription = description;
    this.signalingState = description.type === 'offer' ? 'have-remote-offer' : 'stable';
  }

  async addIceCandidate(candidate) {
    this.candidates.push(candidate);
  }

  getReceivers() { return [...this.receivers]; }

  /** A negotiated data channel: both pages make it with the same id, so neither has to announce it. */
  createDataChannel(label, init) {
    const channel = new FakeDataChannel(label, init);
    this.channels = [...(this.channels ?? []), channel];
    return channel;
  }

  restartIce() { this.restarts += 1; }

  close() { this.closed = true; }

  // Like a browser: negotiationneeded fires once for a batch of changes, while signalling is stable.
  negotiate() {
    if (this.needed) return;
    this.needed = true;
    queueMicrotask(() => {
      this.needed = false;
      if (!this.closed && this.signalingState === 'stable') this.onnegotiationneeded?.();
    });
  }

  /** The other page's track arrives in these streams. */
  deliver(track, ...streams) {
    this.ontrack?.({ track, streams });
  }

  /** The browser found a network candidate. */
  found(candidate) {
    this.onicecandidate?.({ candidate: { candidate, sdpMid: '0', sdpMLineIndex: 0, toJSON() { return { candidate, sdpMid: '0', sdpMLineIndex: 0 }; } } });
  }
}

/** RTCDataChannel: open() is the connection coming up, receive() a message from the other page. */
export class FakeDataChannel {
  constructor(label, init) {
    this.label = label;
    this.init = init;
    this.readyState = 'connecting';
    this.sent = [];
    this.onopen = null;
    this.onmessage = null;
    this.onclose = null;
  }

  send(data) {
    if (this.readyState !== 'open') throw new Error('InvalidStateError: the channel is not open');
    this.sent.push(JSON.parse(data));
  }

  close() { this.readyState = 'closed'; }

  open() { this.readyState = 'open'; this.onopen?.(); }

  receive(value) { this.onmessage?.({ data: JSON.stringify(value) }); }
}

/** Messages' createChatSocket: connect, follow one topic, disconnect; emit() is Spring sending a frame. */
export function createFakeSocketMaker({ connects = true } = {}) {
  const sockets = [];
  const make = (uri, { onClose }) => {
    const socket = {
      uri,
      onClose,
      topic: null,
      listener: null,
      disconnected: false,
      async connect() { return connects; },
      follow(topic, listener) { socket.topic = topic; socket.listener = listener; },
      disconnect() { socket.disconnected = true; socket.listener = null; },
      emit(frame) { socket.listener?.(frame); },
      drop() { socket.onClose(); },
    };
    sockets.push(socket);
    return socket;
  };
  return { make, sockets, last: () => sockets.at(-1) };
}

/**
 * CallsApi's mesh routes, recording each request. By default the join lets the page in as 'me-id'
 * with the given peers and people, and hello is answered on the page's inbox.
 */
export function createFakeMeshApi(socketMaker, { peers = [], people = {}, room = null, joinError = null, answerHello = true } = {}) {
  const requests = [];
  const failures = { beat: null };
  const record = (name, args) => { requests.push({ name, args }); };
  const api = {
    requests,
    failures,
    sent: (name) => requests.filter((request) => request.name === name),
    async meshJoin(id, token, options = {}) {
      record('join', { id, token, ...options });
      if (joinError) throw joinError;
      if (options.shareOnly) return { connection: 'conn-share', identity: 'me-id', inbox: 'inbox-share', peers, people, room, heartbeatSeconds: 10 };
      return { connection: 'conn-me', identity: 'me-id', inbox: 'inbox-me', peers, people, room, heartbeatSeconds: 10 };
    },
    async token(id) { record('token', { id }); return { url: 'mesh', group: String(id), token: 'pass-2', media: 'mesh' }; },
    async meshHello(id, connection) {
      record('hello', { id, connection });
      if (answerHello) queueMicrotask(() => socketMaker.sockets.find((socket) => socket.topic?.endsWith(connection === 'conn-share' ? 'inbox-share' : 'inbox-me'))?.emit({ type: 'hello' }) ?? socketMaker.last()?.emit({ type: 'hello' }));
    },
    async meshBeat(id, connection) {
      record('beat', { id, connection });
      if (failures.beat) throw failures.beat;
    },
    async meshSignal(id, connection, to, signal) { record('signal', { id, connection, to, signal }); },
    async meshState(id, state) { record('state', { id, ...state }); },
    async meshLeave(id, connection, options = {}) { record('leave', { id, connection, ...options }); },
  };
  return api;
}

/** Timers a test runs by hand: every() repeats until stopped, set() runs once. */
export function manualMeshTimers() {
  const repeating = new Map();
  const once = new Map();
  let next = 0;
  return {
    every: (fn, ms) => { next += 1; repeating.set(next, { fn, ms }); return next; },
    stop: (id) => { repeating.delete(id); },
    set: (fn, ms) => { next += 1; once.set(next, { fn, ms }); return next; },
    clear: (id) => { once.delete(id); },
    repeating,
    once,
    /** Runs every repeating timer that fires every `ms`. */
    tick(ms) { [...repeating.values()].filter((timer) => timer.ms === ms).forEach((timer) => timer.fn()); },
    runOnce() { const due = [...once.values()]; once.clear(); due.forEach((timer) => timer.fn()); },
  };
}

/** Lets promises and microtasks finish. */
export async function flush(rounds = 6) {
  for (let i = 0; i < rounds; i += 1) await new Promise((resolve) => setImmediate(resolve));
}

export { FakeMediaStream, FakeTrack };
