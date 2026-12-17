// A small buzz on Android phones for the moments a thumb is busy: game pads, the quiz pad and
// pairing a screen. Nothing happens where the phone can't vibrate (iOS, Firefox, laptops, TVs),
// when the buzz isn't right after a tap (Chrome only vibrates inside a user activation) or when
// this device turned it off (localStorage ocs-haptics = "off", from the Sounds and vibration card).

const OFF_KEY = 'ocs-haptics';

export class Haptics {
  static tap() {
    return Haptics.#buzz(8);
  }

  static success() {
    return Haptics.#buzz([12, 40, 18]);
  }

  static error() {
    return Haptics.#buzz([24, 40, 24]);
  }

  static #buzz(pattern) {
    const navigator = globalThis.navigator;
    if (typeof navigator?.vibrate !== 'function' || !navigator.userActivation?.isActive) return false;
    try {
      if (globalThis.localStorage?.getItem(OFF_KEY) === 'off') return false;
      return Boolean(navigator.vibrate(pattern));
    } catch {
      return false;
    }
  }
}
