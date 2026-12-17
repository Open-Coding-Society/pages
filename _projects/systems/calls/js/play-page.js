// A student's phone plays the room TV's quiz (/calls/play/?course=CSA, pages/play.md). The page finds
// the class's call (GET /api/calls/live?course=), then reads its quiz through the motion kit's Poller
// every quiz.poll-ms with the last ETag (Spring puts it in the body too, since a page on another origin
// can't read the header): a 304 means nothing changed, a busy Spring makes it wait longer. A question
// shows on a pad of two to four keys, each with its letter and shape (data/quiz.yml choices) and the
// answer as plain text; a tap or keys 1-4 and A-D answer it once (POST /answer {index, choice}), with a
// small buzz, and the pad locks on that answer, since the first one stands. After the reveal the right
// key is ringed and the phone says how its own answer did; at the end it shows team totals. Nothing on
// the page names anyone. Words: data/quiz.yml play. See docs/quiz.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallSettings } from './call-settings.js';
import { CallShortcuts } from './call-shortcuts.js';
import { CallsApi, CallsApiError } from './calls-api.js';
import { QuizModel } from './quiz-model.js';
import { StageModel } from './stage-model.js';

const DEFAULT_POLL_MS = 1500;
const POLL_JITTER_MS = 300;
const MAX_WAIT_MS = 15000;
const FIND_MS = 10000;
const FIND_JITTER_MS = 2000;
const LAST_SECONDS = 10;
const KEYS = Object.freeze({ 1: 0, 2: 1, 3: 2, 4: 3, a: 0, b: 1, c: 2, d: 3 });

/** PlayPage.start({root, strings, words, config, motion, registry}) from pages/play.md. */
export class PlayPage {
  static async start(options) {
    const page = new PlayPage(options);
    await page.begin();
    return page;
  }

  constructor({
    root, strings, words, config, motion = null, registry = {}, search = globalThis.location?.search ?? '', fetch = null,
    timers = globalThis, random = Math.random, document = globalThis.document,
  }) {
    this.root = root;
    this.strings = strings;
    this.t = strings.text;
    this.quiz = words;
    this.words = words.play;
    this.baseurl = config.baseurl ?? '';
    this.motion = motion;
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry ?? {});
    this.search = search;
    this.timers = timers;
    this.random = random;
    this.document = document;
    this.api = config.springEnabled === false ? null : new CallsApi({ javaURI: config.javaURI, fetchOptions: config.fetchOptions, fetch });
    this.state = 'loading';
    this.course = null;
    this.pollMs = DEFAULT_POLL_MS;
    this.callId = null;
    this.finder = null; // the Poller that looks for the class's call
    this.reader = null; // the Poller that reads its quiz
    this.view = null; // the last quiz Spring sent
    this.etag = null;
    this.offset = 0; // the server's clock minus this phone's, from the last view
    this.drawn = null; // which card the body shows, so a change inside it updates in place
    this.card = null; // {pad, keys, line, clock}
    this.sending = null; // the choice on its way to Spring
    this.tick = null;
    this.listeners = [];
    this.onKey = (event) => this.pressed(event);
    this.destroyed = false;
  }

  async begin() {
    if (!this.api) return this.stop('unavailable', CallDom.callout(this.t.turned_off));
    this.layout();
    this.say('loading', CallDom.callout(this.words.loading));
    let me;
    try {
      me = await this.api.me();
    } catch (error) {
      if (this.destroyed) return undefined;
      const signedOut = error instanceof CallsApiError && (error.status === 401 || error.status === 403);
      return signedOut ? this.signedOut(this.words.signed_out) : this.trouble();
    }
    if (this.destroyed) return undefined;
    const settings = await CallSettings.load(this.api);
    this.pollMs = Number(settings.value('quiz.poll-ms')) > 0 ? Number(settings.value('quiz.poll-ms')) : DEFAULT_POLL_MS;
    this.course = QuizModel.courseIn(this.search) ?? await this.courseOf(me);
    if (!this.course || this.destroyed) return undefined;
    this.classLine.textContent = CallModel.format(this.words.class_label, { course: this.course });
    this.classLine.hidden = false;
    this.document?.addEventListener?.('keydown', this.onKey);
    this.find();
    return undefined;
  }

  // ---- the page's frame ----

  layout() {
    const about = CallDom.el('div', 'ocs__stack');
    this.classLine = CallDom.el('p', 'ocs__text', { attrs: { 'data-quiz': 'class-line', hidden: '' } });
    this.teamLine = CallDom.el('p', 'ocs__text', { attrs: { 'data-quiz': 'team', hidden: '' } });
    about.append(this.title(), this.classLine, this.teamLine);
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(about);
    this.body = CallDom.el('div', 'ocs__stack', { attrs: { 'data-quiz': 'body' } });
    this.root.replaceChildren(header, this.body);
  }

  title() {
    return CallDom.el('h2', 'ocs__section-title', { text: this.words.page_title, attrs: { id: 'play-title' } });
  }

  // The whole page is one message (no quiz to show): the title and the message.
  stop(state, ...nodes) {
    this.state = state;
    this.root.replaceChildren(this.title(), ...nodes);
    return undefined;
  }

  // What the body shows, under the page's header.
  say(state, ...nodes) {
    this.state = state;
    this.drawn = null;
    this.card = null;
    this.stopClock();
    this.body.replaceChildren(...nodes);
  }

  signedOut(words) {
    this.stopReading();
    this.stopFinding();
    return this.stop('signed-out', CallDom.callout(words), CallDom.links(CallDom.link(this.t.sign_in, `${this.baseurl}/login`, 'ocs__btn medium accent fill')));
  }

  trouble() {
    const again = CallDom.button(this.t.try_again, 'ocs__btn medium accent fill', { attrs: { 'data-quiz': 'try-again' } });
    this.listen(again, 'click', () => this.begin());
    return this.stop('trouble', CallDom.callout(this.t.unavailable), CallDom.links(again));
  }

  listen(element, type, handler) {
    element.addEventListener(type, handler);
    this.listeners.push([element, type, handler]);
  }

  // The class from the person's groups: theirs when they're in one, a question when in several.
  async courseOf(me) {
    let groups = [];
    try {
      groups = await this.api.groupsOf(me.id);
    } catch (error) {
      console.warn('Calls: the quiz page could not read your groups', error);
    }
    const mine = QuizModel.classesOf(groups, this.quiz.classes);
    if (mine.length === 1) return mine[0];
    if (!mine.length) {
      this.stop('none', CallDom.callout(this.words.no_classes), CallDom.links(CallDom.link(this.t.to_profile, `${this.baseurl}/profile`, 'ocs__btn medium')));
      return null;
    }
    const links = mine.map((course) => {
      const link = CallDom.link(course, `?course=${course}`, 'ocs__btn medium');
      link.setAttribute('data-quiz', 'class');
      return link;
    });
    this.stop('pick', CallDom.el('p', 'ocs__text', { text: this.words.pick_class }), CallDom.links(...links));
    return null;
  }

  poller(read, intervalMs, jitterMs) {
    const { Poller } = this.motion ?? {};
    if (typeof Poller !== 'function') throw new TypeError('PlayPage needs the motion kit\'s Poller');
    return new Poller(read, { intervalMs, jitterMs, maxMs: MAX_WAIT_MS * 4, timers: this.timers, document: this.document, random: this.random });
  }

  // ---- finding the class's call ----

  find() {
    this.stopReading();
    this.callId = null;
    this.view = null;
    this.etag = null;
    this.say('finding', CallDom.callout(this.words.loading));
    this.finder = this.poller(() => this.readLive(), FIND_MS, FIND_JITTER_MS);
    this.finder.start();
  }

  async readLive() {
    let live;
    try {
      live = await this.api.live(this.course);
    } catch (error) {
      if (this.destroyed) return undefined;
      if (error instanceof CallsApiError && (error.status === 401 || error.status === 403)) {
        this.signedOut(this.words.signed_out_now);
        return undefined;
      }
      throw error;
    }
    if (this.destroyed) return undefined;
    const call = (Array.isArray(live) ? live : []).find((each) => each?.contextType === 'COURSE' && !each.oneOnOne);
    if (!call) {
      if (this.state !== 'finding' || this.body.textContent !== this.findWords()) this.say('finding', CallDom.callout(this.findWords()));
      return undefined;
    }
    this.stopFinding();
    this.read(call.id);
    return undefined;
  }

  findWords() {
    return CallModel.format(this.words.no_call, { course: this.course });
  }

  stopFinding() {
    this.finder?.stop();
    this.finder = null;
  }

  // ---- reading the quiz ----

  read(callId) {
    this.callId = callId;
    this.state = 'playing';
    this.reader = this.poller(() => this.readQuiz(), this.pollMs, POLL_JITTER_MS);
    this.reader.start();
  }

  stopReading() {
    this.reader?.stop();
    this.reader = null;
  }

  // One read for the Poller: a 304 is "nothing changed"; a call that ended sends the page back to finding one.
  async readQuiz() {
    const api = this.etag ? this.api.with({ headers: { 'If-None-Match': this.etag } }) : this.api;
    let view;
    try {
      view = await api.request('GET', `/${this.callId}/quiz`);
    } catch (error) {
      if (this.destroyed) return undefined;
      const status = error instanceof CallsApiError ? error.status : 0;
      if (status === 304) return { status };
      if (status === 401) {
        this.signedOut(this.words.signed_out_now);
        return undefined;
      }
      if (status === 403 || status === 404 || status === 410) {
        this.find();
        return undefined;
      }
      throw error;
    }
    if (this.destroyed || !view || typeof view !== 'object') return undefined;
    const serverTime = Date.parse(view.serverTime);
    if (Number.isFinite(serverTime)) this.offset = serverTime - this.now();
    this.etag = typeof view.etag === 'string' ? view.etag : null;
    if (this.view?.index !== view.index || this.view?.state !== view.state) this.sending = null;
    this.view = view;
    this.draw();
    return undefined;
  }

  now() {
    return typeof this.timers.now === 'function' ? this.timers.now() : Date.now();
  }

  // ---- drawing ----

  draw() {
    const view = this.view;
    this.state = 'playing';
    const team = typeof view.team === 'string' && view.team ? view.team : null;
    this.teamLine.textContent = team ? CallModel.format(this.words.team, { team }) : '';
    this.teamLine.hidden = !team;
    const asking = view.state === 'question' || view.state === 'revealed';
    const key = asking ? `q:${view.index}:${view.title}` : `${view.state}:${JSON.stringify(view.teams ?? null)}`;
    if (key !== this.drawn) {
      this.stopClock();
      this.card = null;
      this.drawn = key;
      this.body.replaceChildren(this.cardFor(view));
    }
    if (asking && this.card) this.refresh();
  }

  cardFor(view) {
    const card = CallDom.el('section', 'ocs__card ocs__stack ocs__enter', { attrs: { 'data-quiz': 'card', 'aria-labelledby': 'playCardTitle' } });
    if (view.state === 'question' || view.state === 'revealed') return this.questionCard(card, view);
    if (view.state === 'waiting') {
      card.append(CallDom.el('h3', 'ocs__section-title', { text: String(view.title ?? ''), attrs: { id: 'playCardTitle' } }), CallDom.el('p', 'ocs__text', { text: this.words.waiting }));
      return card;
    }
    if (view.state === 'ended') {
      card.append(CallDom.el('h3', 'ocs__section-title', { text: this.words.totals, attrs: { id: 'playCardTitle' } }), CallDom.el('p', 'ocs__text', { text: this.words.ended }), this.totals(view.teams));
      return card;
    }
    card.removeAttribute('aria-labelledby');
    card.appendChild(CallDom.el('p', 'ocs__text', { text: this.words.none }));
    return card;
  }

  questionCard(card, view) {
    const question = view.question ?? {};
    const count = Number(view.count) || 0;
    card.appendChild(CallDom.el('h3', 'ocs__section-title', { text: CallModel.format(this.words.question, { n: Number(view.index) + 1, count }), attrs: { id: 'playCardTitle' } }));
    card.appendChild(CallDom.el('p', 'ocs__text', { text: String(question.text ?? ''), attrs: { 'data-quiz': 'text' } }));
    if (typeof question.code === 'string' && question.code) {
      const pre = CallDom.el('pre');
      pre.appendChild(CallDom.el('code', '', { text: question.code }));
      card.appendChild(pre);
    }
    const clock = CallDom.el('time', 'ocs__countdown', { attrs: { 'data-quiz': 'left' } });
    // One under another: two across, a phone leaves a few letters a line for a word or a line of code.
    const pad = CallDom.el('ul', 'ocs__pad ocs__pad--column', { attrs: { 'aria-label': this.words.answers } });
    const choices = Array.isArray(question.choices) ? question.choices.slice(0, QuizModel.MAX_CHOICES) : [];
    const keys = choices.map((choice, index) => {
      const shape = QuizModel.choice(index, this.quiz) ?? { letter: String(index + 1), icon: 'fa-circle' };
      const button = CallDom.el('button', 'ocs__pad-key ocs__btn--press', { attrs: { type: 'button', 'aria-pressed': 'false' } });
      button.append(CallDom.el('i', `fas fa-fw ${shape.icon}`, { attrs: { 'aria-hidden': 'true' } }), CallDom.el('b', '', { text: shape.letter }), document.createTextNode(String(choice)));
      button.dataset.label = CallModel.format(this.words.key_label, { letter: shape.letter, choice: String(choice) });
      button.setAttribute('aria-label', button.dataset.label);
      this.listen(button, 'click', () => this.pick(index));
      const item = CallDom.el('li');
      item.appendChild(button);
      pad.appendChild(item);
      return button;
    });
    const line = CallDom.el('p', 'ocs__text', { attrs: { 'data-quiz': 'line', role: 'status' } });
    // The time left in a paragraph, so the card's stack doesn't stretch it into a bar.
    const time = CallDom.el('p');
    time.appendChild(clock);
    card.append(time, pad, line);
    this.card = { pad, keys, line, clock, time, choices, timeUp: false };
    if (view.state === 'question' && view.open) this.startClock();
    return card;
  }

  // The pad, the line and the clock for the view as it stands, the answer on its way included.
  refresh() {
    const view = this.view;
    const { pad, keys, line, time } = this.card;
    const mine = Number.isInteger(view.mine?.choice) ? view.mine.choice : null;
    const picked = mine ?? this.sending;
    const revealed = view.state === 'revealed';
    const right = revealed && Number.isInteger(view.reveal?.answer) ? view.reveal.answer : null;
    const open = view.state === 'question' && view.open === true && !this.card.timeUp;
    pad.classList.toggle('ocs__pad--locked', !revealed && picked !== null);
    pad.classList.toggle('ocs__pad--show', revealed);
    keys.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(picked === index));
      button.classList.toggle('ocs__pad-key--right', index === right);
      button.setAttribute('aria-label', index === right ? `${button.dataset.label}, ${this.words.right}` : button.dataset.label);
      const still = revealed ? index !== right : !open || (picked !== null && picked !== index);
      if (still) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
    });
    if (view.state === 'question' && !open) this.stopClock(true);
    time.hidden = revealed;
    if (revealed) {
      this.stopClock();
      const letter = QuizModel.choice(right, this.quiz)?.letter ?? '';
      line.textContent = mine === null ? this.words.missed : (mine === right ? this.words.you_right : CallModel.format(this.words.you_wrong, { letter }));
    } else if (this.sending !== null && mine === null) {
      line.textContent = this.words.sending;
    } else if (mine !== null) {
      line.textContent = this.words.sent;
    } else if (!open) {
      line.textContent = this.words.closed;
    } else if (line.textContent !== this.words.not_sent) {
      line.textContent = '';
    }
  }

  totals(teams) {
    const readout = CallDom.el('dl', 'ocs__readout', { attrs: { 'aria-label': this.words.totals } });
    (Array.isArray(teams) ? teams : []).forEach((team) => {
      const points = Number(team?.points) || 0;
      const item = CallDom.el('div', 'ocs__readout-item');
      item.append(
        CallDom.el('dt', '', { text: String(team?.name ?? '') }),
        CallDom.el('dd', '', { text: points === 1 ? this.words.points_one : CallModel.format(this.words.points_many, { count: points }) }),
      );
      readout.appendChild(item);
    });
    return readout;
  }

  // ---- the clock ----

  startClock() {
    this.stopClock();
    const ends = Date.parse(this.view.endsAt);
    const show = () => {
      if (!this.card) return false;
      const seconds = Number.isFinite(ends) ? Math.ceil((ends - (this.now() + this.offset)) / 1000) : 0;
      const { clock } = this.card;
      if (seconds > 0) {
        clock.textContent = CallModel.format(this.words.left, { time: StageModel.format(seconds) });
        clock.setAttribute('datetime', `PT${seconds}S`);
        clock.classList.toggle('ocs__countdown--warn', seconds <= LAST_SECONDS);
        return true;
      }
      this.card.timeUp = true;
      this.showTimeUp();
      this.refresh();
      return false;
    };
    if (show()) this.tick = this.timers.setInterval(() => { if (!show()) this.stopClock(); }, 1000);
  }

  showTimeUp() {
    const { clock } = this.card;
    clock.textContent = this.words.time_up;
    clock.setAttribute('datetime', 'PT0S');
    clock.classList.remove('ocs__countdown--warn');
    clock.classList.add('ocs__countdown--over');
  }

  stopClock(timeUp = false) {
    if (this.tick !== null) this.timers.clearInterval(this.tick);
    this.tick = null;
    if (timeUp && this.card && !this.card.clock.classList.contains('ocs__countdown--over')) this.showTimeUp();
  }

  // ---- answering ----

  pressed(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return;
    const index = KEYS[String(event.key ?? '').toLowerCase()];
    if (index === undefined || CallShortcuts.typing(event.target)) return;
    if (!this.card || index >= this.card.keys.length) return;
    event.preventDefault();
    this.pick(index);
  }

  // The first answer stands: once one is in (or on its way), the pad takes no other.
  async pick(index) {
    const view = this.view;
    if (!this.card || view?.state !== 'question' || view.open !== true || this.card.timeUp) return;
    if (this.sending !== null || Number.isInteger(view.mine?.choice)) return;
    this.motion?.Haptics?.tap?.();
    this.sending = index;
    this.card.line.textContent = '';
    this.refresh();
    let answered;
    try {
      answered = await this.api.request('POST', `/${this.callId}/quiz/answer`, { index: view.index, choice: index });
    } catch (error) {
      if (this.destroyed || this.view !== view) return;
      this.sending = null;
      const reason = error instanceof CallsApiError ? error.reason : null;
      if (reason === 'QUIZ_CLOSED') {
        view.open = false;
      } else {
        this.motion?.Haptics?.error?.();
        this.card.line.textContent = reason && reason !== 'NETWORK' ? (this.registry.reason(reason)?.text ?? this.words.not_sent) : this.words.not_sent;
      }
      this.refresh();
      return;
    }
    if (this.destroyed || this.view !== view) return;
    this.sending = null;
    if (Number.isInteger(answered?.choice) && answered.index === view.index) view.mine = { choice: answered.choice };
    this.refresh();
  }

  destroy() {
    this.destroyed = true;
    this.stopFinding();
    this.stopReading();
    this.stopClock();
    this.document?.removeEventListener?.('keydown', this.onKey);
    this.listeners.forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.listeners = [];
  }
}
