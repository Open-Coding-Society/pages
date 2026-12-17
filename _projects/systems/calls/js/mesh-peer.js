// One browser-to-browser connection in a mesh call (MeshRoom): your camera, microphone and screen
// go to one other page, and theirs come back. It follows WebRTC's "perfect negotiation" pattern,
// so either side may add or take away a stream at any moment (turning on a camera, sharing a
// screen) and two offers that cross are settled the same way on both sides: the polite page gives
// way, the other ignores the offer it got. Which side is polite is fixed by their connection names.
// The offers, answers and network candidates go through Spring (MeshRoom.signal), never straight.

/**
 * new MeshPeer({id, identity, polite, RTCPeerConnection, iceServers, send, onChange});
 * peer.setTracks([{track, stream}]) sends exactly those tracks; peer.receive(signal) takes what the
 * other page sent; peer.streams holds what they send, by stream id; onChange() fires when it changes.
 */
export class MeshPeer {
  /**
   * onMessage(text) hears the other page on the call's own data channel (CallRelay's fast frames); a
   * share-only connection has none.
   */
  constructor({ id, identity, polite, RTCPeerConnection, iceServers = [], send, onChange, onMessage = null, dataChannel = true }) {
    this.id = id;
    this.identity = identity;
    this.polite = polite;
    this.send = send;
    this.onChange = onChange;
    this.pc = new RTCPeerConnection({ iceServers });
    this.streams = new Map(); // a stream id from the other page -> its MediaStream
    this.senders = new Map(); // one of your tracks -> the sender carrying it
    this.wanted = [];
    this.makingOffer = false;
    this.ignoreOffer = false;
    this.pendingCandidates = [];
    this.closed = false;
    this.pc.onnegotiationneeded = () => this.offer();
    this.pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.send({ candidate: MeshPeer.plain(candidate) });
    };
    this.pc.ontrack = ({ track, streams }) => this.received(track, streams);
    // Both pages make the same negotiated channel, so neither has to announce it to the other.
    this.channel = dataChannel && typeof this.pc.createDataChannel === 'function'
      ? this.pc.createDataChannel('ocs', { negotiated: true, id: 0 })
      : null;
    if (this.channel) {
      this.channel.onmessage = (event) => onMessage?.(event.data);
      this.channel.onopen = () => this.onChannelOpen?.();
    }
    this.videoPaused = false; // the other page asked not to get this page's camera
    this.pc.onconnectionstatechange = () => {
      // A connection that failed tries again with a fresh network search; the call goes on meanwhile.
      if (this.pc.connectionState === 'failed') this.pc.restartIce?.();
      this.onChange();
    };
  }

  /**
   * The first offer, from the page that joined: these tracks, plus a line to receive each kind it
   * doesn't send, so someone joining with no camera or microphone still sees and hears the others.
   */
  call(wanted, { receive = true } = {}) {
    this.setTracks(wanted);
    if (!receive) return;
    const sends = new Set(this.wanted.map((item) => item.track.kind));
    ['audio', 'video'].filter((kind) => !sends.has(kind))
      .forEach((kind) => this.pc.addTransceiver(kind, { direction: 'recvonly' }));
  }

  /** Sends a text frame on the data channel; false when it isn't open. */
  sendText(text) {
    if (this.channel?.readyState !== 'open') return false;
    try {
      this.channel.send(text);
      return true;
    } catch (error) {
      console.warn('Calls: a message to someone in the call could not be sent', error);
      return false;
    }
  }

  /**
   * Caps this page's camera to the other page (cap {scale, maxBitrate}, or null to lift it), with
   * the sender's encoding parameters: no new negotiation.
   */
  capVideo(cap, track) {
    const sender = track ? this.senders.get(track) : null;
    if (!sender?.getParameters || !sender.setParameters) return;
    const parameters = sender.getParameters();
    const encodings = parameters.encodings?.length ? parameters.encodings.map((encoding) => ({ ...encoding })) : [{}];
    encodings[0].scaleResolutionDownBy = cap ? cap.scale : 1;
    if (cap) encodings[0].maxBitrate = cap.maxBitrate;
    else delete encodings[0].maxBitrate;
    sender.setParameters({ ...parameters, encodings })
      .catch((error) => console.warn('Calls: the camera\'s size could not be changed', error));
  }

  /** Stops or restarts sending this page's camera to the other page, without a new negotiation. */
  pauseVideo(paused, track) {
    this.videoPaused = paused;
    const sender = track ? this.senders.get(track) : null;
    if (!sender?.replaceTrack) return;
    sender.replaceTrack(paused ? null : track)
      .catch((error) => console.warn('Calls: the camera could not be paused for someone', error));
  }

  /** Sends exactly these tracks, each with its stream (so the other page can group them). */
  setTracks(wanted) {
    if (this.closed) return;
    this.wanted = wanted.filter((item) => item?.track);
    this.applyTracks();
  }

  /** What the other page sent through Spring: {description} or {candidate}. */
  async receive({ description = null, candidate = null }) {
    if (this.closed) return;
    try {
      if (description) {
        const collision = description.type === 'offer' && (this.makingOffer || this.pc.signalingState !== 'stable');
        this.ignoreOffer = !this.polite && collision;
        if (this.ignoreOffer) return;
        await this.pc.setRemoteDescription(description);
        if (description.type === 'offer') {
          // Your tracks join the answer, reusing the lines the offer made for them.
          this.applyTracks();
          await this.pc.setLocalDescription();
          this.send({ description: MeshPeer.plain(this.pc.localDescription) });
        }
        await this.flushCandidates();
      } else if (candidate) {
        if (!this.pc.remoteDescription) {
          this.pendingCandidates.push(candidate);
          return;
        }
        await this.addCandidate(candidate);
      }
    } catch (error) {
      if (!this.closed) console.warn('Calls: a connection message from the call could not be used', error);
    }
  }

  /** Whether the two pages have a working connection now. */
  get connected() {
    return this.pc.connectionState === 'connected';
  }

  /** Ends this connection; nothing more is sent or received. */
  close() {
    if (this.closed) return;
    this.closed = true;
    this.pc.onnegotiationneeded = null;
    this.pc.onicecandidate = null;
    this.pc.ontrack = null;
    this.pc.onconnectionstatechange = null;
    if (this.channel) {
      this.channel.onmessage = null;
      this.channel.onopen = null;
      this.channel.close?.();
    }
    this.pc.close();
    this.streams.clear();
    this.senders.clear();
  }

  async offer() {
    if (this.closed) return;
    try {
      this.makingOffer = true;
      await this.pc.setLocalDescription();
      this.send({ description: MeshPeer.plain(this.pc.localDescription) });
    } catch (error) {
      if (!this.closed) console.warn('Calls: an offer to someone in the call failed', error);
    } finally {
      this.makingOffer = false;
    }
  }

  // Adds the tracks not yet sent and takes away the ones no longer wanted; negotiation follows on its own.
  applyTracks() {
    const keep = new Set(this.wanted.map((item) => item.track));
    this.senders.forEach((sender, track) => {
      if (keep.has(track)) return;
      try {
        this.pc.removeTrack(sender);
      } catch (error) {
        console.warn('Calls: a stream could not be taken out of the call', error);
      }
      this.senders.delete(track);
    });
    this.wanted.forEach(({ track, stream }) => {
      if (this.senders.has(track)) return;
      this.senders.set(track, this.pc.addTrack(track, stream));
    });
  }

  async flushCandidates() {
    const waiting = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const candidate of waiting) await this.addCandidate(candidate);
  }

  async addCandidate(candidate) {
    try {
      await this.pc.addIceCandidate(candidate);
    } catch (error) {
      if (!this.ignoreOffer) throw error;
    }
  }

  // A track from the other page, with the streams it belongs to: their camera, or their screen.
  received(track, streams) {
    streams.forEach((stream) => {
      if (!this.streams.has(stream.id)) {
        this.streams.set(stream.id, stream);
        stream.onremovetrack = () => this.onChange();
        stream.onaddtrack = () => this.onChange();
      }
    });
    track.onunmute = () => this.onChange();
    track.onmute = () => this.onChange();
    track.onended = () => this.onChange();
    this.onChange();
  }

  /** A description or candidate as plain JSON for Spring to pass on. */
  static plain(value) {
    if (typeof value?.toJSON === 'function') return value.toJSON();
    const { type, sdp, candidate, sdpMid, sdpMLineIndex, usernameFragment } = value ?? {};
    return type !== undefined ? { type, sdp } : { candidate, sdpMid, sdpMLineIndex, usernameFragment };
  }
}
