// Making and editing a class: the tools under the class menu, and the dialogs they open. vr-backend checks on every
// request whose class it is. A dialog keeps the class it was opened for, whatever is chosen before it is saved.
import { PeoplePicker } from './admin-people.js';
import { counted } from './assignment-words.js';
import { addedText, canJoin, classLabel, madeClass, mayBeSaved, namesText, removedText } from './classes-model.js';
import { button, fill, make } from './dom.js';

const UIDS_AT_ONCE = 100; // the most students vr-backend adds in one request
const NAME_MAX = 80;

/**
 * The save() of a dialog about many students: it sends the chosen ones `size` at a time, and stops when the dialog is
 * closed. After a part failed, trying again sends the rest.
 */
class Parts {
  #size;
  #send;
  #nobody;
  #sent = new Set();

  /** How many it was for, the last time it was saved. */
  total = 0;

  /** An answer was lost, so some of the rest may be done too, until the same ones get a good answer. */
  isUnsure = false;

  constructor({ size, send, nobody }) {
    this.#size = size;
    this.#send = send;
    this.#nobody = nobody;
  }

  get done() { return this.#sent.size; }

  /** Which of these aren't done yet. */
  left(uids) { return uids.filter((uid) => !this.#sent.has(uid)); }

  save = async ({ uids }, { isOpen }) => {
    if (!uids.length) throw new Error(this.#nobody);
    this.total = new Set([...this.#sent, ...uids]).size;
    const left = this.left(uids);
    while (left.length && isOpen()) {
      const some = left.splice(0, this.#size);
      try {
        await this.#send(some);
        this.isUnsure = false;
      } catch (error) {
        this.isUnsure ||= mayBeSaved(error);
        throw error;
      }
      some.forEach((uid) => this.#sent.add(uid));
    }
  };
}

export class ClassEditor {
  #actions;
  #data;
  #words;
  #say;
  #choose;
  #class = null; // the chosen class, {id, name, owner}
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
      button(say.delete, 'alert-red', (event) => this.#delete(event)));
    /** What goes under the class menu. It stays the same element, so it stays open while the classes change. */
    this.element = make('div', { className: 'ocs__stack' }, this.newButton(''),
      make('details', { className: 'ocs__fold' }, make('summary', {}, say.edit), this.#tools));
  }

  /** The class the tools are for now. */
  show(vrClass) {
    this.#class = vrClass;
    this.#tools.setAttribute('aria-label', fill(this.#say.edit_about, { name: vrClass.name }));
  }

  /** The chosen class's name for a title or a question, with its teacher's when it isn't the reader's own. */
  get label() { return classLabel(this.#class, this.#data.person.uid, this.#words); }

  get classId() { return this.#class.id; }

  get isOwn() { return this.label === this.#class.name; }

  newButton(look = 'accent fill') {
    return button(this.#say.new, look, (event) => this.#make(event));
  }

  addButton(look = 'accent fill') {
    return button(this.#say.add, look, (event) => this.#addStudents(event));
  }

  #nameField(value) {
    return { name: 'name', label: this.#say.name, value, required: true, maxLength: NAME_MAX };
  }

  async #make(event) {
    const listed = await this.#actions.fetch(event, () => this.#data.classes());
    if (!listed) return;
    const known = new Set(listed.classes.map(({ id }) => id));
    const { uid } = this.#data.person;
    const add = this.#actions.maker((name, source) => source.addClass(name),
      async (name) => madeClass((await this.#data.classes({ fresh: true })).classes, known, name, uid));
    let made;
    await this.#actions.open({
      title: this.#say.new,
      fields: [this.#nameField()],
      saveLabel: this.#say.make,
      save: async ({ name }) => {
        const { class: answered, found } = await add(name);
        made = found ?? answered;
      },
      saved: () => {
        this.#choose(made.id);
        this.#actions.run(() => {}, fill(this.#say.made, { name: made.name }));
      },
    });
  }

  #rename() {
    const { id, name: was } = this.#class;
    return this.#actions.open({
      title: fill(this.#say.rename_title, { name: this.label }),
      fields: [this.#nameField(was)],
      save: ({ name }) => this.#actions.change((source) => source.renameClass(id, name)),
      saved: ({ name }) => this.#actions.run(() => {}, fill(this.#say.renamed, { name: name.trim() })),
    });
  }

  #delete(event) {
    const { id, name } = this.#class;
    this.#actions.once(event, `class/${id}`, {
      question: fill(this.#say.delete_sure, { name: this.label }),
      work: async () => {
        await this.#actions.change((source) => source.deleteClass(id));
        if (this.#data.classId === id) this.#choose(null); // the address doesn't lead to a class that is gone
      },
      done: fill(this.#say.deleted, { name }),
    });
  }

  async #addStudents(event) {
    const { id } = this.#class;
    const name = this.label;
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
    const unsure = new Set(); // sent before, and the answer was lost
    const parts = new Parts({ size: UIDS_AT_ONCE, nobody: this.#say.choose_one, send: async (uids) => {
      let part;
      try {
        part = await this.#actions.change((source) => source.addLearners(id, uids));
      } catch (error) {
        if (mayBeSaved(error)) uids.forEach((uid) => unsure.add(uid));
        throw error;
      }
      part.already.forEach((uid) => answer[unsure.has(uid) ? 'added' : 'already'].push(uid));
      answer.added.push(...part.added);
      answer.refused.push(...part.refused);
    } });
    const text = () => addedText(answer, this.#words, parts.done < parts.total ? parts : null);
    await this.#actions.open({
      title: fill(this.#say.add_title, { name }),
      wide: true,
      fields: [{ name: 'uids', control: picker }],
      saveLabel: ({ uids }) => this.#counted(this.#say.add_save, parts.left(uids)),
      save: parts.save,
      // Who was left out, and why, stays until it has been read.
      saved: (values, about) => this.#actions.run(() => {}, about(text()), { stays: answer.refused.length > 0 || parts.done < parts.total }),
      left: () => (parts.done ? text() : null),
    });
  }

  async #removeStudents(event) {
    const { id, name } = this.#class;
    const label = this.label;
    const found = await this.#actions.fetch(event, () => this.#data.results(id));
    if (!found) return;
    const picker = new PeoplePicker({ name: 'vr-hub-leave', people: found.rows, empty: this.#say.nobody, words: this.#words });
    const removed = [];
    const parts = new Parts({ size: 1, nobody: this.#say.choose_one, send: async ([uid]) => {
      await this.#takeOut(id, uid);
      removed.push(uid);
    } });
    const text = () => removedText(removed.length, this.#words, { name, parts });
    await this.#actions.open({
      title: fill(this.#say.remove_title, { name: label }),
      text: this.#say.remove_about,
      wide: true,
      fields: [{ name: 'uids', control: picker }],
      look: 'alert-red', // not like Add
      saveLabel: ({ uids }) => this.#counted(this.#say.remove_save, parts.left(uids)),
      // A search hides people who are chosen all the same, so the question names them.
      question: ({ uids: chosen }) => {
        const uids = parts.left(chosen);
        return uids.length ? counted(this.#say.remove_sure, uids.length, { names: namesText(found.rows, uids, this.#words), name: label }) : null;
      },
      save: parts.save,
      saved: (values, about, isMoved) => {
        if (!isMoved) this.#forget(id, removed);
        this.#actions.run(() => {}, about(text()), { stays: parts.done < parts.total });
      },
      left: (isMoved) => {
        if (!isMoved) this.#forget(id, removed); // else the address is another place's already
        return parts.done ? text() : null;
      },
    });
  }

  /** "Add 7", or "Add" while nobody is chosen. */
  #counted(label, { length }) { return length ? `${label} ${length}` : label; }

  /** The details of a student who is no longer in the class don't stay open. */
  #forget(id, uids) {
    if (this.#data.classId === id) this.#choose(id, uids);
  }

  /**
   * Somebody who is out already, such as by a try whose answer was lost, is as good as taken out now and doesn't stop the
   * others. The server says 404 for that, and for a class that is gone too, which does.
   */
  async #takeOut(id, uid) {
    try {
      await this.#actions.change((source) => source.removeLearner(id, uid));
    } catch (error) {
      if (error.status !== 404) throw error;
      const now = await this.#data.results(id, { fresh: true }).catch(() => null);
      if (!now || now.rows.some((row) => row.uid === uid)) throw error;
    }
  }
}
