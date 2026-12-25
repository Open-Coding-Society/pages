// Making and editing a class: the tools under the class menu, and the dialogs they open. vr-backend checks on every
// request whose class it is. A dialog keeps the class it was opened for, whatever is chosen before it is saved.
import { PeoplePicker } from './admin-people.js';
import { counted } from './assignment-words.js';
import { addedText, canJoin } from './classes-model.js';
import { button, fill, make } from './dom.js';

const UIDS_AT_ONCE = 100; // the most students vr-backend adds in one request
const NAME_MAX = 80;

export class ClassEditor {
  #actions;
  #data;
  #words;
  #say;
  #choose;
  #class = null; // the chosen class, {id, name}
  #tools;

  constructor({ actions, data, words, choose }) {
    this.#actions = actions;
    this.#data = data;
    this.#words = words;
    this.#say = words.classes;
    this.#choose = choose;
    const say = this.#say;
    this.#tools = make('div', { className: 'ocs__links', role: 'group' },
      this.addButton(''),
      button(say.remove, '', (event) => this.#removeStudents(event)),
      button(say.rename, '', () => this.#rename()),
      button(say.delete, 'alert-red', () => this.#delete()));
    /** What goes under the class menu. It stays the same element, so it stays open while the classes change. */
    this.element = make('div', { className: 'ocs__stack' }, this.newButton(''),
      make('details', {}, make('summary', {}, say.edit), this.#tools));
  }

  /** The class the tools are for now. */
  show(vrClass) {
    this.#class = vrClass;
    this.#tools.setAttribute('aria-label', fill(this.#say.edit_about, { name: vrClass.name }));
  }

  newButton(look = 'accent fill') {
    return button(this.#say.new, look, () => this.#make());
  }

  addButton(look = 'accent fill') {
    return button(this.#say.add, look, (event) => this.#addStudents(event));
  }

  #nameField(value) {
    return { name: 'name', label: this.#say.name, value, required: true, maxLength: NAME_MAX };
  }

  #make() {
    let made;
    return this.#actions.open({
      title: this.#say.new,
      fields: [this.#nameField()],
      saveLabel: this.#say.make,
      save: async ({ name }) => { made = (await this.#actions.change((source) => source.addClass(name))).class; },
      saved: () => {
        this.#choose(made.id);
        this.#actions.run(() => {}, fill(this.#say.made, { name: made.name }));
      },
    });
  }

  #rename() {
    const { id, name: was } = this.#class;
    return this.#actions.open({
      title: fill(this.#say.rename_title, { name: was }),
      fields: [this.#nameField(was)],
      save: ({ name }) => this.#actions.change((source) => source.renameClass(id, name)),
      saved: ({ name }) => this.#actions.run(() => {}, fill(this.#say.renamed, { name: name.trim() })),
    });
  }

  #delete() {
    const { id, name } = this.#class;
    if (!window.confirm(fill(this.#say.delete_sure, { name }))) return;
    this.#actions.run(async () => {
      await this.#actions.change((source) => source.deleteClass(id));
      if (this.#data.classId === id) this.#choose(null); // the address doesn't lead to a class that is gone
    }, fill(this.#say.deleted, { name }));
  }

  async #addStudents(event) {
    const { id, name } = this.#class;
    const found = await this.#actions.fetch(event, () => Promise.all([this.#data.people(), this.#data.results(id)]));
    if (!found) return;
    const [{ people, sections }, { rows }] = found;
    const picker = new PeoplePicker({
      name: 'vr-hub-join',
      people: canJoin(people, rows.map(({ uid }) => uid)).sort((a, b) => a.name.localeCompare(b.name)),
      sections,
      empty: this.#say.all_in,
      words: this.#words,
    });
    const answer = { added: [], already: [], refused: [] };
    await this.#actions.open({
      title: fill(this.#say.add_title, { name }),
      wide: true,
      fields: [{ name: 'uids', control: picker }],
      saveLabel: this.#say.add_save,
      save: this.#inParts(UIDS_AT_ONCE, async (uids) => {
        const part = await this.#actions.change((source) => source.addLearners(id, uids));
        Object.keys(answer).forEach((key) => answer[key].push(...part[key]));
      }),
      // Who was left out, and why, stays until it has been read.
      saved: () => this.#actions.run(() => {}, addedText(answer, this.#words), { stays: answer.refused.length > 0 }),
    });
  }

  async #removeStudents(event) {
    const { id, name } = this.#class;
    const found = await this.#actions.fetch(event, () => this.#data.results(id));
    if (!found) return;
    const picker = new PeoplePicker({ name: 'vr-hub-leave', people: found.rows, empty: this.#say.nobody, words: this.#words });
    const removed = [];
    await this.#actions.open({
      title: fill(this.#say.remove_title, { name }),
      text: this.#say.remove_about,
      wide: true,
      fields: [{ name: 'uids', control: picker }],
      saveLabel: this.#say.remove_save,
      save: this.#inParts(1, async ([uid]) => {
        await this.#actions.change((source) => source.removeLearner(id, uid));
        removed.push(uid);
      }),
      saved: () => {
        if (this.#data.classId === id) this.#choose(id, removed);
        this.#actions.run(() => {}, counted(this.#say.removed, removed.length, { name }));
      },
    });
  }

  /** A dialog's save() that sends the chosen uids `size` at a time. After a part failed, trying again sends the rest. */
  #inParts(size, send) {
    const sent = new Set();
    return async ({ uids }) => {
      if (!uids.length) throw new Error(this.#say.choose_one);
      const left = uids.filter((uid) => !sent.has(uid));
      while (left.length) {
        const some = left.splice(0, size);
        await send(some);
        some.forEach((uid) => sent.add(uid));
      }
    };
  }
}
