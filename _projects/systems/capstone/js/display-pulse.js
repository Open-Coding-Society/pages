import { PulseLights } from './team-pulse.js';

// Team lights on a course room's TV (data/display_modules/pulse.yml, the scheduled layer). Spring's
// feed has an "andon" section ({teams: [{team, color, acknowledged}]}, AndonFeedSection) for a course
// room once one of its teams set a light today; while it does, this board shows every team by name, by
// the ocs__signal's shape and by its word, at the screen's row size. A TV is read by the whole room, so
// the board reads only team names and colours: never a reason or a person, whatever the feed carries.
//
// A light that changes flips its own row once (its shape crossfades in the grammar, its word flaps);
// the rows keep their places, so nothing else moves, and a red light makes no sound and never asks for
// another layer: the alert layer is for emergencies.
//
// The scheduled layer is shared: pairing (calls) fills it while the TV has no room. The board is a
// screen layer of its own inside it (ocs__screen-layer covers its parent), hidden while it doesn't want
// the screen, so it never touches what another module put there.

const TITLE_ID = 'display-pulse-title';

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

/** DisplayPulse.mount(layer, context) gives { wants(feed), update(feed), destroy() }. */
export class DisplayPulse {
  #layer;
  #words;
  #motion;
  #clock;
  #root;
  #title;
  #time;
  #grid;
  #rows = new Map(); // team name -> { tile, word, color }
  #order = '';
  #stopClock;

  constructor(layer, { text = {}, motion = null, clock }) {
    this.#layer = layer;
    this.#words = text;
    this.#motion = motion;
    this.#clock = clock;
    this.#build();
    this.#stopClock = clock?.onMinute?.(() => this.#drawClock()) ?? null;
    this.#drawClock();
  }

  static mount(layer, context) {
    const pulse = new DisplayPulse(layer, context);
    return { wants: feed => DisplayPulse.teams(feed) !== null, update: feed => pulse.update(feed), destroy: () => pulse.destroy() };
  }

  /** The teams of a paired room's feed, or null when it has none (no light set in the course today). */
  static teams(feed) {
    if (feed?.kind !== 'paired') return null;
    const teams = feed.sections?.andon?.teams;
    if (!Array.isArray(teams)) return null;
    const named = teams.filter(team => typeof team?.team === 'string' && team.team);
    return named.length ? named : null;
  }

  update(feed) {
    const teams = DisplayPulse.teams(feed);
    this.#root.hidden = teams === null;
    if (!teams) return;
    const course = feed.sections?.tv?.course ?? feed.room?.name ?? '';
    const title = course ? DisplayPulse.fill(this.#words.title, { course }) : (this.#words.lights ?? '');
    if (this.#title.textContent !== title) this.#title.textContent = title;
    this.#drawRows(teams);
  }

  destroy() {
    this.#stopClock?.();
    this.#stopClock = null;
    this.#root.remove();
    this.#rows.clear();
  }

  #build() {
    this.#root = make('section', 'ocs__screen-layer ocs__screen');
    this.#root.dataset.pulseBoard = '';
    this.#root.setAttribute('aria-labelledby', TITLE_ID);
    this.#root.hidden = true;
    const header = make('div', 'ocs__card-header');
    this.#title = make('h2', 'ocs__section-title');
    this.#title.id = TITLE_ID;
    this.#time = make('time', 'ocs__clock');
    header.append(this.#title, this.#time);
    this.#grid = make('div', 'ocs__grid ocs__grid--card');
    this.#root.append(header, this.#grid);
    this.#layer.appendChild(this.#root);
  }

  #drawClock() {
    if (!this.#clock) return;
    const now = this.#clock.now();
    this.#time.textContent = this.#clock.time(now);
    this.#time.setAttribute('datetime', new Date(now).toISOString());
  }

  // Each team keeps its tile. A new set of teams (a team added to the course) is laid out again, still;
  // otherwise only a tile whose colour changed is touched, and its word flaps once.
  #drawRows(teams) {
    const order = JSON.stringify(teams.map(team => team.team));
    if (order !== this.#order) {
      this.#order = order;
      const kept = new Map(this.#rows);
      this.#rows.clear();
      this.#grid.replaceChildren(...teams.map(team => {
        const row = kept.get(team.team) ?? this.#tile(team.team);
        this.#rows.set(team.team, row);
        return row.tile;
      }));
    }
    teams.forEach(team => this.#paint(this.#rows.get(team.team), team.color ?? null));
  }

  #tile(name) {
    const tile = make('p', PulseLights.className(null));
    tile.dataset.team = name;
    const word = make('b');
    tile.append(make('b', '', name), document.createTextNode(' '), word);
    return { tile, word, color: undefined };
  }

  #paint(row, color) {
    if (row.color === color) return;
    const first = row.color === undefined;
    row.color = color;
    row.tile.className = PulseLights.className(color);
    const word = PulseLights.word(color, this.#words);
    if (first || !this.#motion?.Flap) row.word.textContent = word;
    else this.#motion.Flap.set(row.word, word, { unit: 'word', label: word });
  }

  static fill(template, values) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));
  }
}
