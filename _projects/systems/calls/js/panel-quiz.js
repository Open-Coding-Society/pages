// The Quiz panel for a class call's moderators (data/call_panels/quiz.yml): start one of the class's
// approved quiz sets, then step it from the room's "quiz" section, which Spring keeps up to date: the
// first question, Reveal, Next, and team totals after the last one. The room TV shows the question and
// phones answer at /calls/play/?course=<class>; the panel shows how many answered and how many teams,
// never who. The time left counts down on the server's clock. Ending early asks first. Works on both
// call setups: nothing here goes through the media server. See docs/quiz.md.
import { CallConfirm } from './call-confirm.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallState } from './call-state.js';
import { CallsApiError } from './calls-api.js';
import { StageModel } from './stage-model.js';

const LAST_SECONDS = 10;

export class QuizPanel {
  static #panels = 0;

  static mount(slot, context, options = {}) {
    const panel = new QuizPanel(slot, context, options);
    panel.load();
    panel.update(context.state?.get?.() ?? null);
    return panel;
  }

  constructor(slot, context, { timers = globalThis, clipboard = globalThis.navigator?.clipboard ?? null } = {}) {
    QuizPanel.#panels += 1;
    this.id = `quizPanel${QuizPanel.#panels}`;
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.course = String(this.room.contextKey ?? '');
    this.feedback = context.motion?.Feedback ?? null;
    this.timers = timers;
    this.clipboard = clipboard;
    this.confirm = new CallConfirm({ root: globalThis.document?.body ?? slot, strings: context.strings });
    this.sets = null; // null while loading, then the class's approved sets
    this.quiz = null; // the room's quiz section
    this.drawn = null; // what the body shows now, so an update that changes nothing redraws nothing
    this.listeners = [];
    this.bodyListeners = [];
    this.tick = null;
    this.build();
  }

  // The parts that stay: the title, the phones' link, the class's pages and the status line.
  build() {
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title, attrs: { id: `${this.id}Title` } }));
    const play = `${this.context.origin ?? ''}${this.context.baseurl ?? ''}/calls/play/?course=${encodeURIComponent(this.course)}`;
    const linkId = `${this.id}Link`;
    const field = CallDom.el('div', 'ocs__field');
    const input = CallDom.el('input', 'ocs__input', { attrs: { id: linkId, type: 'text', readonly: '', 'data-quiz': 'play-link' } });
    input.value = play;
    const copy = CallDom.button(this.words.copy, 'ocs__btn small', { icon: 'fa-copy', attrs: { 'data-quiz': 'copy-play' } });
    this.on(copy, 'click', () => this.copy(input, copy));
    field.append(CallDom.el('label', 'ocs__label', { text: this.words.phones, attrs: { for: linkId } }), input, CallDom.links(copy));
    const pages = CallDom.links(this.pageLink(this.words.manage, 'quiz-sets', 'manage', 'fa-list-check'), this.pageLink(this.words.cards, 'cards', 'cards', 'fa-print'));
    this.body = CallDom.el('div', 'ocs__stack', { attrs: { 'data-quiz': 'run' } });
    this.status = CallDom.el('p', 'ocs__text', { attrs: { 'data-quiz': 'status', role: 'status' } });
    this.card = CallDom.el('section', 'ocs__stack', { attrs: { 'aria-labelledby': `${this.id}Title`, 'data-quiz': 'panel' } });
    this.card.append(header, CallDom.el('p', 'ocs__text', { text: this.words.intro }), this.body, this.status, field, pages);
    this.slot.replaceChildren(this.card);
  }

  pageLink(label, page, hook, icon) {
    const link = CallDom.el('a', 'ocs__btn small ocs__btn--icon', { attrs: { href: `${this.context.baseurl ?? ''}/calls/${page}/?course=${encodeURIComponent(this.course)}`, 'data-quiz': hook } });
    link.append(CallDom.el('i', `fas ${icon}`, { attrs: { 'aria-hidden': 'true' } }), document.createTextNode(label));
    return link;
  }

  on(element, type, handler, list = this.listeners) {
    element.addEventListener(type, handler);
    list.push([element, type, handler]);
  }

  async load() {
    try {
      const sets = await this.context.api.request('GET', `/quiz-sets?course=${encodeURIComponent(this.course)}`);
      this.sets = (Array.isArray(sets) ? sets : []).filter((set) => set?.status === 'APPROVED');
    } catch (error) {
      console.warn('Calls: the Quiz panel could not read the class\'s quiz sets', error);
      this.sets = [];
      this.status.textContent = this.words.failed;
    }
    this.draw(true);
  }

  update(state) {
    const quiz = CallState.sectionOf(state, 'quiz');
    this.quiz = quiz && typeof quiz === 'object' ? quiz : null;
    this.draw();
  }

  // The body: the sets to start when no quiz runs, else where the run is and its next step.
  draw(force = false) {
    const quiz = this.quiz;
    const key = quiz
      ? JSON.stringify([quiz.state, quiz.index, quiz.endsAt, quiz.open, quiz.answered, quiz.teamsAnswered, quiz.teamsPlaying, quiz.count])
      : `sets:${this.sets === null ? 'loading' : this.sets.map((set) => set.id).join(',')}`;
    if (!force && key === this.drawn) return;
    this.drawn = key;
    this.stopClock();
    this.bodyListeners.forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.bodyListeners = [];
    if (quiz) this.drawRun(quiz);
    else this.drawSets();
  }

  drawSets() {
    if (this.sets === null) {
      this.body.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.loading }));
      return;
    }
    if (!this.sets.length) {
      this.body.replaceChildren(CallDom.callout(CallModel.format(this.words.none, { course: this.course })));
      return;
    }
    const list = CallDom.el('ul', 'ocs__file-list', { attrs: { 'aria-label': this.words.pick } });
    list.append(...this.sets.map((set) => this.setRow(set)));
    this.body.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.pick }), list);
  }

  setRow(set) {
    const title = String(set.title ?? '');
    const count = Number(set.count) || 0;
    const item = CallDom.el('li', 'ocs__file', { attrs: { 'data-set': String(set.id) } });
    const text = CallDom.el('div', 'ocs__file-text');
    text.append(
      CallDom.el('b', 'ocs__file-name', { text: title, attrs: { title } }),
      CallDom.el('em', 'ocs__file-meta', { text: count === 1 ? this.words.count_one : CallModel.format(this.words.count_many, { count }) }),
    );
    const start = CallDom.button(this.words.start, 'ocs__btn small accent fill', { icon: 'fa-play', attrs: { 'data-quiz': 'start', 'aria-label': CallModel.format(this.words.start_label, { title }) } });
    this.on(start, 'click', () => this.step('start', start, this.words.starting, { setId: set.id }), this.bodyListeners);
    // Start on a line of its own under the name: at the row's end in the tools column it left a set's
    // name a dozen letters.
    text.appendChild(CallDom.links(start));
    item.append(CallDom.el('i', 'fas fa-list-check ocs__file-icon', { attrs: { 'aria-hidden': 'true' } }), text);
    return item;
  }

  drawRun(quiz) {
    const parts = [CallDom.el('h4', 'ocs__section-title', { text: String(quiz.title ?? '') })];
    const count = Number(quiz.count) || 0;
    const index = Number(quiz.index);
    const buttons = [];
    const end = () => {
      const button = CallDom.button(this.words.end, 'ocs__btn small', { icon: 'fa-flag-checkered', attrs: { 'data-quiz': 'end' } });
      this.on(button, 'click', () => this.endEarly(button), this.bodyListeners);
      return button;
    };
    const next = (label) => {
      const button = CallDom.button(label, 'ocs__btn small accent fill', { icon: 'fa-forward', attrs: { 'data-quiz': 'next' } });
      this.on(button, 'click', () => this.step('next', button, this.words.working), this.bodyListeners);
      return button;
    };
    if (quiz.state === 'ended') {
      parts.push(CallDom.el('p', 'ocs__text', { text: this.words.ended }));
    } else if (quiz.state === 'waiting') {
      parts.push(CallDom.el('p', 'ocs__text', { text: this.words.ready }));
      buttons.push(next(this.words.first), end());
    } else {
      parts.push(CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.question, { n: index + 1, count }) }));
      if (quiz.state === 'question') {
        // In a paragraph, so the stack (a flex column) doesn't stretch it into a bar.
        const clock = CallDom.el('time', 'ocs__countdown', { attrs: { 'data-quiz': 'left' } });
        const line = CallDom.el('p');
        line.appendChild(clock);
        parts.push(line);
        this.startClock(clock, quiz.endsAt);
        const reveal = CallDom.button(this.words.reveal, 'ocs__btn small accent fill', { icon: 'fa-eye', attrs: { 'data-quiz': 'reveal' } });
        this.on(reveal, 'click', () => this.step('reveal', reveal, this.words.working), this.bodyListeners);
        buttons.push(reveal, end());
      } else {
        const line = CallDom.el('p');
        line.appendChild(CallDom.pill(this.words.revealed, 'good'));
        parts.push(line);
        buttons.push(next(index + 1 >= count ? this.words.totals : this.words.next), end());
      }
      parts.push(CallDom.el('p', 'ocs__text', {
        text: CallModel.format(this.words.answered, { answered: Number(quiz.answered) || 0, teams: Number(quiz.teamsAnswered) || 0, playing: Number(quiz.teamsPlaying) || 0 }),
        attrs: { 'data-quiz': 'answered', 'aria-live': 'polite' },
      }));
    }
    if (buttons.length) parts.push(CallDom.links(...buttons));
    this.body.replaceChildren(...parts);
  }

  // The time left, from the server's clock, each second until it runs out.
  startClock(clock, endsAt) {
    const ends = Date.parse(endsAt);
    const show = () => {
      const now = (this.timers.now?.() ?? Date.now()) + (Number(this.context.state?.serverOffset) || 0);
      const seconds = Number.isFinite(ends) ? Math.ceil((ends - now) / 1000) : 0;
      if (seconds > 0) {
        clock.textContent = CallModel.format(this.words.left, { time: StageModel.format(seconds) });
        clock.setAttribute('datetime', `PT${seconds}S`);
        clock.classList.toggle('ocs__countdown--warn', seconds <= LAST_SECONDS);
        return true;
      }
      clock.textContent = this.words.time_up;
      clock.setAttribute('datetime', 'PT0S');
      clock.classList.remove('ocs__countdown--warn');
      clock.classList.add('ocs__countdown--over');
      return false;
    };
    if (show()) this.tick = this.timers.setInterval(() => { if (!show()) this.stopClock(); }, 1000);
  }

  stopClock() {
    if (this.tick !== null) this.timers.clearInterval(this.tick);
    this.tick = null;
  }

  async endEarly(button) {
    const yes = await this.confirm.ask({ title: this.words.end_title, text: this.words.end_confirm, confirm: this.words.end });
    if (yes) await this.step('end', button, this.words.working);
  }

  // One step of the run. Spring answers with the quiz as it now stands, which the panel shows at once;
  // the room's next update says the same.
  async step(action, button, pending, body = undefined) {
    this.status.textContent = '';
    const restore = this.feedback?.pending(button, pending) ?? null;
    let quiz;
    try {
      quiz = await this.context.api.request('POST', `/${this.room.id}/quiz/${action}`, body);
    } catch (error) {
      restore?.();
      const reason = error instanceof CallsApiError ? error.reason : null;
      this.status.textContent = reason ? this.context.reasonWords(reason) : this.words.failed;
      return;
    }
    restore?.();
    if (quiz && typeof quiz === 'object' && typeof quiz.state === 'string') {
      this.quiz = quiz;
      this.draw();
    }
  }

  async copy(input, button) {
    try {
      if (!this.clipboard) throw new Error('no clipboard');
      await this.clipboard.writeText(input.value);
      this.feedback?.done(button, this.words.copied);
    } catch {
      input.select?.();
      this.status.textContent = this.words.copy_failed;
    }
  }

  destroy() {
    this.stopClock();
    this.confirm.close(false);
    [...this.listeners, ...this.bodyListeners].forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.listeners = [];
    this.bodyListeners = [];
    this.slot.replaceChildren();
  }
}
