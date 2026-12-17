// Share code, not pixels: the code goes to the call as text, a second after the last keystroke and at
// most once a second, never past calls.code.max-bytes; viewers see it with line numbers and the
// sharer's line marked; a late joiner reads the latest; Stop clears it; nothing ever runs it, and a
// line of code is text, never HTML.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallCode } from '../js/call-code.js';
import { clockTimers, memoryStorage, recordingMotion } from './room-tv-harness.mjs';

const TEXT = {
  title: 'Code', share: 'Share code', paste_label: 'Your code', runner_label: 'Or pick one of your runners', runner_none: 'Paste it here',
  language_label: 'Language', languages: { java: 'Java', python: 'Python', javascript: 'JavaScript', text: 'Plain text' }, start: 'Share with the call',
  stop: 'Stop sharing', sharing: 'You are sharing this code. Edits go to the call a second after you stop typing.', viewing: '{name} is sharing code',
  someone: 'Someone', too_large: 'This is too long to share: {kb} KB at most.', not_run: 'Shared code is text. Nothing runs it.', idle: 'Nobody is sharing code.',
};
const NOW = Date.parse('2026-12-17T18:00:00Z');
const CODE = ['public class Loops {', '  public static void main(String[] args) {', '    for (int i = 0; i < 3; i++) {', '      System.out.println(i);', '    }', '  }', '}'].join('\n');

async function mount({ current = null, identity = 'id-ada', canModerate = false, storage = memoryStorage(), maxBytes = 16384 } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const sent = [];
  const requests = [];
  const listeners = new Map();
  const relay = {
    send: async (channel, payload) => { sent.push({ channel, payload }); },
    on: (channel, fn) => { listeners.set(channel, fn); return () => listeners.delete(channel); },
  };
  const api = { request: async (method, path) => { requests.push({ method, path }); return method === 'GET' ? current : null; } };
  const timers = clockTimers(NOW);
  const handle = CallCode.mount(slot, {
    text: TEXT, room: { id: 41, canModerate, media: 'mesh' }, api, relay, timers, now: () => timers.now(), storage, motion: recordingMotion(),
    self: { identity, roles: [] }, settings: { value: (key) => (key === 'code.max-bytes' ? maxBytes : null) },
    people: { snapshot: () => ({ people: [{ identity: 'id-ada', name: 'Ada' }, { identity: 'id-niko', name: 'Niko' }] }) },
    state: { section: () => null, get: () => ({}) },
  });
  await settle();
  return { slot, handle, sent, requests, listeners, timers };
}

function share(panel, text) {
  panel.slot.querySelector('[data-call="code-share"]').click();
  const box = panel.slot.querySelector('textarea');
  box.value = text;
  box.selectionStart = text.indexOf('System');
  box.dispatchEvent(fakeEvent('input'));
  return box;
}

test('a snapshot goes a second after the last keystroke, then at most once a second', async () => {
  const panel = await mount();
  const box = share(panel, CODE);
  panel.slot.querySelector('[data-call="code-start"]').click();
  await settle();
  assert.equal(panel.sent.length, 1, 'Share sends at once');
  assert.deepEqual(panel.sent[0], { channel: 'code', payload: { language: 'java', title: '', line: 4, text: CODE } });
  for (let i = 0; i < 5; i += 1) {
    box.value = `${CODE}\n// ${i}`;
    box.dispatchEvent(fakeEvent('input'));
    await panel.timers.advance(400);
  }
  assert.equal(panel.sent.length, 1, 'nothing goes while typing');
  await panel.timers.advance(1000);
  assert.equal(panel.sent.length, 2);
  assert.match(panel.sent[1].payload.text, /\/\/ 4$/);
});

test('code past calls.code.max-bytes is never sent, and says how much is allowed', async () => {
  const panel = await mount({ maxBytes: 64 });
  share(panel, 'x'.repeat(65));
  panel.slot.querySelector('[data-call="code-start"]').click();
  await settle();
  assert.equal(panel.sent.length, 0);
  assert.match(panel.slot.textContent, /This is too long to share/);
  assert.equal(CallCode.bytes('é'), 2, 'counted in UTF-8, as Spring counts');
});

test('viewers see it with line numbers and the sharer’s line, and a late joiner reads the latest', async () => {
  const panel = await mount({ identity: 'id-niko', current: { from: 'id-ada', role: 'student', language: 'java', title: 'Loops', line: 4, text: CODE } });
  assert.equal(panel.requests[0].path, '/41/code');
  assert.match(panel.slot.textContent, /Ada is sharing code/);
  const lines = panel.slot.querySelector('.ocs__listing').querySelectorAll('li');
  assert.equal(lines.length, 7);
  assert.equal(panel.slot.querySelector('.ocs__listing-line--now').textContent, '      System.out.println(i);');
  panel.listeners.get('code')({ channel: 'code', data: { stopped: true } });
  assert.match(panel.slot.textContent, /Nobody is sharing code/);
});

test('code is text: a line of HTML stays text, and nothing in the panel can run it', async () => {
  const evil = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
  const panel = await mount({ identity: 'id-niko', current: { from: 'id-ada', role: 'student', language: 'javascript', title: '<b>x</b>', line: 1, text: evil } });
  assert.equal(panel.slot.querySelectorAll('img').length, 0);
  assert.equal(panel.slot.querySelectorAll('script').length, 0);
  assert.equal(panel.slot.querySelector('.ocs__listing').querySelector('li').textContent, evil);
  assert.match(panel.slot.textContent, /Nothing runs it/);
});

test('Stop clears it for everyone: the sharer’s own Stop, and a moderator’s', async () => {
  const panel = await mount();
  share(panel, CODE);
  panel.slot.querySelector('[data-call="code-start"]').click();
  await settle();
  panel.slot.querySelector('[data-call="code-stop"]').click();
  await settle();
  assert.deepEqual(panel.requests.at(-1), { method: 'DELETE', path: '/41/code' });
  const teacher = await mount({ identity: 'id-teacher', canModerate: true, current: { from: 'id-ada', role: 'student', language: 'java', title: '', line: 1, text: CODE } });
  teacher.slot.querySelector('[data-call="code-stop"]').click();
  await settle();
  assert.deepEqual(teacher.requests.at(-1), { method: 'DELETE', path: '/41/code' });
  const student = await mount({ identity: 'id-niko', current: { from: 'id-ada', role: 'student', language: 'java', title: '', line: 1, text: CODE } });
  assert.equal(student.slot.querySelector('[data-call="code-stop"]'), null, 'only the sharer or a moderator stops it');
});

test('your saved runners on this site can be picked, read from the runners’ own storage', async () => {
  const storage = memoryStorage({ _csa_loops__runner1: CODE, '_csa_loops__runner1__submit': 'true', theme: 'dark', _empty__r: '' });
  assert.deepEqual(CallCode.savedRunners(storage).map((runner) => runner.key), ['_csa_loops__runner1']);
  assert.equal(CallCode.savedRunners(storage)[0].title, 'csa loops · runner1');
  const panel = await mount({ storage });
  panel.slot.querySelector('[data-call="code-share"]').click();
  const pick = panel.slot.querySelector('select[data-call="code-runner"]');
  pick.value = '_csa_loops__runner1';
  pick.dispatchEvent(fakeEvent('change'));
  assert.equal(panel.slot.querySelector('textarea').value, CODE);
});

// A long line wraps under its own code, not under the line number: each line says how far its code
// is indented (tabs count two, at most twelve), and the text keeps its spaces, so it copies as written.
test('each line of a listing carries its code’s own indent for the hanging wrap', () => {
  installFakeDom();
  const list = CallCode.listing(['class A {', '    int b;', '\t\tint c;', `${' '.repeat(40)}deep();`]);
  const items = Array.from(list.querySelectorAll('li'));
  assert.deepEqual(items.map((item) => item.style.getPropertyValue('--ocs-listing-indent')), ['', '4', '4', '12']);
  assert.equal(items[1].textContent, '    int b;');
});
