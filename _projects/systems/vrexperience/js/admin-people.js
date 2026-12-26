// Choosing people in a dialog: a search box over a list whose rows are chosen by clicking them. It adds students to a
// class, takes them out, and gives an assignment to some of them.
import { matchingRows } from './admin-table.js';
import { fill, make } from './dom.js';

const COLUMNS = Object.freeze([{ text: (person) => person.name }, { text: (person) => person.uid }]);
const SHOWN = 100; // a longer list is narrowed with the search box

/** Everyone the search and the chosen course section leave. */
export function matchingPeople(people, search, section = '') {
  return matchingRows(people, COLUMNS, search).filter((person) => !section || person.sections?.includes(section));
}

export class PeoplePicker {
  #people;
  #words;
  #chosen;
  #search;
  #section = null;
  #list;
  #rows = [];
  #onChange = () => {};
  #more = make('p', { className: 'ocs__text', role: 'status' }); // what the list leaves out
  #count = make('p', { className: 'ocs__text', role: 'status' }); // over the list, so it is in sight from the start

  /**
   * @param {object} options
   * @param {string} options.name makes the ids of its fields
   * @param {object[]} options.people {uid, name, sections}, in the order to show them
   * @param {string[]} [options.chosen] the uids chosen at first
   * @param {string} options.empty what to say when there is nobody to choose
   * @param {object} options.words every word the hub shows; this reads `people`
   * @param {object} [options.sections] a course section's name by its abbreviation
   */
  constructor({ name, people, chosen = [], empty, words: { people: words }, sections: sectionNames = {} }) {
    this.#people = people;
    this.#words = words;
    this.#chosen = new Set(chosen);
    this.#search = make('input', {
      className: 'ocs__input',
      type: 'search',
      id: `${name}-search`,
      oninput: () => this.#draw(),
      // Enter in a form's field sends the form, and here it is only the end of a search.
      onkeydown: (event) => { if (event.key === 'Enter') event.preventDefault(); },
    });
    this.#list = make('div', {
      className: 'ocs__menu', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': words.list, onkeydown: (event) => this.#move(event),
    });
    const body = make('div', { className: 'ocs__stack' });
    this.element = make('div', {}, body); // a plain box, so that hiding it works
    if (!people.length) {
      body.append(make('p', { className: 'ocs__text' }, empty));
      return;
    }
    const sections = [...new Set(people.flatMap((person) => person.sections ?? []))].sort();
    const fields = make('div', { className: sections.length ? 'ocs__grid--col2' : '' },
      make('div', { className: 'ocs__field' }, make('label', { className: 'ocs__label', htmlFor: this.#search.id }, words.search), this.#search));
    if (sections.length) {
      this.#section = make('select', { className: 'ocs__input', id: `${name}-section`, onchange: () => this.#draw() },
        make('option', { value: '' }, words.every_section),
        ...sections.map((section) => make('option', { value: section }, sectionNames[section] ?? section)));
      fields.append(make('div', { className: 'ocs__field' },
        make('label', { className: 'ocs__label', htmlFor: this.#section.id }, words.section), this.#section));
    }
    body.append(fields, this.#count, make('div', {}, this.#list), this.#more, make('div', { className: 'ocs__links' },
      make('button', { type: 'button', className: 'ocs__btn', onclick: () => this.#chooseMatches(true) }, words.select_all),
      make('button', { type: 'button', className: 'ocs__btn', onclick: () => this.#chooseMatches(false) }, words.clear)));
    this.#draw();
  }

  /** `change` runs whenever somebody is chosen or left out. */
  listen(change) { this.#onChange = change; }

  /** The chosen uids, in the list's order. */
  get value() {
    return this.#people.map((person) => person.uid).filter((uid) => this.#chosen.has(uid));
  }

  #matches() {
    return matchingPeople(this.#people, this.#search.value, this.#section?.value);
  }

  #chooseMatches(chosen) {
    if (chosen) this.#matches().forEach((person) => this.#chosen.add(person.uid));
    else this.#chosen.clear();
    this.#draw();
  }

  #row(person) {
    const mark = make('b', { className: 'ocs__menu-icon', 'aria-hidden': 'true' });
    // Not a button: a colour theme puts a box around those.
    const row = make('div', {
      className: 'ocs__menu-item',
      role: 'option',
      tabIndex: -1,
      onfocus: () => this.#stopAt(row),
      onclick: () => {
        if (!this.#chosen.delete(person.uid)) this.#chosen.add(person.uid);
        show();
        this.#showCount();
      },
    }, mark, make('strong', { className: 'ocs__menu-name' }, person.name), make('em', { className: 'ocs__menu-hint' }, person.uid));
    const show = () => {
      row.setAttribute('aria-selected', String(this.#chosen.has(person.uid)));
      mark.textContent = this.#chosen.has(person.uid) ? '✓' : '';
    };
    show();
    return row;
  }

  // Tab goes to one row of the list, the last one used, and the arrow keys, Home and End to the others.
  // Space or Enter chooses the row.
  #stopAt(row) {
    this.#rows.forEach((other) => { other.tabIndex = other === row ? 0 : -1; });
  }

  #move(event) {
    const last = this.#rows.length - 1;
    const at = this.#rows.indexOf(document.activeElement);
    if (at >= 0 && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      this.#rows[at].click();
      return;
    }
    const to = { ArrowDown: Math.min(at + 1, last), ArrowUp: Math.max(at - 1, 0), Home: 0, End: last }[event.key];
    if (to === undefined || at < 0) return;
    event.preventDefault(); // the dialog would scroll
    this.#rows[to].focus();
  }

  #draw() {
    const found = this.#matches();
    this.#rows = found.slice(0, SHOWN).map((person) => this.#row(person));
    this.#stopAt(this.#rows[0]);
    this.#list.parentElement.hidden = !found.length; // a menu sets its own display, so its plain box is hidden
    this.#list.replaceChildren(...this.#rows);
    if (!found.length) this.#more.textContent = this.#words.nobody;
    else this.#more.textContent = found.length > SHOWN ? fill(this.#words.more, { count: found.length - SHOWN }) : '';
    this.#showCount();
  }

  #showCount() {
    const { size: count } = this.#chosen;
    this.#count.textContent = count ? fill(this.#words.selected, { count }) : this.#words.none_selected;
    this.#onChange();
  }
}
