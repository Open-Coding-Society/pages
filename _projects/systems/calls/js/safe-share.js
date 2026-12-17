// Share this box in my call (_includes/runners/fragments/call-share.html): a student shares only a
// lesson runner's box into a call they are already in, instead of their whole screen. Loaded by the
// fragment's click handler, never at page load. Only a browser that can capture one element offers it
// (Chrome's RestrictionTarget, or CropTarget where that is missing); any other says to share the
// screen from the call instead, without asking Spring anything. A press lists my live calls
// (GET /api/calls/live/mine), captures this tab restricted to the box, and joins that call as my
// share-only second connection (SafeShare.connect: mesh with a pass of its own, Galène with the Allow
// pass into the screen group, so the usual stage consent applies). A sharing line with Stop; it stops
// when the box leaves the page or the browser stops the capture. While it is shared the box carries
// the grammar's ocs__capture: Element Capture sends an element alone only while it is its own
// stacking context.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

/** new SafeShare(button, {box, words, api, connect}).press() */
export class SafeShare {
  static CAPTURE = 'ocs__capture';

  constructor(button, {
    box, words = {}, api, connect, win = globalThis, document = globalThis.document, reasonWords = () => '',
    MutationObserver = globalThis.MutationObserver,
  }) {
    Object.assign(this, { button, box, words, api, connect, win, document, reasonWords, MutationObserver });
    this.line = null; // the message or the sharing line under the button
    this.sharing = null; // {room, stream, stop}
    this.isolated = false; // whether this share gave the box ocs__capture
    this.busy = false; // a press or a pick is still starting
  }

  /** Whether this browser can capture just one element of the page. */
  supported() {
    const devices = this.win.navigator?.mediaDevices;
    return typeof devices?.getDisplayMedia === 'function'
      && (typeof this.win.RestrictionTarget?.fromElement === 'function' || typeof this.win.CropTarget?.fromElement === 'function');
  }

  async press() {
    if (this.sharing || this.busy) return;
    await this.whileBusy(() => this.start());
  }

  async share(call) {
    if (this.sharing || this.busy) return;
    await this.whileBusy(() => this.capture(call));
  }

  // One press or pick at a time: the browser's picker takes a while, and a second would open another.
  async whileBusy(work) {
    this.busy = true;
    try {
      await work();
    } finally {
      this.busy = false;
    }
  }

  async start() {
    if (!this.supported()) {
      this.say(CallDom.callout(this.words.unsupported));
      return;
    }
    let calls;
    try {
      calls = await this.api.request('GET', '/live/mine');
    } catch (error) {
      this.say(CallDom.callout(this.reasonWords(error?.reason)));
      return;
    }
    const live = Array.isArray(calls) ? calls.filter((call) => Number.isInteger(call?.id) && call.id > 0) : [];
    if (!live.length) {
      this.say(CallDom.callout(this.words.none));
      return;
    }
    if (live.length === 1) {
      await this.capture(live[0]);
      return;
    }
    const choices = live.map((call) => {
      const choice = CallDom.button(this.titleOf(call), 'ocs__btn small', { attrs: { 'data-call-share': 'pick' } });
      choice.addEventListener('click', () => this.share(call));
      return choice;
    });
    const list = CallDom.el('div', 'ocs__stack');
    list.append(CallDom.el('p', 'ocs__text', { text: this.words.pick }), CallDom.links(...choices));
    this.say(list);
  }

  titleOf(call) {
    return typeof call?.title === 'string' && call.title.trim() ? call.title : this.words.untitled ?? '';
  }

  async capture(call) {
    let stream = null;
    try {
      stream = await this.win.navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'browser' }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude',
      });
      const [track] = stream.getVideoTracks();
      this.isolate();
      try {
        await SafeShare.restrict(this.win, track, this.box);
      } catch (error) {
        this.release();
        stream.getTracks().forEach((each) => each.stop());
        this.say(CallDom.callout(this.words.wrong_tab));
        return;
      }
      const room = await this.connect(call, stream);
      this.started(call, room, stream, track);
    } catch (error) {
      this.release();
      stream?.getTracks().forEach((each) => each.stop());
      this.say(CallDom.callout(error?.reason ? this.reasonWords(error.reason) : this.words.failed));
    }
  }

  // The box becomes its own stacking context for the browser to send it alone; a box the page had
  // already made one keeps the class when the share ends.
  isolate() {
    this.isolated = !this.box.classList.contains(SafeShare.CAPTURE);
    if (this.isolated) this.box.classList.add(SafeShare.CAPTURE);
  }

  release() {
    if (this.isolated) this.box.classList.remove(SafeShare.CAPTURE);
    this.isolated = false;
  }

  /** The capture of this tab, restricted to one element (RestrictionTarget), or cropped to it (CropTarget). */
  static async restrict(win, track, element) {
    if (typeof win.RestrictionTarget?.fromElement === 'function' && typeof track?.restrictTo === 'function') {
      await track.restrictTo(await win.RestrictionTarget.fromElement(element));
      return;
    }
    if (typeof win.CropTarget?.fromElement === 'function' && typeof track?.cropTo === 'function') {
      await track.cropTo(await win.CropTarget.fromElement(element));
      return;
    }
    throw new Error('This tab can’t be limited to one box');
  }

  started(call, room, stream, track) {
    const stop = () => this.stop();
    const button = CallDom.button(this.words.stop, 'ocs__btn small ocs__banner-action', { attrs: { 'data-call-share': 'stop' } });
    button.addEventListener('click', stop);
    const banner = CallDom.el('div', 'ocs__banner ocs__banner--live', { attrs: { role: 'status' } });
    banner.append(CallDom.el('p', 'ocs__banner-text', { text: CallModel.format(this.words.sharing ?? '', { title: this.titleOf(call) }) }), button);
    track?.addEventListener?.('ended', stop);
    const watch = typeof this.MutationObserver === 'function' ? new this.MutationObserver(() => {
      if (!this.box.isConnected) stop();
    }) : null;
    watch?.observe(this.document.body ?? this.document, { childList: true, subtree: true });
    this.sharing = { room, stream, track, watch, stop };
    this.say(banner);
  }

  async stop() {
    const sharing = this.sharing;
    if (!sharing) return;
    this.sharing = null;
    sharing.watch?.disconnect();
    sharing.track?.removeEventListener?.('ended', sharing.stop);
    try {
      await sharing.room?.disconnect?.();
    } catch (error) {
      console.warn('Calls: the shared box’s connection did not close cleanly', error);
    }
    sharing.stream.getTracks().forEach((each) => each.stop());
    this.release();
    this.say(null);
  }

  // One line under the button at a time.
  say(node) {
    this.line?.remove();
    this.line = node;
    if (node) this.button.insertAdjacentElement?.('afterend', node) ?? this.button.parentNode?.insertBefore(node, this.button.nextSibling);
  }

  /**
   * The share-only connection for a call, as the call page opens one: mesh with a pass of its own
   * (Spring's mesh join with shareOnly), Galène with the Allow pass into the room's screen group.
   * The room classes are the kit's; nothing here sends a camera or a microphone.
   */
  static connector({ api, baseurl, javaURI, javaWebSocketURI = null, loadRooms, loadGalene, loadSocket, win = globalThis }) {
    return async (call, stream) => {
      const { CallRoom, MeshRoom } = await loadRooms();
      const shared = { devices: win.navigator?.mediaDevices ?? null, MediaStream: win.MediaStream, audioSink: null, onChange: () => {} };
      if (call.media === 'mesh') {
        const pass = await api.token(call.id);
        const { createChatSocket } = await loadSocket();
        const room = new MeshRoom({
          ...shared, api, callId: call.id, createSocket: createChatSocket, socketURI: javaWebSocketURI ?? javaURI,
          RTCPeerConnection: win.RTCPeerConnection, iceServers: Array.isArray(pass.iceServers) ? pass.iceServers : [], share: stream,
        });
        await room.connect(pass.url, pass.group, pass.token);
        return room;
      }
      const { pass } = (await api.allowDisplay(call.id)) ?? {};
      if (!pass) throw Object.assign(new Error('No screen pass'), { reason: 'NOT_ASKED' });
      const room = new CallRoom({ ...shared, ServerConnection: await loadGalene(baseurl), share: stream });
      await room.connect(pass.url, pass.group, pass.token);
      return room;
    };
  }
}
