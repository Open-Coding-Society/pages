// The supervision wall (pages/wall.md, /calls/wall/, staff): watch up to calls.wall.max-rooms live
// calls at once. Under Galène each picked call becomes a muted tile on a watch pass of the call's own
// group (POST /api/calls/wall/passes), which receives and sends nothing of its own; Listen plays one
// room at a time (POST /wall/listen) and rings that tile, as a call rings whoever is talking; Join
// opens the call; leaving the page tells Spring to forget the wall (DELETE /api/calls/wall). The
// tiles keep a camera's shape in the call page's gallery grid. Tile states: No camera, Paused
// (the tab is hidden, so no tile asks for video), Weak connection, Listening and Ended. Under mesh
// there is no server to watch through, so the wall lists the live calls with their counts and Join.
// Every call's title goes in as text. Rooms on the wall say "<teacher> is watching from the wall"
// (CallWallWatchers in js/call-wall-watchers.js).
import { CallDom } from './call-dom.js';
import { CallLink } from './call-link.js';
import { CallModel } from './call-model.js';
import { CallSettings } from './call-settings.js';
import { CallsApi } from './calls-api.js';
import { GaleneScript } from './galene-script.js';

const CALLBACKS = Object.freeze(['onconnected', 'onjoined', 'onuser', 'ondownstream', 'onusermessage', 'onclose']);

/** A watch-only connection to a call's group for one tile: connect(pass), want(kinds), stream(), sound(), weak(), disconnect(). */
export class WallWatch {
  constructor({ ServerConnection, onChange }) {
    this.ServerConnection = ServerConnection;
    this.onChange = onChange;
    this.sc = null;
    this.connected = false;
    this.ended = false;
    this.wanted = { video: true, audio: false };
  }

  /** Galène's request for the tracks a tile plays: video while the wall is in view, sound only for the room being heard. */
  static requestFor({ video, audio }) {
    const kinds = [...(audio ? ['audio'] : []), ...(video ? ['video'] : [])];
    return kinds.length ? { '': kinds } : {};
  }

  want(kinds) {
    this.wanted = { video: Boolean(kinds?.video), audio: Boolean(kinds?.audio) };
    if (this.connected && !this.ended) this.sc.request(WallWatch.requestFor(this.wanted));
  }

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
        if (kind === 'fail') fail(new Error(`Galène refused the wall's pass: ${message || error || 'no reason given'}`));
        else if (kind === 'leave' && this.connected) sc.close();
      };
      sc.onuser = (id, kind) => {
        if (kind === 'add' && id === sc.id && !this.connected) {
          try {
            sc.request(WallWatch.requestFor(this.wanted));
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
        c.onstatus = () => this.changed();
      };
      sc.onusermessage = () => {};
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

  streams() {
    return this.sc && !this.ended ? Object.values(this.sc.down).filter((c) => c.stream) : [];
  }

  /** The room's picture: the first camera with video, else any shared screen. */
  stream() {
    const withVideo = this.streams().filter((c) => c.stream.getVideoTracks().length > 0);
    return (withVideo.find((c) => c.label !== 'screenshare') ?? withVideo[0])?.stream ?? null;
  }

  /** Every voice in the room as one stream, for the tile being listened to. */
  sound(MediaStream = globalThis.MediaStream) {
    const tracks = this.streams().flatMap((c) => c.stream.getAudioTracks());
    return tracks.length && typeof MediaStream === 'function' ? new MediaStream(tracks) : null;
  }

  /** Whether any of the room's streams has lost its way to the wall for now. */
  weak() {
    return this.streams().some((c) => ['disconnected', 'failed'].includes(c.pc?.iceConnectionState));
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
    if (!this.ended) this.onChange({ type: 'change' });
  }
}

/** await WallPage.start({root, words, baseurl, javaURI, fetchOptions}) */
export class WallPage {
  constructor({ root, words, baseurl, api, settings, document, target, Watch, loadGalene, MediaStream }) {
    Object.assign(this, { root, words, baseurl, api, settings, document, target, Watch, loadGalene, MediaStream });
    this.max = Math.max(1, Number(settings.value('wall.max-rooms')) || 6);
    this.picked = [];
    this.tiles = new Map(); // callId -> {tile, watch, figure, video, audio, label, pill, listen}
    this.listening = null;
    this.live = [];
    this.onHidden = () => this.hiddenChanged();
    this.onLeave = () => this.leave();
  }

  static async start({
    root, words = {}, baseurl = '', javaURI = '', fetchOptions = {}, api = null, settings = null, document = globalThis.document,
    target = globalThis, Watch = WallWatch, loadGalene = (base) => GaleneScript.load(base), MediaStream = globalThis.MediaStream,
  }) {
    const client = api ?? new CallsApi({ javaURI, fetchOptions });
    const loaded = settings ?? await CallSettings.load(client);
    const page = new WallPage({ root, words, baseurl, api: client, settings: loaded, document, target, Watch, loadGalene, MediaStream });
    await page.load();
    return page;
  }

  /** A tile's state by precedence: 'ended', 'paused', 'weak', 'listening', 'no_camera' or null. */
  static stateOf({ live, watch, listening, hidden }) {
    if (!live || !watch || watch.ended) return 'ended';
    if (hidden) return 'paused';
    if (watch.weak()) return 'weak';
    if (listening) return 'listening';
    return watch.stream() ? null : 'no_camera';
  }

  async load() {
    this.root.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.loading, attrs: { role: 'status' } }));
    let live;
    try {
      live = await this.api.live();
    } catch (error) {
      this.root.replaceChildren(CallDom.callout(error?.status === 403 ? this.words.staff_only : this.words.failed));
      return;
    }
    this.live = (Array.isArray(live) ? live : []).filter((call) => Number.isSafeInteger(call?.id) && call.id > 0);
    if (!this.live.length) {
      this.root.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.none }));
      return;
    }
    if (this.settings.media !== 'galene') {
      this.root.replaceChildren(CallDom.callout(this.words.mesh), this.board({ pick: false }));
      return;
    }
    this.target.addEventListener('pagehide', this.onLeave);
    this.target.addEventListener('visibilitychange', this.onHidden);
    this.drawPicker();
  }

  titleOf(call) {
    return typeof call?.title === 'string' && call.title.trim() ? call.title : this.words.untitled ?? '';
  }

  countOf(call) {
    const count = Number(call?.count) || 0;
    return count === 1 ? this.words.one_person : CallModel.format(this.words.people ?? '', { count });
  }

  // The live calls as the grammar's board: the count, the title (a link into the call), Add or Join.
  board({ pick }) {
    const board = CallDom.el('ol', 'ocs__board');
    this.live.forEach((call) => {
      const row = CallDom.el('li', 'ocs__board-row');
      row.append(
        CallDom.el('b', 'ocs__board-time', { text: this.countOf(call) }),
        CallDom.el('a', 'ocs__board-what', { text: this.titleOf(call), attrs: { href: CallLink.forCall(call.id, this.baseurl) } }),
      );
      if (pick) {
        const add = CallDom.button(this.words.add, 'ocs__btn small ocs__board-end', { attrs: { 'data-wall': 'add', 'aria-pressed': 'false' } });
        add.addEventListener('click', () => this.toggle(call.id, add));
        row.appendChild(add);
      } else {
        row.appendChild(CallDom.link(this.words.join, CallLink.forCall(call.id, this.baseurl), 'ocs__btn small ocs__board-end'));
      }
      board.appendChild(row);
    });
    return board;
  }

  drawPicker() {
    this.note = CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.pick ?? '', { max: this.max }), attrs: { role: 'status' } });
    const watch = CallDom.button(this.words.watch, 'ocs__btn small accent fill', { attrs: { 'data-wall': 'watch' } });
    watch.addEventListener('click', () => this.watch());
    this.panes = CallDom.el('div', '');
    this.root.replaceChildren(this.note, this.board({ pick: true }), CallDom.links(watch), this.panes);
  }

  toggle(callId, button) {
    if (this.picked.includes(callId)) {
      this.picked = this.picked.filter((id) => id !== callId);
    } else if (this.picked.length >= this.max) {
      this.note.textContent = CallModel.format(this.words.full ?? '', { max: this.max });
      return;
    } else {
      this.picked.push(callId);
    }
    const on = this.picked.includes(callId);
    button.setAttribute('aria-pressed', String(on));
    CallDom.relabel(button, on ? this.words.remove : this.words.add);
  }

  async watch() {
    if (!this.picked.length) return;
    let tiles;
    try {
      tiles = await this.api.request('POST', '/wall/passes', { callIds: this.picked.slice() });
    } catch (error) {
      this.note.textContent = error?.reason === 'WALL_FULL' ? CallModel.format(this.words.full ?? '', { max: this.max }) : this.words.failed;
      return;
    }
    this.clearTiles();
    const ServerConnection = await this.loadGalene(this.baseurl);
    (Array.isArray(tiles) ? tiles : []).forEach((tile) => this.addTile(tile, ServerConnection));
    // The call page's gallery grid (the panes grid fills a TV's fixed height; a page has none): two a row up to four, then three.
    this.panes.className = `ocs__grid ${this.tiles.size > 4 ? 'ocs__grid--standard' : 'ocs__grid--col2'}`;
  }

  addTile(tile, ServerConnection) {
    const figure = CallDom.el('figure', 'ocs__pane ocs__pane--tile');
    const video = CallDom.el('video', 'ocs__pane-media');
    video.muted = true;
    video.autoplay = true;
    video.playsInline = true;
    const audio = CallDom.el('audio', '');
    audio.muted = true;
    const label = CallDom.el('figcaption', 'ocs__pane-label');
    const pill = CallDom.el('b', 'ocs__status-pill');
    const listen = CallDom.button(this.words.listen, 'ocs__btn small', { attrs: { 'data-wall': 'listen', 'aria-pressed': 'false' } });
    listen.addEventListener('click', () => this.listen(tile.callId));
    const join = CallDom.link(this.words.join, CallLink.forCall(tile.callId, this.baseurl), 'ocs__btn small');
    label.append(CallDom.el('b', '', { text: this.titleOf(tile) }), this.document.createTextNode(` ${this.countOf(tile)} `), pill, listen, join);
    figure.append(video, audio, label);
    this.panes.appendChild(figure);
    const entry = { tile, figure, video, audio, label, pill, listen, watch: null };
    this.tiles.set(tile.callId, entry);
    if (tile.live && tile.pass) {
      entry.watch = new this.Watch({ ServerConnection, onChange: () => this.draw(entry) });
      this.ask(entry);
      entry.watch.connect(tile.pass).then(() => this.draw(entry), (error) => {
        console.warn('Calls: a wall tile could not watch its call', error);
        entry.watch = null;
        this.draw(entry);
      });
    }
    this.draw(entry);
  }

  draw(entry) {
    const hidden = this.document.visibilityState === 'hidden';
    const listening = this.listening === entry.tile.callId;
    const state = WallPage.stateOf({ live: entry.tile.live, watch: entry.watch, listening, hidden });
    // The tile grammar's speaking ring: the sound you hear comes from this room.
    entry.figure.classList.toggle('ocs__pane--speaking', listening);
    entry.pill.textContent = state ? this.words.states?.[state] ?? '' : '';
    // A pill's own display beats [hidden], so a tile with nothing to say leaves it out of its label.
    if (!state) entry.pill.remove();
    else if (entry.pill.parentNode !== entry.label) entry.label.insertBefore(entry.pill, entry.listen);
    entry.pill.className = `ocs__status-pill${state === 'listening' ? ' ocs__status-pill--good' : state === 'weak' || state === 'ended' ? ' ocs__status-pill--warn' : ''}`;
    entry.listen.setAttribute('aria-pressed', String(listening));
    CallDom.relabel(entry.listen, listening ? this.words.stop_listening : this.words.listen);
    const picture = entry.watch && !hidden ? entry.watch.stream() : null;
    if (entry.video.srcObject !== picture) {
      entry.video.srcObject = picture;
      Promise.resolve(picture ? entry.video.play?.() : null).catch(() => {});
    }
    const sound = listening && entry.watch ? entry.watch.sound(this.MediaStream) : null;
    entry.audio.muted = !listening;
    if (listening && sound && entry.audio.srcObject?.getAudioTracks?.().length !== sound.getAudioTracks().length) {
      entry.audio.srcObject = sound;
      Promise.resolve(entry.audio.play?.()).catch(() => {});
    }
    if (!listening && entry.audio.srcObject) entry.audio.srcObject = null;
  }

  // The tracks a tile asks Galène for: no video while the wall's tab is hidden, sound only from the room being heard.
  ask(entry) {
    entry.watch?.want({ video: this.document.visibilityState !== 'hidden', audio: this.listening === entry.tile.callId });
  }

  async listen(callId) {
    const next = this.listening === callId ? null : callId;
    try {
      const answer = await this.api.request('POST', '/wall/listen', { callId: next });
      this.listening = answer && 'listening' in answer ? answer.listening : next;
    } catch (error) {
      console.warn('Calls: the wall could not switch the sound', error?.reason ?? error);
      return;
    }
    this.tiles.forEach((entry) => {
      this.ask(entry);
      this.draw(entry);
    });
  }

  hiddenChanged() {
    this.tiles.forEach((entry) => {
      this.ask(entry);
      this.draw(entry);
    });
  }

  clearTiles() {
    this.tiles.forEach((entry) => entry.watch?.disconnect());
    this.tiles.clear();
    this.listening = null;
    this.panes.replaceChildren();
  }

  // Leaving the page: every watch closes and Spring forgets the wall, so its passes get nobody in.
  leave() {
    this.target.removeEventListener('pagehide', this.onLeave);
    this.target.removeEventListener('visibilitychange', this.onHidden);
    this.tiles.forEach((entry) => entry.watch?.disconnect());
    this.api.request('DELETE', '/wall', undefined, { keepalive: true }).catch(() => {});
  }
}
