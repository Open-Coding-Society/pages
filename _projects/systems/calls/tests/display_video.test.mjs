// The TV's video: YouTube's player API never loads at page load, only when a video comes; the player
// uses the nocookie host with YouTube's controls off; it follows play, pause and seeks past 1.5 s of
// drift; a blocked sound plays muted and says so until OK; YouTube's embed errors say the video
// can't play here; the line under it names a role, never a name; Stop brings the board back.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { VideoPlayer } from '../js/call-video.js';
import { DisplayVideo } from '../js/display-video.js';
import { clockTimers, recordingMotion } from './room-tv-harness.mjs';

const TEXT = {
  started_by: 'From YouTube, started by {role}', sound_off: 'Sound is off. Press OK on the remote to turn it on',
  cant_embed: 'This video can’t play here. Its owner turned off playing it on other sites. Share your screen instead.',
  cant_play: 'This video can’t play right now.', roles: { teacher: 'Teacher', mentor: 'Mentor', student: 'Student' },
};
const NOW = Date.parse('2026-12-17T18:00:00Z');
const VIDEO = { videoId: 'dQw4w9WgXcQ', playing: true, position: 30, volume: 70, captions: false, stampedAt: '2026-12-17T17:59:50Z', startedBy: 'mentor' };
const feed = (video) => ({ serverTime: '2026-12-17T18:00:00Z', sections: video ? { video } : {} });

function fakeYouTube() {
  const players = [];
  class Player {
    constructor(mount, options) {
      this.mount = mount; this.options = options; this.time = 0; this.state = -1; this.calls = []; this.volume = null; this.isMutedNow = false;
      players.push(this);
    }
    ready() { this.options.events.onReady(); }
    getCurrentTime() { return this.time; }
    getPlayerState() { return this.state; }
    getDuration() { return 212; }
    seekTo(at) { this.calls.push(['seekTo', at]); this.time = at; }
    setVolume(v) { this.volume = v; }
    playVideo() { this.calls.push(['play']); if (this.plays !== false) this.state = 1; }
    pauseVideo() { this.calls.push(['pause']); this.state = 2; }
    mute() { this.isMutedNow = true; this.calls.push(['mute']); }
    unMute() { this.isMutedNow = false; this.calls.push(['unMute']); }
    loadModule(name) { this.calls.push(['loadModule', name]); }
    unloadModule(name) { this.calls.push(['unloadModule', name]); }
    destroy() { this.destroyed = true; }
  }
  return { YT: { Player }, players };
}

function mount() {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const timers = clockTimers(NOW);
  const { YT, players } = fakeYouTube();
  let loads = 0;
  class Player extends VideoPlayer {
    constructor(options) { super({ ...options, loadApi: async () => { loads += 1; return YT; } }); }
  }
  const handle = DisplayVideo.mount(layer, { text: TEXT, motion: recordingMotion(), timers, now: () => timers.now(), document, VideoPlayer: Player });
  return { layer, handle, players, timers, document, loads: () => loads };
}

test('nothing loads YouTube until a video comes, and the player is nocookie with its controls off', async () => {
  const tv = mount();
  assert.equal(tv.handle.wants(feed(null)), false);
  tv.handle.update(feed(null));
  await settle();
  assert.equal(tv.loads(), 0, 'no player API at page load');
  assert.equal(tv.handle.wants(feed(VIDEO)), true);
  tv.handle.update(feed(VIDEO));
  await settle();
  assert.equal(tv.loads(), 1);
  const [player] = tv.players;
  assert.equal(player.options.host, 'https://www.youtube-nocookie.com');
  assert.equal(player.options.videoId, 'dQw4w9WgXcQ');
  assert.equal(player.options.playerVars.controls, 0);
  assert.equal(player.options.playerVars.playsinline, 1);
  assert.equal(tv.layer.textContent.includes('From YouTube, started by Mentor'), true);
});

test('it plays at the stamped position plus the time since, and seeks only past 1.5 s of drift', async () => {
  const tv = mount();
  tv.handle.update(feed(VIDEO));
  await settle();
  const [player] = tv.players;
  player.ready();
  assert.deepEqual(player.calls.slice(0, 2), [['seekTo', 40], ['play']]);
  assert.equal(player.volume, 70);
  player.time = 41;
  tv.handle.update(feed(VIDEO));
  assert.equal(player.calls.filter(([name]) => name === 'seekTo').length, 1, 'a second off is left alone');
  tv.handle.update(feed({ ...VIDEO, playing: false, position: 95, stampedAt: '2026-12-17T18:00:00Z' }));
  assert.deepEqual(player.calls.slice(-2), [['seekTo', 95], ['pause']]);
  tv.handle.update(feed({ ...VIDEO, captions: true }));
  assert.ok(player.calls.some(([name, module]) => name === 'loadModule' && module === 'captions'));
});

test('a blocked sound plays muted and says so; OK on the remote turns it on', async () => {
  const tv = mount();
  tv.handle.update(feed(VIDEO));
  await settle();
  const [player] = tv.players;
  player.plays = false;
  player.ready();
  await tv.timers.advance(2000);
  assert.ok(player.calls.some(([name]) => name === 'mute'));
  assert.match(tv.layer.textContent, /Sound is off\. Press OK on the remote to turn it on/);
  tv.document.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assert.ok(player.calls.some(([name]) => name === 'unMute'));
  assert.doesNotMatch(tv.layer.textContent, /Sound is off/);
});

test('YouTube’s embed errors say the video can’t play here', async () => {
  for (const code of [2, 5, 100, 101, 150]) {
    const tv = mount();
    tv.handle.update(feed(VIDEO));
    await settle();
    tv.players[0].options.events.onError({ data: code });
    assert.match(tv.layer.textContent, /Its owner turned off playing it on other sites/, String(code));
  }
});

test('Stop, by feed or by the relay, takes the video away so the board comes back', async () => {
  const tv = mount();
  tv.handle.update(feed(VIDEO));
  await settle();
  tv.handle.update(feed(null));
  assert.equal(tv.players[0].destroyed, true);
  assert.equal(tv.handle.wants(feed(null)), false);
});

test('the relay’s copy of a press is followed at once', async () => {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  const timers = clockTimers(NOW);
  const { YT, players } = fakeYouTube();
  let heard = null;
  class Player extends VideoPlayer {
    constructor(options) { super({ ...options, loadApi: async () => YT }); }
  }
  const handle = DisplayVideo.mount(layer, { text: TEXT, timers, now: () => timers.now(), document, VideoPlayer: Player, relay: { on: (channel, fn) => { heard = [channel, fn]; return () => {}; } } });
  handle.update(feed(VIDEO));
  await settle();
  players[0].ready();
  assert.equal(heard[0], 'video');
  heard[1]({ channel: 'video', data: { ...VIDEO, playing: false, position: 120, stampedAt: '2026-12-17T18:00:00Z' } });
  assert.deepEqual(players[0].calls.slice(-2), [['seekTo', 120], ['pause']]);
  heard[1]({ channel: 'video', data: { stopped: true } });
  assert.equal(players[0].destroyed, true);
});

test('it shares the stage layer: its own nodes go in while a video plays and only they leave', async () => {
  const tv = mount();
  const header = tv.layer.ownerDocument.createElement('div');
  header.className = 'ocs__card-header';
  const sibling = tv.layer.ownerDocument.createElement('div');
  sibling.className = 'ocs__panes';
  tv.layer.append(header, sibling);
  assert.equal(tv.layer.children.length, 2, 'nothing of its own before a video');
  tv.handle.update(feed(VIDEO));
  await settle();
  assert.equal(tv.layer.children[0], header, 'the room’s name stays on top, as over code or a shared screen');
  assert.equal(tv.layer.children[1].classList.contains('ocs__embed'), true, 'the video reads next');
  assert.equal(tv.layer.lastChild.classList.contains('ocs__screen-corner'), true, 'who started it sits in the corner');
  assert.ok(Array.from(tv.layer.children).includes(sibling));
  tv.handle.update(feed(null));
  assert.deepEqual(Array.from(tv.layer.children), [header, sibling]);
  tv.handle.destroy();
  assert.deepEqual(Array.from(tv.layer.children), [header, sibling]);
});

test('a video that can’t embed shows the reason instead of YouTube’s own error, and isn’t retried', async () => {
  const tv = mount();
  tv.handle.update(feed(VIDEO));
  await settle();
  tv.players[0].options.events.onError({ data: 150 });
  assert.equal(tv.players[0].destroyed, true);
  tv.handle.update(feed(VIDEO));
  await settle();
  assert.equal(tv.players.length, 1, 'the same video is not loaded again');
  assert.match(tv.layer.textContent, /Share your screen instead/);
});

test('the meta line never names anyone', async () => {
  const tv = mount();
  tv.handle.update(feed({ ...VIDEO, startedBy: '<b>Ada</b>', sender: 'Ada Lovelace' }));
  await settle();
  assert.doesNotMatch(tv.layer.textContent, /Ada/);
  assert.match(tv.layer.textContent, /started by Teacher/);
});

// YouTube draws its frame at 640 by 390 unless told otherwise: told 100%, it fills the 16:9 box the
// grammar gives the player (ocs__embed--video), on the TV and in Watch along alike.
test('YouTube’s frame fills the player’s box instead of its own 640 by 390', async () => {
  const tv = mount();
  tv.handle.update(feed(VIDEO));
  await settle();
  assert.equal(tv.players[0].options.width, '100%');
  assert.equal(tv.players[0].options.height, '100%');
});
