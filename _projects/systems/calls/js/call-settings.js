// What this school's calls can do, from Spring's GET /api/calls/settings (signed in) or
// /api/calls/settings/public (signed out, Booleans only). Every part of a page reads one answer.
// Anything but a good answer (401, 404 from an older Spring, 5xx, no network, bad JSON) means every
// feature is off, so a page never shows a tool its Spring can't run.

const MEDIA = new Set(['mesh', 'galene']);
const loads = new WeakMap(); // a CallsApi -> its one settings request

const plain = (value) => ['boolean', 'number', 'string'].includes(typeof value);

/** const settings = await CallSettings.load(api); settings.value('display.max-shown'). */
export class CallSettings {
  constructor({ media = 'mesh', mediaConfigured = false, minPollSeconds = 5, features = {}, off = false } = {}) {
    this.media = media;
    this.mediaConfigured = mediaConfigured;
    this.minPollSeconds = minPollSeconds;
    this.features = features;
    this.off = off;
    Object.freeze(this);
  }

  /** Every feature off: what a page uses when Spring didn't answer. */
  static none() {
    return new CallSettings({ off: true });
  }

  /** The signed-in settings, asked once per CallsApi. */
  static load(api, { warn = (message, error) => console.warn(message, error) } = {}) {
    if (!loads.has(api)) loads.set(api, CallSettings.read(() => api.settings(), { booleansOnly: false, warn }));
    return loads.get(api);
  }

  /** The signed-out settings: the media and the features that are Booleans. */
  static loadPublic(api, { warn = (message, error) => console.warn(message, error) } = {}) {
    return CallSettings.read(() => api.publicSettings(), { booleansOnly: true, warn });
  }

  /** A feature's value, or null when it is missing (off). */
  value(key) {
    return Object.hasOwn(this.features, key) ? this.features[key] : null;
  }

  /** Whether Spring named the feature at all. */
  has(key) {
    return Object.hasOwn(this.features, key);
  }

  static async read(ask, { booleansOnly, warn }) {
    let answer;
    try {
      answer = await ask();
    } catch (error) {
      warn('Calls: the calls settings could not be read, so every feature is off', error);
      return CallSettings.none();
    }
    if (answer === null || typeof answer !== 'object' || Array.isArray(answer)
        || answer.features === null || typeof answer.features !== 'object' || Array.isArray(answer.features)) {
      warn('Calls: the calls settings were not an answer, so every feature is off', answer);
      return CallSettings.none();
    }
    const features = {};
    Object.entries(answer.features).forEach(([key, value]) => {
      if (booleansOnly ? typeof value === 'boolean' : plain(value)) features[key] = value;
    });
    const seconds = Number(answer.feed?.minPollSeconds);
    return new CallSettings({
      media: MEDIA.has(answer.media) ? answer.media : 'mesh',
      mediaConfigured: answer.mediaConfigured === true,
      minPollSeconds: Number.isFinite(seconds) && seconds >= 1 ? seconds : 5,
      features: Object.freeze(features),
    });
  }
}
