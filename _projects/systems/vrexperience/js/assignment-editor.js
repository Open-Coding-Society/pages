// Assigning a mission, and changing or deleting an assignment. The adventures, Today, Students and the calendar all get
// their buttons here, so assigning is the same dialog everywhere.
import { PeoplePicker } from './admin-people.js';
import { toField } from './assignment-words.js';
import { columnTitles } from './class-results.js';
import { assignmentFrom, dueInAWeek, firstMission, missionGroups } from './classes-model.js';
import { button, fill, make } from './dom.js';

const NOTE_MAX = 280;

export class AssignmentEditor {
  #actions;
  #data;
  #words;
  #say;

  constructor({ actions, data, words }) {
    this.#actions = actions;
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
    return make('div', { className: 'ocs__links' },
      button(this.#say.edit, 'accent', () => this.#edit(assignment, title, results), title),
      button(this.#say.delete, 'alert-red', () => {
        if (!window.confirm(fill(this.#say.delete_sure, { title }))) return;
        this.#actions.run(() => this.#actions.change((source) => source.deleteAssignment(assignment.id)), fill(this.#say.deleted, { title }));
      }, title));
  }

  async #assign(event, adventure = null) {
    const { classId } = this.#data; // the class the dialog is about, whatever is chosen later
    const found = await this.#actions.fetch(event, () => Promise.all([this.#data.catalog(), this.#data.results(classId)]));
    if (!found) return;
    const [{ missions }, { class: { name }, assignments, rows }] = found;
    const groups = missionGroups(missions, adventure);
    const titles = new Map(missions.map(({ id, title }) => [id, title]));
    await this.#actions.open({
      title: fill(this.#say.title, { name }),
      text: rows.length ? null : this.#say.nobody_yet,
      wide: true,
      fields: [
        { name: 'mission', label: this.#say.mission, options: groups, value: firstMission(groups, assignments) },
        ...this.#fields(rows, { due_at: dueInAWeek() }),
      ],
      saveLabel: this.#say.save,
      save: (values) => {
        const assignment = { mission_id: values.mission, ...assignmentFrom(values, this.#words) };
        return this.#actions.change((source) => source.addAssignment(classId, assignment));
      },
      saved: ({ mission }) => this.#actions.run(() => {}, fill(this.#say.assigned, { title: titles.get(mission), name })),
    });
  }

  #edit(assignment, title, { rows }) {
    return this.#actions.open({
      title: fill(this.#say.edit_title, { title }),
      wide: true,
      fields: this.#fields(rows, assignment),
      save: (values) => {
        const changes = assignmentFrom(values, this.#words, { was: assignment });
        return this.#actions.change((source) => source.editAssignment(assignment.id, changes));
      },
      saved: () => this.#actions.run(() => {}, fill(this.#say.saved, { title })),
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
