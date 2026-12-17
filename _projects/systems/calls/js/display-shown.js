// The room TV's stage layer (data/display_modules/shown.yml, Galène only): the screens people allowed
// onto the room TV. While the call is live and someone's screen is allowed, the TV joins the room's
// screen group (<group>/screen) with a watch-only pass (a paired TV's from /displays/pass?join=1, a
// teacher's laptop's from POST /api/calls/{id}/display), asks Galène only for shared screens' video
// (a TV makes no sound) and shows up to four panes (ocs__panes), each labelled. Spring only lets a
// screen into that group after its owner's Allow, and the TV draws only the identities the feed
// lists as allowed. Panes enter with the grammar's own rise; one that leaves loses its picture in
// the same frame, then its frame fades (MOTION 5.4, TV half: no view transitions on a TV). Under
// mesh this module isn't loaded and the TV shows its board. The room's notices stay inside the layer, so
// the panes stay in view: the room device's banner across the top, Reconnecting… beside the room's name.
import { DisplayHealth } from './display-health.js';
import { GaleneScript } from './galene-script.js';
import { RoomPeople } from './room-events.js';

const CALLBACKS = Object.freeze(['onconnected', 'onjoined', 'onuser', 'ondownstream', 'onusermessage', 'onclose']);
const MAX_PANES = 4;

/** A watch-only connection to a screen group: connect(pass), screenOf(identity), disconnect(). */
export class ScreenWatch {
  static REQUEST = Object.freeze({ screenshare: Object.freeze(['video']) });

  constructor({ ServerConnection, onChange, onRelay = null }) {
    this.ServerConnection = ServerConnection;
    this.onChange = onChange;
    this.onRelay = onRelay; // Spring's relay copies into the screen group (privileged ocs-relay usermessages)
    this.sc = null;
    this.connected = false;
    this.ended = false;
  }

  /** Joins with {url, group, token}; resolves once Galène has the TV in the group and its request is in. */
  connect({ url, group, token }) {
    return new Promise((resolve, reject) => {
      const sc = new this.ServerConnection();
      this.sc = sc;
      const fail = (error) => {
        if (this.connected) return;
        this.ended = true;
        this.unhook();
        sc.close();
        reject(error);
      };
      sc.onconnected = () => { sc.join(group, undefined, { type: 'token', token }).catch(fail); };
      sc.onjoined = (kind, joinedGroup, permissions, status, data, error, message) => {
        if (kind === 'fail') fail(new Error(`Galène refused the TV's pass: ${message || error || 'no reason given'}`));
        else if (kind === 'leave' && this.connected) sc.close();
      };
      sc.onuser = (id, kind) => {
        if (kind === 'add' && id === sc.id && !this.connected) {
          try {
            sc.request(ScreenWatch.REQUEST);
          } catch (error) {
            fail(error);
            return;
          }
          this.connected = true;
          resolve();
        }
        this.changed();
      };
      sc.ondownstream = (c) => {
        c.ondowntrack = () => this.changed();
        c.onclose = () => this.changed();
      };
      sc.onusermessage = (id, dest, username, time, privileged, kind, error, message) => {
        if (kind !== 'ocs-relay' || !privileged || typeof this.onRelay !== 'function') return;
        const relayed = RoomPeople.relayMessage(message);
        if (relayed) this.onRelay(relayed);
      };
      sc.onclose = () => {
        if (!this.connected) {
          fail(new Error('Could not reach the call server'));
          return;
        }
        this.finish();
      };
      sc.connect(url);
    });
  }

  /** The stream of this identity's shared screen in the group, or null. */
  screenOf(identity) {
    if (!this.sc || this.ended) return null;
    const share = Object.values(this.sc.down).find((c) => c.label === 'screenshare'
      && (this.sc.users[c.source]?.username ?? c.username) === identity
      && c.stream?.getVideoTracks().length > 0);
    return share?.stream ?? null;
  }

  disconnect() {
    if (!this.sc || this.ended) return;
    this.sc.close();
    this.finish();
  }

  finish() {
    if (this.ended) return;
    this.ended = true;
    this.unhook();
    this.onChange({ type: 'disconnected' });
  }

  unhook() {
    CALLBACKS.forEach((name) => { if (this.sc) this.sc[name] = null; });
  }

  changed() {
    if (!this.ended) this.onChange({ type: 'screen' });
  }
}

/** DisplayShown.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayShown {
  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = context.text ?? {};
    this.motion = context.motion;
    this.feed = null;
    this.watch = null;
    this.joining = null;
    this.panes = new Map(); // identity -> {figure, video}
    this.status = null;
    this.soundBlocked = false;
    this.reportedSound = false;
    layer.classList.add('ocs__screen', 'ocs__screen--compact');
    layer.setAttribute('aria-labelledby', 'display-stage-title');
    const header = this.el('div', 'ocs__card-header');
    this.title = this.el('h2', 'ocs__section-title');
    this.title.id = 'display-stage-title';
    header.appendChild(this.title);
    this.header = header;
    this.notices = this.el('div', 'ocs__links');
    this.banner = null;
    this.grid = this.el('div', 'ocs__panes ocs__screen-fill');
    this.grid.setAttribute('role', 'group');
    this.grid.setAttribute('aria-label', this.words.screens ?? '');
    this.gridNext = null; // what followed the grid when it left the layer (liftGrid)
    layer.replaceChildren(header, this.grid);
  }

  static mount(layer, context) {
    return new DisplayShown(layer, context);
  }

  wants(feed) {
    return this.drawable(feed).length > 0;
  }

  update(feed) {
    if (!feed) return;
    this.feed = feed;
    const allowed = this.allowed(feed);
    // A module that draws the relay's copies (captions, code, a video) brings the TV into the screen
    // group too, so Spring's copies reach it with nothing shown; it shows nothing until a screen is.
    if (allowed.length || (this.context.relay?.wanted === true && this.live(feed))) this.join();
    else if (feed.kind !== 'paired' || feed.room?.live !== true) this.leave();
    this.title.textContent = feed.room?.name ?? '';
    this.drawNotices(feed);
    this.draw();
  }

  // The banner stays the same element while it lasts (it drops in once) and leaves with the kit's leave;
  // the corner's pills join the header only while there are some, and change only when their words do.
  drawNotices(feed) {
    const banner = DisplayHealth.banner(feed, this.words, this.banner, document);
    if (this.banner && banner !== this.banner) this.motion.Motion.leave(this.banner);
    if (banner && banner.parentNode !== this.layer) this.layer.insertBefore(banner, this.header);
    this.banner = banner;
    const pills = DisplayHealth.pills(feed, this.words, document);
    const words = (list) => list.map((pill) => pill.textContent).join('\n');
    if (words(Array.from(this.notices.children)) !== words(pills)) this.notices.replaceChildren(...pills);
    if (pills.length && this.notices.parentNode !== this.header) this.header.appendChild(this.notices);
    if (!pills.length) this.notices.remove();
  }

  destroy() {
    this.leave();
    this.layer.replaceChildren();
  }

  // ---- who and what ----

  live(feed) {
    return feed?.kind === 'paired' && feed.room?.live === true && feed.room?.media === 'galene';
  }

  allowed(feed) {
    if (!this.live(feed)) return [];
    const shown = Array.isArray(feed.display?.shown) ? feed.display.shown : [];
    return shown.filter((entry) => entry?.allowed === true && typeof entry.identity === 'string').slice(0, MAX_PANES);
  }

  drawable(feed) {
    if (!this.watch) return [];
    return this.allowed(feed).filter((entry) => this.watch.screenOf(entry.identity));
  }

  // ---- the screen group ----

  join() {
    if (this.watch || this.joining) return;
    this.joining = (async () => {
      const ServerConnection = await (this.context.loadGalene?.() ?? GaleneScript.load(this.context.baseurl));
      const pass = await this.context.source.watchPass();
      if (!pass) throw new Error('No watch pass: the call is not on Galène or not live');
      const watch = new ScreenWatch({
        ServerConnection,
        onChange: (change) => this.changed(watch, change),
        onRelay: (message) => this.context.relay?.emit?.(message),
      });
      this.watch = watch;
      await watch.connect(pass);
    })().catch((error) => {
      console.warn('Calls: the room TV could not watch the shared screens', error);
      this.watch = null;
    }).finally(() => {
      this.joining = null;
      this.report();
    });
    this.report();
  }

  leave() {
    const watch = this.watch;
    this.watch = null;
    watch?.disconnect();
  }

  changed(watch, change) {
    if (watch !== this.watch) return;
    if (change.type === 'disconnected') this.watch = null;
    this.draw();
    this.context.refresh?.();
  }

  // ---- panes ----

  draw() {
    const entries = this.feed ? this.drawable(this.feed) : [];
    const keep = new Set(entries.map((entry) => entry.identity));
    [...this.panes.keys()].filter((identity) => !keep.has(identity)).forEach((identity) => this.removePane(identity));
    entries.forEach((entry) => this.pane(entry));
    const count = this.panes.size;
    this.grid.className = `ocs__panes ocs__screen-fill${count === 2 ? ' ocs__panes--2' : ''}${count > 2 ? ' ocs__panes--4' : ''}`;
    // With no pane the grid leaves the layer, so the stage band's card takes the layer's height instead
    // of half of it; the first pane puts it back where it was (a lap screen keeps its line above it).
    if (count) this.placeGrid();
    else if (!this.grid.children.length) this.liftGrid();
    this.report();
  }

  liftGrid() {
    if (this.grid.parentNode !== this.layer) return;
    this.gridNext = this.grid.nextSibling;
    this.grid.remove();
  }

  placeGrid() {
    if (this.grid.parentNode === this.layer) return;
    this.layer.insertBefore(this.grid, this.gridNext?.parentNode === this.layer ? this.gridNext : null);
  }

  pane(entry) {
    const stream = this.watch.screenOf(entry.identity);
    let pane = this.panes.get(entry.identity);
    if (!pane) {
      const figure = this.el('figure', 'ocs__pane');
      const video = this.el('video', 'ocs__pane-media');
      video.muted = true;
      video.autoplay = true;
      video.playsInline = true;
      const label = this.el('figcaption', 'ocs__pane-label');
      figure.append(video, label);
      this.grid.appendChild(figure);
      pane = { figure, video, label };
      this.panes.set(entry.identity, pane);
    }
    const name = typeof entry.name === 'string' && entry.name ? entry.name : this.words.screen_label;
    if (pane.label.textContent !== name) pane.label.replaceChildren(this.el('b', '', name));
    if (pane.video.srcObject !== stream) {
      pane.video.srcObject = stream;
      pane.video.setAttribute('aria-label', name ?? '');
      Promise.resolve(pane.video.play?.()).then(() => { this.soundBlocked = false; }, (error) => {
        this.soundBlocked = error?.name === 'NotAllowedError';
        this.report();
      });
    }
  }

  // Privacy first: the picture goes in the same frame, then the empty frame fades.
  removePane(identity) {
    const pane = this.panes.get(identity);
    this.panes.delete(identity);
    pane.video.srcObject = null;
    pane.video.remove();
    // The last frame fades, then the empty grid leaves.
    Promise.resolve(this.motion.Motion.leave(pane.figure)).then(() => {
      if (!this.panes.size && !this.grid.children.length) this.liftGrid();
    });
  }

  report() {
    let status = 'idle';
    if (this.panes.size) status = 'showing';
    else if (this.joining || (this.feed && this.allowed(this.feed).length)) status = 'starting';
    if (status !== this.status || this.soundBlocked !== this.reportedSound) {
      this.status = status;
      this.reportedSound = this.soundBlocked;
      this.context.reportStatus?.(status, { soundBlocked: this.soundBlocked });
    }
  }

  el(tag, className, text = null) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = text;
    return node;
  }
}
