// Play a video on the TV ("video, not pixels"; data/display_modules/video.yml, stage layer). Sharing
// a YouTube tab sends choppy pixels with no sound, so a moderator sends the link instead and the TV
// runs YouTube's own player (VideoPlayer, in js/call-video.js, which Watch along shares): it follows
// the feed's sections.video, and on Galène a remote press heard on the relay at once. A TV whose
// browser blocks sound plays muted and says so; OK on the remote turns the sound on. Who started it
// shows as a role, never a name. The board comes back when the video stops.
import { CallModel } from './call-model.js';
import { CallVideo, VideoPlayer } from './call-video.js';

/** DisplayVideo.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayVideo {
  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = context.text ?? {};
    this.now = context.now ?? (() => Date.now());
    this.Player = context.VideoPlayer ?? VideoPlayer;
    this.document = context.document ?? globalThis.document;
    this.player = null;
    this.videoId = null;
    this.refused = null; // a video YouTube won't play here: not loaded again
    this.offset = 0;
    this.onKey = (event) => this.keyPressed(event);
    // The stage layer is shared (room-tv's panes, the stage band): these nodes go in only while a video plays.
    this.frame = this.el('div', 'ocs__embed ocs__embed--video ocs__screen-fill');
    this.notice = this.el('p', 'ocs__callout');
    this.notice.setAttribute('role', 'status');
    this.meta = this.el('b', 'ocs__status-pill');
    this.corner = this.el('p', 'ocs__screen-corner');
    this.corner.appendChild(this.meta);
    this.stopRelay = context.relay?.on?.('video', (message) => this.heard(message)) ?? null;
  }

  static mount(layer, context) {
    return new DisplayVideo(layer, context);
  }

  wants(feed) {
    return Boolean(DisplayVideo.videoOf(feed));
  }

  /** The remote's play, pause and seek come over the relay at once (CallDisplayHost's relay.wanted). */
  wantsRelay(feed) {
    return this.wants(feed);
  }

  /** The feed's video, or null: sections.video while the call is live. */
  static videoOf(feed) {
    const video = feed?.sections?.video;
    return video && typeof video.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(video.videoId) ? video : null;
  }

  update(feed) {
    const serverTime = Date.parse(feed?.serverTime ?? '');
    if (Number.isFinite(serverTime)) this.offset = serverTime - this.now();
    this.show(DisplayVideo.videoOf(feed));
  }

  // The relay's copy of a remote press (on Galène, while the TV watches the room's screen group) comes
  // before the next feed: the TV follows it at once.
  heard(message) {
    const data = message?.data;
    if (data?.stopped) this.show(null);
    else if (data && typeof data.videoId === 'string') this.show(data);
  }

  show(video) {
    if (!video) {
      this.stop();
      return;
    }
    this.attach();
    this.meta.textContent = CallModel.format(this.words.started_by ?? '', { role: CallVideo.roleWord(video, this.words.roles ?? {}) });
    if (video.videoId === this.refused) return;
    if (video.videoId !== this.videoId) this.load(video);
    this.player?.apply(video, this.now() + this.offset);
  }

  load(video) {
    this.closePlayer();
    this.notice.remove();
    this.videoId = video.videoId;
    const mount = this.el('div', '');
    this.frame.replaceChildren(mount);
    this.player = new this.Player({
      mount, videoId: video.videoId, start: Number(video.position) || 0, muted: false, timers: this.context.timers ?? globalThis,
      onError: (code) => this.failed(code),
      onSoundBlocked: () => this.soundBlocked(),
    });
  }

  // Under the screen's header row (the room's name, as over code or a shared screen), who started it
  // in the corner.
  attach() {
    if (this.frame.parentNode === this.layer) return;
    const header = Array.from(this.layer.children).find((child) => child.classList.contains('ocs__card-header'));
    this.layer.insertBefore(this.frame, header ? header.nextSibling : this.layer.firstChild);
    this.layer.appendChild(this.corner);
  }

  // YouTube's own error screen never shows: the player goes and the reason takes its place.
  failed(code) {
    this.refused = code === 'VIDEO_CANT_EMBED' ? this.videoId : null;
    this.closePlayer();
    this.notice.textContent = code === 'VIDEO_CANT_EMBED' ? this.words.cant_embed ?? '' : this.words.cant_play ?? '';
    this.frame.replaceChildren(this.notice);
  }

  // Sound is off on this TV: OK (Enter) on the remote turns it on.
  soundBlocked() {
    this.notice.textContent = this.words.sound_off ?? '';
    this.layer.insertBefore(this.notice, this.corner);
    this.document?.addEventListener?.('keydown', this.onKey);
  }

  keyPressed(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    this.player?.unmute();
    this.notice.remove();
    this.document?.removeEventListener?.('keydown', this.onKey);
  }

  closePlayer() {
    this.player?.destroy();
    this.player = null;
    this.document?.removeEventListener?.('keydown', this.onKey);
  }

  stop() {
    this.closePlayer();
    this.videoId = null;
    this.refused = null;
    this.notice.remove();
    this.frame.replaceChildren();
    this.frame.remove();
    this.corner.remove();
  }

  destroy() {
    this.stop();
    this.stopRelay?.();
  }

  el(tag, className) {
    const element = this.document.createElement(tag);
    if (className) element.className = className;
    return element;
  }
}
