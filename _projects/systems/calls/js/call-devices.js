// The lobby's devices: the camera, microphone and speaker pickers (remembered in this browser), the
// mic level for the meter, and which reason file a device error is (MEDIA_BLOCKED and friends), so
// the lobby says one clear line with one action. The speaker picker shows only where the browser can
// send sound to a chosen device (setSinkId).

const KINDS = Object.freeze(['videoinput', 'audioinput', 'audiooutput']);
const STORAGE = 'ocs-call-devices';

/** new CallDevices({mediaDevices, storage}); await list(); choose(kind, id); constraints('audio'). */
export class CallDevices {
  static KINDS = KINDS;

  constructor({ mediaDevices = globalThis.navigator?.mediaDevices ?? null, storage = CallDevices.storage() } = {}) {
    this.mediaDevices = mediaDevices;
    this.storage = storage;
    this.choices = CallDevices.read(storage);
  }

  static storage() {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null; // storage turned off: choices last until the page closes
    }
  }

  static read(storage) {
    try {
      const saved = JSON.parse(storage?.getItem(STORAGE) ?? '{}');
      return saved !== null && typeof saved === 'object' ? saved : {};
    } catch {
      return {};
    }
  }

  /** The browser's error for a device, as a reason file's code. */
  static reasonFor(error) {
    const name = error?.name ?? '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'MEDIA_BLOCKED';
    if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return 'MEDIA_IN_USE';
    return 'MEDIA_NOT_FOUND';
  }

  /** Which browser's unblock steps to show: chrome, edge, safari, firefox or default. */
  static browser(userAgent = '') {
    if (/Edg\//.test(userAgent)) return 'edge';
    if (/Firefox\//.test(userAgent)) return 'firefox';
    if (/Chrome\//.test(userAgent)) return 'chrome';
    if (/Safari\//.test(userAgent)) return 'safari';
    return 'default';
  }

  /** Whether sound can go to a chosen speaker (Chrome, Edge, Firefox; not Safari yet). */
  static canPickSpeaker(element) {
    return typeof element?.setSinkId === 'function';
  }

  /** {videoinput: [...], audioinput: [...], audiooutput: [...]}; labels are empty until access is given. */
  async list() {
    const lists = Object.fromEntries(KINDS.map((kind) => [kind, []]));
    if (typeof this.mediaDevices?.enumerateDevices !== 'function') return lists;
    try {
      (await this.mediaDevices.enumerateDevices()).forEach((device) => {
        if (lists[device.kind] && device.deviceId) lists[device.kind].push(device);
      });
    } catch {
      // No list: the pickers stay hidden and the browser's defaults are used.
    }
    return lists;
  }

  choose(kind, deviceId) {
    this.choices = { ...this.choices, [kind]: deviceId };
    try {
      this.storage?.setItem(STORAGE, JSON.stringify(this.choices));
    } catch {
      // Storage full or off: the choice lasts until the page closes.
    }
  }

  chosen(kind) {
    return typeof this.choices[kind] === 'string' ? this.choices[kind] : null;
  }

  /** What getUserMedia gets for 'audio' or 'video' (the camera keeps its size). */
  constraints(kind, base = {}) {
    const id = this.chosen(kind === 'audio' ? 'audioinput' : 'videoinput');
    const wanted = id ? { ...base, deviceId: { exact: id } } : (Object.keys(base).length ? base : true);
    return { [kind]: wanted };
  }

  /** The loudest sample in the analyser's window, 0 (silence) to 1 (full scale). */
  static levelOf(analyser) {
    const samples = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(samples);
    let peak = 0;
    samples.forEach((sample) => { peak = Math.max(peak, Math.abs(sample - 128)); });
    return Math.min(1, peak / 128);
  }
}
