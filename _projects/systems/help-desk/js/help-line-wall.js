// The help line on a course room's TV (UI-DIRECTION 6.9): the course's help line while teams wait,
// on the scheduled layer, then "No one's waiting." for a minute before the room's board comes back.
// It reads the feed's helpLine section (Spring's HelpLineFeedSection), which holds ticket numbers,
// team names and minutes only: never a student's name, problem or lesson.
import { HelpDeskDom } from './help-desk-dom.js';

const EMPTY_HOLD_MS = 60_000;
const ROWS = 5;

/** The help line TV module: HelpLineWall.mount(layer, context) -> { wants, update, destroy }. */
export class HelpLineWall {
  static EMPTY_HOLD_MS = EMPTY_HOLD_MS;
  static ROWS = ROWS;

  static mount(layer, context) {
    return new HelpLineWall(layer, context);
  }

  constructor(layer, context = {}) {
    this.layer = layer;
    // The scheduled layer is shared (room-tv's pairing draws there too), so the wall keeps to a whole
    // screen of its own over the layer, hidden unless it wants the TV, and never touches the rest.
    this.root = HelpDeskDom.el('div', 'ocs__screen ocs__screen-layer', { attrs: { 'data-help-line': '', 'aria-labelledby': 'help-line-title' } });
    this.root.hidden = true;
    layer.append(this.root);
    this.text = context.text ?? {};
    this.motion = context.motion ?? null;
    this.now = context.now ?? (() => Date.now());
    this.locale = context.locale;
    this.parts = null;
    this.seen = null; // the last feed read, so wants() and update() read each feed once
    this.line = null;
    this.emptyUntil = 0;
    this.shownCount = null;
    this.shownTickets = new Set();
  }

  wants(feed) {
    return this.read(feed) !== null;
  }

  update(feed) {
    const line = this.read(feed);
    this.root.hidden = line === null;
    if (line === null) return;
    this.draw(line, feed.sections?.tv?.schoolTimezone);
  }

  destroy() {
    this.root.remove();
    this.parts = null;
  }

  /** The line to show for this feed, or null: teams waiting, or the empty line for a minute after the last. */
  read(feed) {
    if (feed?.kind !== 'paired') return null;
    if (feed === this.seen) return this.current();
    this.seen = feed;
    const line = feed.sections?.helpLine;
    if (Number(line?.waiting) > 0) {
      this.line = line;
      this.emptyUntil = 0;
    } else if (this.line && Number(this.line.waiting) > 0) {
      this.line = { course: this.line.course, waiting: 0, next: null, teams: [] };
      this.emptyUntil = this.now() + EMPTY_HOLD_MS;
    }
    return this.current();
  }

  current() {
    if (!this.line) return null;
    if (Number(this.line.waiting) > 0 || this.emptyUntil > this.now()) return this.line;
    this.line = null;
    return null;
  }

  build() {
    const header = HelpDeskDom.el('div', 'ocs__card-header');
    const title = HelpDeskDom.el('h2', 'ocs__section-title', { attrs: { id: 'help-line-title' } });
    const clock = HelpDeskDom.el('time', 'ocs__clock');
    header.append(title, clock);
    const count = HelpDeskDom.el('dd');
    const next = HelpDeskDom.el('dd');
    const wait = HelpDeskDom.el('dd');
    const readout = HelpDeskDom.el('dl', 'ocs__readout');
    [[this.text.in_line, count], [this.text.next, next], [this.text.wait, wait]].forEach(([label, value]) => {
      const item = HelpDeskDom.el('div', 'ocs__readout-item');
      item.append(HelpDeskDom.el('dt', '', { text: label }), value);
      readout.append(item);
    });
    // The filler takes the height left over, so the footer sits at the bottom; the board inside keeps its
    // rows at their own height (a grid given the room itself would stretch every row to fill it).
    const board = HelpDeskDom.el('ol', 'ocs__board', { attrs: { 'aria-label': this.text.board ?? '' } });
    const fill = HelpDeskDom.el('div', 'ocs__screen-fill');
    fill.append(board);
    const empty = HelpDeskDom.el('p', 'ocs__screen-fill', { text: this.text.empty });
    const foot = HelpDeskDom.el('div', 'ocs__card-header');
    foot.append(HelpDeskDom.el('p', 'ocs__board-more', { text: this.text.footer }));
    this.parts = { header, title, clock, readout, count, next, wait, board, fill, empty, foot };
    this.root.replaceChildren(header, readout, fill, foot);
  }

  draw(line, timeZone) {
    const first = !this.parts;
    if (first) this.build();
    const parts = this.parts;
    const course = String(line.course ?? '').toUpperCase();
    parts.title.textContent = HelpDeskDom.fill(this.text.title, { course });
    parts.clock.textContent = this.clockText(timeZone);
    const waiting = Number(line.waiting) || 0;
    const teams = Array.isArray(line.teams) ? line.teams.slice(0, ROWS) : [];
    // The count turns over like a departure board when it changes; never on the first frame.
    if (!first && this.shownCount !== waiting && this.motion?.Flap) {
      this.motion.Flap.set(parts.count, String(waiting), { label: HelpDeskDom.fill(this.text.count_label, { count: waiting }) });
    } else {
      parts.count.textContent = String(waiting);
    }
    this.shownCount = waiting;
    parts.next.textContent = line.next ?? '–';
    const longest = teams.reduce((most, team) => Math.max(most, Number(team.waitedMinutes) || 0), 0);
    parts.wait.textContent = waiting ? HelpDeskDom.fill(this.text.minutes, { minutes: longest }) : '–';
    // The board and the empty line take turns in one place: replaceChildren keeps the order fixed.
    this.root.replaceChildren(parts.header, parts.readout, waiting ? parts.fill : parts.empty, parts.foot);
    if (!waiting) {
      this.shownTickets = new Set();
      return;
    }
    const rows = teams.map((team, index) => this.row(team, index === 0, !first && !this.shownTickets.has(team.ticket)));
    parts.board.replaceChildren(...rows);
    const more = waiting - teams.length;
    if (more > 0) parts.board.append(HelpDeskDom.el('li', 'ocs__board-more', { text: HelpDeskDom.fill(this.text.more, { count: more }) }));
    this.shownTickets = new Set(teams.map(team => team.ticket));
  }

  row(team, next, fresh) {
    const row = HelpDeskDom.el('li', `ocs__board-row${next ? ' ocs__board-row--now' : ''}`);
    if (next) row.setAttribute('aria-current', 'true');
    // A ticket that just joined rises in once (the board's data-changed hook); the rest stay still.
    if (fresh) row.setAttribute('data-changed', '');
    row.append(
      HelpDeskDom.el('b', 'ocs__board-time', { text: HelpDeskDom.fill(this.text.ticket, { ticket: team.ticket }) }),
      HelpDeskDom.el('b', 'ocs__board-what', { text: team.team }),
      HelpDeskDom.el('em', 'ocs__board-where', { text: HelpDeskDom.fill(this.text.waited, { minutes: Number(team.waitedMinutes) || 0 }) }),
    );
    return row;
  }

  clockText(timeZone) {
    try {
      return new Intl.DateTimeFormat(this.locale, { hour: 'numeric', minute: '2-digit', ...(timeZone ? { timeZone } : {}) })
        .format(new Date(this.now()));
    } catch {
      return new Intl.DateTimeFormat(this.locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(this.now()));
    }
  }
}
