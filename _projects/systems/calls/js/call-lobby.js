// The step before a call: your self-view, Mic and Camera toggles, the camera, microphone and
// speaker pickers with a mic level meter, and Join (in the page's header row when the page gives
// it a place). The lobby owns the camera and microphone until a join works; then the room takes
// them (handOver). When a device fails, the lobby says its reason file's one line and offers its
// one action (Join without camera, Try again). While someone waits for a teacher, or for a teacher
// to resume them, the preview stays and the lobby says why.
import { CallDevices } from './call-devices.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

const MIC_ICONS = ['fa-microphone', 'fa-microphone-slash'];
const CAMERA_ICONS = ['fa-video', 'fa-video-slash'];
const METER_EVERY_MS = 100;

/**
 * The lobby card: new CallLobby({...}), then await lobby.start(). devices is the browser's
 * navigator.mediaDevices; wants ({audio, video}) overrides what the purpose turns on, so someone
 * sent back from a call finds their camera and microphone as they had them. reasonFor(code) gives
 * a reason file's {text, action, steps} or null; joinSlot is where Join goes.
 */
export class CallLobby {
  constructor({
    root, strings, devices, purpose, wants = null, onJoin, joinSlot = null, reasonFor = () => null,
    pickers = new CallDevices({ mediaDevices: devices }), AudioContext = globalThis.AudioContext ?? null,
    userAgent = globalThis.navigator?.userAgent ?? '', timers = { every: (fn, ms) => setInterval(fn, ms), stop: (id) => clearInterval(id) },
    motion = null,
  }) {
    this.t = strings.text;
    this.devices = devices;
    this.onJoin = onJoin;
    this.reasonFor = reasonFor;
    this.pickers = pickers;
    this.AudioContext = AudioContext;
    this.browser = CallDevices.browser(userAgent);
    this.timers = timers;
    this.motion = motion;
    this.paused = false;
    this.restoreJoin = null;
    this.audio = null;
    this.video = null;
    this.videoStream = null; // the camera's stream, for the preview
    this.wants = wants ? { audio: Boolean(wants.audio), video: Boolean(wants.video) } : { audio: true, video: purpose.camera };
    this.missing = { audio: null, video: null }; // each device's reason code when the browser refused it or has none
    this.busy = false;
    this.opening = new Set(); // 'audio' or 'video' while the browser is asked for it
    this.pending = new Set(); // those requests, so a Join can wait for every one of them
    this.destroyed = false;
    this.meterTimer = null;
    this.listening = null; // {context, analyser} for the meter
    this.preview = CallDom.el('video', 'ocs__pane-media', { attrs: { autoplay: '', playsinline: '', muted: '', 'aria-label': this.t.camera } });
    this.preview.muted = true;
    this.previewTrack = null;
    this.cameraOff = CallDom.el('abbr', 'ocs__avatar', { attrs: { title: this.t.camera_off } });
    this.cameraOff.appendChild(CallDom.el('i', `fas ${CAMERA_ICONS[1]}`, { attrs: { 'aria-hidden': 'true' } }));

    // A plain card, not a stack: each row's own margin spaces it, so a row with nothing in it
    // (the status before there is one) takes no room.
    this.card = CallDom.el('div', 'ocs__card', { attrs: { 'data-call': 'lobby' } });
    // Your camera here becomes your tile in the call: the same name for the view transition.
    this.view = CallDom.el('figure', 'ocs__pane ocs__pane--tile', { attrs: { 'data-call': 'self-view' } });
    this.view.style.setProperty?.('--ocs-pane-name', 'ocs-self');
    this.mic = CallDom.button(this.t.mic, 'ocs__btn small', { hook: 'lobby-mic', icon: MIC_ICONS[0] });
    this.camera = CallDom.button(this.t.camera, 'ocs__btn small', { hook: 'lobby-camera', icon: CAMERA_ICONS[0] });
    this.join = CallDom.button(this.t.join, 'ocs__btn medium accent fill', { hook: 'join' });
    this.status = CallDom.el('p', 'ocs__text', { attrs: { role: 'status', id: 'callLobbyStatus' } });
    this.help = CallDom.el('p', 'ocs__text', { attrs: { 'data-call': 'media-help', hidden: '' } });
    this.action = null; // the media state's one action
    this.join.setAttribute('aria-describedby', 'callLobbyStatus');
    const toggles = CallDom.el('div', 'ocs__links');
    toggles.append(this.mic, this.camera);
    // Other systems' lobby notes (data/call_panels with slot: lobby): a briefing, the room TV's
    // state, under the toggles.
    this.slot = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call-slot': 'lobby' } });
    const self = CallDom.el('div', 'ocs__stack');
    self.append(this.view, toggles, this.slot);
    // The preview takes the wide column; the pickers join the narrow one once the browser has
    // listed the devices (ocs__enter: they rise in), so the preview never moves.
    this.fields = CallDom.el('div', 'ocs__stack ocs__enter', { attrs: { 'data-call': 'devices' } });
    this.split = CallDom.el('div', 'ocs__split ocs__split--aside-end');
    this.split.append(self);
    // The card's header row: its title, then the status line and its one action (and Join, when the
    // page has no place for it) together on the right, wrapping under the title on a phone.
    const header = CallDom.el('div', 'ocs__card-header');
    this.statusRow = CallDom.el('div', 'ocs__links');
    this.statusRow.append(this.status);
    header.append(CallDom.el('h3', 'ocs__section-title', { text: this.t.lobby_title }), this.statusRow);
    this.card.append(header, this.help, this.split);
    if (joinSlot) joinSlot.appendChild(this.join);
    else this.statusRow.appendChild(this.join);
    root.appendChild(this.card);

    this.onMic = () => this.toggle('audio');
    this.onCamera = () => this.toggle('video');
    this.onJoinClick = () => { if (!this.busy) this.onJoin(); };
    this.mic.addEventListener('click', this.onMic);
    this.camera.addEventListener('click', this.onCamera);
    this.join.addEventListener('click', this.onJoinClick);
    this.selects = [];
    this.meter = CallDom.el('meter', 'ocs__meter', { attrs: { min: '0', max: '1', low: '0.15', high: '0.8', optimum: '0.4', value: '0', 'aria-label': this.t.mic_level } });
    // The meter joins the pickers, under the microphone, while it listens.
    this.meterField = CallDom.el('div', 'ocs__field', { attrs: { 'data-call': 'mic-level' } });
    this.micField = null;
    this.meterField.append(CallDom.el('label', 'ocs__label', { text: this.t.mic_level }), this.meter);
  }

  /**
   * Asks for the camera and microphone the purpose wants, each on its own, so one missing doesn't
   * stop the other. Resolves when both have answered, then lists the devices for the pickers.
   */
  start() {
    const kinds = ['audio', 'video'].filter((kind) => this.wants[kind]);
    kinds.forEach((kind) => this.opening.add(kind));
    this.draw();
    return Promise.all(kinds.map((kind) => this.open(kind))).then(async () => {
      if (this.destroyed) return;
      this.draw();
      await this.listDevices();
    });
  }

  /** Settles when every device the lobby is still asking for has answered; a Join waits for it. */
  get ready() {
    return Promise.all([...this.pending]).then(() => undefined);
  }

  /** The tracks to send when the call starts; null for a device that is off. */
  tracks() {
    return { audio: this.audio, video: this.video };
  }

  /** The speaker the person picked, or null for the browser's default. */
  speaker() {
    return this.pickers.chosen('audiooutput');
  }

  /**
   * A copy of the microphone for the call's muted nudge: it keeps hearing your voice while the
   * call's own track is off, and only feeds a level meter on this page. null without a mic.
   */
  voice() {
    return typeof this.audio?.clone === 'function' ? this.audio.clone() : null;
  }

  /** The room now owns the tracks: the lobby won't stop them. */
  handOver() {
    this.stopMeter();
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

  /** While a join is in flight, Join says so (the kit's pending state) and nothing in the lobby changes under it. */
  setBusy(busy) {
    this.busy = busy;
    if (this.motion) {
      if (busy && !this.restoreJoin) this.restoreJoin = this.motion.Feedback.pending(this.join, this.t.joining);
      if (!busy && this.restoreJoin) {
        this.restoreJoin();
        this.restoreJoin = null;
      }
    } else {
      this.join.setAttribute('aria-busy', busy ? 'true' : 'false');
      this.join.textContent = busy ? this.t.joining : this.t.join;
    }
    this.join.disabled = busy || this.paused;
    this.lockToggles();
  }

  /** A teacher paused you: Join stays off, and the status beside it says why, until you are resumed. */
  setPaused(paused) {
    this.paused = paused;
    this.join.disabled = this.busy || paused;
  }

  destroy() {
    this.destroyed = true;
    this.restoreJoin?.();
    this.restoreJoin = null;
    this.stopMeter();
    this.mic.removeEventListener('click', this.onMic);
    this.camera.removeEventListener('click', this.onCamera);
    this.join.removeEventListener('click', this.onJoinClick);
    this.selects.forEach(([select, handler]) => select.removeEventListener('change', handler));
    this.clearAction();
    this.preview.srcObject = null;
    this.audio?.stop();
    this.video?.stop();
    this.audio = null;
    this.video = null;
    this.join.remove();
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
      const stream = await this.devices.getUserMedia(this.pickers.constraints(kind, kind === 'video' ? CallModel.CAMERA : {}));
      const [track] = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
      if (!track) throw new Error(`The browser gave no ${kind === 'audio' ? 'microphone' : 'camera'}`);
      if (this.destroyed) {
        track.stop(); // the page was left while the browser was still asking
        return;
      }
      this[kind]?.stop();
      this[kind] = track;
      if (kind === 'video') this.videoStream = stream;
      if (kind === 'audio') this.listen(stream);
      this.wants[kind] = true;
      this.missing[kind] = null;
    } catch (error) {
      // NotAllowedError (refused), NotFoundError (no device) or NotReadableError (in use elsewhere).
      console.warn(`Calls: the ${kind === 'audio' ? 'microphone' : 'camera'} is not available`, error);
      this[kind] = null;
      this.wants[kind] = false;
      this.missing[kind] = CallDevices.reasonFor(error);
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
      if (kind === 'audio') this.stopMeter();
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
    this.view.classList.toggle('ocs__pane--waiting', !this.video);
    this.drawMediaState();
  }

  // A device that failed says its reason file's line, the browser's steps to unblock it, and one action.
  drawMediaState() {
    const cameraFailed = !this.video && Boolean(this.missing.video);
    const failing = (cameraFailed && this.missing.video) || (!this.audio && this.missing.audio) || null;
    const reason = failing ? this.reasonFor(failing) : null;
    const words = reason?.text ?? (failing ? this.t.lobby_no_devices : null);
    const owned = [this.t.lobby_no_devices, ...(this.shownReason ? [this.shownReason] : [])];
    if (words) this.setStatus(words);
    else if (owned.includes(this.status.textContent)) this.setStatus('');
    this.shownReason = words;
    const steps = reason?.steps ? (reason.steps[this.browser] ?? reason.steps.default ?? null) : null;
    this.help.textContent = steps ?? '';
    this.help.hidden = !steps;
    this.clearAction();
    // The actions are about the camera (Join without camera, Try again): none while only the mic fails.
    if (reason?.action && cameraFailed) this.showAction(reason.action);
  }

  showAction(action) {
    const run = {
      'join-without-camera': () => { if (!this.busy) this.onJoin(); },
      'try-devices': () => this.retryDevices(),
    }[action.id];
    if (!run) return;
    const button = CallDom.button(action.label, 'ocs__btn small', { hook: action.id });
    button.addEventListener('click', run);
    this.action = [button, run];
    this.statusRow.insertBefore(button, this.status.nextSibling);
  }

  clearAction() {
    if (!this.action) return;
    const [button, run] = this.action;
    button.removeEventListener('click', run);
    button.remove();
    this.action = null;
  }

  async retryDevices() {
    await Promise.all(['audio', 'video'].filter((kind) => !this[kind] && this.missing[kind]).map((kind) => this.open(kind)));
    if (!this.destroyed) this.draw();
  }

  // The pickers, once the browser has said which devices there are (names come with access).
  async listDevices() {
    const lists = await this.pickers.list();
    if (this.destroyed) return;
    const speakerProbe = typeof document.createElement === 'function' ? document.createElement('audio') : null;
    const fields = [
      ['videoinput', this.t.camera_picker, 'video'],
      ['audioinput', this.t.mic_picker, 'audio'],
      ...(CallDevices.canPickSpeaker(speakerProbe) ? [['audiooutput', this.t.speaker_picker, null]] : []),
    ].filter(([kind]) => lists[kind].length > 0);
    if (!fields.length) return;
    // The meter sits under the microphone it measures.
    this.fields.replaceChildren(...fields.flatMap(([kind, label, track]) => {
      const field = this.field(kind, label, track, lists[kind]);
      if (kind !== 'audioinput') return [field];
      this.micField = field;
      return this.listening ? [field, this.meterField] : [field];
    }));
    if (this.fields.parentNode !== this.split) this.split.appendChild(this.fields);
  }

  field(kind, label, track, devices) {
    const id = `callPick-${kind}`;
    const field = CallDom.el('div', 'ocs__field');
    const select = CallDom.el('select', 'ocs__input', { attrs: { id, 'data-call': `pick-${kind}` } });
    devices.forEach((device, index) => {
      const option = CallDom.el('option', '', { text: device.label || CallModel.format(this.t.device_n, { label, n: index + 1 }), attrs: { value: device.deviceId } });
      select.appendChild(option);
    });
    select.value = this.pickers.chosen(kind) ?? devices[0].deviceId;
    const handler = () => {
      this.pickers.choose(kind, select.value);
      if (track && this[track]) this.swap(track);
    };
    select.addEventListener('change', handler);
    this.selects.push([select, handler]);
    field.append(CallDom.el('label', 'ocs__label', { text: label, attrs: { for: id } }), select);
    return field;
  }

  // A new device picked while its kind is on: open the new one and let the old one go.
  async swap(kind) {
    if (this.opening.has(kind) || this.busy) return;
    await this.open(kind);
    if (!this.destroyed) this.draw();
  }

  // The mic level, from an analyser on your microphone, about ten times a second while visible.
  listen(stream) {
    this.stopMeter();
    if (!this.AudioContext) return;
    try {
      const context = new this.AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      context.resume?.().catch(() => {});
      this.listening = { context, analyser };
    } catch (error) {
      console.warn('Calls: the mic level meter could not start', error);
      return;
    }
    if (this.micField?.parentNode === this.fields) this.fields.insertBefore(this.meterField, this.micField.nextSibling);
    this.meterTimer = this.timers.every(() => {
      if (document.hidden) return;
      this.meter.value = CallDevices.levelOf(this.listening.analyser);
    }, METER_EVERY_MS);
  }

  stopMeter() {
    this.meterField?.remove();
    if (this.meterTimer !== null) this.timers.stop(this.meterTimer);
    this.meterTimer = null;
    this.listening?.context.close?.().catch?.(() => {});
    this.listening = null;
  }
}
