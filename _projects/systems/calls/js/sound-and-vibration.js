// The Sounds and vibration card, on Calls home and in Profile's preferences: this browser's own
// choices for the motion kit's cues. Play sounds turns the knock, let in and on air cues on (the
// kit's SoundCues, off until a device turns them on; the AudioContext is made inside the click,
// the only place a browser allows it). Vibrate shows only on a phone that can, and is on unless
// turned off (Haptics reads localStorage ocs-haptics). Test sound plays the let-in cue.
import { CallDom } from './call-dom.js';

const HAPTICS = 'ocs-haptics';

/** SoundAndVibration.mount(root, {strings, motion}) builds the card; destroy() on the handle takes it back. */
export class SoundAndVibration {
  static mount(root, {
    strings, motion, storage = SoundAndVibration.storage(), navigator = globalThis.navigator ?? null,
    matchMedia = globalThis.matchMedia ?? null,
  }) {
    const t = strings.text;
    const card = CallDom.el('div', 'ocs__card ocs__stack', { attrs: { 'data-call': 'sounds-card' } });
    card.appendChild(CallDom.el('h3', 'ocs__section-title', { text: t.sounds_title }));
    const sounds = SoundAndVibration.toggle(t.sound_cues, 'sound-cues', motion.SoundCues.enabled);
    card.appendChild(sounds.label);
    let haptics = null;
    if (SoundAndVibration.canVibrate(navigator, matchMedia)) {
      haptics = SoundAndVibration.toggle(t.haptics, 'haptics', SoundAndVibration.read(storage) !== 'off');
      card.appendChild(haptics.label);
    }
    const test = CallDom.button(t.test_sound, 'ocs__btn small', { hook: 'test-sound', icon: 'fa-volume-high' });
    test.disabled = !sounds.input.checked;
    card.appendChild(CallDom.links(test));
    root.appendChild(card);

    const onSounds = () => {
      if (sounds.input.checked) {
        motion.SoundCues.enable(); // inside the change: the browser lets the page start audio now
        motion.SoundCues.play('admit');
      } else {
        motion.SoundCues.disable();
      }
      test.disabled = !sounds.input.checked;
    };
    const onHaptics = () => {
      SoundAndVibration.write(storage, haptics.input.checked ? null : 'off');
      if (haptics.input.checked) motion.Haptics.tap();
    };
    const onTest = () => {
      motion.SoundCues.enable();
      motion.SoundCues.play('admit');
    };
    sounds.input.addEventListener('change', onSounds);
    haptics?.input.addEventListener('change', onHaptics);
    test.addEventListener('click', onTest);
    return {
      element: card,
      destroy() {
        sounds.input.removeEventListener('change', onSounds);
        haptics?.input.removeEventListener('change', onHaptics);
        test.removeEventListener('click', onTest);
        card.remove();
      },
    };
  }

  // The grammar's switch: a checkbox in an ocs__toggle label.
  static toggle(words, name, checked) {
    const label = CallDom.el('label', 'ocs__toggle', { attrs: { 'data-pref': name } });
    const input = CallDom.el('input', 'ocs__toggle-input', { attrs: { type: 'checkbox' } });
    input.checked = checked;
    label.append(input, CallDom.el('span', 'ocs__toggle-track'), CallDom.el('span', 'ocs__toggle-label', { text: words }));
    return { label, input };
  }

  // A phone that can buzz: a touch screen with a coarse pointer and navigator.vibrate.
  static canVibrate(navigator, matchMedia) {
    if (typeof navigator?.vibrate !== 'function') return false;
    return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches === true;
  }

  static storage() {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }

  static read(storage) {
    try {
      return storage?.getItem(HAPTICS) ?? null;
    } catch {
      return null;
    }
  }

  static write(storage, value) {
    try {
      if (value === null) storage?.removeItem(HAPTICS);
      else storage?.setItem(HAPTICS, value);
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
  }
}
