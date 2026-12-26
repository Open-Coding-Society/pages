// Assigning a mission, and changing or deleting an assignment. The adventures, Today, Students and the calendar all get
// their buttons here, so assigning is the same dialog everywhere.
import { PeoplePicker } from './admin-people.js';
import { toField } from './assignment-words.js';
import { columnTitles } from './class-results.js';
import { assignmentFrom, classLabel, dueInAWeek, firstMission, madeAssignment, missionGroups } from './classes-model.js';
import { button, fill, make } from './dom.js';

const NOTE_MAX = 280;

export class AssignmentEditor {
  #actions;
  #data;
  #words;
  #say;
  #breaks;

  /** `breaks` are the school's (js/due-weeks.js schoolBreaks): work isn't due on a day without school unless a teacher says so. */
  constructor({ actions, data, words, breaks = [] }) {
    this.#actions = actions;
    this.#breaks = breaks;
    this.#data = data;
    this.#words = words;
    this.#say = words.assign;
  }

  /** "Assign a mission", for the chosen class. */
  assignButton(look = 'accent fill') {
    return button(this.#say.button, look, (event) => this.#assign(event));
  }

  /** "Assign" on an adventure's card ({title, mission_ids}): its missions come first in the list. */
  adventureButton(adventure) {
    return button(this.#say.from_adventure, 'accent', (event) => this.#assign(event, adventure),
      fill(this.#say.from_adventure_about, { title: adventure.title }));
  }

  /** Edit and Delete for one assignment of a class's `results`. */
  editButtons(assignment, results) {
    // The same mission can be assigned twice, so a button says which one, as the columns in Students do.
    const { assignments } = results;
    const title = columnTitles(assignments, this.#words)[assignments.indexOf(assignment)];
    return make('div', { className: 'ocs__links ocs__links--tight' },
      button(this.#say.edit, 'small', () => this.#edit(assignment, title, results), title),
      button(this.#say.delete, 'small alert-red', (event) => this.#actions.once(event, `assignment/${assignment.id}`, {
        question: fill(this.#say.delete_sure, { title: this.#where(title, results) }),
        work: () => this.#actions.change((source) => source.deleteAssignment(assignment.id)),
        done: fill(this.#say.deleted, { title }),
      }), title));
  }

  /** An assignment's title with its class, and with that class's teacher when it is another one. */
  #where(title, { class: { id, name } }) {
    const { label, classId } = this.#actions.classes;
    return fill(this.#say.in_class, { title, name: classId === id ? label : name });
  }

  async #assign(event, adventure = null) {
    const { classId } = this.#data; // the class the dialog is about, whatever is chosen later
    if (classId === null) return; // one was just deleted, and the page is about to show another
    const found = await this.#actions.fetch(event, () => Promise.all([this.#data.catalog(), this.#data.results(classId), this.#data.classes()]));
    if (!found) return;
    const [{ missions }, { class: { name }, assignments, rows }, { classes }] = found;
    // Its name comes from the list, not from the class tools: they are for the class on the page, which can still be the last one.
    const label = classLabel(classes.find(({ id }) => id === classId) ?? { name }, this.#data.person.uid, this.#words);
    const groups = missionGroups(missions, adventure);
    const titles = new Map(missions.map(({ id, title }) => [id, title]));
    const first = firstMission(groups, assignments, adventure);
    const known = new Set(assignments.map(({ id }) => id));
    const add = this.#actions.maker((assignment, source) => source.addAssignment(classId, assignment),
      async (assignment) => madeAssignment((await this.#data.results(classId, { fresh: true })).assignments, known, assignment));
    await this.#actions.open({
      title: fill(this.#say.title, { name: label }),
      text: rows.length ? null : this.#say.nobody_yet,
      wide: true,
      fields: [
        { name: 'mission', label: this.#say.mission, value: first, options: first ? groups : [{ value: '', label: this.#say.choose_mission }, ...groups] },
        ...this.#fields(rows, { due_at: dueInAWeek(new Date(), this.#breaks) }),
      ],
      saveLabel: ({ who, learners }) => (who === 'some' && learners.length ? fill(this.#say.save_some, { count: learners.length }) : this.#say.save),
      save: (values) => add({ mission_id: values.mission, ...assignmentFrom(values, this.#words) }),
      saved: ({ mission }) => this.#actions.run(() => {}, fill(this.#say.assigned, { title: titles.get(mission), name })),
    });
  }

  #edit(assignment, title, results) {
    let changes;
    return this.#actions.open({
      title: fill(this.#say.edit_title, { title: this.#where(title, results) }),
      wide: true,
      fields: this.#fields(results.rows, assignment),
      save: async (values) => {
        changes = assignmentFrom(values, this.#words, { was: assignment });
        if (Object.keys(changes).length) await this.#actions.change((source) => source.editAssignment(assignment.id, changes));
      },
      saved: () => this.#actions.run(() => {}, fill(Object.keys(changes).length ? this.#say.saved : this.#say.unchanged, { title })),
    });
  }

  /** The fields a new and an edited assignment share. `rows` are the class's students. */
  #fields(rows, { note, min_score: needed, due_at: due, whole_class: whole, learners }) {
    const say = this.#say;
    const some = whole === false;
    const picker = new PeoplePicker({ name: 'vr-hub-assigned', people: rows, chosen: learners, empty: this.#words.classes.nobody, words: this.#words });
    picker.element.hidden = !some;
    return [
      { name: 'due', label: say.due, type: 'datetime-local', value: toField(due) },
      { name: 'minScore', label: say.score, hint: say.score_hint, type: 'number', min: 0, max: 100, value: needed ?? 0 },
      { name: 'note', label: say.note, value: note, lines: 2, maxLength: NOTE_MAX },
      {
        name: 'who', label: say.who, value: some ? 'some' : 'all', options: [{ value: 'all', label: say.whole_class }, { value: 'some', label: say.some }],
        onChange: (value) => { picker.element.hidden = value !== 'some'; },
      },
      { name: 'learners', control: picker },
    ];
  }
}
