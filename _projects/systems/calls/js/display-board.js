// Board in the room on the TV (data/display_modules/board.yml): the board the presenter or a moderator showed, as
// Spring's CallBoards keeps it: column names, card counts and up to calls.board.tv-cards titles ("and 4 more"), in
// Kanban's own column grammar. No assignees and no avatars ever reach the TV. Text only.
import { CallModel } from './call-model.js';

/** DisplayBoard.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayBoard {
  static boardOf(feed) {
    const board = feed?.sections?.board;
    return board && Array.isArray(board.columns) ? board : null;
  }

  static mount(layer, context) {
    return new DisplayBoard(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    // The parts go straight on the layer, as the TV's code does: the screen's header grammar sizes a header there.
    this.header = this.el('div', 'ocs__card-header');
    this.title = this.el('h3', 'ocs__section-title');
    this.header.appendChild(this.title);
    this.board = this.el('ul', 'ocs__kanban-board ocs__screen-fill');
    this.data = null; // what is shown
    this.seen = null;
    this.fitted = null; // the board's height when its cards were last fitted to it
    // The board is laid out only once the stage layer shows, and the TV may change size: fit then.
    const Observer = context.ResizeObserver ?? globalThis.ResizeObserver;
    this.watch = typeof Observer === 'function' ? new Observer(() => this.refit()) : null;
    this.watch?.observe(this.board);
  }

  wants(feed) {
    return Boolean(DisplayBoard.boardOf(feed));
  }

  update(feed) {
    const board = DisplayBoard.boardOf(feed);
    if (!board) {
      this.header.remove();
      this.board.remove();
      this.data = null;
      this.seen = null;
      this.fitted = null;
      return;
    }
    // A feed comes every few seconds: the same board leaves the TV as it is.
    const seen = JSON.stringify(board);
    if (seen === this.seen && this.board.parentNode === this.layer) return;
    this.seen = seen;
    this.data = board;
    this.title.textContent = typeof board.title === 'string' && board.title ? board.title : this.words.title ?? '';
    if (this.board.parentNode !== this.layer) this.layer.append(this.header, this.board);
    this.fit();
  }

  // Every column's cards, then, while the columns run off the board, the column showing the most cards gives its
  // last one to its "and N more" (the first such column on a tie). Measured once per new board or resize, never while
  // anything moves.
  fit() {
    const columns = this.data.columns.map((column) => this.column(column));
    this.board.replaceChildren(...columns.map((column) => column.box));
    while (this.overflows()) {
      const fullest = columns.reduce((most, column) => (column.cards.length > (most?.cards.length ?? 0) ? column : most), null);
      if (!fullest) break;
      fullest.cards.pop().remove();
      this.drawMore(fullest);
    }
    this.fitted = this.board.clientHeight;
  }

  refit() {
    if (this.data && this.board.clientHeight !== this.fitted) this.fit();
  }

  // A board with no height isn't laid out yet (its layer is hidden), so it has nothing to fit.
  overflows() {
    return this.board.clientHeight > 0 && this.board.scrollHeight > this.board.clientHeight + 1;
  }

  // Kanban's own column markup (kanban-board.js): a heading of the name and its count, then the cards' titles.
  column(column) {
    const box = this.el('li', 'ocs__kanban-column');
    const heading = this.el('div', '');
    const count = Math.max(0, Number(column.count) || 0);
    heading.append(this.el('strong', '', String(column.name ?? '')), this.document.createTextNode(' '), this.el('b', 'ocs__status-pill ocs__status-pill--neutral', String(count)));
    box.appendChild(heading);
    const titles = Array.isArray(column.titles) ? column.titles.filter((title) => typeof title === 'string') : [];
    const drawn = { box, count, cards: [], more: this.el('p', 'ocs__listing-more') };
    if (!titles.length && !count) {
      box.appendChild(this.el('div', 'ocs__text', this.words.none ?? ''));
      return drawn;
    }
    titles.forEach((title) => {
      const card = this.el('div', 'ocs__kanban-item');
      card.appendChild(this.el('div', 'ocs__kanban-name', title));
      box.appendChild(card);
      drawn.cards.push(card);
    });
    this.drawMore(drawn);
    return drawn;
  }

  drawMore(column) {
    const hidden = column.count - column.cards.length;
    if (hidden <= 0) {
      column.more.remove();
      return;
    }
    column.more.textContent = CallModel.format(this.words.more ?? '', { count: hidden });
    if (column.more.parentNode !== column.box) column.box.appendChild(column.more);
  }

  destroy() {
    this.watch?.disconnect();
    this.header.remove();
    this.board.remove();
  }

  el(tag, className, text = null) {
    const element = this.document.createElement(tag);
    if (className) element.className = className;
    if (text !== null) element.textContent = text;
    return element;
  }
}
