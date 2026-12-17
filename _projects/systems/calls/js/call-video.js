// Play a video on the TV ("video, not pixels"; data/call_panels/video.yml, aside, setting
// video.enabled). A moderator (or, with calls.video.students, whoever presents) pastes a YouTube link;
// CallVideo.parse checks it by the same rules Spring uses (tests/fixtures/video-links.json is
// byte-identical to Spring's), so a bad link says so before anything is sent. Play on the TV turns
// the panel into the remote: play and pause, back and forward 10 s, a seek bar, the TV's volume,
// YouTube's captions on the TV, and Stop, sent at most calls.relay.video-per-second (presses in
// between wait and go as one). Everyone else sees "Video on the TV" with Watch along: the same video,
// in step, starting muted so a room never echoes. Nothing here loads YouTube until someone watches.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

// What Java's String.strip() takes off the ends, and what Spring refuses inside a link (\s, the
// control characters and a backslash), so both read every link the same way.
const JAVA_SPACE = '[\\t\\n\\u000B\\f\\r\\u001C-\\u001F\\u0020\\u1680\\u2000-\\u2006\\u2008-\\u200A\\u2028\\u2029\\u205F\\u3000]';
const STRIP = new RegExp(`^${JAVA_SPACE}+|${JAVA_SPACE}+$`, 'g');
const REFUSED = /[ \t\n\u000B\f\r\u0000-\u001F\u007F\\]/;
const LINK = /^https:\/\/([^/?#]+)(\/[^?#]*)?(?:\?([^#]*))?(?:#.*)?$/i;
const ID = /^[A-Za-z0-9_-]{11}$/;
const SHORT_PATH = /^\/([A-Za-z0-9_-]{11})$/;
const NAMED_PATH = /^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})$/;
const TIME = /^(?:(\d{1,6})h)?(?:(\d{1,6})m)?(?:(\d{1,6})s?)?$/;
const HOSTS = new Set(['www.youtube.com', 'youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com']);
const ROLES = new Set(['teacher', 'mentor', 'student']);
/** One YouTube player kept in step with the call's video: new VideoPlayer({mount, videoId, ...}). */
export class VideoPlayer {
  static API_URL = 'https://www.youtube.com/iframe_api';
  static HOST = 'https://www.youtube-nocookie.com';
  /** YouTube's errors for a video its owner won't let other sites play, or that can't be found. */
  static CANT_EMBED = new Set([2, 5, 100, 101, 150]);
  static SOUND_CHECK_MS = 2000;
  static PLAYING = 1;
  static BUFFERING = 3;
  static loading = null;

  /** YouTube's IFrame Player API, loaded once, the first time a player is made. */
  static loadApi(win = globalThis, doc = globalThis.document) {
    if (win.YT?.Player) return Promise.resolve(win.YT);
    if (!VideoPlayer.loading) {
      VideoPlayer.loading = new Promise((resolve, reject) => {
        const before = win.onYouTubeIframeAPIReady;
        win.onYouTubeIframeAPIReady = () => {
          if (typeof before === 'function') before();
          resolve(win.YT);
        };
        const script = doc.createElement('script');
        script.src = VideoPlayer.API_URL;
        script.async = true;
        script.addEventListener('error', () => {
          VideoPlayer.loading = null;
          reject(new Error('YouTube’s player could not load'));
        });
        doc.head.appendChild(script);
      });
    }
    return VideoPlayer.loading;
  }

  /**
   * mount: the element the player replaces; muted: start without sound (Watch along); onError(code):
   * VIDEO_CANT_EMBED; onSoundBlocked(): the browser played it muted; loadApi: for tests.
   */
  constructor({ mount, videoId, start = 0, muted = false, onError = () => {}, onSoundBlocked = () => {}, loadApi = () => VideoPlayer.loadApi(), timers = globalThis }) {
    this.videoId = videoId;
    this.muted = muted;
    this.onError = onError;
    this.onSoundBlocked = onSoundBlocked;
    this.timers = timers;
    this.view = null;
    this.now = null;
    this.ready = false;
    this.destroyed = false;
    this.captions = false;
    this.soundCheck = null;
    this.made = loadApi().then((YT) => {
      if (this.destroyed) return;
      // Its frame fills the player's box (the grammar's ocs__embed--video): YouTube's own size is 640 by 390.
      this.player = new YT.Player(mount, {
        host: VideoPlayer.HOST,
        videoId,
        width: '100%',
        height: '100%',
        playerVars: { controls: 0, playsinline: 1, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3, start: Math.floor(start) },
        events: {
          onReady: () => {
            this.ready = true;
            if (this.muted) this.player.mute();
            if (this.view) this.apply(this.view, this.now);
          },
          onError: (event) => this.onError(VideoPlayer.CANT_EMBED.has(Number(event?.data)) ? 'VIDEO_CANT_EMBED' : 'MEDIA_UNAVAILABLE'),
        },
      });
    }, () => this.onError('MEDIA_UNAVAILABLE'));
  }

  /** Brings the player to the call's video at this time (ms, the server's clock): play or pause, seek past drift, volume, captions. */
  apply(view, now) {
    this.view = view;
    this.now = now;
    if (!this.ready || this.destroyed) return;
    const target = CallVideo.target(view, now);
    const at = Number(this.player.getCurrentTime?.() ?? 0);
    if (CallVideo.drifted(at, target)) this.player.seekTo(target, true);
    if (!this.muted) this.player.setVolume(CallVideo.volume(view.volume));
    if (Boolean(view.captions) !== this.captions) {
      this.captions = Boolean(view.captions);
      if (this.captions) this.player.loadModule?.('captions');
      else this.player.unloadModule?.('captions');
    }
    const state = this.player.getPlayerState?.();
    if (view.playing && state !== VideoPlayer.PLAYING) {
      this.player.playVideo();
      this.checkSound();
    } else if (!view.playing && state === VideoPlayer.PLAYING) {
      this.player.pauseVideo();
    }
  }

  // A browser that blocks sound leaves the video unstarted: play it muted and say so.
  checkSound() {
    if (this.muted || this.soundCheck) return;
    this.soundCheck = this.timers.setTimeout(() => {
      this.soundCheck = null;
      if (this.destroyed || !this.view?.playing) return;
      const state = this.player.getPlayerState?.();
      if (state === VideoPlayer.PLAYING || state === VideoPlayer.BUFFERING) return;
      this.player.mute();
      this.player.playVideo();
      this.muted = true;
      this.onSoundBlocked();
    }, VideoPlayer.SOUND_CHECK_MS);
  }

  /** The video's length in seconds, once YouTube knows it (0 before). */
  duration() {
    return this.ready ? Number(this.player.getDuration?.() ?? 0) : 0;
  }

  unmute() {
    this.muted = false;
    if (!this.ready) return;
    this.player.unMute();
    if (this.view) this.player.setVolume(CallVideo.volume(this.view.volume));
  }

  destroy() {
    this.destroyed = true;
    if (this.soundCheck) this.timers.clearTimeout(this.soundCheck);
    this.player?.destroy?.();
    this.player = null;
  }
}

/** The Video panel and what the TV and Watch along share: CallVideo.parse(link), CallVideo.target(view, now). */
export class CallVideo {
  static MAX_LENGTH = 2048;
  static MAX_START = 86_400;
  static DRIFT_SECONDS = 1.5;
  static STEP_SECONDS = 10;

  /** {id, start} for a link Play on the TV accepts, or null: the rules of Spring's CallVideoLinks. */
  static parse(link) {
    if (typeof link !== 'string') return null;
    const text = link.replace(STRIP, '');
    if (!text || text.length > CallVideo.MAX_LENGTH || REFUSED.test(text)) return null;
    const parts = LINK.exec(text);
    if (!parts) return null;
    const host = parts[1].toLowerCase();
    const path = parts[2] ?? '';
    const query = parts[3] ?? '';
    if (!HOSTS.has(host)) return null;
    const id = CallVideo.idOf(host, path, query);
    return id ? { id, start: CallVideo.startOf(query) } : null;
  }

  static idOf(host, path, query) {
    if (host === 'youtu.be') return SHORT_PATH.exec(path)?.[1] ?? null;
    if (path === '/watch') {
      const value = CallVideo.param(query, 'v');
      return value !== null && ID.test(value) ? value : null;
    }
    return NAMED_PATH.exec(path)?.[1] ?? null;
  }

  // The first value of a query parameter, as written.
  static param(query, name) {
    for (const pair of query.split('&')) {
      const equals = pair.indexOf('=');
      if ((equals < 0 ? pair : pair.slice(0, equals)) === name) return equals < 0 ? '' : pair.slice(equals + 1);
    }
    return null;
  }

  // t (90, 90s, 1m30s, 1h2m3s) or start; anything unreadable starts at the beginning.
  static startOf(query) {
    const time = CallVideo.param(query, 't') ?? CallVideo.param(query, 'start');
    const match = time ? TIME.exec(time) : null;
    if (!match) return 0;
    const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
    return Math.min(CallVideo.MAX_START, seconds);
  }

  /** Where a screen should be now (ms on the server's clock): the stamped position, plus the time since while playing. */
  static target(view, now) {
    const position = Number(view?.position) || 0;
    if (!view?.playing) return position;
    const stamped = Date.parse(view.stampedAt ?? '');
    return Number.isFinite(stamped) ? position + Math.max(0, now - stamped) / 1000 : position;
  }

  /** Whether a player is far enough off to seek: more than 1.5 s either way. */
  static drifted(actual, target) {
    return Math.abs(Number(actual) - Number(target)) > CallVideo.DRIFT_SECONDS;
  }

  /** A volume Spring takes: a whole number from 0 to 100 (unreadable is full). */
  static volume(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : 100;
  }

  /** Who started the video, as a role's word (Teacher), never a name. */
  static roleWord(view, roles) {
    return roles[ROLES.has(view?.startedBy) ? view.startedBy : 'teacher'] ?? '';
  }

  /** YouTube's 16:9 picture of the video (hqdefault is 4:3, with bars), shown once a link checks out. */
  static thumbnail(id) {
    return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.timers = context.timers ?? globalThis;
    this.now = context.now ?? (() => Date.now());
    this.Player = context.VideoPlayer ?? VideoPlayer;
    this.view = null;
    this.player = null;
    this.watching = false;
    this.pending = null; // the newest remote state waiting to go
    this.sendTimer = null;
    this.lastSent = -Infinity;
    this.body = CallDom.el('div', 'ocs__stack');
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    slot.replaceChildren(header, this.body);
    this.stopRelay = context.relay?.on?.('video', (message) => this.heard(message?.data)) ?? null;
    this.draw();
    this.load();
  }

  static mount(slot, context) {
    return new CallVideo(slot, context);
  }

  /** Moderators may send; whoever else is in the call only with calls.video.students. */
  canSend() {
    return Boolean(this.room.canModerate) || this.context.settings?.value?.('video.students') === true;
  }

  async load() {
    try {
      this.show(await this.context.api.request('GET', `/${this.room.id}/video`));
    } catch (error) {
      console.warn('Calls: the call’s video could not be read', error);
    }
  }

  heard(data) {
    if (data?.stopped) this.show(null);
    else if (data && typeof data.videoId === 'string') this.show(data);
  }

  show(view) {
    const before = this.view?.videoId ?? null;
    this.view = view && typeof view.videoId === 'string' ? view : null;
    if (!this.view || this.view.videoId !== before) this.closePlayer();
    this.draw();
    this.player?.apply(this.view, this.now());
  }

  draw() {
    if (this.view) this.body.replaceChildren(...(this.canSend() ? this.remote() : this.onTv()));
    else this.body.replaceChildren(...(this.canSend() ? this.linkForm() : [CallDom.el('p', 'ocs__text', { text: this.words.nothing })]));
  }

  // ---- before a video: the link ----

  linkForm() {
    const field = CallDom.el('label', 'ocs__field');
    field.appendChild(document.createTextNode(this.words.link_label ?? ''));
    const input = CallDom.el('input', '', { attrs: { type: 'url', inputmode: 'url', autocomplete: 'off', placeholder: 'https://youtu.be/…' } });
    field.appendChild(input);
    const hint = CallDom.el('p', 'ocs__text', { text: this.words.link_hint });
    const preview = CallDom.el('div', 'ocs__stack');
    const send = CallDom.button(this.words.play_on_tv, 'ocs__btn small accent', { hook: 'video-play-on-tv', icon: 'fa-tv' });
    send.disabled = true;
    input.addEventListener('input', () => {
      const video = CallVideo.parse(input.value);
      send.disabled = !video;
      if (!input.value.trim()) preview.replaceChildren();
      else if (!video) preview.replaceChildren(CallDom.callout(this.words.bad_link));
      else preview.replaceChildren(this.picture(video.id));
    });
    send.addEventListener('click', async () => {
      if (!CallVideo.parse(input.value)) return;
      this.context.motion?.Feedback?.pending?.(send, this.words.play_on_tv);
      try {
        this.show(await this.context.api.request('PUT', `/${this.room.id}/video`, { link: input.value.trim() }));
      } catch (error) {
        preview.replaceChildren(CallDom.callout(this.context.reasonWords?.(error?.reason) ?? this.words.bad_link));
        this.context.motion?.Feedback?.failed?.(send, {});
      }
    });
    return [field, hint, preview, CallDom.links(send)];
  }

  // ---- the remote ----

  remote() {
    const view = this.view;
    const play = CallDom.button(view.playing ? this.words.pause : this.words.play, 'ocs__btn small', { hook: 'video-play', icon: view.playing ? 'fa-pause' : 'fa-play' });
    play.addEventListener('click', () => this.press({ playing: !this.current().playing }));
    const back = CallDom.button(this.words.back, 'ocs__btn small', { hook: 'video-back', icon: 'fa-rotate-left' });
    back.addEventListener('click', () => this.press({ position: Math.max(0, this.current().position - CallVideo.STEP_SECONDS) }));
    const forward = CallDom.button(this.words.forward, 'ocs__btn small', { hook: 'video-forward', icon: 'fa-rotate-right' });
    forward.addEventListener('click', () => this.press({ position: this.current().position + CallVideo.STEP_SECONDS }));
    const captions = CallDom.button(this.words.tv_captions, 'ocs__btn small', { hook: 'video-tv-captions', icon: 'fa-closed-captioning' });
    CallDom.setToggle(captions, Boolean(view.captions));
    captions.addEventListener('click', () => this.press({ captions: !this.current().captions }));
    const stop = CallDom.button(this.words.stop, 'ocs__btn small', { hook: 'video-stop', icon: 'fa-stop' });
    stop.addEventListener('click', () => this.stop());
    const seek = this.range(this.words.seek, 'video-seek', Math.round(CallVideo.target(view, this.now())), Math.max(1, Math.ceil(this.player?.duration() || view.position + 60)));
    seek.input.addEventListener('change', () => this.press({ position: Number(seek.input.value) }));
    const volume = this.range(this.words.volume, 'video-volume', CallVideo.volume(view.volume), 100);
    volume.input.addEventListener('change', () => this.press({ volume: CallVideo.volume(volume.input.value) }));
    // What is on the TV, for the remote: the video's picture, as the link form showed it.
    return [this.picture(view.videoId), this.status(view), ...this.watchAlong(), CallDom.links(play, back, forward), seek.field, volume.field, CallDom.links(captions, stop)];
  }


  /** The video's picture, at the grammar's video shape. */
  picture(id) {
    return CallDom.el('img', 'ocs__embed ocs__embed--video', { attrs: { src: CallVideo.thumbnail(id), alt: this.words.thumbnail ?? '', loading: 'lazy' } });
  }

  // Video on the TV, and who started it (a role, never a name): the remote's line and everyone else's.
  status(view) {
    return CallDom.links(CallDom.pill(this.words.on_tv, 'good'), CallDom.el('b', '', { text: CallModel.format(this.words.started_by ?? '', { role: CallVideo.roleWord(view, this.words.roles ?? {}) }) }));
  }

  range(label, hook, value, max) {
    const field = CallDom.el('label', 'ocs__field');
    field.appendChild(document.createTextNode(label ?? ''));
    const input = CallDom.el('input', '', { attrs: { type: 'range', min: '0', max: String(max), step: '1', 'data-call': hook } });
    input.value = String(value);
    field.appendChild(input);
    return { field, input };
  }

  // The state a press starts from: the newest one waiting, else what Spring stamped (moved on to now).
  current() {
    const view = this.pending ?? this.view;
    return { playing: Boolean(view.playing), position: Math.round(this.pending ? view.position : CallVideo.target(view, this.now())), volume: CallVideo.volume(view.volume), captions: Boolean(view.captions) };
  }

  /** A remote press: the first goes at once, the rest wait for the rate and go as one (the newest). */
  press(change) {
    this.pending = { ...this.current(), ...change };
    const perSecond = Math.max(1, Number(this.context.settings?.value?.('relay.video-per-second')) || 2);
    const wait = this.lastSent + 1000 / perSecond - this.now();
    if (wait <= 0 && !this.sendTimer) this.flush();
    else if (!this.sendTimer) this.sendTimer = this.timers.setTimeout(() => { this.sendTimer = null; this.flush(); }, Math.max(0, wait));
  }

  async flush() {
    const body = this.pending;
    this.pending = null;
    if (!body || !this.view) return;
    this.lastSent = this.now();
    try {
      this.show(await this.context.api.request('POST', `/${this.room.id}/video/state`, body));
    } catch (error) {
      this.context.toasts?.show?.(this.context.reasonWords?.(error?.reason) ?? '', { tone: 'warn' });
    }
  }

  async stop() {
    try {
      await this.context.api.request('DELETE', `/${this.room.id}/video`);
      this.show(null);
    } catch (error) {
      this.context.toasts?.show?.(this.context.reasonWords?.(error?.reason) ?? '', { tone: 'warn' });
    }
  }

  // ---- everyone else: Video on the TV, Watch along ----

  onTv() {
    return [this.status(this.view), ...this.watchAlong()];
  }

  watchAlong() {
    const watch = CallDom.button(this.words.watch_along, 'ocs__btn small', { hook: 'video-watch-along', icon: 'fa-eye' });
    CallDom.setToggle(watch, this.watching);
    watch.addEventListener('click', () => {
      this.watching = !this.watching;
      if (!this.watching) this.closePlayer();
      this.draw();
      if (this.watching) this.openPlayer();
    });
    if (!this.watching) return [CallDom.links(watch)];
    const sound = CallDom.button(this.words.sound_on, 'ocs__btn small', { hook: 'video-sound-on', icon: 'fa-volume-high' });
    sound.addEventListener('click', () => {
      this.player?.unmute();
      sound.remove();
    });
    if (!this.frame) this.frame = CallDom.el('div', 'ocs__embed ocs__embed--video');
    return [this.frame, CallDom.links(watch, ...(this.player && !this.player.muted ? [] : [sound]))];
  }

  openPlayer() {
    if (this.player || !this.view) return;
    const mount = CallDom.el('div', '');
    this.frame.replaceChildren(mount);
    this.player = new this.Player({ mount, videoId: this.view.videoId, start: Number(this.view.position) || 0, muted: true, timers: this.timers,
      onError: (code) => this.frame?.replaceChildren(CallDom.callout(this.context.reasonWords?.(code) ?? '')) });
    this.player.apply(this.view, this.now());
  }

  closePlayer() {
    this.player?.destroy();
    this.player = null;
    if (!this.view) this.watching = false;
    this.frame?.replaceChildren();
  }

  destroy() {
    if (this.sendTimer) this.timers.clearTimeout(this.sendTimer);
    this.stopRelay?.();
    this.closePlayer();
    this.slot.replaceChildren();
  }
}
