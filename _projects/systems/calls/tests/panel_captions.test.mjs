// The moderators' Captions panel: a toggle that turns captions on and off for everyone (with the
// language when the school offers more than one), and "Show captions on the TV"; it follows the
// envelope, so two moderators see the same state; a refusal says why.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { PanelCaptions } from '../js/panel-captions.js';

const TEXT = {
  title: 'Captions', hint: 'Everyone in the call sees a banner while captions are on.', turn_on: 'Turn captions on', on: 'Captions are on',
  tv: 'Show captions on the TV', language: 'Language', languages: { en: 'English', es: 'Spanish' },
};

function mount({ languages = ['en'], fail = null } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const requests = [];
  let section = null;
  const state = { section: (name) => (name === 'captions' ? section : null) };
  const handle = PanelCaptions.mount(slot, {
    text: TEXT, room: { id: 41, canModerate: true, media: 'galene' }, state,
    settings: { value: (key) => (key === 'captions.languages' ? languages : key === 'captions.enabled') },
    reasonWords: (code) => `because ${code}`,
    api: { request: async (method, path, body) => { requests.push({ method, path, body }); if (fail) { const error = new Error(fail); error.reason = fail; throw error; } return { on: body.on, language: body.on ? body.language ?? 'en' : null, tv: Boolean(body.tv) }; } },
  });
  return { slot, handle, requests, set: (value) => { section = value; handle.update(state); } };
}

test('the toggle turns captions on and off for everyone, and follows the envelope', async () => {
  const panel = mount();
  const toggle = panel.slot.querySelector('[data-call="captions-toggle"]');
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
  toggle.click();
  await settle();
  assert.deepEqual(panel.requests[0], { method: 'POST', path: '/41/captions', body: { on: true, tv: false } });
  panel.set({ on: true, language: 'en', tv: false });
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  toggle.click();
  await settle();
  assert.deepEqual(panel.requests[1].body, { on: false });
  panel.set(null);
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
});

test('Show captions on the TV is a box that only works while captions are on', async () => {
  const panel = mount();
  const box = panel.slot.querySelector('input[type="checkbox"]');
  assert.equal(box.disabled, true);
  panel.set({ on: true, language: 'en', tv: false });
  assert.equal(box.disabled, false);
  box.checked = true;
  box.dispatchEvent(fakeEvent('change'));
  await settle();
  assert.deepEqual(panel.requests.at(-1).body, { on: true, language: 'en', tv: true });
  panel.set({ on: true, language: 'en', tv: true, tvSender: 'id-teacher' });
  assert.equal(box.checked, true);
});

test('a language picker shows only when the school offers more than one', () => {
  assert.equal(mount().slot.querySelector('select'), null);
  const two = mount({ languages: ['en', 'es'] });
  const options = two.slot.querySelector('select').querySelectorAll('option');
  assert.deepEqual(Array.from(options).map((option) => option.textContent), ['English', 'Spanish']);
});

test('a refusal says why', async () => {
  const panel = mount({ fail: 'CAPTIONS_NEED_GALENE' });
  panel.slot.querySelector('[data-call="captions-toggle"]').click();
  await settle();
  assert.match(panel.slot.textContent, /because CAPTIONS_NEED_GALENE/);
});
