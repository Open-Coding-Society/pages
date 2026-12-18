import { ShipModel } from './ship-model.js';
import { PulseLights } from './team-pulse.js';

// Team lights on a course room's TV (data/display_modules/pulse.yml, the scheduled layer). Spring's
// feed has an "andon" section ({teams: [{team, color, acknowledged}]}, AndonFeedSection) for a course
// room once one of its teams set a light today; while it does, this board shows every team: its name
// over its ocs__signal (the shape and the word), three across at the screen's row size, which a 1080p
// TV holds for nine teams. A larger course needs the denser ocs__grid--signals requested from the
// grammar. A TV is read by the whole room, so the board reads only team names and colours: never a
// reason or a person, whatever the feed carries.
//
// A light that changes flips its own row once (its shape crossfades in the grammar, its word flaps);
// the rows keep their places, so nothing else moves, and a red light makes no sound and never asks for
// another layer: the alert layer is for emergencies.
//
// A ship moment (docs/github-showcase.md, MOTION-DIRECTION 5.10): while Spring's "ship" section names a
// team whose merge showed within calls.github.ship-row-seconds, that team's row flaps to "SHIPPED · #42"
// (its signal takes the accent's live mark, its tile the accent tint) and the board's one now edge comes
// to the newest such row, travelling there when it was already on another. When Spring drops the team,
// the row flaps back to its light. Only those rows change: no title, no person, no layer change, no sound.
//
// The scheduled layer is shared: pairing (calls) fills it while the TV has no room. The board is a
// screen layer of its own inside it (ocs__screen-layer covers its parent), hidden while it doesn't want
// the screen, so it never touches what another module put there.

const TITLE_ID = 'display-pulse-title';
const SHIPPED_SIGNAL = 'ocs__signal ocs__signal--live';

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
  #rows = new Map(); // team name -> { tile, signal, word, color, look }
  #edge = null; // the board's now edge, in the newest shipped team's tile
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
    this.#drawRows(teams, ShipModel.shippedTeams(feed));
  }

  destroy() {
    this.#stopClock?.();
    this.#stopClock = null;
    this.#root.remove();
    this.#rows.clear();
    this.#edge = null;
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
    this.#grid = make('div', 'ocs__grid ocs__grid--card cols-3 ocs__grid--signals');
    this.#grid.setAttribute('role', 'list');
    this.#grid.setAttribute('aria-label', this.#words.lights ?? '');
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
  // otherwise only a tile whose colour changed, or that shipped, is touched, and its word flaps once.
  #drawRows(teams, shipped = new Map()) {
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
    teams.forEach(team => this.#paint(this.#rows.get(team.team), team.color ?? null, this.#shippedWord(shipped.get(team.team))));
    this.#placeEdge([...shipped.keys()].find(name => this.#rows.has(name) && this.#shippedWord(shipped.get(name)) !== null));
  }

  #shippedWord(row) {
    return row ? ShipModel.rowWord(row, this.#words) : null;
  }

  // A team's name over its signal. The word sits in its own span, so a flap's letters stay one line
  // inside the signal instead of each becoming a flex item.
  #tile(name) {
    const tile = make('div', 'ocs__grid-cell ocs__stack');
    tile.setAttribute('role', 'listitem');
    tile.dataset.team = name;
    const signal = make('p', PulseLights.className(null));
    const word = make('span');
    signal.appendChild(word);
    tile.append(make('b', '', name), signal);
    return { tile, signal, word, color: undefined, look: undefined };
  }

  // A row shows its light, or SHIPPED while its team's merge is on the feed; a light set meanwhile shows
  // once the moment is over. Under reduced motion a ship's change is just the new word, with no flap.
  #paint(row, color, shippedWord = null) {
    const look = shippedWord === null ? `light:${color}` : `ship:${shippedWord}`;
    row.color = color;
    if (row.look === look) return;
    const first = row.look === undefined;
    const ship = shippedWord !== null || row.look?.startsWith('ship:');
    row.look = look;
    row.signal.className = shippedWord === null ? PulseLights.className(color) : SHIPPED_SIGNAL;
    row.tile.classList.toggle('ocs__grid-cell--accent', shippedWord !== null);
    const word = shippedWord ?? PulseLights.word(color, this.#words);
    if (first || !this.#motion?.Flap || (ship && this.#motion?.Motion?.reduced)) row.word.textContent = word;
    else this.#motion.Flap.set(row.word, word, { unit: 'word', label: word });
  }

  // The one now edge: grown in the newest shipped row, travelling (the grammar's ocs-edge view
  // transition) when it moves from another row, and gone with the last moment.
  #placeEdge(name) {
    const target = name ? this.#rows.get(name).tile : null;
    const from = this.#edge?.parentNode ?? null;
    if (target === from) return;
    if (!target) {
      from?.classList.remove('ocs__grid-cell--edge');
      this.#edge?.remove();
      this.#edge = null;
      return;
    }
    if (!this.#edge) {
      this.#edge = make('i', 'ocs__board-edge');
      this.#edge.setAttribute('aria-hidden', 'true');
      target.classList.add('ocs__grid-cell--edge');
      target.insertBefore(this.#edge, target.firstChild);
      return;
    }
    const Motion = this.#motion?.Motion;
    const move = () => {
      from?.classList.remove('ocs__grid-cell--edge');
      target.classList.add('ocs__grid-cell--edge');
      if (Motion?.move) Motion.move(target, this.#edge, target.firstChild);
      else target.insertBefore(this.#edge, target.firstChild);
    };
    if (Motion?.transition) Motion.transition(move, { types: ['ocs-edge'] });
    else move();
  }

  static fill(template, values) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));
  }
}
