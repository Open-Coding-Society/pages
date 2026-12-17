// Every laptop is the screen (/calls/lap/?course=CSA or ?group=12, Galène only): the screens shown on the
// room TV, on a student's own laptop. Read only: it joins the room's screen group with a watch pass
// (POST /api/calls/{id}/watch, scoped to <group>/screen), sends nothing and asks for no camera or
// microphone. Students may watch when calls.watch.students-allowed is on and a teacher opened the lap
// screen from the call (LapPanel); staff always. The panes are the room TV's own stage layer
// (DisplayShown) fed by the call's room (SessionSource), so a laptop shows what the TV shows. The page is
// that screen itself, as big as the window: DisplayShown draws its header and panes on the page's own
// element and the line goes between them, never a screen inside a page column.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallState } from './call-state.js';
import { CallsApi } from './calls-api.js';
import { SessionSource } from './display-source.js';
import { DisplayShown } from './display-shown.js';

/** LapScreen.start({root, baseurl, javaURI, fetchOptions, motion, words, location}). */
export class LapScreen {
  constructor({ root, baseurl = '', javaURI, fetchOptions, motion, words, location = globalThis.location, fetch = null,
    timers = globalThis, document = globalThis.document, loadGalene = null }) {
    this.root = root;
    this.baseurl = baseurl;
    this.motion = motion;
    this.words = words?.lap ?? {};
    this.shownWords = words?.shown ?? {};
    this.timers = timers;
    this.document = document;
    this.loadGalene = loadGalene;
    this.api = new CallsApi({ javaURI, fetchOptions, fetch });
    this.context = CallModel.contextFromQuery(new URLSearchParams(location?.search ?? ''));
    this.status = CallDom.el('p', 'ocs__text', { attrs: { role: 'status' } });
    this.closed = false;
    this.feed = null;
    this.source = null;
    this.shown = null;
  }

  static start(options) {
    const page = new LapScreen(options);
    page.run();
    return page;
  }

  run() {
    if (!this.context || this.context.contextType === 'DM') {
      const header = CallDom.el('div', 'ocs__card-header');
      header.appendChild(CallDom.el('h2', 'ocs__section-title', { text: this.words.title ?? '', attrs: { id: 'lap-title' } }));
      this.root.replaceChildren(header, this.status);
      this.say(this.words.no_room);
      return;
    }
    this.source = new SessionSource({ api: this.api, context: this.context, Poller: this.motion.Poller, timers: this.timers, document: this.document, watchPath: 'watch' });
    const watchPass = async () => {
      try {
        const pass = await this.source.watchPass();
        this.closed = false;
        return pass;
      } catch (error) {
        this.closed = error?.reason === 'WATCH_CLOSED';
        this.drawStatus();
        throw error;
      }
    };
    this.shown = DisplayShown.mount(this.root, {
      text: this.shownWords, motion: this.motion, baseurl: this.baseurl, source: { watchPass }, loadGalene: this.loadGalene,
      refresh: () => this.source.replay(), reportStatus: () => this.drawStatus(),
    });
    // The page's title until the room's feed names it (a signed-out laptop never gets one).
    this.shown.title.textContent = this.words.title ?? '';
    this.root.insertBefore(this.status, this.shown.grid);
    this.source.subscribe((feed) => this.onFeed(feed));
    this.source.start();
  }

  onFeed(feed) {
    this.feed = feed;
    if (feed.kind === 'paired') this.shown.update(feed);
    this.drawStatus();
  }

  // One line above the panes: why there is nothing to see, or nothing when there is.
  drawStatus() {
    const feed = this.feed;
    let words = '';
    let link = null;
    if (!feed || feed.kind === 'starting') words = this.words.connecting;
    else if (feed.kind === 'refused') {
      words = feed.reason === 'signed-out' ? this.words.signed_out : this.words.not_yours;
      if (feed.reason === 'signed-out') link = CallDom.link(this.words.sign_in, `${this.baseurl}/login`, 'ocs__btn small');
    } else if (feed.room?.media !== 'galene') words = this.words.mesh;
    else if (feed.room?.live !== true) words = this.words.not_live;
    else if (this.closed) words = this.words.closed;
    else if (!this.shown?.wants(feed)) words = this.words.nothing_shown;
    this.status.textContent = words;
    this.link?.remove();
    this.link = link ? CallDom.links(link) : null;
    if (this.link) this.root.insertBefore(this.link, this.shown?.grid ?? null);
  }

  say(text) {
    this.status.textContent = text;
  }

  destroy() {
    this.source?.stop();
    this.shown?.destroy();
  }
}

/**
 * The teacher's Lap screen panel (data/call_panels/lap.yml, aside, moderators, Galène only): Open lets
 * the class watch the shown screens on their laptops, Close sends every laptop out. The room's state
 * section "lap" says whether it is open and how many watch.
 */
export class LapPanel {
  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.open = null;
    const query = this.room.contextType === 'GROUP' ? `group=${encodeURIComponent(this.room.contextKey)}` : `course=${encodeURIComponent(this.room.contextKey ?? '')}`;
    this.href = `${context.baseurl ?? ''}/calls/lap/?${query}`;
    this.header = CallDom.el('div', 'ocs__card-header');
    this.header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    this.line = CallDom.el('p', 'ocs__text', { attrs: { role: 'status' } });
    this.button = CallDom.button(this.words.open, 'ocs__btn small', { attrs: { 'aria-pressed': 'false' } });
    this.button.addEventListener('click', () => this.toggle());
    slot.replaceChildren(this.header, this.line, CallDom.links(this.button, CallDom.link(this.words.link, this.href, 'ocs__btn small')));
  }

  static mount(slot, context) {
    const panel = new LapPanel(slot, context);
    panel.update(context.state);
    return panel;
  }

  update(state) {
    const lap = CallState.sectionOf(state, 'lap');
    const open = lap?.open === true;
    const watching = Number(lap?.watching ?? 0);
    this.open = open;
    this.button.setAttribute('aria-pressed', open ? 'true' : 'false');
    this.button.classList.toggle('accent', open);
    this.button.textContent = open ? this.words.close : this.words.open;
    this.line.textContent = open ? CallModel.format(this.words.open_line, { count: watching }) : this.words.closed_line;
  }

  async toggle() {
    const action = this.open ? 'close' : 'open';
    try {
      await this.context.api.request('POST', `/${this.room.id}/lap/${action}`);
    } catch (error) {
      console.warn(`Calls: the lap screen didn't ${action}`, error);
      this.line.textContent = this.words.failed;
    }
  }

  destroy() {
    this.slot.replaceChildren();
  }
}
