// A student's Today, like a game's mission board: the one mission to play next with its picture and stars, how to play
// folded under it, then the rest of their work and their star map.
// Late and overdue are vr-backend's `overdue`. The computer's clock is never asked.
import { isFinished, neededText, showDue } from './assignment-words.js';
import { dueOrder } from './class-results.js';
import { fill, lines, make, problem } from './dom.js';
import { SignedOutError } from './hub-data.js';
import { bestEver, LearnerSummary } from './learner-summary.js';
import { loading, PANEL, siteHref, STACK, statusPills, text, trying } from './progress-parts.js';
import { findMission, starMarks, starsFor } from './star-map.js';

/** Unfinished work first: overdue, then the soonest due, then no due date. Finished work after it. */
export function inOrder(assignments) {
  const rank = (assignment) => (isFinished(assignment) ? 2 : assignment.overdue ? 0 : 1);
  return [...assignments].sort((a, b) => rank(a) - rank(b) || dueOrder(a) - dueOrder(b));
}

/** The one assignment to play next, or null when everything assigned is finished. */
export const nextAssignment = (assignments) => inOrder(assignments).find((assignment) => !isFinished(assignment)) ?? null;

/** A mission from the map to try when nothing is left to do: the first never tried, else the first not finished. */
export function missionToTry(map, progress) {
  const played = new Map((progress?.modules ?? []).map((line) => [line.module, line]));
  const missions = (map?.modules ?? []).flatMap((module) => module.missions ?? []);
  return missions.find(({ id }) => !played.has(id)) ?? missions.find(({ id }) => !played.get(id).completed) ?? null;
}

/** The class of an assignment only matters to a student who is in more than one. */
function withoutOnlyClass(assignments) {
  const classes = new Set(assignments.map(({ class_name: name }) => name));
  return classes.size > 1 ? assignments : assignments.map((assignment) => ({ ...assignment, class_name: null }));
}

export class StudentToday {
  #data;
  #words;
  #map;
  #baseurl;
  #adventures;
  #summary;
  #how;
  #turn = 0;

  element = make('div', { className: `${STACK} ocs__stack--wide` });

  /** `adventures` is [{url, title, mission_ids, image, image_alt}] from the page, for the mission's picture. */
  constructor({ data, words, map = null, baseurl = '', adventures = [] }) {
    this.#data = data;
    this.#words = words;
    this.#map = map;
    this.#baseurl = baseurl;
    this.#adventures = adventures;
    this.#summary = new LearnerSummary({ data, words, map, baseurl });
    this.#how = this.#howToPlay(); // one element, so it stays open when Today is drawn again
  }

  async show() {
    this.#turn += 1;
    const turn = this.#turn;
    this.element.replaceChildren(loading(this.#words));
    try {
      const { assignments } = await this.#data.mine();
      if (turn !== this.#turn) return;
      const work = inOrder(withoutOnlyClass(assignments));
      const next = nextAssignment(work);
      const { uid, name } = this.#data.person;
      const stars = make('div', { className: `${STACK} ocs__stack--tight` }); // filled when the progress is here
      const board = make('div', {}, next ? this.#assigned(next, name, stars) : loading(this.#words));
      this.element.replaceChildren(board, this.#how, this.#summary.element);
      this.#summary.show({ uid, name, own: true, assignments: work.filter((assignment) => assignment !== next) });
      const progress = await this.#progress(uid);
      if (turn !== this.#turn) return;
      if (next) stars.replaceChildren(...this.#starsSoFar(next.mission_id, progress), ...this.#lines(bestEver(next, progress, this.#words)));
      else board.replaceChildren(this.#nothingToDo(name, work.length > 0, progress));
    } catch (error) {
      if (turn !== this.#turn || error instanceof SignedOutError) return;
      this.element.replaceChildren(problem(error.message, trying(this.element, () => this.show()), this.#words.status.try_again));
    }
  }

  clear() {
    this.#turn += 1;
    this.#summary.clear();
    this.element.replaceChildren();
  }

  /** The progress answer, or null when it can't be had: the star map below says so and has the button to try again. */
  async #progress(uid) {
    try {
      return await this.#data.progress(uid);
    } catch (error) {
      if (error instanceof SignedOutError) throw error;
      return null;
    }
  }

  // --- the board -----------------------------------------------------------------------------------------------------

  /** What to do on one side and the picture on the other, or under it on a phone. `kicker` is the small line over the title. */
  #board(kicker, title, missionId, ...about) {
    const mission = make('div', { className: `${STACK} ocs__stack--tight` },
      make('p', { className: 'ocs__section-title' }, kicker),
      make('h2', { className: 'ocs__section-title ocs__section-title--page' }, title),
      ...about);
    const picture = this.#picture(missionId);
    return make('section', { className: `${STACK} ${PANEL}` },
      picture ? make('div', { className: 'ocs__split' }, mission, picture) : mission);
  }

  /** The game, in the picture of the adventure this mission is in. With no mission, the first adventure's. */
  #picture(missionId) {
    const pictured = this.#adventures.filter(({ image }) => image);
    const adventure = pictured.find(({ mission_ids: ids }) => ids.includes(missionId)) ?? pictured[0];
    if (!adventure) return null;
    const alt = adventure.image_alt ?? fill(this.#words.adventures.picture, { title: adventure.title });
    // The plain box is what the split stretches, so the frame keeps the picture's shape. Its size is the shape to keep free while it loads.
    return make('div', {}, make('div', { className: 'ocs__image-frame ocs__image-frame--cover' },
      make('img', { src: adventure.image, alt, width: 16, height: 9 })));
  }

  #assigned(assignment, name, stars) {
    const words = this.#words.today;
    return this.#board(fill(words.next, { name }), assignment.title, assignment.mission_id,
      make('div', { className: 'ocs__links' }, statusPills(assignment, this.#words, { own: true }), make('strong', {}, showDue(assignment.due_at, this.#words))),
      ...this.#lines(neededText(assignment, this.#words), assignment.class_name),
      this.#links(assignment.mission_id), // before what can be long, so a phone's first screen has it
      stars, // after the buttons: they come late, and a button mustn't move under a finger
      ...this.#lines(this.#encouragement(assignment)),
      assignment.note ? make('div', { className: 'ocs__callout' }, make('strong', {}, words.note), ' ', ...lines(assignment.note)) : null);
  }

  /** A paragraph for each of these that says something. */
  #lines(...said) { return said.filter(Boolean).map(text); }

  #encouragement({ status, overdue, score, min_score: needed }) {
    const words = this.#words.today;
    const parts = [];
    if (overdue) parts.push(words.still_open);
    if (status === 'below' && score !== null && score !== undefined) parts.push(fill(words.play_again, { score, needed }));
    if (status === 'started') parts.push(words.started);
    return parts.join(' ');
  }

  /** The mission's stars from every run, and how to get the next one. Nothing without the progress or a star rule. */
  #starsSoFar(missionId, progress) {
    const rule = this.#map?.stars;
    if (!progress || !rule) return [];
    const stars = starsFor(progress.modules.find(({ module }) => module === missionId), rule);
    return [make('div', { className: 'ocs__links' }, starMarks(stars, this.#words), fill(this.#words.today.star_goals[stars], rule))];
  }

  /** Nothing is left to do: a win, or an invitation, with a mission to try when there is one to offer. */
  #nothingToDo(name, hadWork, progress) {
    const words = this.#words.today;
    const { kicker, title, about } = hadWork ? words.all_done : words.nothing_assigned;
    const mission = missionToTry(this.#map, progress);
    return this.#board(fill(kicker, { name }), title, mission?.id, text(about), ...(mission ? [
      text(words.try_this),
      make('h3', { className: 'ocs__hub-card-title' }, mission.title),
      ...this.#starsSoFar(mission.id, progress),
    ] : []), this.#links(mission?.id, true));
  }

  /** The adventure to read first is the one filled button. The lesson for the topic is a link, where there is one. */
  #links(missionId, more = false) {
    const words = this.#words.today;
    const { module, topic } = findMission(this.#map, missionId) ?? {};
    const button = (href, title, look) => make('a', { className: `ocs__btn accent ${look}`.trim(), href }, title);
    const links = [
      module?.adventure ? button(siteHref(this.#baseurl, module.adventure), words.read_adventure, 'fill') : null,
      more ? button('#adventures', words.see_adventures, module?.adventure ? '' : 'fill') : null,
      topic?.lesson ? make('a', { href: siteHref(this.#baseurl, topic.lesson.url) }, fill(words.read_lesson, { lesson: topic.lesson.title })) : null,
    ].filter(Boolean);
    return links.length ? make('div', { className: 'ocs__links' }, ...links) : null;
  }

  /** The same as in pages/hub.md, which has it for people who are signed out. */
  #howToPlay() {
    const how = this.#words.how_to_play;
    return make('details', { className: `ocs__fold ${PANEL}` },
      make('summary', {}, how.title),
      make('div', { className: `${STACK} ocs__stack--tight` },
        make('ol', {}, ...how.steps.map((step) => make('li', {}, step))),
        ...this.#lines(how.headset, how.devices),
        make('p', {}, make('a', { href: siteHref(this.#baseurl, how.more.url) }, how.more.title))));
  }
}
