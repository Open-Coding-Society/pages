// What a teacher can change without leaving the hub: classes (js/class-editor.js) and assignments
// (js/assignment-editor.js). This has what every change shares: asking the server, drawing the page again with what is
// saved now, saying what happened, and stopping when the visitor signs out. A student's page never has one of these.
import { AdminDialogs } from './admin-dialog.js';
import { AdminToasts } from './admin-toasts.js';
import { AssignmentEditor } from './assignment-editor.js';
import { ClassEditor } from './class-editor.js';
import { mayBeSaved } from './classes-model.js';
import { SignedOutError } from './hub-data.js';
import { schoolBreaks } from './due-weeks.js';
import { SourceError } from './source-error.js';

export class HubActions {
  #data;
  #words;
  #frame;
  #reload;
  #settled;
  #toasts;
  #dialogs;
  #place = 0; // goes up with every move, so what a button asked for doesn't open over another place
  #fetching = null; // the one thing a button is waiting for
  #doing = new Set(); // changes that a button made right away and that aren't over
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
   * @param {?object} [options.school] the school's weeks, for the breaks
   * @param {Function} [options.settled] a dialog closed and nothing was saved: what waited behind it can be drawn
   */
  constructor({ data, words, host, sample = null, frame, reload, choose, settled = () => {}, school = null }) {
    this.#data = data;
    this.#words = words.editing;
    this.#settled = settled;
    this.#frame = frame;
    this.#reload = reload;
    this.#dialogs = new AdminDialogs({ host, words, note: sample && words.shell.sample_dialog, run: (...change) => this.run(...change) });
    this.#toasts = new AdminToasts({ words, onClose: () => frame.focusPane() });
    host.append(this.#toasts.element);
    this.classes = new ClassEditor({ actions: this, data, words, choose });
    this.assignments = new AssignmentEditor({ actions: this, data, words, breaks: schoolBreaks(school) });
  }

  /** One request that changes something. */
  change(send) {
    if (this.#stopped) return Promise.reject(new SignedOutError());
    return this.#data.change(send);
  }

  /**
   * For a dialog that makes something new, which must not be made twice. When the answer is lost, on a bad connection or
   * a server that is too slow, it may be saved all the same, and nothing on the server tells the second one from the first.
   * So this looks for it in the list before it says that it failed, and again before it sends anything once more.
   *
   * @param {Function} send (sent, source) makes the request for the values `sent`
   * @param {Function} find (sent) asks for the list again, and resolves with the new row that has those values, or undefined
   * @returns {Function} (sent) resolves with the server's answer, or with {found: the row}
   */
  maker(send, find) {
    let lost = null; // the values of a try that may be saved
    const look = async () => {
      let found;
      try {
        found = await find(lost);
      } catch (error) {
        if (error instanceof SignedOutError) throw error;
        throw new SourceError(this.#words.maybe_saved);
      }
      return found && { found };
    };
    return async (sent) => {
      if (lost) {
        const found = await look();
        // What was changed in the dialog since then isn't saved, so it mustn't say that it is.
        if (found && JSON.stringify(sent) !== JSON.stringify(lost)) throw new SourceError(this.#words.saved_before);
        if (found) return found;
      }
      const before = lost;
      lost = sent;
      try {
        return await this.change((source) => send(sent, source));
      } catch (error) {
        if (!mayBeSaved(error)) {
          lost = before; // an earlier one can still turn out to be saved
          throw error;
        }
        const found = await look();
        if (found) return found;
        throw error;
      }
    };
  }

  /**
   * A change that a button makes right after a question. The button is off until it is over, and one that is drawn in its
   * place meanwhile does nothing: a second Delete would say that there is nothing to delete.
   */
  async once(event, key, { question, work, done }) {
    const asked = event.currentTarget;
    if (this.#doing.has(key) || !window.confirm(question)) return;
    this.#doing.add(key);
    this.#frame.remember();
    asked.setAttribute('aria-disabled', 'true'); // off, and it keeps the focus
    try {
      await this.run(work, done);
    } finally {
      this.#doing.delete(key);
      asked.removeAttribute('aria-disabled');
    }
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
    asked.setAttribute('aria-disabled', 'true'); // off, and it keeps the focus
    try {
      const answer = await get();
      return stillHere() ? answer : null;
    } catch (error) {
      if (stillHere()) this.run(() => { throw error; });
      return null;
    } finally {
      if (this.#fetching === mine) this.#fetching = null;
      asked.removeAttribute('aria-disabled');
      if (stillHere()) this.#frame.keepFocus(); // some browsers take it from a button that is off
    }
  }

  /** Opens a dialog (js/admin-dialog.js). When what opened it is gone by the end, the focus gets another place. */
  async open(options) {
    this.#frame.remember();
    this.#toasts.clear({ news: true }); // it would lie beside a dialog that is about something else
    const wasSaved = await this.#dialogs.open(options);
    if (this.#stopped) return;
    this.#frame.keepFocus();
    if (!wasSaved) this.#settled(); // a save draws the page itself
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
