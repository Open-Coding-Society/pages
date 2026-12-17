// Captions on the call page: while a moderator has them on, everyone sees a banner that stays
// ("Captions are on.", nothing more: Galène keeps caption lines in its chat history) and the last
// lines in ocs__captions, as text; lines Galène replays from its history are left out; the lobby
// says so before Join; the moderator who ticked "Show captions on the TV" forwards the lines to the
// TV through the relay, four a second at most; captions off takes it all away.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallCaptions, CallCaptionsNotice } from '../js/call-captions.js';
import { clockTimers, recordingMotion } from './room-tv-harness.mjs';

const TEXT = { banner: 'Captions are on.', lobby: 'Captions are on in this call.', label: 'Captions' };
const NOW = Date.parse('2026-12-17T18:00:00Z');

function mount({ identity = 'id-ada', captions = null } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  let section = captions;
  const subscribers = new Map();
  const state = { section: (name) => (name === 'captions' ? section : null), get: () => ({ captions: section }), subscribe: (name, fn) => { subscribers.set(name, fn); return () => subscribers.delete(name); } };
  let hear = null;
  const sent = [];
  const timers = clockTimers(NOW);
  const handle = CallCaptions.mount(slot, {
    text: TEXT, room: { id: 41, media: 'galene' }, self: { identity }, state, motion: recordingMotion(), timers, now: () => timers.now(),
    captions: { on: (fn) => { hear = fn; return () => { hear = null; }; } },
    relay: { send: async (channel, payload) => { sent.push({ channel, payload }); } },
  });
  return {
    slot, handle, sent, timers,
    say: (text, extra = {}) => hear?.({ from: 'Captions', text, time: NOW, ...extra }),
    turn: (value) => { section = value; handle.update(state); },
  };
}

test('nothing shows while captions are off, and lines that arrive then are dropped', () => {
  const page = mount();
  page.say('hello');
  assert.equal(page.slot.querySelector('.ocs__banner'), null);
  assert.equal(page.slot.querySelector('.ocs__captions'), null);
});

test('on: the banner stays and says only that captions are on; lines show as text, newest last', () => {
  const page = mount();
  page.turn({ on: true, language: 'en', tv: false });
  const banner = page.slot.querySelector('.ocs__banner');
  assert.equal(banner.textContent, 'Captions are on.');
  assert.equal(banner.querySelector('.ocs__banner-close'), null, 'nobody can dismiss it');
  page.say('so the loop stops when the index');
  page.say('reaches the length of the array.');
  page.say('<img src=x onerror=alert(1)>');
  const lines = page.slot.querySelector('.ocs__captions').querySelectorAll('p');
  assert.equal(lines.length, 2);
  assert.equal(lines[0].textContent, 'reaches the length of the array.');
  assert.equal(lines[1].textContent, '<img src=x onerror=alert(1)>');
  assert.equal(page.slot.querySelectorAll('img').length, 0);
});

test('lines Galène replays from its chat history are not shown again', () => {
  const page = mount();
  page.turn({ on: true, language: 'en', tv: false });
  page.say('said before you came', { history: true });
  assert.equal(page.slot.querySelector('.ocs__captions'), null);
});

test('off takes the banner and the lines away', () => {
  const page = mount();
  page.turn({ on: true, language: 'en', tv: false });
  page.say('a line');
  page.turn(null);
  assert.equal(page.slot.querySelector('.ocs__banner'), null);
  assert.equal(page.slot.querySelector('.ocs__captions'), null);
});

test('only the ticking moderator’s page forwards lines to the TV, four a second at most', async () => {
  const other = mount({ identity: 'id-ada' });
  other.turn({ on: true, language: 'en', tv: true, tvSender: 'id-teacher' });
  other.say('one');
  assert.equal(other.sent.length, 0);

  const teacher = mount({ identity: 'id-teacher' });
  teacher.turn({ on: true, language: 'en', tv: true, tvSender: 'id-teacher' });
  teacher.say('one');
  teacher.say('two');
  teacher.say('three');
  await settle();
  assert.deepEqual(teacher.sent, [{ channel: 'captions', payload: { text: 'one' } }]);
  await teacher.timers.advance(250);
  assert.deepEqual(teacher.sent[1], { channel: 'captions', payload: { text: 'two three' } }, 'lines waiting go together');
  teacher.turn({ on: true, language: 'en', tv: false });
  teacher.say('four');
  await teacher.timers.advance(1000);
  assert.equal(teacher.sent.length, 2, 'no more once the TV box is unticked');
});

test('the lobby says captions are on before Join, and nothing when they are off or the route refuses', async () => {
  for (const [answer, expected] of [[{ on: true, language: 'en' }, true], [{ on: false }, false], [new Error('CAPTIONS_OFF'), false]]) {
    const { document } = installFakeDom();
    const slot = document.createElement('div');
    const requests = [];
    CallCaptionsNotice.mount(slot, {
      text: TEXT, room: { id: 41 },
      api: { request: async (method, path) => { requests.push([method, path]); if (answer instanceof Error) throw answer; return answer; } },
    });
    await settle();
    assert.deepEqual(requests, [['GET', '/41/captions']]);
    assert.equal(/Captions are on in this call\./.test(slot.textContent), expected);
  }
});
