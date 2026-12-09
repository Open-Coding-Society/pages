// The room display (/calls/display/?group=12 or ?course=CSA): the page a classroom TV shows,
// signed in as a teacher. It watches the room's call with a pass that may only receive
// (CallWatch), so it is never one of the call's people and never counts as its teacher. It shows
// the shared screen a teacher picks in the call, full screen, and while nothing is picked, the
// course's Coming up bar (the Courses ticker, which display.md includes beside it). A display that
// can't watch the call (Spring or Galène didn't answer, the call ended, the connection dropped)
// asks again by itself, so the TV comes back without anyone touching it.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallWatch } from './call-watch.js';
import { CallsApi, CallsApiError } from './calls-api.js';
import { GaleneScript } from './galene-script.js';

/**
 * const display = await CallDisplay.start({root, ticker, strings, config});
 * display.state is 'unavailable', 'no-room', 'signed-out', 'refused', 'waiting' or 'watching';
 * display.destroy() lets go of the call and takes back everything the page started.
 */
export class CallDisplay {
  static async start(options) {
    const display = new CallDisplay(options);
    await display.begin();
    return display;
  }

  constructor({
    root, ticker = null, strings, config, search = globalThis.location?.search ?? '', loadGalene = null, fetch = null,
    timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) }, document = globalThis.document,
  }) {
    this.root = root;
    this.ticker = ticker; // the include's Coming up bar, moved onto the display
    this.strings = strings;
    this.t = strings.text;
    this.search = search;
    this.timers = timers;
    this.document = document;
    this.api = config.springEnabled === false ? null : new CallsApi({ javaURI: config.javaURI, fetchOptions: config.fetchOptions, fetch });
    this.baseurl = String(config.baseurl ?? '').replace(/\/+$/, '');
    this.loadGalene = loadGalene ?? (() => GaleneScript.load(this.baseurl));
    this.state = 'loading';
    this.room = null;
    this.watch = null;
    this.connecting = null; // the watch whose connection is on its way
    this.retry = null;
    this.stream = null; // what the video shows
    this.sound = false; // the shared screen's sound plays once someone clicks Full screen
    this.destroyed = false;
    this.onFullScreen = () => this.fullScreen();
    // Taken out while full screen, not hidden: ocs__btn sets display, which beats [hidden].
    this.onFullScreenChange = () => {
      if (!this.full) return;
      if (this.document.fullscreenElement === this.root) this.full.remove();
      else if (!this.full.parentNode) this.status.appendChild(this.full);
    };
  }

  async begin() {
    // A Flask-only site (spring: false in _config.yml) never calls Spring.
    if (!this.api) return this.stop('unavailable', CallDom.callout(this.t.turned_off));
    this.context = CallModel.contextFromQuery(new URLSearchParams(this.search));
    // A DM is between two people, not a room a class watches.
    if (!this.context || this.context.contextType === 'DM') return this.stop('no-room', CallDom.callout(this.t.display_no_room));
    if (!this.room) this.root.replaceChildren(CallDom.callout(this.t.loading));
    try {
      this.room = await this.api.open(this.context);
      if (this.destroyed) return undefined;
      this.ServerConnection = await this.loadGalene();
    } catch (error) {
      if (!this.destroyed) this.refuse(error, () => this.begin());
      return undefined;
    }
    if (this.destroyed) return undefined;
    this.layout();
    return this.watchRoom();
  }

  // Asks Spring for the display's pass, then joins the call with it.
  async watchRoom() {
    this.message.textContent = this.t.display_connecting;
    let pass;
    try {
      pass = await this.api.display(this.room.id);
    } catch (error) {
      if (!this.destroyed) this.refuse(error, () => this.watchRoom());
      return;
    }
    if (this.destroyed) return;
    const watch = new CallWatch({ ServerConnection: this.ServerConnection, onChange: (event) => this.changed(watch, event) });
    this.connecting = watch;
    try {
      await watch.connect(pass.url, pass.group, pass.token);
    } catch (error) {
      if (this.destroyed) return;
      console.warn('Calls: the room display could not join the call', error);
      this.later(this.t.unavailable, () => this.watchRoom());
      return;
    } finally {
      this.connecting = null;
    }
    if (this.destroyed) {
      watch.disconnect();
      return;
    }
    this.watch = watch;
    this.state = 'watching';
    this.redraw();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.clearRetry();
    this.connecting?.disconnect();
    this.watch?.disconnect();
    this.watch = null;
    this.full?.removeEventListener('click', this.onFullScreen);
    this.document?.removeEventListener('fullscreenchange', this.onFullScreenChange);
    if (this.video) this.video.srcObject = null;
    this.root.replaceChildren();
  }

  // The display: the room's name and whose screen is on, the shared screen, or the room's Coming up.
  layout() {
    const header = CallDom.el('div', 'ocs__card-header');
    this.title = CallDom.el('h1', '', { text: CallModel.title(this.room, this.strings) });
    this.status = CallDom.el('p', 'ocs__links');
    this.full = CallDom.button(this.t.display_full_screen, 'ocs__btn small', { hook: 'fullscreen' });
    this.full.addEventListener('click', this.onFullScreen);
    this.document?.addEventListener('fullscreenchange', this.onFullScreenChange);
    this.status.appendChild(this.full);
    header.append(this.title, this.status);
    // Muted until Full screen is clicked: a browser plays a video's sound only after a click.
    this.video = CallDom.el('video', 'ocs__screen-fill', { attrs: { autoplay: '', playsinline: '', muted: '', hidden: '', 'data-call': 'display-video' } });
    this.video.muted = true;
    this.message = CallDom.callout('');
    // A plain <div> around the stack, so [hidden] hides it: ocs__stack sets display, which beats [hidden].
    this.idle = CallDom.el('div', '', { attrs: { 'data-call': 'display-idle' } });
    const stack = CallDom.el('div', 'ocs__stack');
    stack.appendChild(this.message);
    if (this.ticker) {
      stack.appendChild(this.ticker);
      this.ticker.hidden = false; // the bar inside stays hidden until it has something to show
    }
    this.idle.appendChild(stack);
    this.showing = null;
    this.root.replaceChildren(header, this.video, this.idle);
  }

  // What the call says; one that ends while still connecting is watchRoom()'s to handle.
  changed(watch, event) {
    if (this.destroyed || watch !== this.watch) return;
    if (event.type === 'disconnected') {
      this.watch = null;
      this.show(null);
      this.later(event.reason === 'ended' ? this.t.display_ended : this.t.display_lost, () => this.watchRoom());
      return;
    }
    this.redraw();
  }

  redraw() {
    const shown = this.watch?.shown() ?? null;
    this.show(shown);
    if (!shown) this.message.textContent = this.t.display_idle;
  }

  // The picked share fills the display; with none, Coming up is back.
  show(shown) {
    const stream = shown?.stream ?? null;
    if (stream !== this.stream) {
      this.video.srcObject = stream;
      this.stream = stream;
    }
    this.video.hidden = !shown;
    this.idle.hidden = Boolean(shown);
    this.showing?.remove();
    this.showing = null;
    if (!shown) return;
    const label = CallModel.format(this.t.screen_of, { name: shown.name });
    this.video.setAttribute('aria-label', label);
    this.showing = CallDom.pill(label, 'good');
    this.showing.dataset.call = 'display-showing';
    // First in the row: Full screen may be out of it while the display is full screen.
    this.status.insertBefore(this.showing, this.status.firstChild);
  }

  // A click is what lets a page go full screen and play sound.
  fullScreen() {
    this.sound = true;
    this.video.muted = false;
    Promise.resolve(this.root.requestFullscreen?.()).catch((error) => console.warn('Calls: the room display could not go full screen', error));
  }

  // Spring's refusals that waiting won't change stop the display; anything else is asked again later.
  refuse(error, again) {
    const status = error instanceof CallsApiError ? error.status : 0;
    const reason = error instanceof CallsApiError ? error.reason : null;
    if (status === 401) {
      this.stop('signed-out', CallDom.callout(this.t.display_signed_out), this.links(CallDom.link(this.t.sign_in, `${this.baseurl}/login`, 'ocs__btn accent fill', 'sign-in')));
      return;
    }
    if (reason === 'NOT_A_MODERATOR') {
      this.stop('refused', CallDom.callout(this.t.display_teacher_only));
      return;
    }
    if ((status === 403 || status === 404 || status === 400) && reason !== 'calls_disabled') {
      this.stop('refused', CallDom.callout(CallModel.reasonText(reason, this.strings)));
      return;
    }
    if (!(error instanceof CallsApiError)) console.warn('Calls: the room display could not reach Spring or Galène', error);
    this.later(this.t.unavailable, again);
  }

  // Says why the display isn't watching, and asks again after display_retry_seconds.
  later(text, again) {
    this.state = 'waiting';
    if (this.message) this.message.textContent = text;
    else this.root.replaceChildren(CallDom.callout(text));
    this.clearRetry();
    this.retry = this.timers.set(() => {
      this.retry = null;
      if (!this.destroyed) again();
    }, this.strings.display_retry_seconds * 1000);
  }

  clearRetry() {
    if (this.retry === null) return;
    this.timers.clear(this.retry);
    this.retry = null;
  }

  stop(state, ...nodes) {
    this.clearRetry();
    this.full?.removeEventListener('click', this.onFullScreen);
    this.document?.removeEventListener('fullscreenchange', this.onFullScreenChange);
    this.root.replaceChildren(...nodes);
    this.state = state;
  }

  links(...children) {
    const row = CallDom.el('p', 'ocs__links');
    row.append(...children);
    return row;
  }
}
