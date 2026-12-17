// Play a video on the TV: CallVideo.parse reads every link in the fixture Spring reads (byte-identical
// files), the drift math the TV and Watch along share, the remote's send rate, volume clamped 0 to 100,
// roles never names, and the panel: a bad link says so before sending, the remote for whoever may send,
// and Watch along (muted) for everyone else.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallVideo } from '../js/call-video.js';
import { clockTimers, recordingMotion } from './room-tv-harness.mjs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/video-links.json', import.meta.url), 'utf8'));
const TEXT = {
  title: 'Video', link_label: 'YouTube link', link_hint: 'Paste a link to a YouTube video.', bad_link: 'This link can’t play here. Paste a YouTube video link.',
  play_on_tv: 'Play on the TV', play: 'Play', pause: 'Pause', back: 'Back 10 s', forward: 'Forward 10 s', seek: 'Where in the video', volume: 'TV volume',
  tv_captions: 'Captions on the TV', stop: 'Stop', on_tv: 'Video on the TV', watch_along: 'Watch along', sound_on: 'Turn sound on',
  nothing: 'When a teacher plays a video on the TV, you can watch along here.', started_by: 'Started by {role}', thumbnail: 'The video’s picture',
  roles: { teacher: 'Teacher', mentor: 'Mentor', student: 'Student' },
};
const NOW = Date.parse('2026-12-17T18:00:00Z');
const VIEW = { videoId: 'dQw4w9WgXcQ', start: 0, playing: true, position: 30, volume: 80, captions: false, stampedAt: '2026-12-17T17:59:50Z', startedBy: 'teacher', sender: 'id-teacher' };

test('reads every link in the fixture Spring reads, the same way', () => {
  for (const { link, id, start } of fixture.allowed) assert.deepEqual(CallVideo.parse(link), { id, start }, link);
  for (const { link } of fixture.refused) assert.equal(CallVideo.parse(link), null, JSON.stringify(link));
  assert.equal(CallVideo.parse(null), null);
  assert.equal(CallVideo.parse(42), null);
});

test('the TV and Watch along aim at the position plus the time since it was stamped, and seek only past 1.5 s', () => {
  assert.equal(CallVideo.target(VIEW, NOW), 40);
  assert.equal(CallVideo.target({ ...VIEW, playing: false }, NOW), 30);
  assert.equal(CallVideo.drifted(41.4, 40), false);
  assert.equal(CallVideo.drifted(41.6, 40), true);
  assert.equal(CallVideo.drifted(38.4, 40), true);
});

test('volume stays between 0 and 100 and a role is a role, never a name', () => {
  assert.equal(CallVideo.volume(140), 100);
  assert.equal(CallVideo.volume(-3), 0);
  assert.equal(CallVideo.volume('55.6'), 56);
  assert.equal(CallVideo.volume('loud'), 100);
  assert.equal(CallVideo.roleWord({ startedBy: 'mentor', sender: 'Ada Lovelace' }, TEXT.roles), 'Mentor');
  assert.equal(CallVideo.roleWord({ startedBy: 'Ada Lovelace' }, TEXT.roles), 'Teacher');
});

function fakePlayer() {
  const made = [];
  class VideoPlayer {
    constructor(options) { this.options = options; this.applied = []; this.muted = options.muted; made.push(this); }
    apply(view, now) { this.applied.push([view, now]); }
    duration() { return 212; }
    unmute() { this.muted = false; }
    destroy() { this.destroyed = true; }
  }
  return { VideoPlayer, made };
}

async function mount({ canModerate = true, students = false, view = null, identity = 'id-teacher' } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const requests = [];
  let current = view;
  const api = {
    request: async (method, path, body) => {
      requests.push({ method, path, body });
      if (method === 'GET') return current;
      if (method === 'PUT') {
        const parsed = CallVideo.parse(body.link);
        current = { ...VIEW, videoId: parsed.id, position: parsed.start, playing: false };
        return current;
      }
      if (method === 'POST') { current = { ...current, ...body }; return current; }
      if (method === 'DELETE') { current = null; return null; }
      return null;
    },
  };
  const listeners = new Map();
  const relay = { on: (channel, fn) => { listeners.set(channel, fn); return () => listeners.delete(channel); } };
  const settings = { value: (key) => ({ 'video.enabled': true, 'video.students': students, 'relay.video-per-second': 2 })[key] };
  const timers = clockTimers(NOW);
  const { VideoPlayer, made } = fakePlayer();
  const handle = CallVideo.mount(slot, {
    text: TEXT, room: { id: 41, canModerate, media: 'galene' }, api, relay, settings, motion: recordingMotion(), timers,
    now: () => timers.now(), self: { identity, roles: [] }, reasonWords: (code) => `reason:${code}`, VideoPlayer,
  });
  await settle();
  return { slot, handle, requests, listeners, made, timers };
}

test('a bad link says so before anything is sent, and a good one shows its picture and Play on the TV', async () => {
  const panel = await mount();
  const input = panel.slot.querySelector('input');
  input.value = 'https://youtube.com.example.org/watch?v=dQw4w9WgXcQ';
  input.dispatchEvent(fakeEvent('input'));
  assert.match(panel.slot.textContent, /This link can’t play here/);
  assert.equal(panel.slot.querySelector('[data-call="video-play-on-tv"]').disabled, true);
  input.value = 'https://youtu.be/dQw4w9WgXcQ?t=1m30s';
  input.dispatchEvent(fakeEvent('input'));
  assert.doesNotMatch(panel.slot.textContent, /This link can’t play here/);
  // YouTube's 16:9 picture (mqdefault; hqdefault is 4:3 with bars), at the grammar's video shape.
  assert.equal(panel.slot.querySelector('img').getAttribute('src'), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
  assert.equal(panel.slot.querySelector('img').className, 'ocs__embed ocs__embed--video');
  assert.equal(panel.requests.filter((r) => r.method !== 'GET').length, 0);
  panel.slot.querySelector('[data-call="video-play-on-tv"]').click();
  await settle();
  assert.deepEqual(panel.requests.at(-1), { method: 'PUT', path: '/41/video', body: { link: 'https://youtu.be/dQw4w9WgXcQ?t=1m30s' } });
});

test('the remote sends play, pause, ±10 s, seek, volume and captions, at most two a second, coalesced', async () => {
  const panel = await mount({ view: { ...VIEW, playing: false, position: 30 } });
  const sent = () => panel.requests.filter((r) => r.method === 'POST');
  panel.slot.querySelector('[data-call="video-play"]').click();
  panel.slot.querySelector('[data-call="video-forward"]').click();
  panel.slot.querySelector('[data-call="video-forward"]').click();
  await settle();
  assert.equal(sent().length, 1, 'the first press goes at once');
  assert.deepEqual(sent()[0].body, { playing: true, position: 30, volume: 80, captions: false });
  await panel.timers.advance(500);
  assert.equal(sent().length, 2, 'the rest wait half a second and go as one');
  assert.equal(sent()[1].body.position, 50);
  const volume = panel.slot.querySelector('[data-call="video-volume"]');
  volume.value = '250';
  volume.dispatchEvent(fakeEvent('change'));
  await panel.timers.advance(500);
  assert.equal(sent().at(-1).body.volume, 100);
  panel.slot.querySelector('[data-call="video-tv-captions"]').click();
  await panel.timers.advance(500);
  assert.equal(sent().at(-1).body.captions, true);
  panel.slot.querySelector('[data-call="video-stop"]').click();
  await settle();
  assert.equal(panel.requests.at(-1).method, 'DELETE');
});

test('everyone else sees Video on the TV with Watch along, muted until they turn sound on, and roles only', async () => {
  const panel = await mount({ canModerate: false, identity: 'id-ada', view: VIEW });
  assert.match(panel.slot.textContent, /Video on the TV/);
  assert.match(panel.slot.textContent, /Started by Teacher/);
  assert.equal(panel.slot.querySelector('[data-call="video-play"]'), null, 'no remote for a student');
  assert.equal(panel.made.length, 0, 'no player until Watch along');
  panel.slot.querySelector('[data-call="video-watch-along"]').click();
  await settle();
  assert.equal(panel.made.length, 1);
  assert.equal(panel.made[0].options.muted, true, 'watching along starts muted, so a room never echoes');
  assert.equal(panel.made[0].applied.at(-1)[0].videoId, 'dQw4w9WgXcQ');
  panel.slot.querySelector('[data-call="video-sound-on"]').click();
  assert.equal(panel.made[0].muted, false);
  panel.listeners.get('video')({ channel: 'video', data: { stopped: true } });
  await settle();
  assert.equal(panel.made[0].destroyed, true, 'Stop takes the video off every screen');
  assert.match(panel.slot.textContent, /When a teacher plays a video/);
});

test('a student may send only when calls.video.students is on', async () => {
  const off = await mount({ canModerate: false, identity: 'id-ada' });
  assert.equal(off.slot.querySelector('input'), null);
  const on = await mount({ canModerate: false, identity: 'id-ada', students: true });
  assert.ok(on.slot.querySelector('input'));
});

test('a link never goes into the page as HTML', async () => {
  const panel = await mount();
  const input = panel.slot.querySelector('input');
  input.value = 'https://youtu.be/<img src=x onerror=alert(1)>';
  input.dispatchEvent(fakeEvent('input'));
  assert.equal(panel.slot.querySelector('img'), null);
  assert.equal(panel.slot.querySelectorAll('[onerror]').length, 0);
});

// The remote says what is on the TV before its buttons: the video's picture, Video on the TV and who
// started it, the same line everyone else sees.
test('the remote says what is on the TV: its picture, Video on the TV and who started it', async () => {
  const panel = await mount({ view: { ...VIEW, playing: true } });
  const picture = panel.slot.querySelector('img');
  assert.ok(picture, 'the video’s picture');
  assert.equal(picture.getAttribute('src'), CallVideo.thumbnail(VIEW.videoId));
  assert.equal(picture.className, 'ocs__embed ocs__embed--video', 'at the video’s own shape');
  assert.equal(picture.getAttribute('alt'), TEXT.thumbnail);
  assert.match(panel.slot.textContent, new RegExp(TEXT.on_tv));
  assert.match(panel.slot.textContent, /Started by Teacher/);
  const order = Array.from(panel.slot.querySelectorAll('img, [data-call="video-play"]'));
  assert.equal(order[0], picture, 'the picture comes before the buttons');
});
