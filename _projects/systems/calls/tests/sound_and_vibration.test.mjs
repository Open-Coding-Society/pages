// The Sounds and vibration card: cues turn on inside the click (the kit's SoundCues makes its
// AudioContext there), Vibrate shows only on a phone that can and writes ocs-haptics, and Test
// sound plays the let-in cue.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { SoundAndVibration } from '../js/sound-and-vibration.js';
import { readStrings } from './helpers.mjs';

function fakeMotion(enabled = false) {
  const log = [];
  const SoundCues = {
    on: enabled,
    get enabled() { return this.on; },
    enable() { this.on = true; log.push('enable'); return true; },
    disable() { this.on = false; log.push('disable'); },
    play(name) { log.push(`play ${name}`); return this.on; },
  };
  return { log, motion: { SoundCues, Haptics: { tap: () => log.push('tap') } } };
}

function memoryStorage(values = {}) {
  const map = new Map(Object.entries(values));
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), map };
}

const phone = { navigator: { vibrate: () => true }, matchMedia: () => ({ matches: true }) };
const laptop = { navigator: {}, matchMedia: () => ({ matches: false }) };

function mount({ enabled = false, storage = memoryStorage(), device = phone } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  const strings = readStrings();
  const { log, motion } = fakeMotion(enabled);
  const handle = SoundAndVibration.mount(root, { strings, motion, storage, ...device });
  return { root, handle, log, storage, t: strings.text };
}

const change = (input, checked) => {
  input.checked = checked;
  input.dispatchEvent(fakeEvent('change'));
};

test('Play sounds turns the cues on inside the change and plays one, and off again', () => {
  const env = mount();
  const sounds = env.root.querySelector('[data-pref="sound-cues"]').querySelector('input');
  const test = env.root.querySelector('[data-call="test-sound"]');
  assert.equal(sounds.checked, false);
  assert.equal(test.disabled, true, 'nothing to test while sounds are off');
  change(sounds, true);
  assert.deepEqual(env.log, ['enable', 'play admit']);
  assert.equal(test.disabled, false);
  test.click();
  assert.deepEqual(env.log.slice(2), ['enable', 'play admit']);
  change(sounds, false);
  assert.equal(env.log.at(-1), 'disable');
});

test('Vibrate shows only on a phone that can, and writes ocs-haptics', () => {
  const env = mount();
  const haptics = env.root.querySelector('[data-pref="haptics"]').querySelector('input');
  assert.equal(haptics.checked, true, 'on unless this device turned it off');
  change(haptics, false);
  assert.equal(env.storage.map.get('ocs-haptics'), 'off');
  change(haptics, true);
  assert.equal(env.storage.map.has('ocs-haptics'), false);
  assert.equal(env.log.at(-1), 'tap');
  const off = mount({ storage: memoryStorage({ 'ocs-haptics': 'off' }) });
  assert.equal(off.root.querySelector('[data-pref="haptics"]').querySelector('input').checked, false);
  const desk = mount({ device: laptop });
  assert.equal(desk.root.querySelector('[data-pref="haptics"]'), null);
});

test('the card says its words and goes away with destroy()', () => {
  const env = mount({ enabled: true });
  assert.equal(env.root.querySelector('h3').textContent, env.t.sounds_title);
  assert.ok(env.root.textContent.includes(env.t.sound_cues));
  assert.equal(env.root.querySelector('[data-pref="sound-cues"]').querySelector('input').checked, true);
  env.handle.destroy();
  assert.equal(env.root.children.length, 0);
});
