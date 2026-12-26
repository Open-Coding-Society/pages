// One learner's summary, the same for both roles: in a teacher's details pane, and under the next mission on a
// student's Today. It has two parts, because the first is only what was assigned and the second is every mission.
import { counted, isFinished, neededText, showDue } from './assignment-words.js';
import { learnerCounts } from './class-results.js';
import { fill, lines, make, problem } from './dom.js';
import { SignedOutError } from './hub-data.js';
import { card, heading, listTable, loading, resultCell, text } from './progress-parts.js';
import { drawStarMap, findMission, missionTitle, topicGroups } from './star-map.js';

/**
 * Why the star map can have a better score than an assignment: an assignment counts only the runs since it was
 * assigned, and the stars count every run. '' when the two agree, or when there is nothing to compare.
 */
export function bestEver({ mission_id: id, status, score, best_score: best }, progress, words) {
  const ever = (progress?.modules ?? []).find(({ module }) => module === id)?.best_score ?? null;
  const since = best ?? score ?? null;
  if (ever === null || (since !== null && ever <= since)) return '';
  if (since !== null) return fill(words.summary.best_ever, { score: since, best: ever });
  return isFinished({ status }) ? '' : fill(words.summary.best_before, { best: ever });
}

export class LearnerSummary {
  #data;
  #words;
  #map;
  #baseurl;
  #turn = 0; // goes up when somebody else is shown, so an answer for the last one is dropped
  #places = []; // [assignment, element]: where its row says what bestEver() finds, once the progress is here

  element = make('div', { className: 'ocs__stack ocs__stack--wide vr-hub__summary' });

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
    this.#places = [];
    const missions = make('div', {}, loading(this.#words));
    this.element.replaceChildren(...[
      ...(learner.own ? this.#ownAssigned(learner) : [this.#lead(learner), this.#assigned(learner)]),
      this.#allMissions(learner, missions),
    ].filter(Boolean));
    return this.#fill(missions, learner, this.#turn);
  }

  clear() {
    this.#turn += 1;
    this.#places = [];
    this.element.replaceChildren();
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

  #assigned({ className, assignments }) {
    const words = this.#words.summary;
    const title = fill(words.assigned, { class: className });
    return make('section', { className: 'ocs__stack' }, heading('h3', title),
      assignments.length ? this.#table(title, assignments) : text(words.nothing_assigned));
  }

  /** What the reader still has to do, and what they finished folded under it. The next mission above isn't in either. */
  #ownAssigned({ assignments }) {
    const words = this.#words.summary;
    const [left, done] = [assignments.filter((one) => !isFinished(one)), assignments.filter(isFinished)];
    const finished = counted(words.own_finished, done.length);
    return [
      left.length ? card(heading('h2', words.own_left), this.#table(words.own_left, left, true)) : null,
      done.length ? make('details', { className: 'ocs__callout vr-hub__fold' }, make('summary', {}, finished), this.#table(finished, done, true)) : null,
    ];
  }

  #table(title, assignments, own = false) {
    const words = this.#words.summary;
    return listTable(title, [words.mission, words.result], assignments.map((assignment) => [
      this.#assignment(assignment, own),
      resultCell(assignment, this.#words, { own }),
    ]));
  }

  #assignment(assignment, own) {
    // The student's own rows are short: only a score that is still asked for, unless "Try again for 80" says it already.
    const said = assignment.status === 'below' && !assignment.overdue;
    const needed = !own || (assignment.min_score && !isFinished(assignment) && !said) ? neededText(assignment, this.#words) : null;
    const facts = [showDue(assignment.due_at, this.#words), needed, assignment.class_name].filter(Boolean);
    const place = make('div', {});
    this.#places.push([assignment, place]);
    return make('div', {},
      missionTitle(assignment.title, findMission(this.#map, assignment.mission_id)?.module.adventure, this.#baseurl),
      assignment.note ? make('p', { className: 'ocs__text' }, ...lines(assignment.note)) : null,
      ...facts.map(text),
      place);
  }

  #allMissions({ own, name }, missions) {
    const words = this.#words.summary;
    return make('section', { className: 'ocs__stack' }, heading(own ? 'h2' : 'h3', own ? words.own_all : words.all),
      text(own ? words.own_all_about : fill(words.all_about, { name })), missions);
  }

  async #fill(place, learner, turn) {
    let drawn;
    try {
      const progress = await this.#data.progress(learner.uid);
      const titles = await this.#titles(progress, learner.assignments);
      const groups = topicGroups(this.#map, progress, titles);
      drawn = drawStarMap({ groups, words: this.#words, baseurl: this.#baseurl, rule: this.#map?.stars, level: learner.own ? 'h3' : 'h4' });
      if (turn === this.#turn) this.#compare(progress);
    } catch (error) {
      if (error instanceof SignedOutError) return;
      drawn = problem(error.message, () => {
        place.replaceChildren(loading(this.#words));
        this.#fill(place, learner, turn);
      }, this.#words.status.try_again);
    }
    if (turn === this.#turn) place.replaceChildren(drawn);
  }

  /** Says so on each row whose learner did better before it was assigned. */
  #compare(progress) {
    this.#places.forEach(([assignment, place]) => {
      const about = bestEver(assignment, progress, this.#words);
      if (about) place.replaceChildren(text(about));
    });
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
