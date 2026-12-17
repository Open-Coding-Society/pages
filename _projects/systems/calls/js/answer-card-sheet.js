// The answer cards to print (/calls/cards/print/?course=CSA&count=30, pages/cards-print.md): one
// card for each number from 1 to count, with its number, a letter on each edge (A at the top as
// printed) and a QR code of OCS1:<class>:<card> that the reader's camera finds (js/card-scanner.js).
// A student holds a card with their answer's letter at the top. The page sends nothing: the class and
// count come from the address, and the QR library loads from this site. The heading and Print button
// step aside while the page prints. Words: data/quiz.yml cards. See docs/quiz.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CardModel } from './card-model.js';
import { QuizModel } from './quiz-model.js';
import { StageQr } from './stage-qr.js';

const DEFAULT_COUNT = 30;
// The grammar's edges, in the order of the answers they stand for (A, B, C, D).
const EDGES = Object.freeze(['top', 'right', 'bottom', 'left']);

/** AnswerCardSheet.start({root, words, config}) from pages/cards-print.md. */
export class AnswerCardSheet {
  static DEFAULT_COUNT = DEFAULT_COUNT;

  static async start(options) {
    const sheet = new AnswerCardSheet(options);
    await sheet.begin();
    return sheet;
  }

  constructor({ root, words, config = {}, search = globalThis.location?.search ?? '', loadQr = null, browser = globalThis }) {
    this.root = root;
    this.quiz = words;
    this.words = words.cards;
    this.baseurl = config.baseurl ?? '';
    this.search = search;
    this.loadQr = loadQr ?? (() => StageQr.load(this.baseurl).then((qrcode) => (text, label) => StageQr.svg(qrcode, text, label)));
    this.browser = browser;
    this.header = null;
    this.listeners = [];
  }

  /** How many cards the address asks for, from 1 to 99; 30 when it doesn't say. */
  static countIn(search) {
    const count = Number.parseInt(new URLSearchParams(search).get('count') ?? '', 10);
    if (!Number.isFinite(count)) return DEFAULT_COUNT;
    return Math.min(CardModel.MAX_CARD, Math.max(1, count));
  }

  async begin() {
    const course = QuizModel.courseIn(this.search);
    const title = CallDom.el('h2', 'ocs__section-title', {
      text: course ? CallModel.format(this.words.print_page_title, { course }) : this.words.page_title,
      attrs: { id: 'cards-print-title' },
    });
    if (!course) {
      this.root.replaceChildren(title, CallDom.callout(this.words.print_no_class));
      return;
    }
    const print = CallDom.button(this.words.print, 'ocs__btn medium accent fill', { icon: 'fa-print', attrs: { 'data-quiz': 'print' } });
    this.listen(print, 'click', () => this.browser.print?.());
    this.header = CallDom.el('div', 'ocs__stack', { attrs: { 'data-quiz': 'print-header' } });
    this.header.append(title, CallDom.el('p', 'ocs__text', { text: this.words.print_intro }), CallDom.links(print));
    const sheet = CallDom.el('div', 'ocs__print ocs__print-sheet');
    const tiles = [];
    for (let card = 1; card <= AnswerCardSheet.countIn(this.search); card += 1) {
      const drawn = this.card(course, card);
      sheet.appendChild(drawn.article);
      tiles.push(drawn);
    }
    this.root.replaceChildren(this.header, sheet);
    this.listen(this.browser, 'beforeprint', () => { this.header.hidden = true; });
    this.listen(this.browser, 'afterprint', () => { this.header.hidden = false; });
    let draw;
    try {
      draw = await this.loadQr();
    } catch (error) {
      // The numbers and letters still print, and the reader's taps don't need the codes.
      console.warn('Calls: the answer cards\' codes could not be drawn', error);
      return;
    }
    tiles.forEach(({ tile, code, card }) => tile.replaceChildren(draw(code, CallModel.format(this.words.qr, { card }))));
  }

  card(course, card) {
    const code = CardModel.payload(course, card);
    const article = CallDom.el('article', 'ocs__print-card ocs__print-card--answer', { attrs: { 'aria-label': CallModel.format(this.words.card_label, { card }) } });
    const figure = CallDom.el('figure', 'ocs__qr', { attrs: { 'data-code': code } });
    const tile = CallDom.el('span', 'ocs__qr-code');
    figure.appendChild(tile);
    article.append(figure, CallDom.el('b', 'ocs__print-card-number', { text: String(card) }));
    EDGES.forEach((edge, index) => {
      const letter = QuizModel.choice(index, this.quiz)?.letter ?? String.fromCharCode(65 + index);
      article.appendChild(CallDom.el('i', `ocs__print-edge ocs__print-edge--${edge}`, { text: letter }));
    });
    return { article, tile, code, card };
  }

  listen(target, type, handler) {
    target.addEventListener?.(type, handler);
    this.listeners.push([target, type, handler]);
  }

  destroy() {
    this.listeners.forEach(([target, type, handler]) => target.removeEventListener?.(type, handler));
    this.listeners = [];
  }
}
