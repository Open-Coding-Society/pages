// The Adventures tab. Jekyll draws the cards, one per post, and they stay as they are: this adds one line to each for
// someone signed in. A student sees how many of the adventure's missions they finished, a teacher how many of the
// chosen class finished what they were assigned from it, and a button that assigns one of its missions.
import { counted, isFinished } from './assignment-words.js';
import { fill, make, problem } from './dom.js';
import { visitorOf } from './hub-router.js';

/** How many of these missions a learner has finished, from their progress. */
export function missionsDone(missionIds, { modules }) {
  const done = new Set(modules.filter(({ completed }) => completed).map(({ module }) => module));
  return missionIds.filter((id) => done.has(id)).length;
}

/**
 * How many students finished everything they were assigned from these missions, and how many were assigned any.
 * Accounts that are switched off are left out, as everywhere in the hub (js/class-results.js): they can't play.
 */
export function studentsDone(missionIds, { assignments, rows }) {
  const ours = new Set(assignments.filter((assignment) => missionIds.includes(assignment.mission_id)).map(({ id }) => id));
  const given = rows.filter(({ active }) => active !== false)
    .map(({ results }) => results.filter((result) => ours.has(result.assignment_id)))
    .filter((results) => results.length);
  return { done: given.filter((results) => results.every(isFinished)).length, total: given.length };
}

/** The cards on the page with the adventure each one opens. A post without mission ids has nothing to count. */
function cardsOf(catalog, adventures) {
  const byUrl = new Map(adventures.map((adventure) => [adventure.url, adventure]));
  return [...catalog.querySelectorAll('h3')]
    .map((title) => ({ link: title.querySelector('a'), card: title.closest('.ocs__grid-cell') }))
    .map(({ link, card }) => ({ card, adventure: byUrl.get(link?.getAttribute('href')) }))
    .filter(({ card, adventure }) => card && adventure?.mission_ids.length);
}

/**
 * Puts the number of missions on each card, for everybody. The page's starter script does it once, and AdventuresView
 * hides a number while its card has a count of the visitor's own, which says it too.
 */
export function showMissionCounts({ catalog, adventures, words }) {
  cardsOf(catalog, adventures).forEach(({ card, adventure }) => {
    card.append(make('p', { className: 'ocs__text', 'data-missions': '' }, counted(words.adventures.missions, adventure.mission_ids.length)));
  });
}

export class AdventuresView {
  #data;
  #words;
  #tryAgain;
  #adventures;
  #actions;
  #notice = make('div', {}); // over the cards, when the counts can't be loaded
  #added = [];
  #turn = 0;

  /** @param {Element} options.catalog holds the cards; `adventures` is [{url, title, mission_ids}] from the page. */
  constructor({ data, words, catalog, adventures, actions = null }) {
    this.#data = data;
    this.#words = words.adventures;
    this.#tryAgain = words.status.try_again;
    this.#adventures = adventures;
    this.#actions = actions; // js/hub-actions.js, only for a teacher
    this.element = catalog;
  }

  async show() {
    this.#turn += 1;
    const turn = this.#turn;
    let line;
    try {
      line = await this.#counter();
    } catch (error) {
      if (turn !== this.#turn) return; // also when they signed out while we asked
      this.clear();
      this.#notice.replaceChildren(problem(this.#words.counts_failed, () => {
        this.element.tabIndex = -1; // the button is about to go, so focus goes to what it was for
        this.element.focus();
        this.show();
      }, this.#tryAgain));
      this.element.insertBefore(this.#notice, this.element.firstChild);
      return;
    }
    if (turn !== this.#turn) return;
    this.clear();
    if (line) this.#cards().forEach(({ card, adventure }) => this.#addTo(card, adventure, line(adventure.mission_ids)));
  }

  /** Takes every count off the cards. */
  clear() {
    this.#turn += 1;
    this.#added.forEach((element) => element.remove());
    this.#added = [];
    this.element.querySelectorAll('[data-missions]').forEach((missions) => { missions.hidden = false; });
    this.#notice.remove();
  }

  /** What to say about an adventure's missions to whoever is signed in, as a function, or null for nobody. */
  async #counter() {
    const words = this.#words;
    const { person, classId } = this.#data;
    const visitor = visitorOf(person);
    if (visitor === 'student') {
      const progress = await this.#data.progress(person.uid);
      return (missionIds) => {
        const [done, total] = [missionsDone(missionIds, progress), missionIds.length];
        const all = done === total;
        return { text: fill(all ? words.student_all : words.student_done, { done, total }), good: all };
      };
    }
    if (visitor !== 'teacher' || classId === null || classId === undefined) return null;
    const results = await this.#data.results(classId);
    return (missionIds) => {
      const { done, total } = studentsDone(missionIds, results);
      const assigned = results.assignments.some(({ mission_id: id }) => missionIds.includes(id));
      const text = (total && words.class_done) || (assigned ? words.class_nobody : words.class_none);
      return { text: fill(text, { done, total, class: results.class.name }), good: total > 0 && done === total };
    };
  }

  #cards() { return cardsOf(this.element, this.#adventures); }

  #addTo(card, adventure, { text, good }) {
    const foot = make('div', { className: 'ocs__links' },
      make('b', { className: `ocs__status-pill ocs__status-pill--wrap ocs__status-pill--${good ? 'good' : 'neutral'}` }, text),
      this.#actions?.assignments.adventureButton(adventure));
    card.append(foot);
    const missions = card.querySelector('[data-missions]');
    if (missions) missions.hidden = true;
    this.#added.push(foot);
  }
}
