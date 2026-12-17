// The student's Show it (data/call_panels/consent.yml, overlay slot, students): nothing of a student's
// goes on the room TV without their Allow. When Spring adds them to display.asking, a banner rises
// (MOTION 5.6) with Not now and Show it; focus never jumps to it, it is a role=status line and both
// buttons work by keyboard. While their screen is shown, a banner stays up with Take my screen off.
// Show it goes through the kit's one ask path (CallConsent.allow); under Galène the Allow brings a
// pass and the screen goes out on a share-only connection. A tab in the background shows the ask in
// its title until it is answered.
import { CallConsent } from './call-consent.js';
import { CallDom } from './call-dom.js';
import { CallState } from './call-state.js';

export class ConsentPanel {
  static NOTE_MS = 5000;
  // The watcher kind Spring lists in display.destinations while laptops watch (calls/watch, lap screen).
  static LAP_SCREEN = 'lap-screen';

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.doc = context.document ?? globalThis.document;
    this.timers = context.timers ?? globalThis;
    this.view = null; // 'asking' | 'shown' | null
    this.share = null; // the share-only connection while shown under Galène
    this.title = null; // the tab's own title while the ask waits in a hidden tab
    this.busy = false;
    this.noteTimer = null;
  }

  static mount(slot, context) {
    const panel = new ConsentPanel(slot, context);
    if (context.state?.get) panel.update(context.state);
    return panel;
  }

  // Who this page is, read each time: on Galène the room names you a moment after the join.
  get identity() {
    return this.context.self?.identity ?? null;
  }

  update(state) {
    const shown = CallConsent.isShown(state, this.identity);
    const asking = !shown && CallConsent.isAsking(state, this.identity);
    const view = shown ? 'shown' : (asking ? 'asking' : null);
    const lap = CallState.sectionOf(state, 'lap')?.open === true || CallConsent.destinations(state).includes(ConsentPanel.LAP_SCREEN);
    if (view === this.view && lap === this.lap) return;
    this.view = view;
    this.lap = lap;
    if (view === 'asking') this.drawAsk(lap);
    else if (view === 'shown') this.drawShown();
    else this.clear();
    this.titleFor(view === 'asking');
    if (view !== 'shown') this.stopShare();
  }

  drawAsk(lap) {
    const words = lap ? `${this.words.ask}${this.words.ask_lap}` : this.words.ask;
    const banner = CallDom.banner(words, { tone: 'warn', hook: 'consent-ask' });
    const notNow = CallDom.button(this.words.not_now, 'ocs__btn small', { hook: 'consent-not-now' });
    const showIt = CallDom.button(this.words.show_it, 'ocs__btn small accent fill', { hook: 'consent-show' });
    notNow.addEventListener('click', () => this.notNow());
    showIt.addEventListener('click', () => this.showIt(showIt));
    banner.appendChild(CallDom.links(notNow, showIt));
    this.slot.replaceChildren(banner);
  }

  drawShown() {
    const banner = CallDom.banner(this.words.shown, {
      tone: 'live', hook: 'consent-shown', action: { label: this.words.take_off, run: () => this.takeOff(), hook: 'consent-take-off' },
    });
    this.slot.replaceChildren(banner);
  }

  clear() {
    if (this.noteTimer === null) this.slot.replaceChildren();
  }

  // Show it: the Allow first; under Galène the pass then carries this person's screen out on its own connection.
  async showIt(button) {
    if (this.busy) return;
    this.busy = true;
    const restore = this.context.motion?.Feedback?.pending(button, this.words.showing) ?? (() => {});
    try {
      const allowed = await this.context.consent.allow();
      const pass = allowed?.pass ?? null;
      if (pass) {
        const mine = this.context.people?.snapshot?.().screens?.find((screen) => screen.isSelf && screen.stream);
        if (!mine) {
          restore();
          this.note(this.words.share_first);
          await this.context.consent.leave();
          return;
        }
        this.share = await this.context.openShareOnly(mine.stream, pass);
      }
      restore();
    } catch (error) {
      restore();
      console.warn('Calls: Show it did not go through', error);
      this.note(this.words.failed);
    } finally {
      this.busy = false;
    }
  }

  async notNow() {
    try {
      await this.context.consent.leave();
    } catch (error) {
      console.warn('Calls: Not now did not go through', error);
    }
    this.note(this.words.private);
  }

  async takeOff() {
    this.stopShare();
    try {
      await this.context.consent.leave();
    } catch (error) {
      console.warn('Calls: Take my screen off did not go through', error);
    }
    this.note(this.words.private);
  }

  stopShare() {
    const share = this.share;
    this.share = null;
    share?.leave?.();
  }

  // A short line in the slot after an answer ("Your screen stays private").
  note(text) {
    this.timers.clearTimeout(this.noteTimer);
    this.slot.replaceChildren(CallDom.el('p', 'ocs__callout', { text, attrs: { role: 'status' } }));
    this.noteTimer = this.timers.setTimeout(() => {
      this.noteTimer = null;
      if (this.view === null) this.slot.replaceChildren();
    }, ConsentPanel.NOTE_MS);
  }

  // In a tab in the background, the ask waits in the tab's title.
  titleFor(asking) {
    if (!this.doc) return;
    if (asking && this.doc.hidden && this.title === null) {
      this.title = this.doc.title;
      this.doc.title = `${this.words.tab_title} · ${this.title}`;
    } else if (!asking && this.title !== null) {
      this.doc.title = this.title;
      this.title = null;
    }
  }

  destroy() {
    this.timers.clearTimeout(this.noteTimer);
    this.noteTimer = null;
    this.titleFor(false);
    this.stopShare();
    this.slot.replaceChildren();
  }
}
