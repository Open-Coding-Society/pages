// A student's Today: the one mission to play next and how to play it, then the rest of their work and their star map.
// Late and overdue are vr-backend's `overdue`. The computer's clock is never asked.
import { isFinished, neededText, showDue } from './assignment-words.js';
import { dueOrder } from './class-results.js';
import { fill, lines, make, problem } from './dom.js';
import { SignedOutError } from './hub-data.js';
import { LearnerSummary } from './learner-summary.js';
import { card, heading, loading, siteHref, statusPill, text } from './progress-parts.js';
import { findMission } from './star-map.js';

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

export class StudentToday {
  #data;
  #words;
  #map;
  #baseurl;
  #summary;
  #turn = 0;

  element = make('div', { className: 'ocs__stack ocs__stack--wide' });

  constructor({ data, words, map = null, baseurl = '' }) {
    this.#data = data;
    this.#words = words;
    this.#map = map;
    this.#baseurl = baseurl;
    this.#summary = new LearnerSummary({ data, words, map, baseurl });
  }

  async show() {
    this.#turn += 1;
    const turn = this.#turn;
    this.element.replaceChildren(loading(this.#words));
    try {
      const { assignments } = await this.#data.mine();
      if (turn !== this.#turn) return;
      const next = nextAssignment(assignments);
      const { uid, name } = this.#data.person;
      const first = make('div', {}, next ? this.#assigned(next) : loading(this.#words));
      this.element.replaceChildren(text(fill(this.#words.today.hello, { name })), first, this.#howToPlay(), this.#summary.element);
      this.#summary.show({ uid, name, own: true, assignments: inOrder(assignments).filter((assignment) => assignment !== next) });
      if (next) return;
      const mission = missionToTry(this.#map, await this.#progress(uid));
      if (turn === this.#turn) first.replaceChildren(this.#nothingToDo(assignments.length > 0, mission));
    } catch (error) {
      if (turn !== this.#turn || error instanceof SignedOutError) return;
      this.element.replaceChildren(problem(error.message, () => this.show(), this.#words.status.try_again));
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

  #assigned(assignment) {
    const words = this.#words.today;
    const facts = [showDue(assignment.due_at, this.#words), neededText(assignment, this.#words), assignment.class_name].filter(Boolean);
    return card(
      heading('h2', words.next),
      this.#title(assignment.title),
      make('p', {}, statusPill(assignment, this.#words)),
      text(facts.join(' · ')),
      this.#encouragement(assignment),
      assignment.note ? make('div', { className: 'ocs__callout' }, make('strong', {}, words.note), make('br'), ...lines(assignment.note)) : null,
      this.#reading(assignment.mission_id),
    );
  }

  #title(title) {
    return make('p', { className: 'ocs__lead' }, make('strong', {}, title));
  }

  #encouragement({ status, overdue, score, min_score: needed }) {
    const words = this.#words.today;
    const parts = [];
    if (overdue) parts.push(words.still_open);
    if (status === 'below' && score !== null && score !== undefined) parts.push(fill(words.play_again, { score, needed }));
    if (status === 'started') parts.push(words.started);
    return parts.length ? make('p', {}, parts.join(' ')) : null;
  }

  /** Nothing is left to do: say so, and offer a mission when there is one to offer. */
  #nothingToDo(hadWork, mission) {
    const words = this.#words.today;
    return card(
      heading('h2', words.next),
      make('p', {}, hadWork ? words.all_done : words.nothing_assigned),
      mission ? text(words.try_this) : make('p', {}, make('a', { href: '#adventures' }, words.see_adventures)),
      mission ? this.#title(mission.title) : null,
      mission ? this.#reading(mission.id) : null,
    );
  }

  /** What to read before playing: the adventure about this mission, and the lesson for its topic. */
  #reading(missionId) {
    const words = this.#words.today;
    const { module, topic } = findMission(this.#map, missionId) ?? {};
    const link = (url, title, look) => make('a', { className: `ocs__btn ${look}`.trim(), href: siteHref(this.#baseurl, url) }, title);
    const links = [
      module?.adventure ? link(module.adventure, words.read_adventure, 'accent') : null,
      topic?.lesson ? link(topic.lesson.url, fill(words.read_lesson, { lesson: topic.lesson.title }), '') : null,
    ].filter(Boolean);
    return links.length ? make('div', { className: 'ocs__links' }, ...links) : null;
  }

  #howToPlay() {
    const { how_to_play: how, today } = this.#words;
    return card(heading('h2', how.title), text(today.played_on),
      make('ol', {}, ...how.steps.map((step) => make('li', {}, step))),
      make('p', {}, make('a', { href: siteHref(this.#baseurl, how.more.url) }, how.more.title)), text(how.devices));
  }
}
