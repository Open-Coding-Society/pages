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
    this.root = this.el('div', 'ocs__stack ocs__screen-fill');
  }

  wants(feed) {
    return Boolean(DisplayBoard.boardOf(feed));
  }

  update(feed) {
    const board = DisplayBoard.boardOf(feed);
    if (!board) {
      this.root.remove();
      return;
    }
    const header = this.el('div', 'ocs__card-header');
    header.appendChild(this.el('h3', 'ocs__section-title', typeof board.title === 'string' && board.title ? board.title : this.words.title ?? ''));
    const columns = this.el('ul', 'ocs__kanban-board');
    board.columns.forEach((column) => columns.appendChild(this.column(column)));
    this.root.replaceChildren(header, columns);
    if (this.root.parentNode !== this.layer) this.layer.appendChild(this.root);
  }

  // Kanban's own column markup (kanban-board.js): a heading of the name and its count, then the cards' titles.
  column(column) {
    const box = this.el('li', 'ocs__kanban-column');
    const heading = this.el('div', '');
    const count = Math.max(0, Number(column.count) || 0);
    heading.append(this.el('strong', '', String(column.name ?? '')), this.document.createTextNode(' '), this.el('b', 'ocs__status-pill ocs__status-pill--neutral', String(count)));
    box.appendChild(heading);
    const titles = Array.isArray(column.titles) ? column.titles.filter((title) => typeof title === 'string') : [];
    if (!titles.length && !count) {
      box.appendChild(this.el('div', 'ocs__text', this.words.none ?? ''));
      return box;
    }
    titles.forEach((title) => {
      const card = this.el('div', 'ocs__kanban-item');
      card.appendChild(this.el('div', 'ocs__kanban-name', title));
      box.appendChild(card);
    });
    if (count > titles.length) box.appendChild(this.el('p', 'ocs__listing-more', CallModel.format(this.words.more ?? '', { count: count - titles.length })));
    return box;
  }

  destroy() {
    this.root.remove();
  }

  el(tag, className, text = null) {
    const element = this.document.createElement(tag);
    if (className) element.className = className;
    if (text !== null) element.textContent = text;
    return element;
  }
}
