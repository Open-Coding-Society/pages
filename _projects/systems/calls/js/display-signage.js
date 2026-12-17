// The room TV's idle signage (data/display_modules/signage.yml, the signage layer; UI-DIRECTION
// 6.1): the room's name and the clock, whether a call is on (a count, never names), and a departure
// board (ocs__board, six rows at most) of what is coming up from /events/upcoming.json: this room's
// events first (matched by its group id, or its course), then other public events. A TV on a
// classroom wall is read by anyone, so the board holds event titles and team names only. The now
// edge marks a live call or an event whose window holds now; a day-long event sits under Today with
// none. Rows that change flap in one after another; an idle board changes nothing. Without the
// events file the board is the clock and "Nothing scheduled". The room's notices stay inside the layer,
// so the board stays up under them: Reconnecting… beside the call's pill, and the room device's banner
// across the top while the room's camera and mic are in the call.
import { DisplayHealth } from './display-health.js';

const MAX_ROWS = 6;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const ENDED_MS = 60000;
const EVENTS_MS = 10 * 60 * 1000;
const ROW_STAGGER_MS = 40;

/** The board's rows from a feed and the events file. */
export class SignageBoard {
  /** Whether an event belongs to this room: its group id for a team room, its course for a class. */
  static ours(event, tv) {
    const room = event?.room;
    if (!room || !tv) return false;
    if (Number.isFinite(tv.groupId) && tv.groupId !== null) return Number(room.group_id) === tv.groupId;
    return typeof tv.course === 'string' && typeof room.course === 'string' && room.course.toUpperCase() === tv.course.toUpperCase();
  }

  /** [{key, time, what, where, now, edge}] at most max (six), and how many more there were. */
  static rows({ feed, events, clock, now, words, max = MAX_ROWS }) {
    const tv = feed.sections?.tv ?? {};
    const live = feed.room?.live === true;
    const out = [];
    if (live) {
      out.push({ key: 'call', time: words.now, what: SignageBoard.fill(words.room_call, { room: feed.room?.name ?? '' }), where: words.call_where, now: true, edge: true, end: words.on_now });
    }
    const upcoming = (Array.isArray(events) ? events : [])
      .map((event) => SignageBoard.timed(event, clock))
      .filter((item) => item && item.end > now && item.start < now + WEEK_MS)
      .sort((a, b) => a.start - b.start);
    const mine = upcoming.filter((item) => SignageBoard.ours(item.event, tv));
    const others = upcoming.filter((item) => !SignageBoard.ours(item.event, tv));
    const first = mine.slice(0, max - out.length);
    // What is on now leads; the rest in time order (a day-long event starts at midnight, after it).
    const happening = (item) => (!item.allDay && item.start <= now && now < item.end ? 0 : 1);
    const chosen = [...first, ...others.slice(0, max - out.length - first.length)]
      .sort((a, b) => happening(a) - happening(b) || a.start - b.start);
    chosen.forEach((item) => out.push(SignageBoard.row(item, { clock, now, words })));
    // The edge is one element, on the first row that is on now (the call's, while one is live).
    const edged = out.findIndex((row) => row.edge);
    out.forEach((row, index) => { row.edge = index === edged; });
    return { rows: out, more: Math.max(0, mine.length + others.length - chosen.length) };
  }

  // An event with its instants: a timed one from its wall times, a day-long one as its whole day.
  static timed(event, clock) {
    if (!event || typeof event.date !== 'string' || typeof event.title !== 'string') return null;
    const zone = event.timezone || clock.timeZone;
    if (event.start_time) {
      const start = clock.wall(event.date, event.start_time, zone);
      const end = event.end_time ? clock.wall(event.date, event.end_time, zone) : start + HOUR_MS;
      return Number.isFinite(start) ? { event, start, end: Math.max(end, start), allDay: false } : null;
    }
    const start = clock.wall(event.date, '00:00', zone);
    const [year, month, day] = event.date.split('-').map(Number);
    const next = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
    return Number.isFinite(start) ? { event, start, end: clock.wall(next, '00:00', zone), allDay: true } : null;
  }

  static row({ event, start, end, allDay }, { clock, now, words }) {
    const today = clock.dayKey(now);
    const day = clock.dayKey(start);
    const happening = !allDay && start <= now && now < end;
    let time;
    if (happening) time = words.now;
    else if (day === today) time = allDay ? words.today : clock.time(start);
    else if (day === clock.dayKey(now + 24 * HOUR_MS)) time = words.tomorrow;
    else if (start - now < 6 * 24 * HOUR_MS) time = clock.weekday(start);
    else time = clock.monthDay(start);
    const teams = Array.isArray(event.teams) ? event.teams.filter((name) => typeof name === 'string' && name) : [];
    const where = teams.length ? teams.join(', ') : (event.room?.course ?? '');
    return { key: `event:${event.slug ?? event.title}`, time, what: event.title, where, now: happening, edge: happening, end: happening ? words.on_now : null };
  }

  static fill(template, values) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (match, key) => (Object.hasOwn(values, key) ? String(values[key]) : match));
  }
}

/** DisplaySignage.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplaySignage {
  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = context.text ?? {};
    this.motion = context.motion;
    this.clock = context.clock;
    this.timers = context.timers ?? globalThis;
    this.events = null; // null until the file answers, or when there is none
    this.feed = null;
    this.ended = null; // {length, people, until} for a minute after a call ends
    this.wasLive = false;
    this.peak = 0;
    this.startedAt = null;
    this.visible = false;
    this.parts = {};
    layer.classList.add('ocs__screen');
    layer.setAttribute('aria-labelledby', 'display-room-title');
    this.build();
    this.stopClock = this.clock.onMinute(() => this.draw());
    this.poller = null;
    if (context.upcomingUrl) {
      this.poller = new context.motion.Poller(() => this.loadEvents(), { intervalMs: EVENTS_MS, timers: this.timers, document: context.document ?? globalThis.document });
      this.poller.start();
    }
  }

  static mount(layer, context) {
    return new DisplaySignage(layer, context);
  }

  wants(feed) {
    return feed?.kind === 'paired';
  }

  update(feed) {
    if (feed?.kind !== 'paired') return;
    const tv = feed.sections?.tv ?? {};
    if (tv.schoolTimezone) this.clock.setZone(tv.schoolTimezone);
    this.track(feed);
    this.feed = feed;
    const showing = !this.layer.hidden;
    const entering = showing && !this.visible;
    this.visible = showing;
    this.draw({ entering });
  }

  destroy() {
    this.stopClock?.();
    this.poller?.stop();
    if (this.endedTimer) this.timers.clearTimeout(this.endedTimer);
    this.layer.replaceChildren();
  }

  async loadEvents() {
    const fetch = this.context.fetch ?? ((url, init) => globalThis.fetch(url, init));
    const response = await fetch(this.context.upcomingUrl, { cache: 'no-cache' });
    if (!response.ok) {
      this.events = [];
      return { status: response.status ?? 404 };
    }
    const events = await response.json();
    this.events = Array.isArray(events) ? events : [];
    if (this.feed) this.draw();
    return { status: 200 };
  }

  // A call's length and the most people seen in it, kept for the minute after it ends.
  track(feed) {
    const tv = feed.sections?.tv ?? {};
    const live = feed.room?.live === true;
    if (live) {
      this.peak = Math.max(this.peak, Number(tv.peopleCount) || 0);
      this.startedAt = tv.startedAt ?? this.startedAt;
      this.ended = null;
    } else if (this.wasLive) {
      const start = Date.parse(tv.startedAt ?? this.startedAt);
      const end = Date.parse(tv.endedAt) || this.clock.now();
      this.ended = { length: Number.isFinite(start) ? Math.max(1, Math.round((end - start) / 60000)) : null, people: this.peak, until: this.clock.now() + ENDED_MS };
      this.peak = 0;
      this.startedAt = null;
      if (this.endedTimer) this.timers.clearTimeout(this.endedTimer);
      this.endedTimer = this.timers.setTimeout(() => { this.endedTimer = null; this.draw(); }, ENDED_MS);
    }
    if (this.ended && this.ended.until <= this.clock.now()) this.ended = null;
    this.wasLive = live;
  }

  build() {
    const header = this.el('div', 'ocs__card-header');
    this.parts.title = this.el('h2', 'ocs__section-title');
    this.parts.title.id = 'display-room-title';
    this.parts.clock = this.el('time', 'ocs__clock');
    header.append(this.parts.title, this.parts.clock);
    this.parts.header = header;
    this.parts.banner = null;
    this.parts.status = this.el('div', 'ocs__card-header');
    this.parts.readout = null;
    this.parts.board = this.el('ol', 'ocs__board ocs__screen-fill');
    this.parts.edge = null;
    this.fitKey = null;
    this.fitRows = MAX_ROWS;
    this.parts.board.setAttribute('aria-label', this.words.coming_up ?? '');
    this.parts.empty = this.el('p', 'ocs__screen-fill');
    this.parts.foot = this.el('div', 'ocs__card-header');
    this.layer.replaceChildren(header);
  }

  // Puts the layer's parts in order, taking out what goes and putting in what comes, so a part that
  // stays is never moved (a move would restart its rows' flaps). A part on its way out (the kit's leave)
  // is left to go by itself and doesn't count.
  place(parts) {
    const staying = () => Array.from(this.layer.children).filter((child) => !child.hasAttribute('data-leaving'));
    staying().filter((child) => !parts.includes(child)).forEach((child) => child.remove());
    parts.forEach((part, index) => {
      const there = staying()[index] ?? null;
      if (there !== part) this.layer.insertBefore(part, there);
    });
  }

  draw({ entering = false } = {}) {
    const now = this.clock.now();
    this.parts.clock.textContent = this.clock.time(now);
    this.parts.clock.setAttribute('datetime', new Date(now).toISOString());
    if (!this.feed) return;
    const words = this.words;
    const feed = this.feed;
    if (this.parts.title.textContent !== (feed.room?.name ?? '')) this.parts.title.textContent = feed.room?.name ?? '';
    if (entering) [this.parts.header, this.parts.status].forEach((part) => part.classList.add('ocs__enter'));
    if (this.ended && this.ended.until <= now) this.ended = null;
    this.drawBanner();
    this.drawStatus(now);
    this.drawReadout();
    const { rows, more } = SignageBoard.rows({ feed, events: this.events, clock: this.clock, now, words, max: this.fitMax() });
    this.drawRows(rows, entering);
    this.drawEmpty();
    this.drawFoot(more);
    this.place([this.parts.banner, this.parts.header, this.parts.status, this.parts.readout, rows.length ? this.parts.board : this.parts.empty, this.parts.foot].filter(Boolean));
    if (rows.length) this.fit(more);
  }

  // How many rows the board may show: six, or as many as fit() last found room for under what is above
  // the board (the banner, a call's readout) in this window. A change to any of those tries six again.
  fitMax() {
    const key = [Boolean(this.parts.banner), Boolean(this.parts.readout), globalThis.innerWidth, globalThis.innerHeight].join('|');
    if (key !== this.fitKey) {
      this.fitKey = key;
      this.fitRows = MAX_ROWS;
    }
    return this.fitRows;
  }

  // A board taller than its room drops rows from its end (they count in "and N more"), so nothing runs
  // under the foot. The grammar's screen-fill doesn't clip, so the board measures itself: one layout
  // read per draw, and only while the layer shows. The rows that stay keep their flaps.
  fit(more) {
    const board = this.parts.board;
    if (!board.isConnected || !(board.clientHeight > 0)) return;
    let dropped = 0;
    while (board.children.length > 1 && board.scrollHeight > board.clientHeight + 1) {
      Array.from(board.children).at(-1).remove();
      dropped += 1;
    }
    if (!dropped) return;
    this.fitRows = board.children.length;
    this.drawFoot(more + dropped);
  }

  // The room device's banner stays the same element while it lasts, and leaves with the kit's leave.
  drawBanner() {
    const banner = DisplayHealth.banner(this.feed, this.words, this.parts.banner, document);
    if (this.parts.banner && banner !== this.parts.banner) this.motion.Motion.leave(this.parts.banner);
    this.parts.banner = banner;
  }

  drawStatus(now) {
    const feed = this.feed;
    const live = feed.room?.live === true;
    let pill;
    if (live) {
      pill = this.pill(SignageBoard.fill(this.words.call_on, { count: Number(feed.sections?.tv?.peopleCount) || 0 }), 'good');
      pill.classList.add('ocs__status-pill--live');
    } else if (this.ended) {
      pill = this.pill(this.words.call_ended, 'neutral');
    } else {
      pill = this.pill(this.words.no_call, 'neutral');
    }
    const pills = this.el('div', 'ocs__links');
    pills.append(pill, ...DisplayHealth.pills(feed, this.words, document));
    const date = this.el('p', 'ocs__board-more', this.clock.date(now));
    this.same(this.parts.status, [pills, date]);
  }

  drawReadout() {
    if (!this.ended) {
      this.parts.readout = null;
      return;
    }
    if (this.parts.readout) return;
    const readout = this.el('dl', 'ocs__readout');
    const item = (label, value) => {
      const wrap = this.el('div', 'ocs__readout-item');
      wrap.append(this.el('dt', '', label), this.el('dd', '', value));
      return wrap;
    };
    readout.append(
      item(this.words.length, this.ended.length === null ? '' : SignageBoard.fill(this.words.minutes, { minutes: this.ended.length })),
      item(this.words.people, String(this.ended.people)),
    );
    this.parts.readout = readout;
  }

  // Keeps a row that hasn't changed (no flap), and flaps in each new or changed row, 40ms apart. The
  // grammar flaps whatever carries data-changed as an inline cell, so a row's words carry it (one after
  // another), never the row (it keeps its grid) or its On now pill (it keeps its dot); a quiet update
  // clears them, so the next change flaps.
  drawRows(rows, entering) {
    const board = this.parts.board;
    const existing = new Map(Array.from(board.children, (li) => [li.dataset.key, li]));
    let changed = 0;
    const items = rows.map((row) => {
      const signature = JSON.stringify([row.time, row.what, row.where, row.now, row.end]);
      const old = existing.get(row.key);
      if (old && old.dataset.signature === signature && !entering) {
        old.querySelectorAll('[data-changed]').forEach((cell) => cell.removeAttribute('data-changed'));
        return old;
      }
      const li = this.rowElement(row, signature);
      li.querySelectorAll('.ocs__board-time, .ocs__board-what, .ocs__board-where').forEach((cell) => cell.setAttribute('data-changed', ''));
      li.style.setProperty('--ocs-delay', `${changed * ROW_STAGGER_MS}ms`);
      changed += 1;
      return li;
    });
    const before = board.children;
    if (items.length !== before.length || items.some((item, index) => item !== before[index])) board.replaceChildren(...items);
    this.placeEdge(items[rows.findIndex((row) => row.edge)] ?? null);
  }

  // The now edge is one element (the grammar's ocs__board-edge) that moves to the row on now, so the row
  // it leaves and the row it joins stay as they are.
  placeEdge(row) {
    if (!this.parts.edge) {
      this.parts.edge = this.el('i', 'ocs__board-edge');
      this.parts.edge.setAttribute('aria-hidden', 'true');
    }
    const edge = this.parts.edge;
    if (row && edge.parentNode !== row) row.insertBefore(edge, row.firstChild);
    if (!row) edge.remove();
    this.parts.board.classList.toggle('ocs__board--edge', Boolean(row));
  }

  rowElement(row, signature) {
    const li = this.el('li', `ocs__board-row${row.now ? ' ocs__board-row--now' : ''}`);
    li.dataset.key = row.key;
    li.dataset.signature = signature;
    if (row.now) li.setAttribute('aria-current', 'true');
    li.append(this.el('time', 'ocs__board-time', row.time), this.el('b', 'ocs__board-what', row.what), this.el('em', 'ocs__board-where', row.where));
    if (row.end) {
      const end = this.pill(row.end, 'good');
      end.classList.add('ocs__status-pill--live', 'ocs__board-end');
      li.appendChild(end);
    }
    return li;
  }

  drawEmpty() {
    const words = this.context.upcomingUrl && this.events !== null ? this.words.nothing_week : this.words.nothing_scheduled;
    if (this.parts.empty.textContent !== words) this.parts.empty.textContent = words;
  }

  drawFoot(more) {
    const parts = [];
    const until = this.feed.screen?.expiresAt;
    if (until) parts.push(this.el('p', 'ocs__board-more', SignageBoard.fill(this.words.paired_until, { time: this.clock.time(until) })));
    if (this.feed.connection === 'lost' && Number.isFinite(this.feed.updatedAt)) {
      parts.push(this.el('p', 'ocs__board-more', SignageBoard.fill(this.words.updated, { time: this.clock.time(this.feed.updatedAt) })));
    }
    if (more > 0) parts.push(this.el('p', 'ocs__board-more', SignageBoard.fill(this.words.and_more, { count: more })));
    this.same(this.parts.foot, parts);
  }

  // Replaces a row of small parts only when their words changed, so an idle screen stays still.
  same(container, parts) {
    const now = Array.from(container.children, (child) => `${child.className}|${child.textContent}`).join('\n');
    const next = parts.map((child) => `${child.className}|${child.textContent}`).join('\n');
    if (now !== next) container.replaceChildren(...parts);
  }

  pill(text, tone) {
    return this.el('b', `ocs__status-pill ocs__status-pill--${tone}`, text);
  }

  el(tag, className, text = null) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = text;
    return node;
  }
}
