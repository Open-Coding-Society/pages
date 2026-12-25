// The step before a call: a preview of your camera, Mic and Camera toggles, and Join. The lobby
// owns the camera and microphone until a join works; then the room takes them (handOver). While
// someone waits for a teacher, or for a teacher to resume them, the preview stays and the lobby
// says why.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

const MIC_ICONS = ['fa-microphone', 'fa-microphone-slash'];
const CAMERA_ICONS = ['fa-video', 'fa-video-slash'];

/**
 * The lobby card: new CallLobby({...}), then await lobby.start(). devices is the browser's
 * navigator.mediaDevices; wants ({audio, video}) overrides what the purpose turns on, so someone
 * sent back from a call finds their camera and microphone as they had them.
 */
export class CallLobby {
  constructor({ root, strings, devices, purpose, wants = null, onJoin }) {
    this.t = strings.text;
    this.devices = devices;
    this.onJoin = onJoin;
    this.audio = null;
    this.video = null;
    this.videoStream = null; // the camera's stream, for the preview
    this.wants = wants ? { audio: Boolean(wants.audio), video: Boolean(wants.video) } : { audio: true, video: purpose.camera };
    this.missing = false; // a device the browser refused or doesn't have
    this.busy = false;
    this.opening = new Set(); // 'audio' or 'video' while the browser is still asked for it
    this.pending = new Set(); // those requests, so a Join can wait for every one of them
    this.destroyed = false;
    this.preview = CallDom.video(this.t.camera);
    this.previewTrack = null;
    this.cameraOff = CallDom.el('abbr', 'ocs__avatar', { attrs: { title: this.t.camera_off } });
    this.cameraOff.appendChild(CallDom.el('i', `fas ${CAMERA_ICONS[1]}`, { attrs: { 'aria-hidden': 'true' } }));

    this.card = CallDom.el('div', 'ocs__card ocs__stack', { attrs: { 'data-call': 'lobby' } });
    this.view = CallDom.el('div'); // the preview, or the camera-off avatar
    this.mic = CallDom.button(this.t.mic, 'ocs__btn small', { hook: 'lobby-mic', icon: MIC_ICONS[0] });
    this.camera = CallDom.button(this.t.camera, 'ocs__btn small', { hook: 'lobby-camera', icon: CAMERA_ICONS[0] });
    this.join = CallDom.button(this.t.join, 'ocs__btn medium accent fill', { hook: 'join' });
    this.status = CallDom.el('p', 'ocs__text', { attrs: { role: 'status' } });
    const row = CallDom.el('div', 'ocs__links');
    row.append(this.mic, this.camera, this.join);
    // The preview and the rest share a row on a wide window, so Mic, Camera and Join stay on the
    // screen however tall the preview would be; a phone stacks them, under the preview. The status
    // (waiting for a teacher, devices missing) sits under the buttons it explains, so an empty one
    // leaves no gap between the title and the buttons.
    const side = CallDom.el('div', 'ocs__stack');
    side.append(CallDom.el('h2', 'ocs__section-title', { text: this.t.lobby_title }), row, this.status);
    const split = CallDom.el('div', 'ocs__split');
    split.append(this.view, side);
    this.card.appendChild(split);
    root.appendChild(this.card);

    this.onMic = () => this.toggle('audio');
    this.onCamera = () => this.toggle('video');
    this.onJoinClick = () => { if (!this.busy) this.onJoin(); };
    this.mic.addEventListener('click', this.onMic);
    this.camera.addEventListener('click', this.onCamera);
    this.join.addEventListener('click', this.onJoinClick);
  }

  /**
   * Asks for the camera and microphone the purpose wants, each on its own, so one missing doesn't
   * stop the other. Resolves when both have answered.
   */
  start() {
    const kinds = ['audio', 'video'].filter((kind) => this.wants[kind]);
    kinds.forEach((kind) => this.opening.add(kind));
    this.draw();
    return Promise.all(kinds.map((kind) => this.open(kind))).then(() => { if (!this.destroyed) this.draw(); });
  }

  /** Settles when every device the lobby is still asking for has answered; a Join waits for it. */
  get ready() {
    return Promise.all([...this.pending]).then(() => undefined);
  }

  /** The tracks to send when the call starts; null for a device that is off. */
  tracks() {
    return { audio: this.audio, video: this.video };
  }

  /** The room now owns the tracks: the lobby won't stop them. */
  handOver() {
    this.preview.srcObject = null;
    this.previewTrack = null;
    this.audio = null;
    this.video = null;
    this.videoStream = null;
  }

  /** Says why the lobby is still here: waiting, or Spring couldn't hand out a token. */
  setStatus(text) {
    this.status.textContent = text;
  }

  /** While a join is in flight, Join says so and nothing in the lobby changes under it. */
  setBusy(busy) {
    this.busy = busy;
    this.join.disabled = busy;
    this.join.textContent = busy ? this.t.joining : this.t.join;
    this.lockToggles();
  }

  destroy() {
    this.destroyed = true;
    this.mic.removeEventListener('click', this.onMic);
    this.camera.removeEventListener('click', this.onCamera);
    this.join.removeEventListener('click', this.onJoinClick);
    this.preview.srcObject = null;
    this.audio?.stop();
    this.video?.stop();
    this.audio = null;
    this.video = null;
    this.card.remove();
  }

  open(kind) {
    const request = this.request(kind);
    this.pending.add(request);
    request.finally(() => this.pending.delete(request));
    return request;
  }

  async request(kind) {
    this.opening.add(kind);
    try {
      if (!this.devices) throw new Error('This browser gives the page no camera or microphone');
      const stream = await this.devices.getUserMedia(kind === 'audio' ? { audio: true } : { video: CallModel.CAMERA });
      const [track] = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
      if (!track) throw new Error(`The browser gave no ${kind === 'audio' ? 'microphone' : 'camera'}`);
      if (this.destroyed) {
        track.stop(); // the page was left while the browser was still asking
        return;
      }
      this[kind] = track;
      if (kind === 'video') this.videoStream = stream;
      this.wants[kind] = true;
    } catch (error) {
      // NotAllowedError (refused), NotFoundError (no device) or NotReadableError (in use elsewhere).
      console.warn(`Calls: the ${kind === 'audio' ? 'microphone' : 'camera'} is not available`, error);
      this[kind] = null;
      this.wants[kind] = false;
      this.missing = true;
    } finally {
      this.opening.delete(kind);
    }
  }

  async toggle(kind) {
    if (this.busy || this.opening.has(kind) || this.destroyed) return;
    if (this[kind]) {
      if (kind === 'video') {
        this.preview.srcObject = null;
        this.videoStream = null;
      }
      this[kind].stop();
      this[kind] = null;
      this.wants[kind] = false;
    } else {
      const opened = this.open(kind);
      this.draw();
      await opened;
    }
    if (!this.destroyed) this.draw();
  }

  // A toggle waits while its device is opening or a join is taking the tracks.
  lockToggles() {
    this.mic.disabled = this.busy || this.opening.has('audio');
    this.camera.disabled = this.busy || this.opening.has('video');
  }

  draw() {
    CallDom.setToggle(this.mic, Boolean(this.audio), MIC_ICONS);
    CallDom.setToggle(this.camera, Boolean(this.video), CAMERA_ICONS);
    this.lockToggles();
    if (this.video && this.previewTrack !== this.video) {
      this.preview.srcObject = this.videoStream;
      this.previewTrack = this.video;
    }
    if (!this.video) this.previewTrack = null;
    const shown = this.video ? this.preview : this.cameraOff;
    if (this.view.firstChild !== shown) this.view.replaceChildren(shown);
    if (!this.audio && !this.video && this.missing) this.setStatus(this.t.lobby_no_devices);
    else if (this.status.textContent === this.t.lobby_no_devices) this.setStatus('');
  }
}
