import { TeamDates } from './team-records.js';

// The Team Room's Last call: the newest [[call:ended|…]] record as an ocs__readout (when, how long,
// how many) with who was in it and, when a mentor hour posted them, a link to its minutes in
// Messages. On a phone it folds into Now (team-now.js draws render() there) while no call is live.
// A newer call that ends while the page is open turns the values over (MOTION 5.9); the first
// draw is still.

const BLANK = '\u00a0'; // a non-breaking space: a line's height with nothing on it

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

/** Last call: TeamLastCall.mount(slot, context) gives { update(state), destroy() }. */
export class TeamLastCall {
  #slot;
  #context;
  #shown = null; // the values on the page, by term, once a readout is drawn
  #key = null; // which call they belong to

  constructor(slot, context) {
    this.#slot = slot;
    this.#context = context;
  }

  static mount(slot, context) {
    return new TeamLastCall(slot, context);
  }

  // The readout's size with nothing in it: its three figures, every term and value blank.
  static #placeholder() {
    const skeleton = make('div', 'ocs__skeleton');
    skeleton.setAttribute('aria-hidden', 'true');
    const readout = make('dl', 'ocs__readout');
    for (let index = 0; index < 3; index += 1) {
      const item = make('div', 'ocs__readout-item');
      item.append(make('dt', '', BLANK), make('dd', '', BLANK));
      readout.appendChild(item);
    }
    skeleton.appendChild(readout);
    return skeleton;
  }

  /** The newest ended call and its minutes, or null. */
  static find(records) {
    const entry = records?.lastEnded?.() ?? null;
    return entry ? { entry, minutes: records.minutesFor(entry) } : null;
  }

  /** The readout's values: when it was, how long it ran, how many were in it, and their names. */
  static values({ entry }, { texts = {}, RecordMarkers, now, locale, timeZone }) {
    const { startedAt, endedAt, people, more } = entry.record.call;
    return {
      when: TeamDates.dayLabel(entry.at, { now: now(), locale, timeZone, words: texts }),
      length: RecordMarkers.duration(startedAt, endedAt),
      people: String(people.length + more),
      names: RecordMarkers.names(people, more),
    };
  }

  /** The readout as nodes: the figures, the names, and the minutes link when there are minutes. */
  static render(found, context) {
    const { texts = {}, baseurl = '', group } = context;
    const values = TeamLastCall.values(found, context);
    const readout = make('dl', 'ocs__readout');
    [['when', texts.when], ['length', texts.length], ['people', texts.people]].forEach(([key, term]) => {
      const item = make('div', 'ocs__readout-item');
      const value = make('dd', '', values[key]);
      value.dataset.value = key;
      item.append(make('dt', '', term ?? key), value);
      readout.appendChild(item);
    });
    const nodes = [readout];
    if (values.names) nodes.push(make('p', 'ocs__text', values.names));
    if (found.minutes?.id) {
      const links = make('div', 'ocs__links');
      const link = make('a', 'ocs__btn small', texts.minutes ?? '');
      link.setAttribute('href', `${baseurl}/dm?group=${encodeURIComponent(group.id)}&message=${encodeURIComponent(found.minutes.id)}`);
      links.appendChild(link);
      nodes.push(links);
    }
    return nodes;
  }

  update(state = {}) {
    const loading = state.records === null || state.records === undefined;
    const found = loading || state.records === false ? null : TeamLastCall.find(state.records);
    // On a phone Now carries it. With no call to show (none yet, or the records couldn't be read) the
    // band steps aside: the timeline says which, once, with Try again.
    this.#context.hide(state.phone === true || (!loading && !found));
    if (loading) {
      if (this.#shown === null && !this.#slot.firstChild) this.#slot.replaceChildren(TeamLastCall.#placeholder());
      return;
    }
    if (!found) {
      this.#slot.replaceChildren();
      this.#shown = null;
      this.#key = null;
      return;
    }
    if (this.#shown !== null && this.#key !== found.entry.key) {
      this.#turnOver(found);
      return;
    }
    if (this.#key === found.entry.key) return;
    this.#draw(found);
  }

  destroy() {
    this.#slot.replaceChildren();
  }

  #draw(found) {
    this.#slot.replaceChildren(...TeamLastCall.render(found, this.#context));
    this.#key = found.entry.key;
    this.#shown = TeamLastCall.values(found, this.#context);
  }

  // A newer call ended: the figures that changed turn over; the names and minutes are redrawn.
  #turnOver(found) {
    const before = this.#shown;
    this.#draw(found);
    const after = this.#shown;
    const { Flap } = this.#context.motion;
    this.#slot.querySelectorAll('dd').forEach(dd => {
      const key = dd.dataset.value;
      if (before[key] !== after[key]) Flap.set(dd, after[key]);
    });
  }
}
