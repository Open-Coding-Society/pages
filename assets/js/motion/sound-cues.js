// Opt-in sound cues, made with Web Audio (one oscillator and a gain envelope per note), so there
// are no audio files: a knock when someone asks for you, a rising pair when you're let in,
// on-air/off-air for a teacher's broadcast, and a bright rising pair when your team ships in a call. Each is 300ms or less, at most two notes, peaking near
// -18 dBFS. Off until this device turns them on (localStorage ocs-sound-cues = "on"). Browsers
// only let a page start audio inside a click, so enable() runs inside one: the toggle that turns
// cues on, or a page's Join click when cues are already on. Room screens call disable().

const KEY = 'ocs-sound-cues';
const PEAK = 0.125; // about -18 dBFS
const ATTACK = 0.01;
const CUES = Object.freeze({
  knock: [{ hz: 330, at: 0, for: 0.07, wave: 'triangle' }, { hz: 330, at: 0.13, for: 0.07, wave: 'triangle' }],
  admit: [{ hz: 523.25, at: 0, for: 0.12, wave: 'sine' }, { hz: 659.25, at: 0.13, for: 0.16, wave: 'sine' }],
  'on-air': [{ hz: 440, at: 0, for: 0.1, wave: 'sine' }, { hz: 880, at: 0.12, for: 0.16, wave: 'sine' }],
  'off-air': [{ hz: 659.25, at: 0, for: 0.1, wave: 'sine' }, { hz: 523.25, at: 0.12, for: 0.16, wave: 'sine' }],
  ship: [{ hz: 783.99, at: 0, for: 0.09, wave: 'sine' }, { hz: 1046.5, at: 0.11, for: 0.16, wave: 'sine' }],
});

export class SoundCues {
  static #context = null;

  static get enabled() {
    try {
      return globalThis.localStorage?.getItem(KEY) === 'on';
    } catch {
      return false;
    }
  }

  static enable() {
    SoundCues.#store('on');
    const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (typeof AudioContext !== 'function') return false;
    if (!SoundCues.#context || SoundCues.#context.state === 'closed') SoundCues.#context = new AudioContext();
    if (SoundCues.#context.state === 'suspended') SoundCues.#context.resume?.().catch(() => {});
    return true;
  }

  static disable() {
    SoundCues.#store('off');
    const context = SoundCues.#context;
    SoundCues.#context = null;
    context?.close?.().catch?.(() => {});
  }

  // Plays a cue; false when cues are off or this page has no AudioContext yet (enable() makes one).
  static play(name) {
    const notes = CUES[name];
    if (!notes) throw new Error(`SoundCues.play: there is no cue called "${name}"`);
    const context = SoundCues.#context;
    if (!SoundCues.enabled || !context || context.state === 'closed') return false;
    const start = context.currentTime;
    notes.forEach((note) => {
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = note.wave;
      tone.frequency.setValueAtTime(note.hz, start + note.at);
      gain.gain.setValueAtTime(0.0001, start + note.at);
      gain.gain.linearRampToValueAtTime(PEAK, start + note.at + ATTACK);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.at + note.for);
      tone.connect(gain);
      gain.connect(context.destination);
      tone.start(start + note.at);
      tone.stop(start + note.at + note.for + 0.02);
    });
    return true;
  }

  static #store(value) {
    try {
      globalThis.localStorage?.setItem(KEY, value);
    } catch {
      // Storage can be blocked; the choice then lasts for this visit only.
    }
  }
}
