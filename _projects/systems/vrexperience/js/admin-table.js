// The hub's table, with a search box and headings that sort, and the two rules behind it.
import { fill, make } from './dom.js';

/** Rows whose text has every word searched for, in any column. */
export function matchingRows(rows, columns, search) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((row) => {
    const text = columns.map((column) => (column.text ? String(column.text(row) ?? '') : '')).join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** Rows in the order of one column: numbers by size, anything else by its letters, with numbers in it by size. */
export function sortedRows(rows, column, descending = false) {
  const order = (a, b) => {
    const [first, second] = [column.text(a), column.text(b)];
    if (typeof first === 'number' && typeof second === 'number') return first - second;
    return String(first ?? '').localeCompare(String(second ?? ''), undefined, { sensitivity: 'base', numeric: true });
  };
  return [...rows].sort((a, b) => (descending ? -order(a, b) : order(a, b)));
}

/**
 * A table with a search box and headings that sort.
 *
 * Each column is {title, text, show, look}: `text(row)` is what searching and sorting read, and `show(row)` makes
 * the cell when it is more than that text. A column with no `text`, like the buttons, doesn't sort. `look` is a class for
 * the column's cells, such as one that leaves it out on a phone, and `rowLook(row)` one for a row. `sort` is the number of
 * the column it starts in the order of.
 * `label` says what the rows are ("students"). `onDraw` runs after the rows change, for whatever follows their order.
 */
export class AdminTable {
  #columns;
  #empty;
  #words;
  #onDraw;
  #rowLook;
  #rows = [];
  #shown = [];
  #sort = { index: 0, descending: false };
  #search;
  #headings;
  #body = make('tbody');
  #count = make('p', { className: 'ocs__text', role: 'status' });

  constructor({ label, columns, empty, words, sort = 0, onDraw = () => {}, rowLook = () => '' }) {
    this.#columns = columns;
    this.#empty = empty;
    this.#words = words.table;
    this.#onDraw = onDraw;
    this.#rowLook = rowLook;
    this.#sort = { index: sort, descending: false };
    this.#search = make('input', { className: 'ocs__input', type: 'search', id: `admin-search-${label}`, oninput: () => this.#draw() });
    this.#headings = columns.map((column, index) => this.#heading(column, index));
    this.element = make('div', { className: 'ocs__stack' },
      make('div', { className: 'ocs__field' },
        make('label', { className: 'ocs__label', htmlFor: this.#search.id }, fill(this.#words.search, { label })), this.#search),
      make('div', { className: 'ocs__table-wrap' },
        make('table', { className: 'ocs__table' },
          make('thead', {}, make('tr', {}, ...this.#headings)), this.#body)),
      this.#count);
  }

  /** The rows as they are on the page now: searched and sorted. */
  get shown() {
    return this.#shown;
  }

  show(rows) {
    this.#rows = rows;
    this.#draw();
  }

  /** Goes on where another table stopped: what is searched for, and the order when this one has that column too. */
  takeOver(other) {
    this.#search.value = other.#search.value;
    const { index, descending } = other.#sort;
    const same = this.#columns.findIndex(({ title }) => title === other.#columns[index].title);
    if (same >= 0) this.#sort = { index: same, descending };
  }

  #heading(column, index) {
    const look = { scope: 'col', className: column.look ?? '' };
    if (!column.text) return make('th', look, column.title);
    return make('th', look, make('button', {
      type: 'button',
      className: 'vr-hub__sort',
      onclick: () => {
        this.#sort = { index, descending: this.#sort.index === index && !this.#sort.descending };
        this.#draw();
      },
    }, column.title));
  }

  #draw() {
    const { index, descending } = this.#sort;
    this.#headings.forEach((heading, position) => {
      if (position === index) heading.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else heading.removeAttribute('aria-sort');
    });
    const found = sortedRows(matchingRows(this.#rows, this.#columns, this.#search.value), this.#columns[index], descending);
    // The table is empty for a moment while its rows change, which would move a page scrolled down past it.
    const { scrollX, scrollY } = window;
    this.#body.replaceChildren(...found.map((row) => make('tr', { className: this.#rowLook(row) }, ...this.#columns.map((column) => (
      make('td', { className: column.look ?? '' }, column.show ? column.show(row) : String(column.text(row) ?? ''))
    )))));
    if (!found.length) this.#body.append(make('tr', {}, make('td', { colSpan: this.#columns.length }, this.#empty)));
    this.#count.textContent = fill(this.#words.showing, { shown: found.length, total: this.#rows.length });
    window.scrollTo(scrollX, scrollY);
    this.#shown = found;
    this.#onDraw();
  }
}
