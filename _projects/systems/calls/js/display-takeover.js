// A broadcast on a room TV (data/display_modules/takeover.yml), in CallDisplayHost's takeover layer.
// The feed's broadcast section lists every broadcast going to a screen in this TV's room; this TV
// takes only those whose screens list its own. Before a broadcast's startsAt the card is built (or
// its picture connected) inside the closed layer, so it is ready when the wipe begins; the layer
// wants the screen once startsAt has come on the server's clock. The feed Spring answers at
// pollAgainAt (startsAt − 1 s) decides: a broadcast cancelled before then is no longer listed, so
// no TV wipes in. The band names a role, never a person (MASTER-PLAN rule 6).
//
// From the TV page's context it reads how to ask Spring as the TV (for the watch pass) and how to
// tell Spring the TV's sound is held back (sent with the next feed poll); see TvContext below. In
// tests it also reads ServerConnection; Galène's client otherwise loads through GaleneScript.
import { BroadcastModel } from './broadcast-model.js';
import { CallDom } from './call-dom.js';
import { GaleneScript } from './galene-script.js';

// SyncedBeat's lateMs: a TV that first learns of a broadcast later than this fades in instead of
// wiping, and never replays the intro (MOTION-DIRECTION 5.3, Late TV).
const LATE_MS = 1000;

/**
 * What the takeover needs from the TV page, from either kind of context. A page may pass displayApi (a
 * CallsApi that sends the TV's key) and report({soundBlocked}). Room-tv's DisplayPage passes its
 * source instead, whose keyed() sends the TV's key and whose report() reads the status the TV last
 * told, and reportStatus(status, {soundBlocked}), which sets that whole status: so the status stays
 * as room-tv's own modules set it and only soundBlocked changes.
 */
export class TvContext {
  static api(context) {
    if (context.displayApi) return context.displayApi;
    const source = context.source;
    if (typeof source?.keyed === 'function') return { request: (method, path, body) => source.keyed().request(method, path, body) };
    return context.api ?? null;
  }

  static reporter(context) {
    if (typeof context.report === 'function') return context.report;
    if (typeof context.reportStatus !== 'function') return () => {};
    return ({ soundBlocked }) => {
      const told = context.source?.report?.() ?? {};
      context.reportStatus(typeof told.status === 'string' ? told.status : 'idle', { soundBlocked });
    };
  }
}

/** A watch-only connection into one broadcast's Galène room: the picture (and sound) it carries. */
export class BroadcastReceiver {
  constructor({ ServerConnection, onStream, onClosed = () => {} }) {
    this.ServerConnection = ServerConnection;
    this.onStream = onStream;
    this.onClosed = onClosed;
    this.sc = null;
    this.abandon = null;
  }

  /**
   * Joins with the watch pass ({url, group, token}); resolves once in, rejects if Galène refuses,
   * can't be reached, or close() comes first.
   */
  connect({ url, group, token }) {
    return new Promise((resolve, reject) => {
      const sc = new this.ServerConnection();
      this.sc = sc;
      let joined = false;
      this.abandon = () => reject(new Error('The watch connection closed before it joined'));
      sc.onconnected = () => {
        sc.join(group, undefined, { type: 'token', token }).catch(reject);
      };
      sc.onjoined = (kind, joinedGroup, permissions, status, data, error, message) => {
        if (kind === 'fail') {
          this.abandon = null;
          reject(new Error(`Galène refused the watch pass: ${message || error || 'no reason given'}`));
          sc.close();
          return;
        }
        if (kind === 'join' && !joined) {
          joined = true;
          this.abandon = null;
          sc.request({ '': ['audio', 'video'] });
          resolve();
        }
      };
      sc.ondownstream = (c) => {
        c.ondowntrack = () => this.onStream(c.stream);
      };
      sc.onclose = () => {
        this.abandon = null;
        if (!joined) reject(new Error('Could not reach the media server'));
        else this.onClosed();
      };
      sc.connect(url);
    });
  }

  close() {
    const sc = this.sc;
    const abandon = this.abandon;
    this.sc = null;
    this.abandon = null;
    if (sc) {
      sc.onclose = null;
      sc.close();
    }
    abandon?.();
  }
}

/** The takeover layer's module: DisplayTakeover.mount(layer, context) -> {wants, update, destroy}. */
export class DisplayTakeover {
  static mount(layer, context) {
    const takeover = new DisplayTakeover(layer, context);
    return {
      wants: (feed) => takeover.wants(feed),
      update: (feed) => takeover.update(feed),
      destroy: () => takeover.destroy(),
    };
  }

  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = { text: context.text ?? {} };
    this.motion = context.motion;
    this.api = TvContext.api(context);
    this.report = TvContext.reporter(context);
    this.feed = null;
    this.offset = 0;
    this.shown = null; // the broadcast built into the layer
    this.parts = null; // its elements: {content, bar, pane, sweep}
    this.cancelBeat = null;
    this.receiver = null;
    this.connecting = null; // the broadcast whose watch pass is on its way
    this.soundBlocked = false;
  }

  /** The broadcasts in a feed that go to this TV, earliest first. */
  static forScreen(feed) {
    const screen = feed?.screen?.id;
    const live = feed?.sections?.broadcast?.live;
    if (screen === undefined || screen === null || !Array.isArray(live)) return [];
    return live
      .filter((broadcast) => typeof broadcast?.id === 'string' && Array.isArray(broadcast.screens) && broadcast.screens.includes(screen))
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }

  // The server's time now, from the feed this TV last read: its serverTime plus how long ago it came.
  serverNow(feed) {
    if (feed !== this.feed) {
      this.feed = feed;
      this.offset = this.motion.SyncedBeat.offset(feed.serverTime, Number(feed.receivedAt) || Date.now());
    }
    return Date.now() + this.offset;
  }

  // The broadcast this TV should be showing or getting ready to show, or null.
  next(feed, now) {
    return DisplayTakeover.forScreen(feed).find((broadcast) => now < Date.parse(broadcast.endsAt)) ?? null;
  }

  wants(feed) {
    if (!feed?.serverTime) return false;
    const now = this.serverNow(feed);
    const broadcast = this.next(feed, now);
    if (!broadcast || Date.parse(broadcast.startsAt) > now) return false;
    // Only a takeover about to open decides how it opens: one already on screen stays as it is.
    if (this.layer.dataset.state === 'closed') {
      if (now - Date.parse(broadcast.startsAt) > LATE_MS) this.layer.setAttribute('data-late', '');
      else this.layer.removeAttribute('data-late');
    }
    return true;
  }

  update(feed) {
    if (!feed?.serverTime) return;
    const now = this.serverNow(feed);
    const broadcast = this.next(feed, now);
    if (!broadcast) {
      this.handBack();
      return;
    }
    if (broadcast.id !== this.shown?.id) this.prepare(broadcast, now);
    if (broadcast.watch) this.connect(broadcast);
    if (Date.parse(broadcast.startsAt) > now && !this.cancelBeat) {
      this.cancelBeat = this.context.beat?.(broadcast.startsAt, (when) => this.onBeat(broadcast.id, when)) ?? null;
    }
  }

  destroy() {
    this.cancelBeat?.();
    this.cancelBeat = null;
    this.shown = null;
    this.clear();
  }

  // ---- the layer's content ----

  // Builds a broadcast into the layer, replacing anything before it. A broadcast that has already
  // started gets its band at once; one still to come gets it on the beat, so it turns over as the
  // wipe reveals it.
  prepare(broadcast, now) {
    this.cancelBeat?.();
    this.cancelBeat = null;
    this.teardown();
    this.setSoundBlocked(false);
    this.shown = broadcast;
    const { content, bar, pane } = DisplayTakeover.build(broadcast, this.words.text);
    const sweep = CallDom.el('i', 'ocs__sweep', { attrs: { 'aria-hidden': 'true' } });
    this.layer.append(content, sweep);
    this.parts = { content, bar, pane, sweep };
    this.layer.setAttribute('aria-label', DisplayTakeover.band(broadcast, this.words.text));
    if (Date.parse(broadcast.startsAt) <= now) bar.textContent = DisplayTakeover.band(broadcast, this.words.text);
  }

  /**
   * A broadcast's content as a TV shows it, and as the console's preview does: the band (left empty,
   * for the beat to fill), then the card's title and line, or a pane for the picture saying
   * `waiting` until its first frame. Returns {content, bar, pane}; bar is the band's words, a <b>
   * inside the grammar's flex bar so its word cells keep plain spaces; pane is null for a card.
   */
  static build(broadcast, text, { waiting = text.starting } = {}) {
    const card = broadcast.kind === 'CARD' && broadcast.card;
    const content = CallDom.el('div', card ? 'ocs__takeover ocs__takeover--live ocs__takeover--card' : 'ocs__takeover ocs__takeover--live');
    const band = CallDom.el('p', 'ocs__takeover-bar');
    const bar = CallDom.el('b');
    band.appendChild(bar);
    content.appendChild(band);
    let pane = null;
    if (card) {
      const words = CallDom.el('div', 'ocs__takeover-card');
      words.append(CallDom.el('h2', '', { text: broadcast.card.title ?? broadcast.title ?? '' }));
      if (broadcast.card.body) words.append(CallDom.el('p', '', { text: broadcast.card.body }));
      content.appendChild(words);
    } else {
      const panes = CallDom.el('div', 'ocs__panes');
      pane = CallDom.el('figure', 'ocs__pane ocs__pane--waiting');
      pane.appendChild(CallDom.el('figcaption', 'ocs__pane-label', { text: waiting ?? '' }));
      panes.appendChild(pane);
      content.appendChild(panes);
    }
    return { content, bar, pane };
  }

  /** "On air · Teacher broadcast", and the broadcast's title when it is a picture (a card shows its own). */
  static band(broadcast, text) {
    const band = BroadcastModel.band(broadcast, { text });
    return broadcast.kind === 'CARD' || !broadcast.title ? band : `${band} · ${broadcast.title}`;
  }

  onBeat(id, when) {
    this.cancelBeat = null;
    if (this.shown?.id !== id || !this.parts) return;
    const text = DisplayTakeover.band(this.shown, this.words.text);
    if (when === 'on-time' && !this.motion.Motion.reduced) this.motion.Flap.set(this.parts.bar, text, { unit: 'word' });
    else this.parts.bar.textContent = text;
  }

  // The broadcast is over for this TV: the host wipes the layer up; its content goes once it has.
  handBack() {
    if (!this.shown) return;
    this.cancelBeat?.();
    this.cancelBeat = null;
    this.shown = null;
    if (this.layer.dataset.state === 'closed') {
      this.clear();
      return;
    }
    const animations = this.layer.getAnimations?.({ subtree: true }) ?? [];
    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!this.shown) this.clear();
    });
  }

  // Everything this module put in the layer goes, and the layer is as the host made it.
  clear() {
    this.teardown();
    this.layer.removeAttribute('data-late');
    this.layer.removeAttribute('aria-label');
    this.setSoundBlocked(false);
  }

  // The content and the picture's connection go; how the layer opens (data-late) stays.
  teardown() {
    this.receiver?.close();
    this.receiver = null;
    this.connecting = null;
    this.parts?.content.remove();
    this.parts?.sweep.remove();
    this.parts = null;
  }

  // ---- a picture ----

  // Asks Spring for this TV's watch pass (its key travels in the header) and joins the broadcast's
  // Galène room. A pass that fails is asked for again on the next feed.
  async connect(broadcast) {
    if (this.receiver || this.connecting === broadcast.id || !this.api) return;
    this.connecting = broadcast.id;
    let receiver = null;
    try {
      const pass = await this.api.request('POST', '/broadcasts/watch', { id: broadcast.id });
      if (this.shown?.id !== broadcast.id) return;
      const ServerConnection = this.context.ServerConnection ?? await GaleneScript.load(this.context.baseurl ?? '');
      if (this.shown?.id !== broadcast.id || this.receiver) return;
      receiver = new BroadcastReceiver({
        ServerConnection,
        onStream: (stream) => this.play(broadcast, stream),
        onClosed: () => {
          if (this.receiver === receiver) this.receiver = null;
        },
      });
      this.receiver = receiver;
      await receiver.connect(pass);
    } catch (error) {
      if (receiver && this.receiver === receiver) {
        receiver.close();
        this.receiver = null;
      }
      if (this.shown?.id === broadcast.id) console.warn('Calls: the broadcast\'s picture could not be reached; trying again with the next feed', error);
    } finally {
      if (this.connecting === broadcast.id) this.connecting = null;
    }
  }

  // The picture arrives: it goes in the pane, which fades it up and drops "Starting…" on its first
  // frame. Sound plays only when the teacher sent it; a TV that holds it back says so.
  play(broadcast, stream) {
    const pane = this.parts?.pane;
    if (!pane || this.shown?.id !== broadcast.id) return;
    let video = pane.querySelector('video');
    if (!video) {
      video = CallDom.el('video', 'ocs__pane-media', { attrs: { autoplay: '', playsinline: '', 'aria-label': DisplayTakeover.band(broadcast, this.words.text) } });
      pane.insertBefore(video, pane.firstChild);
    }
    if (video.srcObject === stream) return;
    video.srcObject = stream;
    video.muted = !broadcast.audio;
    if (!broadcast.audio) video.setAttribute('muted', '');
    this.start(video, broadcast);
    this.motion.Motion.firstFrame(video).then(() => {
      pane.classList.remove('ocs__pane--waiting');
      pane.querySelector('.ocs__pane-label')?.remove();
    });
  }

  start(video, broadcast) {
    const playing = typeof video.play === 'function' ? video.play() : null;
    Promise.resolve(playing).catch((error) => {
      if (error?.name !== 'NotAllowedError' || video.muted || this.shown?.id !== broadcast.id) return;
      // The browser holds back sound a page starts without a click: the picture plays without it.
      video.muted = true;
      video.setAttribute('muted', '');
      this.setSoundBlocked(true);
      Promise.resolve(video.play?.()).catch(() => {});
    });
  }

  setSoundBlocked(blocked) {
    if (blocked === this.soundBlocked) return;
    this.soundBlocked = blocked;
    this.report({ soundBlocked: blocked });
    if (blocked && this.parts?.content) {
      this.parts.content.appendChild(CallDom.el('p', 'ocs__signal ocs__signal--off', { text: this.words.text.sound_off ?? '' }));
    } else {
      this.parts?.content.querySelector('.ocs__signal')?.remove();
    }
  }
}
