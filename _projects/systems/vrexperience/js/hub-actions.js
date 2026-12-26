// What a teacher can change without leaving the hub: classes (js/class-editor.js) and assignments
// (js/assignment-editor.js). This has what every change shares: asking the server, drawing the page again with what is
// saved now, saying what happened, and stopping when the visitor signs out. A student's page never has one of these.
import { AdminDialogs } from './admin-dialog.js';
import { AdminToasts } from './admin-toasts.js';
import { AssignmentEditor } from './assignment-editor.js';
import { ClassEditor } from './class-editor.js';
import { SignedOutError } from './hub-data.js';

export class HubActions {
  #data;
  #frame;
  #reload;
  #toasts;
  #dialogs;
  #place = 0; // goes up with every move, so what a button asked for doesn't open over another place
  #fetching = null; // the one thing a button is waiting for
  #stopped = false;

  /**
   * @param {object} options
   * @param {object} options.data HubData
   * @param {object} options.words every word the hub shows
   * @param {Element} options.host where dialogs and messages go
   * @param {?string} options.sample set in sample mode, which every dialog then says
   * @param {object} options.frame the HubShell, which finds a place for the focus
   * @param {Function} options.reload draws the page again after a change, with fresh answers
   * @param {Function} options.choose (classId, uids) chooses a class, or none, before the page is drawn again. With
   *   `uids`, only when one of them has their details open, which are then closed
   */
  constructor({ data, words, host, sample = null, frame, reload, choose }) {
    this.#data = data;
    this.#frame = frame;
    this.#reload = reload;
    this.#dialogs = new AdminDialogs({ host, words, note: sample && words.shell.sample_dialog, run: (...change) => this.run(...change) });
    this.#toasts = new AdminToasts({ words, onClose: () => frame.focusPane() });
    host.append(this.#toasts.element);
    this.classes = new ClassEditor({ actions: this, data, words, choose });
    this.assignments = new AssignmentEditor({ actions: this, data, words });
  }

  /** One request that changes something. */
  change(send) {
    if (this.#stopped) return Promise.reject(new SignedOutError());
    return this.#data.change(send);
  }

  /**
   * One change, then the page again with what is saved now, also when the change was refused: then what is on screen
   * may be out of date. `stays` keeps the message until it is closed.
   */
  async run(work, done, { stays = false } = {}) {
    if (this.#stopped) return;
    let failure = null;
    try {
      await work();
    } catch (error) {
      failure = error;
    }
    if (this.#stopped) return;
    try {
      await this.#reload();
    } catch (error) {
      failure ??= error;
    }
    if (this.#stopped) return;
    if (failure) this.#toasts.say(failure.message, { error: true });
    else if (done) this.#toasts.say(done, { stays });
    else this.#toasts.clear();
  }

  /**
   * Something a dialog needs first. The button that asked is off meanwhile, so a second click can't open it twice.
   * Null when it failed, or when the visitor went somewhere else before it came.
   */
  async fetch(event, get) {
    if (this.#fetching) return null; // a refresh draws the button again, and the new one isn't off
    const asked = event.currentTarget;
    const place = this.#place;
    const mine = {};
    const stillHere = () => !this.#stopped && place === this.#place;
    this.#fetching = mine;
    this.#frame.remember();
    asked.disabled = true;
    try {
      const answer = await get();
      return stillHere() ? answer : null;
    } catch (error) {
      if (stillHere()) this.run(() => { throw error; });
      return null;
    } finally {
      if (this.#fetching === mine) this.#fetching = null;
      asked.disabled = false;
      if (stillHere()) this.#frame.keepFocus(); // some browsers take it from a button that is off
    }
  }

  /** Opens a dialog (js/admin-dialog.js). When what opened it is gone by the end, the focus gets another place. */
  async open(options) {
    this.#frame.remember();
    await this.#dialogs.open(options);
    if (!this.#stopped) this.#frame.keepFocus();
  }

  /** The visitor goes somewhere else, such as with the browser's Back button. A dialog must not stay open over it. */
  moved() {
    this.#place += 1;
    this.#fetching = null;
    this.#dialogs.closeAll();
    this.#toasts.clear();
  }

  /** They signed out, or the sign-in ended. Nothing that is still on its way does anything after this. */
  stop() {
    this.#stopped = true;
    this.moved();
    this.#toasts.element.remove();
  }
}
