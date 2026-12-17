// Paper answer cards for a class (/calls/cards/?course=CSA, pages/cards.md), for students without a
// phone: a teacher gives each student a numbered card, prints the cards (js/answer-card-sheet.js) and
// reads the room during a question (js/card-scanner.js). Staff only: a student gets one line, and
// Spring's /api/calls/quiz/cards checks the same. The class list is the class group's students by name
// (no teacher, no mentors, never an email: CardModel.students). Card numbers are checked the way
// Spring checks them (CardModel.problem) and a wrong one is named on its row. Words: data/quiz.yml
// cards. See docs/quiz.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallsApi, CallsApiError } from './calls-api.js';
import { CardModel } from './card-model.js';
import { CardScanner } from './card-scanner.js';
import { QuizModel } from './quiz-model.js';

const STAFF = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);
const DEFAULT_PRINT = 30;

/** AnswerCardsPage.start({root, strings, words, config, motion, registry}) from pages/cards.md. */
export class AnswerCardsPage {
  static async start(options) {
    const page = new AnswerCardsPage(options);
    await page.begin();
    return page;
  }

  constructor({
    root, strings, words, config, motion = null, registry = {}, search = globalThis.location?.search ?? '', fetch = null,
    timers = globalThis, random = Math.random, document = globalThis.document, browser = {},
  }) {
    this.root = root;
    this.t = strings.text;
    this.quiz = words;
    this.words = words.cards;
    this.baseurl = config.baseurl ?? '';
    this.motion = motion;
    this.feedback = motion?.Feedback ?? null;
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry ?? {});
    this.search = search;
    this.api = config.springEnabled === false ? null : new CallsApi({ javaURI: config.javaURI, fetchOptions: config.fetchOptions, fetch });
    this.timers = timers;
    this.random = random;
    this.document = document;
    this.browser = browser;
    this.me = null;
    this.course = null;
    this.students = [];
    this.cards = [];
    this.rows = new Map(); // uid -> {input, text}
    this.scanner = null;
    this.listeners = [];
    this.clearFailure = null;
  }

  async begin() {
    if (!this.api) return this.show(CallDom.callout(this.t.turned_off));
    this.show(CallDom.el('p', 'ocs__text', { text: this.words.loading, attrs: { role: 'status' } }));
    let me;
    try {
      me = await this.api.me();
    } catch (error) {
      if (error instanceof CallsApiError && (error.status === 401 || error.status === 403)) {
        return this.show(CallDom.callout(this.words.signed_out), CallDom.links(CallDom.link(this.t.sign_in, `${this.baseurl}/login`, 'ocs__btn small accent fill')));
      }
      return this.trouble();
    }
    const roles = (Array.isArray(me?.roles) ? me.roles : []).map((role) => (typeof role === 'string' ? role : role?.name));
    if (!roles.some((role) => STAFF.includes(role))) return this.show(CallDom.callout(this.words.staff_only));
    this.me = me;
    this.course = QuizModel.courseIn(this.search) ?? await this.courseOf(me);
    if (!this.course) return undefined;
    return this.load();
  }

  show(...nodes) {
    this.root.replaceChildren(...nodes);
    return undefined;
  }

  trouble() {
    const again = CallDom.button(this.t.try_again, 'ocs__btn small', { attrs: { 'data-quiz': 'try-again' } });
    this.listen(again, 'click', () => this.begin());
    return this.show(CallDom.callout(this.t.unavailable), CallDom.links(again));
  }

  listen(element, type, handler) {
    element.addEventListener(type, handler);
    this.listeners.push([element, type, handler]);
  }

  // The class from the teacher's groups: theirs when they're in one, a question when in several.
  async courseOf(me) {
    let groups = [];
    try {
      const found = await this.api.groupsOf(me.id);
      groups = Array.isArray(found) ? found : [];
    } catch (error) {
      console.warn('Calls: the answer cards page could not read your groups', error);
    }
    const mine = QuizModel.classesOf(groups, this.quiz.classes);
    if (mine.length === 1) return mine[0];
    if (!mine.length) {
      this.show(CallDom.callout(this.words.no_classes), CallDom.links(CallDom.link(this.t.to_profile, `${this.baseurl}/profile`, 'ocs__btn small')));
      return null;
    }
    const links = mine.map((course) => {
      const link = CallDom.link(course, `?course=${course}`, 'ocs__btn medium');
      link.setAttribute('data-quiz', 'class');
      return link;
    });
    this.show(CallDom.el('p', 'ocs__text', { text: this.words.pick_class }), CallDom.links(...links));
    return null;
  }

  async load() {
    let groups;
    let saved;
    try {
      [groups, saved] = await Promise.all([
        this.api.request('GET', `${this.api.javaURI}/api/groups/search?name=${encodeURIComponent(this.course)}`, undefined, { absolute: true }),
        this.api.request('GET', `/quiz/cards?course=${this.course}`),
      ]);
    } catch (error) {
      console.warn('Calls: the answer cards did not load', error);
      return this.trouble();
    }
    this.students = CardModel.students(groups, this.course, this.me.uid);
    this.cards = Array.isArray(saved?.cards) ? saved.cards : [];
    return this.draw();
  }

  // Reading the room comes first: it's what a teacher opens the page for during a question.
  draw() {
    this.scanner?.destroy();
    const reader = this.section('read', this.words.read_title);
    const slot = CallDom.el('div', 'ocs__stack', { attrs: { 'data-quiz': 'reader' } });
    reader.appendChild(slot);
    this.show(reader, this.holdersPart(), this.printPart());
    this.scanner = new CardScanner(slot, {
      api: this.api, words: this.words, quiz: this.quiz, course: this.course, motion: this.motion, registry: this.registry,
      holders: this.cards, timers: this.timers, random: this.random, document: this.document, browser: this.browser,
    });
    this.scanner.start();
    return undefined;
  }

  section(name, title) {
    const id = `cards-${name}-title`;
    const part = CallDom.el('section', 'ocs__stack', { attrs: { 'aria-labelledby': id } });
    part.appendChild(CallDom.el('h3', 'ocs__section-title', { text: title, attrs: { id } }));
    return part;
  }

  // ---- who has which card ----

  holdersPart() {
    const part = this.section('holders', this.words.holders);
    part.appendChild(CallDom.el('p', 'ocs__text', { text: this.words.holders_help }));
    this.rows.clear();
    if (!this.students.length) {
      part.appendChild(CallDom.callout(CallModel.format(this.words.no_students, { course: this.course })));
      return part;
    }
    const given = new Map(this.cards.map((card) => [card.uid, card.card]));
    const list = CallDom.el('ul', 'ocs__file-list', { attrs: { 'aria-label': this.words.holders } });
    this.students.forEach((student) => {
      const item = CallDom.el('li', 'ocs__file', { attrs: { 'data-uid': student.uid } });
      const text = CallDom.el('div', 'ocs__file-text');
      text.appendChild(CallDom.el('b', 'ocs__file-name', { text: student.name }));
      const input = CallDom.el('input', 'ocs__input', {
        attrs: {
          type: 'number', min: '1', max: String(CardModel.MAX_CARD), step: '1', inputmode: 'numeric', 'data-quiz': 'card-number',
          'aria-label': CallModel.format(this.words.card_for, { name: student.name }),
        },
      });
      input.value = given.has(student.uid) ? String(given.get(student.uid)) : '';
      const actions = CallDom.el('div', 'ocs__file-actions');
      actions.appendChild(input);
      item.append(CallDom.el('i', 'fas fa-user ocs__file-icon', { attrs: { 'aria-hidden': 'true' } }), text, actions);
      list.appendChild(item);
      this.rows.set(student.uid, { input, text });
    });
    const order = CallDom.button(this.words.in_order, 'ocs__btn small', { icon: 'fa-arrow-down-1-9', attrs: { 'data-quiz': 'in-order' } });
    this.saveButton = CallDom.button(this.words.save, 'ocs__btn small accent fill', { icon: 'fa-floppy-disk', attrs: { 'data-quiz': 'save-cards' } });
    this.holdersStatus = CallDom.el('p', 'ocs__text', { attrs: { 'data-quiz': 'holders-status', role: 'status' } });
    this.listen(order, 'click', () => this.numberInOrder());
    this.listen(this.saveButton, 'click', () => this.save());
    part.append(list, CallDom.links(order, this.saveButton), this.holdersStatus);
    return part;
  }

  numberInOrder() {
    this.clearProblem();
    CardModel.inOrder(this.students).forEach(({ card, uid }) => { this.rows.get(uid).input.value = String(card); });
  }

  clearProblem() {
    this.clearFailure?.();
    this.clearFailure = null;
  }

  static number(value) {
    const text = String(value ?? '').trim();
    return text === '' ? null : Number(text);
  }

  async save() {
    this.clearProblem();
    const assignments = [...this.rows.entries()].map(([uid, row]) => ({ uid, card: AnswerCardsPage.number(row.input.value) }));
    const problem = CardModel.problem(assignments);
    if (problem) {
      const row = this.rows.get(problem.uid);
      const message = problem.key === 'duplicate' ? CallModel.format(this.words.duplicate, { card: problem.card }) : this.words.out_of_range;
      if (this.feedback) {
        this.clearFailure = this.feedback.failed(row.text, { message, field: row.input });
        this.feedback.nudge?.(row.input);
      } else {
        this.holdersStatus.textContent = message;
      }
      return;
    }
    const body = { course: this.course, assignments: assignments.filter(({ card }) => card !== null).map(({ card, uid }) => ({ card, uid })) };
    const restore = this.feedback?.pending(this.saveButton, this.words.saving) ?? null;
    let saved;
    try {
      saved = await this.api.request('PUT', '/quiz/cards', body);
    } catch (error) {
      restore?.();
      const reason = error instanceof CallsApiError ? error.reason : null;
      this.holdersStatus.textContent = this.registry.reason(reason)?.text ?? this.t.unavailable;
      return;
    }
    restore?.();
    this.cards = Array.isArray(saved?.cards) ? saved.cards : [];
    this.holdersStatus.textContent = this.words.saved;
    this.feedback?.done?.(this.saveButton, this.words.saved);
    this.scanner?.setHolders(this.cards);
    // Enough cards to print for the highest number just given out.
    if ((Number.parseInt(this.howMany.value, 10) || 0) < this.defaultCount()) this.howMany.value = String(this.defaultCount());
    this.updatePrintLink();
  }

  // ---- printing ----

  printPart() {
    const part = this.section('print', this.words.print_title);
    part.appendChild(CallDom.el('p', 'ocs__text', { text: this.words.print_help }));
    const field = CallDom.el('div', 'ocs__field');
    this.howMany = CallDom.el('input', 'ocs__input', {
      attrs: { id: 'cardsHowMany', type: 'number', min: '1', max: String(CardModel.MAX_CARD), step: '1', inputmode: 'numeric', 'data-quiz': 'how-many' },
    });
    this.howMany.value = String(this.defaultCount());
    field.append(CallDom.el('label', 'ocs__label', { text: this.words.how_many, attrs: { for: 'cardsHowMany' } }), this.howMany);
    this.printLink = CallDom.link(this.words.open_print, '#', 'ocs__btn small accent fill');
    this.printLink.setAttribute('data-quiz', 'open-print');
    this.listen(this.howMany, 'input', () => this.updatePrintLink());
    part.append(field, CallDom.links(this.printLink));
    this.updatePrintLink();
    return part;
  }

  defaultCount() {
    return Math.max(DEFAULT_PRINT, ...this.cards.map((card) => Number(card?.card) || 0));
  }

  updatePrintLink() {
    const asked = Number.parseInt(this.howMany.value, 10);
    const count = Number.isFinite(asked) ? Math.min(CardModel.MAX_CARD, Math.max(1, asked)) : DEFAULT_PRINT;
    this.printLink.setAttribute('href', `${this.baseurl}/calls/cards/print/?course=${this.course}&count=${count}`);
  }

  destroy() {
    this.scanner?.destroy();
    this.scanner = null;
    this.listeners.forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.listeners = [];
  }
}
