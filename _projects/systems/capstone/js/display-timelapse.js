import { TimelapseModel } from './timelapse-model.js';

// Built in public on a classroom TV (data/display_modules/timelapse.yml; docs/github-showcase.md). While
// a teacher has it on, Spring's feed carries the "timelapse" section; the idle board shows for
// board_seconds, then one team's slide for slide_seconds, each team in turn. The turns follow the
// server's clock (the host's beat), so every TV in a room shows the same team at the same moment. A slide
// is a screen of its own in the scheduled layer, drawn when its turn comes, so it lies over whatever board
// the layer shows (the pulse board, the event schedule) for its slot; that board is on top again after.
//
// A slide is the course, the team's name and its commits week by week (ocs__columns): it comes in over the
// board, then the bars land left to right in one move, the totals (an ocs__readout) flap once as the bars
// finish, and the slide holds still: newer counts wait for the team's next turn. Team names and counts
// only, never a person.
// TimelapseChart draws the same chart in the team room's Ready tab (team-ready.js).

const TITLE_ID = 'display-timelapse-title';
const BOARD = Object.freeze({ least: 10, most: 600, fallback: 60 });
const SLIDE = Object.freeze({ least: 5, most: 120, fallback: 20 });

/** The chart's parts for one team: TimelapseChart.parts(document, team, words, options). */
export class TimelapseChart {
  /**
   * {columns, axis, totals}: the weeks as an ocs__columns list, the first and last weeks under it, and
   * the totals as an ocs__readout. With land, the bars land once and the totals flap as they finish;
   * after (ms) holds both back, for a slide that comes in first.
   */
  static parts(document, team, words, { locale, motion = null, land = true, after = 0 } = {}) {
    const make = (tag, className = '', text = null) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== null) element.textContent = text;
      return element;
    };
    const named = TimelapseModel.words(team, words, { locale });
    const beats = TimelapseModel.beats({ reduced: Boolean(motion?.Motion?.reduced) || !land });
    const columns = make('ol', 'ocs__columns');
    columns.setAttribute('aria-label', named.chart);
    TimelapseModel.bars(team.weeks).forEach(week => {
      const bar = make('li', 'ocs__column');
      bar.style.setProperty('--ocs-value', String(week.value));
      bar.setAttribute('aria-label', TimelapseModel.barLabel(week, words, { locale }));
      columns.appendChild(bar);
    });
    if (beats.land) columns.setAttribute('data-changed', '');
    if (beats.land && after + TimelapseModel.BEATS.land[0] > 0) columns.style.setProperty('--ocs-delay', `${after + TimelapseModel.BEATS.land[0]}ms`);
    const axis = make('p', 'ocs__columns-axis');
    [[team.weeks[0], named.first], [team.weeks[team.weeks.length - 1], named.last]].forEach(([week, label]) => {
      if (!week) return;
      const time = make('time', '', label);
      time.setAttribute('datetime', week.start);
      axis.appendChild(time);
    });
    const totals = make('dl', 'ocs__readout');
    [[named.commits, team.commits], [named.merged, team.merged]].forEach(([label, figure]) => {
      const item = make('div', 'ocs__readout-item');
      const value = make('dd');
      item.append(make('dt', '', label), value);
      if (beats.flap && motion?.Flap) {
        value.style.setProperty('--ocs-delay', `${after + TimelapseModel.BEATS.flap[0]}ms`);
        motion.Flap.set(value, String(figure), { unit: 'word', label: String(figure) });
      } else {
        value.textContent = String(figure);
      }
      totals.appendChild(item);
    });
    return { columns, axis, totals };
  }
}

/** The classroom TV's slide: DisplayTimelapse.mount(layer, context) gives {wants, update, destroy}. */
export class DisplayTimelapse {
  #layer;
  #context;
  #words;
  #boardMs;
  #slideMs;
  #teams = [];
  #course = '';
  #sliding = false;
  #root = null;
  #clockText = null;
  #pending = null; // the next turn: {cancel}
  #stopClock = null;

  constructor(layer, context) {
    this.#layer = layer;
    this.#context = context;
    this.#words = context.text ?? {};
    this.#boardMs = TimelapseModel.seconds(context.entry?.board_seconds, BOARD) * 1000;
    this.#slideMs = TimelapseModel.seconds(context.entry?.slide_seconds, SLIDE) * 1000;
    this.#stopClock = context.clock?.onMinute?.(() => this.#drawClock()) ?? null;
  }

  static mount(layer, context) {
    const module = new DisplayTimelapse(layer, context);
    return { wants: feed => module.#wants(feed), update: feed => module.#update(feed), destroy: () => module.#destroy() };
  }

  #wants(feed) {
    return this.#sliding && TimelapseModel.slideTeams(feed).length > 0;
  }

  #update(feed) {
    if (feed?.kind !== 'paired') return;
    this.#teams = TimelapseModel.slideTeams(feed);
    this.#course = feed.sections?.tv?.course ?? feed.room?.name ?? '';
    if (!this.#teams.length) {
      this.#stop();
      return;
    }
    const server = Date.parse(feed.serverTime);
    if (!this.#pending && Number.isFinite(server)) this.#turnAt(server);
  }

  // The turn at a server time: on the cycle's board part, the board; on its slide part, cycle k's team.
  #turn(serverMs) {
    const cycle = this.#boardMs + this.#slideMs;
    const index = Math.floor(serverMs / cycle);
    const sliding = serverMs - index * cycle >= this.#boardMs;
    if (sliding) this.#show(this.#teams[index % this.#teams.length]);
    else this.#hide();
    this.#turnAt(sliding ? (index + 1) * cycle : index * cycle + this.#boardMs);
  }

  // The host's beat runs the turn at that server time (at once when it has come) and asks the layers
  // again afterwards, so the slide takes the scheduled layer without waiting for the next feed.
  #turnAt(serverMs) {
    const pending = { cancel: null };
    this.#pending = pending;
    const run = () => {
      if (this.#pending !== pending) return;
      this.#pending = null;
      if (this.#teams.length) this.#turn(serverMs);
    };
    const iso = new Date(serverMs).toISOString();
    if (typeof this.#context.beat === 'function') {
      pending.cancel = this.#context.beat(iso, run);
    } else {
      const timers = this.#context.timers ?? globalThis;
      const timer = timers.setTimeout(run, Math.max(0, serverMs - Date.now()));
      pending.cancel = () => timers.clearTimeout(timer);
    }
  }

  #show(team) {
    this.#sliding = true;
    if (this.#root?.dataset.team === team.team) return;
    this.#root?.remove();
    this.#root = this.#build(team);
    this.#layer.appendChild(this.#root);
  }

  #hide() {
    this.#sliding = false;
    this.#root?.remove();
    this.#root = null;
    this.#clockText = null;
  }

  #stop() {
    this.#pending?.cancel?.();
    this.#pending = null;
    this.#hide();
  }

  #destroy() {
    this.#stop();
    this.#stopClock?.();
    this.#stopClock = null;
  }

  #build(team) {
    const document = this.#layer.ownerDocument;
    const make = (tag, className = '', text = null) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== null) element.textContent = text;
      return element;
    };
    const root = make('section', 'ocs__screen-layer ocs__screen ocs__enter');
    root.dataset.timelapse = '';
    root.dataset.team = team.team;
    root.setAttribute('aria-labelledby', TITLE_ID);
    const header = make('div', 'ocs__card-header');
    const title = make('h2', 'ocs__section-title', TimelapseModel.fill(this.#words.title, { course: this.#course }));
    title.id = TITLE_ID;
    this.#clockText = make('time', 'ocs__clock');
    header.append(title, this.#clockText);
    // The slide comes in over the board (ocs__enter); its bars land once it is in, not through it.
    const { columns, axis, totals } = TimelapseChart.parts(document, team, this.#words, {
      locale: this.#context.locale,
      motion: this.#context.motion ?? null,
      after: TimelapseModel.BEATS.enter,
    });
    columns.classList.add('ocs__screen-fill');
    root.append(header, make('h3', '', team.team), columns, axis, totals);
    this.#drawClock();
    return root;
  }

  #drawClock() {
    const clock = this.#context.clock;
    if (!this.#clockText || !clock) return;
    const now = clock.now();
    this.#clockText.textContent = clock.time(now);
    this.#clockText.setAttribute('datetime', new Date(now).toISOString());
  }
}
