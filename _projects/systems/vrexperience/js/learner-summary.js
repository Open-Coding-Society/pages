// One learner's summary, the same for both roles: in a teacher's details pane, and under the next mission on a
// student's Today. It has two parts, because the first is only what was assigned and the second is every mission.
import { counted, neededText, showDue } from './assignment-words.js';
import { learnerCounts } from './class-results.js';
import { fill, lines, make, problem } from './dom.js';
import { SignedOutError } from './hub-data.js';
import { card, heading, listTable, loading, resultCell, text } from './progress-parts.js';
import { drawStarMap, topicGroups } from './star-map.js';

export class LearnerSummary {
  #data;
  #words;
  #map;
  #baseurl;
  #turn = 0; // goes up when somebody else is shown, so an answer for the last one is dropped

  element = make('div', { className: 'ocs__stack ocs__stack--wide' });

  constructor({ data, words, map = null, baseurl = '' }) {
    this.#data = data;
    this.#words = words;
    this.#map = map;
    this.#baseurl = baseurl;
  }

  /**
   * @param {object} learner
   * @param {string} learner.uid whose missions to ask for
   * @param {string} learner.name
   * @param {?string} [learner.className] the class the assignments are from. A student's own can be from several
   * @param {object[]} learner.assignments in order, each with its result (assignmentsOf(), or GET /api/vr/assignments)
   * @param {boolean} [learner.own] the learner is the one reading it
   * @param {boolean} [learner.active] false when the account is switched off
   */
  show(learner) {
    this.#turn += 1;
    const missions = make('div', {}, loading(this.#words));
    this.element.replaceChildren(...[
      learner.own ? null : this.#lead(learner),
      this.#assigned(learner),
      this.#allMissions(learner, missions),
    ].filter(Boolean));
    return this.#fill(missions, learner, this.#turn);
  }

  clear() {
    this.#turn += 1;
    this.element.replaceChildren();
  }

  // On its own surface in a student's one column. The details pane is a surface already.
  #part({ own }, ...children) {
    return own ? card(...children) : make('section', { className: 'ocs__stack' }, ...children);
  }

  #lead({ name, className, assignments, active }) {
    const words = this.#words.summary;
    const { given, finished, overdue, low } = learnerCounts(assignments);
    const first = given ? fill(words.lead, { name, finished, given, class: className }) : fill(words.lead_nothing, { name, class: className });
    return make('p', {}, [
      first,
      overdue ? counted(words.overdue, overdue) : null,
      low ? counted(words.low, low) : null,
      active === false ? words.inactive : null,
    ].filter(Boolean).join(' '));
  }

  #assigned(learner) {
    const words = this.#words.summary;
    const { own, className, assignments } = learner;
    if (own && !assignments.length) return null; // the next mission above has said it all
    const title = own ? words.own_assigned : fill(words.assigned, { class: className });
    return this.#part(learner, heading(own ? 'h2' : 'h3', title), assignments.length
      ? listTable(title, [words.mission, words.result], assignments.map((assignment) => this.#assignment(assignment)))
      : text(words.nothing_assigned));
  }

  #assignment(assignment) {
    const about = [showDue(assignment.due_at, this.#words), neededText(assignment, this.#words), assignment.class_name].filter(Boolean);
    const mission = make('div', {}, make('strong', {}, assignment.title));
    if (assignment.note) mission.append(make('br'), ...lines(assignment.note));
    about.forEach((part) => mission.append(make('br'), make('small', {}, part)));
    return [mission, resultCell(assignment, this.#words)];
  }

  #allMissions(learner, missions) {
    const words = this.#words.summary;
    return this.#part(learner, heading(learner.own ? 'h2' : 'h3', learner.own ? words.own_all : words.all),
      text(learner.own ? words.own_all_about : fill(words.all_about, { name: learner.name })), missions);
  }

  async #fill(place, learner, turn) {
    let drawn;
    try {
      const progress = await this.#data.progress(learner.uid);
      const titles = await this.#titles(progress, learner.assignments);
      const groups = topicGroups(this.#map, progress, titles);
      drawn = drawStarMap({ groups, words: this.#words, baseurl: this.#baseurl, rule: this.#map?.stars });
    } catch (error) {
      if (error instanceof SignedOutError) return;
      drawn = problem(error.message, () => {
        place.replaceChildren(loading(this.#words));
        this.#fill(place, learner, turn);
      }, this.#words.status.try_again);
    }
    if (turn === this.#turn) place.replaceChildren(drawn);
  }

  /** Titles by id for missions the map doesn't know. The mission list is only asked for when one is missing. */
  async #titles(progress, assignments) {
    const known = Object.fromEntries(assignments.map(({ mission_id: id, title }) => [id, title]));
    const onMap = new Set((this.#map?.modules ?? []).flatMap(({ missions }) => (missions ?? []).map(({ id }) => id)));
    if (progress.modules.every(({ module }) => onMap.has(module) || module in known)) return known;
    try {
      const { missions } = await this.#data.catalog();
      return { ...Object.fromEntries(missions.map(({ id, title }) => [id, title])), ...known };
    } catch (error) {
      if (error instanceof SignedOutError) throw error;
      return known; // a mission without a title shows its id
    }
  }
}
