// The broadcast console, /calls/broadcasts/ (UI-DIRECTION 6.17, MOTION-DIRECTION 5.2). A teacher picks
// a source (a card, their screen, their camera or an encoder), writes its title (and a card's line)
// beside a live 16:9 preview of exactly what the TVs will show, picks screens by room, ticks the
// release box for anything with a picture, and goes live. Spring answers with startsAt, the beat
// every chosen TV wipes in on: "On air in 6" counts to it with Cancel until two seconds before, then
// only End broadcast. On air, the title's row says so with the time on air, End sits by the
// screens' count, and the status list says each screen's state from its last poll. Everything on
// air now, the station's waiting segments and what ended lately follow. Words: data/broadcasts.yml.
import { BroadcastModel } from './broadcast-model.js';
import { BroadcastRequests } from './broadcast-requests.js';
import { BroadcastSender, BroadcastSources, EncoderKey } from './broadcast-sources.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallsApi } from './calls-api.js';
import { DisplayTakeover } from './display-takeover.js';
import { GaleneScript } from './galene-script.js';

// How often the console reads the broadcasts: every 15 s when nothing of yours is on, every 5 s while
// yours counts down or is on air (each screen's state, and the heartbeat that keeps a screen,
// camera or encoder broadcast going).
const IDLE_MS = 15000;
const LIVE_MS = 5000;
// After End broadcast, "Off air" holds this long before the console is ready for the next one.
const OFF_AIR_MS = 1600;

/** BroadcastConsole.start({root, words, config, motion, registry}) builds the console; console.destroy() stops it. */
export class BroadcastConsole {
  static start(options) {
    const console = new BroadcastConsole(options);
    console.watch();
    return console;
  }

  constructor({ root, words, config, motion, registry = {}, fetch = null, navigator = globalThis.navigator, loadGalene = null,
    MediaStream = globalThis.MediaStream, timers = globalThis, document = globalThis.document }) {
    this.root = root;
    this.words = words;
    this.text = words.text;
    this.baseurl = String(config.baseurl ?? '').replace(/\/+$/, '');
    this.api = new CallsApi({ javaURI: config.javaURI, fetchOptions: config.fetchOptions, fetch });
    this.motion = motion;
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry, { warn: () => {} });
    this.navigator = navigator;
    this.loadGalene = loadGalene ?? (() => GaleneScript.load(this.baseurl));
    this.MediaStream = MediaStream;
    this.timers = timers;
    this.document = document;
    this.pageTitle = document?.title ?? '';
    this.overview = null;
    this.chosen = null; // the screens picked, by id
    this.screensDrawn = '';
    this.draft = { kind: 'CARD', title: '', body: '', releases: false, audio: false, stream: null, blocked: false };
    this.mine = null; // the broadcast this console started: {broadcast, offset, since, live, sender, encoder}
    this.poller = null;
    this.awake = false;
    this.tickTimer = null;
    this.holdTimer = null;
    this.cancelBeat = null;
    this.destroyed = false;
  }

  // ---- reading the broadcasts ----

  // The kit's Poller reads GET /api/calls/broadcasts (it backs off when Spring is busy). While a
  // broadcast of yours with a picture is on it keeps asking in a hidden tab, because those polls are
  // the heartbeat that keeps it on (a teacher sharing a screen is usually in another tab).
  watch() {
    const awake = Boolean(this.mine && BroadcastModel.needsReleases(this.mine.broadcast.kind));
    const every = this.mine ? LIVE_MS : IDLE_MS;
    if (this.poller && this.awake === awake && this.every === every) return;
    this.poller?.stop();
    this.awake = awake;
    this.every = every;
    const options = { intervalMs: every, jitterMs: 1000 };
    if (awake) options.document = null;
    this.poller = new this.motion.Poller(() => this.refresh(), options);
    this.poller.start();
  }

  async refresh() {
    let overview;
    try {
      overview = await this.api.request('GET', '/broadcasts');
    } catch (error) {
      if (this.destroyed) return { status: 200 };
      if ([401, 403, 404].includes(error?.status)) {
        this.refused(error);
        return { status: error.status };
      }
      this.notice(this.text.unavailable);
      throw error;
    }
    if (this.destroyed) return { status: 200 };
    this.overview = overview;
    this.offset = this.motion.SyncedBeat.offset(overview.serverTime, Date.now());
    if (!this.page) this.build();
    this.notice(null, 'unavailable');
    this.drawSources();
    this.drawScreens();
    this.reconcile(overview);
    this.drawLive();
    this.drawEnded();
    this.readiness();
    this.requests?.refresh();
    return { status: 200 };
  }

  // Not signed in, not a teacher, or broadcasts off: one line, and nothing more is asked.
  refused(error) {
    this.poller?.stop();
    this.page = null;
    let line = this.text.broadcasts_off;
    if (error.status === 401) line = this.text.signed_out;
    if (error.status === 403) line = this.text.not_staff;
    const parts = [CallDom.callout(line)];
    if (error.status === 401) parts.push(CallDom.links(CallDom.link(this.text.sign_in, `${this.baseurl}/login`)));
    this.root.replaceChildren(this.heading(), ...parts);
  }

  heading() {
    return CallDom.el('h2', 'ocs__section-title ocs__section-title--page', { text: this.text.page_title });
  }

  // A line under the heading about the console itself: Spring unreachable (gone with the next
  // answer) or Spring restarted (there until the next Go live). notice(null, kind) takes away only
  // a line of that kind.
  notice(line, kind = 'unavailable') {
    if (!line) {
      if (this.noticeKind !== kind && kind !== 'any') return;
      this.noticeLine?.remove();
      this.noticeLine = null;
      this.noticeKind = null;
      return;
    }
    this.noticeKind = kind;
    if (!this.page) {
      this.root.replaceChildren(this.heading(), CallDom.callout(line));
      return;
    }
    this.noticeLine?.remove();
    this.noticeLine = CallDom.callout(line);
    this.page.insertBefore(this.noticeLine, this.shareCard);
  }

  // ---- the page ----

  // One card, in the order a teacher works and as plain as a screen-sharing box: what to share (a
  // dropdown), what the TVs show beside its preview, one Start sharing button, then "Sharing to N TVs",
  // which opens the checklist of TVs with each one's state (Mort's ocs__checklist). Then everything
  // else on air, the station's segments and what ended lately.
  build() {
    const text = this.text;
    this.page = CallDom.el('section', 'ocs__stack', { attrs: { 'data-broadcast': 'console' } });

    // What to share: one dropdown; a source this school can't use stays listed, greyed, with why.
    const sourceField = CallDom.el('div', 'ocs__field');
    sourceField.appendChild(CallDom.el('label', 'ocs__label', { text: text.sources_label, attrs: { for: 'broadcast-source' } }));
    this.sourceSelect = CallDom.el('select', 'ocs__input', { attrs: { id: 'broadcast-source', 'data-broadcast': 'sources', 'aria-describedby': 'broadcast-source-about' } });
    this.sourceSelect.addEventListener('change', () => this.pickSource(this.sourceSelect.value));
    this.sourceAbout = CallDom.el('small', '', { attrs: { id: 'broadcast-source-about', 'data-broadcast': 'source-about' } });
    sourceField.append(this.sourceSelect, this.sourceAbout);

    this.editor = CallDom.el('div', 'ocs__stack');
    this.preview = CallDom.el('figure', 'ocs__screen-preview', { attrs: { 'data-broadcast': 'preview' } });
    this.previewScreen = CallDom.el('div', 'ocs__screen ocs__screen--preview', { attrs: { role: 'img', 'aria-label': text.preview_label } });
    this.preview.append(this.previewScreen, CallDom.el('figcaption', '', { text: text.preview_title }));
    const content = CallDom.el('div', 'ocs__split');
    content.append(this.editor, this.preview);

    this.actions = CallDom.el('section', 'ocs__stack', { attrs: { 'data-broadcast': 'actions', 'aria-label': text.go_live } });
    this.whyNot = CallDom.el('small', '', { attrs: { id: 'broadcast-why-not', 'data-broadcast': 'why-not' } });
    this.row = CallDom.el('p', 'ocs__links');
    this.encoderSlot = CallDom.el('div', 'ocs__stack', { attrs: { 'data-broadcast': 'encoder' } });
    this.status = CallDom.el('section', 'ocs__stack', { attrs: { 'data-broadcast': 'status' } });

    // The TVs it goes to: "Sharing to N TVs" opens the checklist, with Select all online and Deselect all.
    const screens = CallDom.el('details', 'ocs__stack', { attrs: { 'data-broadcast': 'screens' } });
    this.shareCount = CallDom.el('summary', '', { attrs: { 'data-broadcast': 'share-count' } });
    const manage = CallDom.link(text.manage_screens, `${this.baseurl}/calls/screens/`, 'ocs__btn small', null);
    manage.setAttribute('data-broadcast', 'manage-screens');
    this.screenChoices = CallDom.el('p', 'ocs__links');
    const allOnline = CallDom.button(text.all_online, 'ocs__btn small', { attrs: { 'data-broadcast': 'all-online' } });
    const clear = CallDom.button(text.clear_screens, 'ocs__btn small', { attrs: { 'data-broadcast': 'clear-screens' } });
    allOnline.addEventListener('click', () => this.chooseScreens((screen) => screen.online));
    clear.addEventListener('click', () => this.chooseScreens(() => false));
    this.pickers = [allOnline, clear];
    this.manageLink = manage;
    this.screenChoices.append(allOnline, clear, manage);
    this.screensBody = CallDom.el('div', 'ocs__stack', { attrs: { role: 'group', 'aria-label': text.screens_label } });
    screens.append(this.shareCount, this.screensBody, this.screenChoices);
    this.screensBox = screens;

    this.shareCard = BroadcastConsole.card(text.source_title, sourceField, 'share');
    this.shareCard.append(content, this.actions, screens);

    this.liveCard = BroadcastConsole.card(text.live_title, CallDom.el('div'), 'live');
    const requestsCard = BroadcastConsole.card(text.requests_title, null, 'requests');
    this.endedCard = BroadcastConsole.card(text.ended_title, CallDom.el('div'), 'ended');

    // The title's row: "On air" and the time on air join it while a broadcast of yours is on.
    this.headingRow = CallDom.el('div', 'ocs__card-header');
    this.headingRow.appendChild(this.heading());
    this.page.append(this.headingRow, this.shareCard, this.liveCard, requestsCard);
    this.root.replaceChildren(this.page);

    this.requests = new BroadcastRequests({ card: requestsCard, api: this.api, words: this.words, baseurl: this.baseurl, motion: this.motion, reasonText: (error) => this.reasonText(error) });
    this.drawEditor();
    this.drawActions();
  }

  // A card with its title (h3) and content; name is its hook.
  static card(title, content, name = null) {
    const card = CallDom.el('section', 'ocs__card ocs__stack', name ? { attrs: { 'data-broadcast': name } } : {});
    card.appendChild(CallDom.el('h3', 'ocs__section-title', { text: title }));
    if (content) card.appendChild(content);
    return card;
  }

  get limits() {
    return this.overview?.limits ?? { titleLength: 40, cardLength: 90, maxMinutes: 60 };
  }

  sourceOf(kind) {
    return BroadcastModel.sources(this.overview, this.words).find((item) => item.kind === kind);
  }

  // ---- sources ----

  drawSources() {
    const sources = BroadcastModel.sources(this.overview, this.words);
    if (!sources.find((item) => item.kind === this.draft.kind)?.available) this.choose('CARD', { quiet: true });
    const signature = JSON.stringify([this.draft.kind, sources.map((item) => [item.kind, item.available, item.line])]);
    if (signature === this.sourcesDrawn || this.mine) return;
    this.sourcesDrawn = signature;
    this.sourceSelect.replaceChildren(...sources.map((item) => {
      const option = CallDom.el('option', '', {
        text: item.available ? item.title : CallModel.format(this.text.source_unavailable, { title: item.title, why: item.line }),
        attrs: { value: item.kind, 'data-kind': item.kind },
      });
      option.value = item.kind;
      option.disabled = !item.available;
      if (!item.available) option.setAttribute('disabled', '');
      return option;
    }));
    this.sourceSelect.value = this.draft.kind;
    this.sourceAbout.textContent = sources.find((item) => item.kind === this.draft.kind)?.line ?? '';
  }

  // The dropdown changed: a source this school can't use, or any change while yours is on, puts it back.
  pickSource(kind) {
    const item = BroadcastModel.sources(this.overview, this.words).find((each) => each.kind === kind);
    if (!item?.available || this.mine) {
      this.sourceSelect.value = this.draft.kind;
      return;
    }
    this.choose(kind);
  }

  // A new source: a captured screen or camera goes, and the editor and preview follow.
  choose(kind, { quiet = false } = {}) {
    if (kind === this.draft.kind) return;
    this.stopCapture();
    this.draft.kind = kind;
    this.draft.blocked = false;
    this.draft.stopped = false;
    if (quiet || !this.page) return;
    this.drawSources();
    this.drawEditor();
    this.drawActions();
  }

  // ---- the editor and the preview ----

  drawEditor() {
    const text = this.text;
    const kind = this.draft.kind;
    const parts = [this.field('card-title', text.card_title, 'input', this.limits.titleLength)];
    if (kind === 'CARD') parts.push(this.field('card-body', text.card_body, 'textarea', this.limits.cardLength));
    if (kind === 'SCREEN' || kind === 'CAMERA') {
      const label = this.draft.stream ? text.change_screen : (kind === 'SCREEN' ? text.choose_screen : text.choose_camera);
      const capture = CallDom.button(label, this.draft.stream ? 'ocs__btn small' : 'ocs__btn medium accent', { attrs: { 'data-broadcast': 'capture' } });
      capture.addEventListener('click', () => this.capture());
      this.sourceLine = CallDom.el('p', '', { attrs: { 'data-broadcast': 'source-line', role: 'status' } });
      if (this.draft.blocked) this.sourceLine.textContent = text.source_blocked;
      else if (this.draft.stream) this.sourceLine.textContent = text.source_ready;
      else if (this.draft.stopped) this.sourceLine.textContent = text.source_stopped;
      parts.push(CallDom.links(capture), this.sourceLine);
    }
    if (kind !== 'CARD') parts.push(this.toggle('audio', text.audio, this.draft.audio, (on) => this.setAudio(on), text.audio_help));
    this.editor.replaceChildren(...parts);
    this.drawPreview();
  }

  // A field with its label, its control and its counter ("23/40"), counted as you type.
  field(name, label, tag, limit) {
    const id = `broadcast-${name}`;
    const key = name === 'card-title' ? 'title' : 'body';
    const field = CallDom.el('div', 'ocs__field');
    const control = CallDom.el(tag, 'ocs__input', { attrs: { id, 'data-broadcast': name, 'aria-describedby': `${id}-count`, autocomplete: 'off' } });
    if (tag === 'textarea') control.setAttribute('rows', '3');
    control.value = this.draft[key];
    const count = CallDom.el('small', '', { attrs: { id: `${id}-count`, 'data-broadcast': name === 'card-title' ? 'title-count' : 'body-count' } });
    field.append(CallDom.el('label', 'ocs__label', { text: label, attrs: { for: id } }), control, count);
    const typed = () => {
      this.draft[key] = String(control.value ?? '');
      this.counted(field, control, count, limit);
      this.previewWords();
      this.readiness();
    };
    control.addEventListener('input', typed);
    this.counted(field, control, count, limit);
    return field;
  }

  counted(field, control, count, limit) {
    count.textContent = BroadcastModel.count(control.value, limit);
    const over = BroadcastModel.clean(control.value).length > limit;
    if (over) {
      count.setAttribute('data-state', 'over');
      field.setAttribute('data-state', 'failed');
      control.setAttribute('aria-invalid', 'true');
    } else {
      count.removeAttribute('data-state');
      field.removeAttribute('data-state');
      control.removeAttribute('aria-invalid');
    }
  }

  // The grammar's switch: a checkbox in an ocs__toggle label, with a line of help under it.
  toggle(name, words, checked, changed, help = null) {
    const label = CallDom.el('label', 'ocs__toggle');
    const input = CallDom.el('input', 'ocs__toggle-input', { attrs: { type: 'checkbox', 'data-broadcast': name } });
    input.checked = checked;
    label.append(input, CallDom.el('span', 'ocs__toggle-track'), CallDom.el('span', 'ocs__toggle-label', { text: words }));
    input.addEventListener('change', () => changed(input.checked === true));
    if (!help) return label;
    const wrap = CallDom.el('div', 'ocs__stack');
    wrap.append(label, CallDom.el('small', '', { text: help }));
    return wrap;
  }

  // What the TVs will show, built the way the TV builds it (DisplayTakeover.build), at TV proportions.
  drawPreview() {
    const draft = this.draft;
    const kind = draft.kind;
    let waiting = this.text.encoder_line;
    if (kind === 'SCREEN') waiting = this.text.choose_screen;
    if (kind === 'CAMERA') waiting = this.text.choose_camera;
    const { content, bar, pane } = DisplayTakeover.build(this.draftBroadcast(), this.text, { waiting });
    this.previewParts = { bar, card: content.querySelector('.ocs__takeover-card'), pane };
    if (pane && draft.stream) {
      const video = CallDom.el('video', 'ocs__pane-media', { attrs: { autoplay: '', playsinline: '', muted: '', 'aria-label': this.text.preview_label } });
      video.muted = true;
      video.srcObject = draft.stream;
      pane.insertBefore(video, pane.firstChild);
      pane.classList.remove('ocs__pane--waiting');
      pane.querySelector('.ocs__pane-label')?.remove();
    }
    this.previewScreen.replaceChildren(content);
    this.previewWords();
  }

  draftBroadcast() {
    const draft = this.draft;
    const title = BroadcastModel.clean(draft.title);
    return {
      kind: draft.kind, band: 'TEACHER', title,
      card: draft.kind === 'CARD' ? { title, body: BroadcastModel.clean(draft.body) } : null,
    };
  }

  // The preview's words as you type, without rebuilding its picture.
  previewWords() {
    if (!this.previewParts) return;
    const broadcast = this.draftBroadcast();
    this.previewParts.bar.textContent = DisplayTakeover.band(broadcast, this.text);
    const card = this.previewParts.card;
    if (!card) return;
    card.querySelector('h2').textContent = broadcast.card.title;
    let line = card.querySelector('p');
    if (!line) {
      line = CallDom.el('p');
      card.appendChild(line);
    }
    line.textContent = broadcast.card.body;
  }

  // ---- capturing a screen or a camera ----

  async capture() {
    const kind = this.draft.kind;
    this.stopCapture();
    let stream;
    try {
      stream = await BroadcastSources.capture(kind, this.navigator?.mediaDevices, { audio: this.draft.audio, MediaStream: this.MediaStream });
    } catch (error) {
      console.warn('Calls: the browser didn\'t share the broadcast\'s source', error?.name);
      this.draft.blocked = true;
      this.drawEditor();
      this.readiness();
      return;
    }
    if (this.destroyed || this.draft.kind !== kind) {
      BroadcastSources.stop(stream);
      return;
    }
    this.draft.stream = stream;
    this.draft.blocked = false;
    this.draft.stopped = false;
    const track = stream.getVideoTracks()[0];
    if (track) track.onended = () => this.sourceEnded(stream);
    this.drawEditor();
    this.readiness();
  }

  stopCapture() {
    const stream = this.draft.stream;
    this.draft.stream = null;
    if (!stream) return;
    stream.getVideoTracks().forEach((track) => { track.onended = null; });
    BroadcastSources.stop(stream);
  }

  // Sound is part of what is captured, so changing it asks for the source again.
  setAudio(on) {
    this.draft.audio = on;
    if (this.draft.stream) {
      this.stopCapture();
      this.drawEditor();
    }
    this.readiness();
  }

  // The browser's "Stop sharing", or the camera going: before Go live it is just gone; on air the
  // broadcast ends, so no TV keeps a frozen picture.
  sourceEnded(stream) {
    if (this.draft.stream !== stream) return;
    if (this.mine && this.mine.broadcast.kind !== 'CARD' && !this.mine.ending) {
      this.end({ because: 'source' });
      return;
    }
    this.stopCapture();
    if (!this.mine) {
      this.draft.stopped = true;
      this.drawEditor();
      this.readiness();
    }
  }

  // ---- screens ----

  drawScreens() {
    const screens = Array.isArray(this.overview.screens) ? this.overview.screens : [];
    this.chosen = BroadcastModel.keepChosen(this.chosen, screens);
    const signature = JSON.stringify(screens.map((screen) => [screen.id, screen.name, screen.room, screen.online, screen.offlineSince]));
    if (signature === this.screensDrawn || this.mine) return;
    this.screensDrawn = signature;
    // Select all online and Deselect all only when there is something to pick.
    this.screenChoices.replaceChildren(...(screens.length === 0 ? [] : this.pickers), this.manageLink);
    if (screens.length === 0) {
      this.screensBody.replaceChildren(CallDom.callout(this.text.no_screens),
        CallDom.links(CallDom.link(this.text.pair_screen, `${this.baseurl}/calls/display/claim/`, 'ocs__btn small accent', null)));
      this.screensBody.lastChild.firstChild.setAttribute('data-broadcast', 'pair-screen');
      this.countChosen();
      return;
    }
    // One checklist, room by room: a school's TVs fit on a laptop without scrolling past rooms.
    const list = CallDom.el('ul', 'ocs__checklist');
    BroadcastModel.byRoom(screens).forEach(({ screens: inRoom }) => list.append(...inRoom.map((screen) => this.screenRow(screen))));
    this.screensBody.replaceChildren(list);
    this.countChosen();
  }

  // "Sharing to 2 TVs" on the checklist's summary; with none chosen the checklist opens to say why.
  countChosen() {
    const count = this.chosen?.size ?? 0;
    this.shareCount.textContent = count === 1 ? this.text.sharing_to_one : CallModel.format(this.text.sharing_to, { count });
    if (count === 0) this.screensBox.setAttribute('open', '');
  }

  // Select all online or Deselect all: every box follows at once.
  chooseScreens(picks) {
    if (this.mine) return;
    const screens = Array.isArray(this.overview?.screens) ? this.overview.screens : [];
    this.chosen = new Set(screens.filter(picks).map((screen) => screen.id));
    this.screensBody.querySelectorAll('[data-screen]').forEach((box) => {
      box.checked = this.chosen.has(Number(box.dataset.screen));
    });
    this.countChosen();
    this.readiness();
  }

  // A TV in the checklist: its box, its room and name, and its state with a TV icon when it's online
  // or a warning sign when it isn't.
  screenRow(screen) {
    const id = `broadcast-screen-${screen.id}`;
    const row = CallDom.el('li', '');
    const box = CallDom.el('input', '', { attrs: { type: 'checkbox', id, 'data-screen': String(screen.id) } });
    box.checked = this.chosen.has(screen.id);
    const room = String(screen.room ?? '');
    const label = CallDom.el('label', '', { attrs: { for: id } });
    label.append(CallDom.el('strong', '', { text: room || String(screen.name ?? '') }), document.createTextNode(room ? ` · ${screen.name}` : ''));
    const state = screen.online ? this.text.online
      : (screen.offlineSince ? CallModel.format(this.text.offline_since, { time: BroadcastConsole.time(screen.offlineSince) }) : this.text.offline);
    const pill = CallDom.iconPill(state, screen.online ? 'fa-tv' : 'fa-exclamation-triangle', screen.online ? 'good' : 'bad');
    row.append(box, label, pill);
    box.addEventListener('change', () => {
      if (this.mine) {
        box.checked = this.chosen.has(screen.id);
        return;
      }
      if (box.checked === true) this.chosen.add(screen.id);
      else this.chosen.delete(screen.id);
      this.countChosen();
      this.readiness();
    });
    return row;
  }

  // "9:02" in this browser's way of writing a time of day.
  static time(iso) {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  // ---- going live ----

  // The actions card when nothing of yours is on: the release box and the keep-open line for a
  // picture, then Go live with the first reason it can't go yet under it.
  drawActions() {
    const text = this.text;
    const media = BroadcastModel.needsReleases(this.draft.kind);
    const parts = [];
    if (media) {
      parts.push(this.toggle('releases', text.releases, this.draft.releases, (on) => { this.draft.releases = on; this.readiness(); }, text.releases_help));
      parts.push(CallDom.el('p', '', { text: text.keep_open }));
    }
    this.goButton = CallDom.button(text.go_live, 'ocs__btn large accent fill ocs__btn--press', { attrs: { 'data-broadcast': 'go-live', 'aria-describedby': this.whyNot.id } });
    this.goButton.addEventListener('click', () => this.goLive());
    this.row.replaceChildren(this.goButton);
    this.whyNot.textContent = '';
    this.actions.replaceChildren(...parts, this.row, this.whyNot);
    this.readiness();
  }

  // Go live is on only when nothing keeps it off; the reason is in words under it.
  readiness() {
    // Nothing is said about Go live while a broadcast is on, or while Off air holds before Go live is back.
    if (!this.goButton || !this.overview || this.mine || this.holdTimer) return null;
    const reason = this.whyNotKey(BroadcastModel.whyNot({
      kind: this.draft.kind, source: this.sourceOf(this.draft.kind), card: this.draftBroadcast().card ?? { title: this.draft.title, body: '' },
      screens: [...(this.chosen ?? [])], releases: this.draft.releases, captured: Boolean(this.draft.stream), busy: false,
    }, this.limits));
    this.goButton.disabled = reason !== null;
    if (!this.refusal) this.whyNot.textContent = reason ? this.text[reason] : this.readyLine();
    return reason;
  }

  // With no screens paired nothing can go live, so the line says to pair one before anything else.
  whyNotKey(reason) {
    if (reason !== null && (this.overview?.screens ?? []).length === 0) return 'why_not_unpaired';
    return reason;
  }

  // Ready to go: how many screens it goes to, and that Cancel is there after Go live (so Go live
  // asks for no confirm).
  readyLine() {
    const count = this.chosen?.size ?? 0;
    return count === 1 ? this.text.ready_line_one : CallModel.format(this.text.ready_line, { count });
  }

  startBody() {
    const draft = this.draftBroadcast();
    return {
      kind: draft.kind, title: draft.title, card: draft.card, screens: [...this.chosen].sort((a, b) => a - b),
      releasesOnFile: BroadcastModel.needsReleases(draft.kind) ? this.draft.releases === true : false, audio: draft.kind === 'CARD' ? false : this.draft.audio === true,
    };
  }

  async goLive() {
    if (this.mine || this.holdTimer || this.goButton.disabled || this.readiness() !== null) return;
    this.refusal = null;
    this.notice(null, 'any');
    const restore = this.motion.Feedback.pending(this.goButton, this.text.starting);
    const sentAt = Date.now();
    let answer;
    try {
      answer = await this.api.request('POST', '/broadcasts', this.startBody());
    } catch (error) {
      restore();
      this.refuse(error);
      return;
    }
    if (this.destroyed) return;
    const receivedAt = Date.now();
    restore();
    this.mine = {
      broadcast: answer.broadcast,
      offset: this.motion.SyncedBeat.offset(answer.serverTime, receivedAt, receivedAt - sentAt),
      since: Date.parse(answer.serverTime),
      live: false,
      sender: null,
      encoder: null,
    };
    await this.motion.Motion.transition(() => this.drawCounting(), { types: ['ocs-golive'] });
    this.cancelBeat = this.motion.SyncedBeat.at(this.mine.broadcast.startsAt, this.mine.offset, (when) => this.onAir(when));
    this.tick();
    this.watch();
    this.sendSource();
  }

  // A refusal goes under Go live in words, the button back as it was, with no nudge (MOTION 5.2).
  refuse(error) {
    this.refusal = this.reasonText(error);
    this.whyNot.textContent = this.refusal;
    this.readiness();
  }

  reasonText(error) {
    const code = BroadcastModel.reasonOf(error);
    if (code === 'MEDIA_UNAVAILABLE') return this.text.needs_media_server;
    if (code === 'NETWORK') return this.text.unavailable;
    return this.registry.reason(code)?.text ?? this.text.refused;
  }

  // "On air in 6" with Cancel: the grammar's ring, its words over the seconds, empties to the beat;
  // the preview's edge turns the accent.
  drawCounting() {
    const text = this.text;
    this.countdown = CallDom.el('time', 'ocs__countdown ocs__countdown--ring', { attrs: { 'data-broadcast': 'countdown' } });
    const [before, after = ''] = text.on_air_in.split('{seconds}');
    this.seconds = CallDom.el('b');
    this.countdown.append(CallDom.el('small', '', { text: before }), this.seconds);
    if (after) this.countdown.appendChild(CallDom.el('small', '', { text: after }));
    this.countFrom = Math.max(1, BroadcastModel.secondsLeft(this.mine.broadcast.startsAt, this.mine.offset, Date.now()));
    this.cancelButton = CallDom.button(text.cancel, 'ocs__btn large ocs__btn--press', { attrs: { 'data-broadcast': 'cancel' } });
    this.cancelButton.addEventListener('click', () => this.end({ cancel: true }));
    this.row.replaceChildren(this.countdown, this.cancelButton);
    this.whyNot.textContent = '';
    const media = BroadcastModel.needsReleases(this.mine.broadcast.kind);
    this.actions.replaceChildren(this.row, this.whyNot, ...(media ? [CallDom.el('p', '', { text: text.keep_open })] : []), this.encoderSlot);
    this.previewScreen.setAttribute('data-state', 'counting');
    this.lock();
    this.drawStatus();
    this.setSeconds(BroadcastModel.secondsLeft(this.mine.broadcast.startsAt, this.mine.offset, Date.now()), false);
  }

  setSeconds(value, flap) {
    const digits = String(value);
    this.countdown.setAttribute('datetime', `PT${value}S`);
    this.countdown.style.setProperty('--ocs-countdown-left', String(Math.max(0, Math.min(1, value / (this.countFrom || 1)))));
    if (this.seconds.textContent === digits) return;
    if (flap && !this.motion.Motion.reduced) this.motion.Flap.set(this.seconds, digits);
    else this.seconds.textContent = digits;
  }

  // Each whole second: the digits, Cancel giving way to End two seconds before the beat, and on air
  // the elapsed time. The next tick lands on the next whole second on the server's clock.
  tick() {
    this.tickTimer = null;
    if (!this.mine || this.destroyed) return;
    const { broadcast, offset } = this.mine;
    const now = Date.now();
    const phase = BroadcastModel.phase(broadcast, offset, now);
    const server = BroadcastModel.serverNow(offset, now);
    let wait = 1000;
    if (phase === 'counting' || phase === 'locked') {
      if (this.countdown?.isConnected !== false && this.countdown) this.setSeconds(BroadcastModel.secondsLeft(broadcast.startsAt, offset, now), true);
      if (phase === 'locked' && this.cancelButton) this.lockCancel();
      wait = ((Date.parse(broadcast.startsAt) - server) % 1000) || 1000;
    } else if (phase === 'live') {
      if (!this.mine.live) this.onAir('late');
      if (this.elapsed) this.elapsed.textContent = BroadcastModel.elapsed(broadcast.startsAt, offset, now);
      wait = 1000 - ((server - Date.parse(broadcast.startsAt)) % 1000);
    }
    this.tickTimer = this.timers.setTimeout(() => this.tick(), Math.max(50, wait));
  }

  // From two seconds before the beat the TVs may already have it: Cancel goes, End takes its place.
  lockCancel() {
    const end = this.endButton();
    this.cancelButton.parentNode?.insertBefore(end, this.cancelButton);
    this.cancelButton.remove();
    this.cancelButton = null;
  }

  endButton() {
    this.ender = CallDom.button(this.text.end, 'ocs__btn large ocs__btn--press', { attrs: { 'data-broadcast': 'end' } });
    this.ender.addEventListener('click', () => this.end());
    return this.ender;
  }

  // The beat: On air. The countdown settles into the On air pill, the preview's now edge grows, the
  // title's row shows the time on air, the tab says so, and the on-air cue plays if sounds are on.
  // A console that was late just shows it.
  onAir(when) {
    this.cancelBeat = null;
    if (!this.mine || this.mine.live) return;
    this.mine.live = true;
    this.cancelButton = null;
    const show = () => this.drawOnAir();
    if (when === 'on-time') this.motion.Motion.transition(show, { types: ['ocs-golive'] });
    else show();
    if (this.document) this.document.title = CallModel.format(this.text.on_air_title, { title: this.mine.broadcast.title });
    if (this.motion.SoundCues?.enabled) this.motion.SoundCues.play('on-air');
  }

  // UI-DIRECTION 6.17: the countdown settles into the On air pill with End broadcast beside it, by
  // the screens' count; the title's row gets "On air" and the time on air (no live region: it ticks).
  drawOnAir() {
    const text = this.text;
    const pill = CallDom.el('b', 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live', { text: text.on_air, attrs: { role: 'status', 'data-broadcast': 'on-air' } });
    this.row.replaceChildren(pill, this.ender ?? this.endButton());
    this.countdown = null;
    this.previewScreen.setAttribute('data-state', 'live');
    this.elapsed = CallDom.el('time', 'ocs__clock', { attrs: { 'data-broadcast': 'elapsed', 'aria-label': text.elapsed } });
    this.elapsed.textContent = BroadcastModel.elapsed(this.mine.broadcast.startsAt, this.mine.offset, Date.now());
    this.headPill?.remove();
    this.headPill = CallDom.el('b', 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live', { attrs: { 'data-broadcast': 'on-air-heading' } });
    this.headPill.append(document.createTextNode(`${text.on_air} `), this.elapsed);
    this.headingRow.appendChild(this.headPill);
  }

  // ---- what each screen is doing ----

  drawStatus() {
    if (!this.mine) {
      this.status.remove();
      return;
    }
    const text = this.text;
    const broadcast = this.mine.broadcast;
    const readout = CallDom.el('dl', 'ocs__readout', { attrs: { 'data-broadcast': 'readout' } });
    const item = CallDom.el('div', 'ocs__readout-item');
    const before = this.showingValue?.textContent ?? null;
    const line = BroadcastModel.showingLine(broadcast, this.words);
    this.showingValue = CallDom.el('dd', '', { text: before ?? line });
    // "1 of 2 showing" turns over when a TV confirms (MOTION-DIRECTION 5.2); reduced motion swaps it.
    if (before !== null && before !== line && !this.motion.Motion.reduced) this.motion.Flap.set(this.showingValue, line);
    else this.showingValue.textContent = line;
    item.append(CallDom.el('dt', '', { text: text.screens_showing }), this.showingValue);
    readout.appendChild(item);
    const rows = CallDom.el('ol', 'ocs__board', { attrs: { 'data-broadcast': 'status-rows', 'aria-live': 'polite', 'aria-label': text.status_label } });
    BroadcastModel.screenRows(broadcast, this.words, BroadcastConsole.time).forEach((screen) => {
      const row = CallDom.el('li', screen.tone === 'good' ? 'ocs__board-row ocs__board-row--now' : (screen.tone === 'bad' ? 'ocs__board-row ocs__board-row--done' : 'ocs__board-row'));
      row.append(
        CallDom.el('b', 'ocs__board-time', { text: screen.room }),
        CallDom.el('b', 'ocs__board-what', { text: screen.name }),
        CallDom.el('em', 'ocs__board-where', { text: screen.sound ?? '' }),
        CallDom.pill(screen.label, screen.tone),
      );
      row.lastChild.classList.add('ocs__board-end');
      rows.appendChild(row);
    });
    this.status.replaceChildren(CallDom.el('h3', 'ocs__section-title', { text: text.status_title }), readout, rows);
    if (this.status.parentNode !== this.actions) this.actions.appendChild(this.status);
  }

  // ---- ending ----

  // Cancel (before the TVs' last check) or End broadcast; because 'source' says the source stopped.
  async end({ cancel = false, because = null } = {}) {
    if (!this.mine || this.mine.ending) return;
    this.mine.ending = true;
    const button = cancel ? this.cancelButton : this.ender;
    const restore = button ? this.motion.Feedback.pending(button, cancel ? this.text.cancelling : this.text.ending) : () => {};
    let answer;
    try {
      answer = await this.api.request('POST', `/broadcasts/${this.mine.broadcast.id}/end`);
    } catch (error) {
      restore();
      if (this.mine) this.mine.ending = false;
      if (error?.status === 404) {
        this.finish(null, { restarted: true });
        return;
      }
      this.refusal = null;
      this.whyNot.textContent = this.reasonText(error);
      return;
    }
    this.finish(answer?.broadcast ?? null, { because });
  }

  // The broadcast is over, however it ended: say how, let go of its source, and get ready again.
  finish(broadcast, { because = null, restarted = false } = {}) {
    const mine = this.mine;
    if (!mine) return;
    this.mine = null;
    this.cancelBeat?.();
    this.cancelBeat = null;
    if (this.tickTimer !== null) this.timers.clearTimeout(this.tickTimer);
    this.tickTimer = null;
    mine.sender?.close();
    mine.encoder?.destroy();
    this.stopCapture();
    if (restarted) this.notice(this.text.restarted, 'restarted');
    else if (because === 'source') this.motion.Toasts.show(this.text.ended_source, { tone: 'warn' });
    else if (broadcast) this.motion.Toasts.show(BroadcastModel.endedLine(broadcast, this.words, this.limits));
    if (mine.live) {
      if (this.document) this.document.title = this.pageTitle;
      if (this.motion.SoundCues?.enabled) this.motion.SoundCues.play('off-air');
    }
    this.ender = null;
    this.elapsed = null;
    this.headPill?.remove();
    this.headPill = null;
    this.status.remove();
    this.showingValue = null;
    this.encoderSlot.replaceChildren();
    this.watch();
    if (mine.live && !restarted) this.offAir();
    else this.ready();
  }

  // MOTION 5.2: the pill flips to Off air and the preview's now edge shrinks, then the console is
  // ready for the next broadcast.
  offAir() {
    this.row.querySelector('[data-broadcast="end"]')?.remove();
    const pill = this.row.querySelector('[data-broadcast="on-air"]');
    if (pill) {
      pill.removeAttribute('role');
      pill.classList.remove('ocs__status-pill--good', 'ocs__status-pill--live');
      pill.classList.add('ocs__status-pill--neutral');
      if (this.motion.Motion.reduced) pill.textContent = this.text.off_air;
      else this.motion.Flap.set(pill, this.text.off_air);
    }
    this.previewScreen.setAttribute('data-state', 'ended');
    this.holdTimer = this.timers.setTimeout(() => {
      this.holdTimer = null;
      this.ready();
    }, OFF_AIR_MS);
  }

  // Back to choosing a source and going live, with the editor and the screens unlocked.
  ready() {
    if (this.destroyed || this.mine) return;
    this.previewScreen.removeAttribute('data-state');
    this.pickers.forEach((control) => { control.disabled = false; });
    this.sourceSelect.disabled = false;
    this.screensDrawn = '';
    this.sourcesDrawn = '';
    this.motion.Motion.transition(() => {
      this.drawSources();
      this.drawScreens();
      this.drawEditor();
      this.drawActions();
    }, { types: ['ocs-golive'] });
  }

  // While a broadcast of yours counts down or is on air, what it was made from can't change: the
  // fields, the sources and the screens are off until it ends.
  lock() {
    this.editor.querySelectorAll('input').forEach((control) => { control.disabled = true; });
    this.editor.querySelectorAll('textarea').forEach((control) => { control.disabled = true; });
    this.editor.querySelectorAll('button').forEach((control) => { control.disabled = true; });
    this.sourceSelect.disabled = true;
    this.screensBody.querySelectorAll('[data-screen]').forEach((box) => { box.disabled = true; });
    this.pickers.forEach((control) => { control.disabled = true; });
  }

  // A poll: your broadcast's newest state, how it ended, or that Spring no longer knows it (restart).
  reconcile(overview) {
    if (!this.mine) return;
    const id = this.mine.broadcast.id;
    const live = (overview.live ?? []).find((item) => item.id === id);
    if (live) {
      this.mine.broadcast = live;
      this.drawStatus();
      return;
    }
    const ended = (overview.ended ?? []).find((item) => item.id === id);
    if (ended) {
      this.finish(ended, { because: ended.endedBecause === 'SOURCE_GONE' ? 'source' : null });
      return;
    }
    if (Date.parse(overview.serverTime) < this.mine.since || this.mine.ending) return;
    this.finish(null, { restarted: true });
  }

  // ---- sending a screen, a camera or an encoder ----

  async sendSource() {
    const mine = this.mine;
    if (!mine || mine.broadcast.kind === 'CARD') return;
    let pass;
    try {
      pass = await this.api.request('POST', `/broadcasts/${mine.broadcast.id}/pass`);
    } catch (error) {
      if (this.mine === mine) this.whyNot.textContent = this.reasonText(error);
      return;
    }
    if (this.mine !== mine) return;
    if (mine.broadcast.kind === 'ENCODER') {
      mine.encoder = EncoderKey.mount(this.encoderSlot, {
        text: this.text, key: pass, timers: this.timers,
        onNewKey: () => this.api.request('POST', `/broadcasts/${mine.broadcast.id}/pass`).catch(() => null),
      });
      return;
    }
    try {
      const ServerConnection = await this.loadGalene();
      if (this.mine !== mine || !this.draft.stream) return;
      mine.sender = new BroadcastSender({ ServerConnection, onClosed: () => { if (this.mine === mine) this.end({ because: 'source' }); } });
      await mine.sender.send(pass, this.draft.stream, BroadcastSources.label(mine.broadcast.kind));
    } catch (error) {
      console.warn('Calls: the broadcast\'s picture could not reach the media server', error);
      if (this.mine === mine) this.whyNot.textContent = this.text.needs_media_server;
    }
  }

  // ---- everything on air, and what ended ----

  drawLive() {
    const live = (this.overview.live ?? []).filter((item) => item.id !== this.mine?.broadcast.id);
    const signature = JSON.stringify(live.map((item) => [item.id, item.state, item.title, item.mine]));
    if (signature === this.liveDrawn) return;
    this.liveDrawn = signature;
    const body = this.liveCard.lastChild;
    if (live.length === 0) {
      body.replaceChildren(CallDom.el('p', '', { text: this.text.live_none }));
      return;
    }
    const board = CallDom.el('ol', 'ocs__board');
    live.forEach((item) => {
      const row = CallDom.el('li', item.state === 'LIVE' ? 'ocs__board-row ocs__board-row--now' : 'ocs__board-row', { attrs: { 'data-id': item.id } });
      const end = CallDom.button(this.text.end, 'ocs__btn small ocs__board-end', { attrs: { 'data-broadcast': 'end-other' } });
      end.addEventListener('click', () => this.endOther(item, end));
      row.append(
        CallDom.el('time', 'ocs__board-time', { text: BroadcastConsole.time(item.startsAt), attrs: { datetime: item.startsAt } }),
        CallDom.el('b', 'ocs__board-what', { text: item.title }),
        CallDom.el('em', 'ocs__board-where', { text: BroadcastModel.whereLine(item, this.words) }),
        end,
      );
      board.appendChild(row);
    });
    body.replaceChildren(board);
  }

  async endOther(item, button) {
    const restore = this.motion.Feedback.pending(button, this.text.ending);
    try {
      const answer = await this.api.request('POST', `/broadcasts/${item.id}/end`);
      this.motion.Toasts.show(BroadcastModel.endedLine(answer?.broadcast ?? item, this.words, this.limits));
      await this.refresh();
    } catch (error) {
      restore();
      this.motion.Toasts.show(this.reasonText(error), { tone: 'warn' });
    }
  }

  drawEnded() {
    const ended = (this.overview.ended ?? []).slice(0, 6);
    const signature = JSON.stringify(ended.map((item) => [item.id, item.endedAt, item.showing]));
    if (signature === this.endedDrawn) return;
    this.endedDrawn = signature;
    const body = this.endedCard.lastChild;
    if (ended.length === 0) {
      this.endedCard.remove();
      return;
    }
    if (!this.endedCard.parentNode) this.page.appendChild(this.endedCard);
    const board = CallDom.el('ol', 'ocs__board');
    ended.forEach((item) => {
      const row = CallDom.el('li', 'ocs__board-row ocs__board-row--done', { attrs: { 'data-id': item.id } });
      row.append(
        CallDom.el('time', 'ocs__board-time', { text: BroadcastConsole.time(item.endedAt), attrs: { datetime: item.endedAt ?? '' } }),
        CallDom.el('b', 'ocs__board-what', { text: item.title }),
        CallDom.el('em', 'ocs__board-where', { text: BroadcastModel.endedLine(item, this.words, this.limits) }),
        // Whose it was, as the TVs said it: a role, never a name.
        CallDom.pill(item.band === 'STUDENT' ? this.text.band_student : this.text.band_teacher, 'neutral'),
      );
      row.lastChild.classList.add('ocs__board-end');
      board.appendChild(row);
    });
    body.replaceChildren(board);
  }

  destroy() {
    this.destroyed = true;
    this.poller?.stop();
    this.cancelBeat?.();
    this.cancelBeat = null;
    if (this.tickTimer !== null) this.timers.clearTimeout(this.tickTimer);
    this.tickTimer = null;
    if (this.holdTimer) this.timers.clearTimeout(this.holdTimer);
    this.holdTimer = null;
    this.mine?.sender?.close();
    this.mine?.encoder?.destroy();
    this.stopCapture();
    this.requests?.destroy();
    if (this.document) this.document.title = this.pageTitle;
  }
}
