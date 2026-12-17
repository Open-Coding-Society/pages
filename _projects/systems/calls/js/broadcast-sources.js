// What a broadcast sends from the console (UI-DIRECTION 6.17). A screen or a camera is captured in
// this browser before Go live, so the preview shows exactly what the TVs will; once Spring answers,
// BroadcastSender joins the broadcast's own Galène room with the present pass only its owner gets
// (POST /api/calls/broadcasts/{id}/pass) and sends it. An encoder (OBS) sends instead: EncoderKey
// shows its WHIP address and the station's key, which stays out of the page until the teacher asks
// to see it, and is never logged or put in a link.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

// What a masked key shows: the same length whatever the key, so nothing about it leaks.
const MASK = '••••••••••••••••';

/** Capturing and stopping a broadcast's source, used like Java's Math: BroadcastSources.capture(kind, devices). */
export class BroadcastSources {
  /**
   * The stream for a SCREEN (the browser's share picker) or a CAMERA (asked for apart from the
   * microphone, as the call page does, so a missing microphone names itself). Sound only when it goes
   * to the TVs. A refusal is the browser's own error (NotAllowedError, NotFoundError).
   */
  static async capture(kind, devices, { audio = false, MediaStream = globalThis.MediaStream } = {}) {
    if (kind === 'SCREEN') return devices.getDisplayMedia({ video: true, audio });
    if (kind !== 'CAMERA') throw new TypeError(`BroadcastSources.capture: ${String(kind)} is not captured in the browser`);
    const picture = await devices.getUserMedia({ video: CallModel.CAMERA });
    if (!audio) return picture;
    try {
      const sound = await devices.getUserMedia({ audio: true });
      return new MediaStream([...picture.getTracks(), ...sound.getTracks()]);
    } catch (error) {
      BroadcastSources.stop(picture);
      throw error;
    }
  }

  /** Ends every track of a captured source (the browser's "sharing" indicator goes too). */
  static stop(stream) {
    stream?.getTracks().forEach((track) => track.stop());
  }

  /** Galène's label for a kind's stream, which the TVs' receiver takes whatever it is. */
  static label(kind) {
    return kind === 'SCREEN' ? 'screenshare' : 'camera';
  }
}

/** const sender = new BroadcastSender({ServerConnection, onClosed}); await sender.send(pass, stream, label); sender.close(). */
export class BroadcastSender {
  constructor({ ServerConnection, onClosed = () => {} }) {
    this.ServerConnection = ServerConnection;
    this.onClosed = onClosed;
    this.sc = null;
  }

  /**
   * Joins the broadcast's room with the pass ({url, group, token}) and sends the stream once Galène
   * lists this page (protocol.js counts a page's streams only then). Resolves when it is sending.
   */
  send({ url, group, token }, stream, label) {
    return new Promise((resolve, reject) => {
      const sc = new this.ServerConnection();
      this.sc = sc;
      let sending = false;
      const fail = (error) => {
        if (sending) return;
        this.sc = null;
        sc.onclose = null;
        sc.close();
        reject(error);
      };
      sc.onconnected = () => {
        sc.join(group, undefined, { type: 'token', token }).catch(fail);
      };
      sc.onjoined = (kind, joinedGroup, permissions, status, data, error, message) => {
        if (kind === 'fail') fail(new Error(`Galène refused the broadcast's pass: ${message || error || 'no reason given'}`));
      };
      sc.onuser = (id, kind) => {
        if (kind !== 'add' || id !== sc.id || sending) return;
        try {
          BroadcastSender.publish(sc, stream, label);
        } catch (error) {
          fail(error);
          return;
        }
        sending = true;
        resolve();
      };
      sc.onclose = () => {
        if (!sending) {
          this.sc = null;
          reject(new Error('Could not reach the media server'));
          return;
        }
        if (this.sc === sc) this.sc = null;
        this.onClosed();
      };
      sc.connect(url);
    });
  }

  // One stream up, its tracks send-only; a stream that can't be set up is closed rather than left half made.
  static publish(sc, stream, label) {
    const c = sc.newUpStream();
    try {
      c.label = label;
      c.setStream(stream);
      stream.getTracks().forEach((track) => c.pc.addTransceiver(track, { direction: 'sendonly', streams: [stream] }));
    } catch (error) {
      c.close();
      throw error;
    }
    c.onerror = (error) => console.warn('Calls: Galène refused the broadcast\'s stream', error);
  }

  close() {
    const sc = this.sc;
    this.sc = null;
    if (!sc) return;
    sc.onclose = null;
    sc.close();
  }
}

/**
 * The encoder's panel: its WHIP address, the station's key (masked: Show, Copy, New key) and how long
 * the key works. EncoderKey.mount(slot, {text, key: {whipUrl, token, expiresIn}, onNewKey, clipboard}).
 */
export class EncoderKey {
  static mount(slot, options) {
    const panel = new EncoderKey(slot, options);
    panel.draw();
    return { destroy: () => panel.destroy() };
  }

  constructor(slot, { text, key, onNewKey, clipboard = globalThis.navigator?.clipboard, timers = globalThis }) {
    this.slot = slot;
    this.text = text;
    this.key = key;
    this.onNewKey = onNewKey;
    this.clipboard = clipboard;
    this.timers = timers;
    this.shown = false;
    this.expiry = null;
  }

  draw() {
    const text = this.text;
    const steps = CallDom.el('p', '', { text: CallModel.format(text.encoder_steps, { seconds: this.key.expiresIn }) });
    const address = EncoderKey.field(text.whip_url, CallDom.el('code', '', { text: this.key.whipUrl, attrs: { 'data-broadcast': 'whip-url' } }));
    this.value = CallDom.el('code', '', { text: MASK, attrs: { 'data-broadcast': 'key-value' } });
    const keyField = EncoderKey.field(text.whip_key, this.value);
    this.show = CallDom.button(text.show_key, 'ocs__btn small', { hook: null, attrs: { 'data-broadcast': 'show-key', 'aria-pressed': 'false' } });
    this.copy = CallDom.button(text.copy, 'ocs__btn small', { attrs: { 'data-broadcast': 'copy-key' } });
    this.renew = CallDom.button(text.new_key, 'ocs__btn small', { attrs: { 'data-broadcast': 'new-key' } });
    this.expired = CallDom.el('p', 'ocs__callout', { attrs: { 'data-broadcast': 'key-expired' } });
    this.onShow = () => this.toggle();
    this.onCopy = () => this.copyKey();
    this.onRenew = () => this.newKey();
    this.show.addEventListener('click', this.onShow);
    this.copy.addEventListener('click', this.onCopy);
    this.renew.addEventListener('click', this.onRenew);
    this.slot.replaceChildren(steps, address, keyField, CallDom.links(this.show, this.copy, this.renew));
    this.watchExpiry();
  }

  // A label over a value the teacher copies into the encoder.
  static field(label, value) {
    const field = CallDom.el('div', 'ocs__field');
    field.append(CallDom.el('p', 'ocs__label', { text: label }), value);
    return field;
  }

  toggle() {
    this.shown = !this.shown;
    this.value.textContent = this.shown ? this.key.token : MASK;
    this.show.setAttribute('aria-pressed', this.shown ? 'true' : 'false');
    CallDom.relabel(this.show, this.shown ? this.text.hide_key : this.text.show_key);
  }

  async copyKey() {
    try {
      await this.clipboard.writeText(this.key.token);
      CallDom.relabel(this.copy, this.text.copied);
    } catch (error) {
      console.warn('Calls: the key could not be copied; Show it and copy it by hand', error?.name);
    }
  }

  async newKey() {
    const key = await this.onNewKey();
    if (!key?.token) return;
    this.key = key;
    this.shown = false;
    this.destroyTimer();
    this.draw();
  }

  // The key works for expiresIn seconds from Galène's point of view; after that the encoder needs a new one.
  watchExpiry() {
    const seconds = Number(this.key.expiresIn);
    if (!(seconds > 0)) return;
    this.expiry = this.timers.setTimeout(() => {
      this.expiry = null;
      this.expired.textContent = this.text.key_expired;
      this.slot.insertBefore(this.expired, this.slot.firstChild);
    }, seconds * 1000);
  }

  destroyTimer() {
    if (this.expiry !== null) this.timers.clearTimeout(this.expiry);
    this.expiry = null;
  }

  destroy() {
    this.destroyTimer();
    this.show?.removeEventListener('click', this.onShow);
    this.copy?.removeEventListener('click', this.onCopy);
    this.renew?.removeEventListener('click', this.onRenew);
    this.key = null;
    this.slot.replaceChildren();
  }
}
