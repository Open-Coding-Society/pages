// The room TV on the day of an event whose room: is this TV's room (data/display_modules/event-
// schedule.yml, the scheduled layer; UI-DIRECTION 6.7): the event's title, the clock and its run of
// show as a departure board (ocs__board). The event comes from /events/upcoming.json and is matched
// by the TV's group id, or a class TV's course, never by a name. A TV on a wall is read by anyone, so
// rows hold the event's schedule items and, while the stage runs, the team on stage and the next one
// by their labels: never a person's name. Rows that change flap in 40ms apart; the now edge (one
// element) sits only on the row whose window holds now, and travels to the next row in an ocs-edge
// view transition. After the event the TV's signage comes back.

const POLL_MS = 10 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const ROW_STAGGER_MS = 40;
const MAX_ROWS = 6;

/** EventSchedule: which event a TV shows today, and its rows. */
export class EventSchedule {
  /** Whether an event's room is this TV's: its group id, or its course for a class TV. */
  static ours(event, tv) {
    const room = event?.room;
    if (!room || !tv) return false;
    if (Number.isSafeInteger(tv.groupId) && tv.groupId > 0) return Number.isSafeInteger(room.group_id) && room.group_id === tv.groupId;
    return typeof tv.course === 'string' && typeof room.course === 'string' && room.course.toUpperCase() === tv.course.toUpperCase();
  }

  /** {event, start, end} of today's event for this TV that hasn't ended: the one on now, else the next. */
  static today(events, tv, clock, now) {
    const today = clock.dayKey(now);
    return (Array.isArray(events) ? events : [])
      .filter((event) => typeof event?.title === 'string' && event.date === today && EventSchedule.ours(event, tv))
      .map((event) => {
        const zone = event.timezone || clock.timeZone;
        const start = clock.wall(event.date, event.start_time || '00:00', zone);
        const end = event.end_time ? clock.wall(event.date, event.end_time, zone) : (event.start_time ? start + HOUR_MS : clock.wall(event.date, '23:59', zone));
        return { event, start, end: Math.max(start, end) };
      })
      .filter((item) => Number.isFinite(item.start) && item.end > now)
      .sort((a, b) => a.start - b.start)[0] ?? null;
  }

  /** [{key, time, what, now, done, next, edge}]: the stage's now and next while it runs, then the
   * schedule. A schedule row that is over is done; the row after now (or, before the first, the first)
   * is next, as a call's agenda board marks its sections. */
  static rows(item, stage, clock, now, words) {
    const out = [];
    const running = stage && !stage.blank && !stage.finished && Number.isInteger(stage.current) && stage.current >= 0 && stage.current < (Number(stage.total) || 0);
    if (running) {
      const name = (slot) => (slot?.label ? String(slot.label) : String(words.presenter ?? '').replace('{n}', String(slot?.position ?? 1)));
      out.push({ key: `stage:${stage.now?.position}`, time: words.now, what: name(stage.now), now: true, done: false, next: false, end: words.on_now });
      if (stage.next) out.push({ key: `next:${stage.next.position}`, time: words.next, what: name(stage.next), now: false, done: false, next: true, end: null });
    }
    const zone = item.event.timezone || clock.timeZone;
    const schedule = (Array.isArray(item.event.schedule) ? item.event.schedule : [])
      .filter((row) => typeof row?.time === 'string' && typeof row?.title === 'string')
      .map((row) => ({ at: clock.wall(item.event.date, row.time, zone), title: row.title }))
      .filter((row) => Number.isFinite(row.at))
      .sort((a, b) => a.at - b.at);
    const upcoming = running ? -1 : schedule.findIndex((row) => row.at > now);
    schedule.forEach((row, index) => {
      const until = schedule[index + 1]?.at ?? item.end;
      const on = !running && row.at <= now && now < until;
      out.push({ key: `item:${row.at}:${row.title}`, time: clock.time(row.at), what: row.title, now: on, done: until <= now, next: index === upcoming, end: on ? words.on_now : null });
    });
    const edged = out.findIndex((row) => row.now);
    out.forEach((row, index) => { row.edge = index === edged; });
    return out;
  }
}

/** DisplayEventSchedule.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayEventSchedule {
  static mount(layer, context) {
    return new DisplayEventSchedule(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = context.text ?? {};
    this.clock = context.clock;
    this.timers = context.timers ?? globalThis;
    this.events = null;
    this.feed = null;
    this.motion = context.motion ?? null;
    this.edge = null;
    this.edgeRow = null;
    this.build();
    this.stopClock = this.clock.onMinute(() => this.draw());
    this.poller = null;
    if (context.upcomingUrl) {
      this.poller = new context.motion.Poller(() => this.load(), { intervalMs: POLL_MS, timers: this.timers, document: context.document ?? globalThis.document });
      this.poller.start();
    }
  }

  wants(feed) {
    if (feed?.kind !== 'paired') return false;
    return EventSchedule.today(this.events, feed.sections?.tv ?? {}, this.clock, this.clock.now()) !== null;
  }

  update(feed) {
    if (feed?.kind !== 'paired') return;
    const zone = feed.sections?.tv?.schoolTimezone;
    if (zone) this.clock.setZone(zone);
    this.feed = feed;
    this.draw();
  }

  destroy() {
    this.stopClock?.();
    this.poller?.stop();
    this.root.remove();
  }

  async load() {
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

  // The kit hands every module of a layer the same section (pairing, the capstone pulse and the help
  // line share the scheduled one), so the schedule is a whole screen of its own inside it, as the pulse
  // is: hidden until it has an event to show (the grammar keeps a hidden ocs__screen-layer hidden), and
  // the only thing this module ever adds to or takes from the layer.
  build() {
    this.root = this.el('section', 'ocs__screen-layer ocs__screen');
    this.root.setAttribute('data-event-schedule', '');
    this.root.setAttribute('aria-labelledby', 'display-event-title');
    this.root.hidden = true;
    const header = this.el('div', 'ocs__card-header');
    this.title = this.el('h2', 'ocs__section-title');
    this.title.id = 'display-event-title';
    this.clockTime = this.el('time', 'ocs__clock');
    header.append(this.title, this.clockTime);
    this.when = this.el('p', 'ocs__board-more');
    this.board = this.el('ol', 'ocs__board ocs__screen-fill');
    this.board.setAttribute('aria-label', this.words.board ?? '');
    this.empty = this.el('p', 'ocs__screen-fill', this.words.coming_soon);
    this.root.appendChild(header);
    this.layer.appendChild(this.root);
  }

  draw() {
    const now = this.clock.now();
    this.clockTime.textContent = this.clock.time(now);
    this.clockTime.setAttribute('datetime', new Date(now).toISOString());
    if (!this.feed) return;
    const item = EventSchedule.today(this.events, this.feed.sections?.tv ?? {}, this.clock, now);
    this.root.hidden = item === null;
    if (!item) return;
    const title = String(this.words.title ?? '{title}').replace('{title}', item.event.title);
    if (this.title.textContent !== title) this.title.textContent = title;
    const when = String(this.words.today ?? '').replace('{time}', this.clock.time(item.start));
    if (this.when.textContent !== when) this.when.textContent = when;
    const rows = EventSchedule.rows(item, this.feed.sections?.stage, this.clock, now, this.words).slice(0, MAX_ROWS);
    this.drawRows(rows);
    const parts = [this.root.firstChild, this.when, rows.length ? this.board : this.empty];
    Array.from(this.root.children).filter((child) => !parts.includes(child)).forEach((child) => child.remove());
    parts.forEach((part, index) => {
      if (this.root.children[index] !== part) this.root.insertBefore(part, this.root.children[index] ?? null);
    });
  }

  // A row whose words are new flaps in, 40ms after the last. A row whose words stay keeps its element
  // and only changes its look (done, now, next) and its On now pill, so its tint crosses over and the
  // edge travels to it, with no flap.
  drawRows(rows) {
    const existing = new Map(Array.from(this.board.children, (li) => [li.dataset.key, li]));
    let changed = 0;
    const items = rows.map((row) => {
      const signature = JSON.stringify([row.time, row.what]);
      const old = existing.get(row.key);
      if (old && old.dataset.signature === signature) {
        old.querySelectorAll('[data-changed]').forEach((cell) => cell.removeAttribute('data-changed'));
        this.dress(old, row);
        return old;
      }
      const li = this.el('li', '');
      li.dataset.key = row.key;
      li.dataset.signature = signature;
      li.append(this.el('time', 'ocs__board-time', row.time), this.el('b', 'ocs__board-what', row.what));
      li.querySelectorAll('.ocs__board-time, .ocs__board-what').forEach((cell) => cell.setAttribute('data-changed', ''));
      li.style.setProperty('--ocs-delay', `${changed * ROW_STAGGER_MS}ms`);
      changed += 1;
      this.dress(li, row);
      return li;
    });
    const before = this.board.children;
    if (items.length !== before.length || items.some((item, index) => item !== before[index])) this.board.replaceChildren(...items);
    this.placeEdge(items[rows.findIndex((row) => row.edge)] ?? null);
  }

  // A row's look: done, now or next, aria-current and the On now pill.
  dress(li, row) {
    const look = ['ocs__board-row', row.done && 'ocs__board-row--done', row.now && 'ocs__board-row--now', row.next && 'ocs__board-row--next'].filter(Boolean).join(' ');
    if (li.className !== look) li.className = look;
    if (row.now) li.setAttribute('aria-current', 'true');
    else li.removeAttribute('aria-current');
    const pill = li.querySelector('.ocs__board-end');
    if (row.end && !pill) li.appendChild(this.el('b', 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live ocs__board-end', row.end));
    else if (row.end && pill.textContent !== row.end) pill.textContent = row.end;
    else if (!row.end && pill) pill.remove();
  }

  // One edge element moves to the row on now, so the rows it leaves and joins stay as they are. From
  // one row on the board to another, the move is an ocs-edge view transition (the grammar names the
  // edge ocs-now-edge), so the edge travels down while the tints cross; the kit makes it a plain move
  // when motion is reduced or the TV is lite. A real transition runs its update a frame later, so the
  // update puts the edge where it belongs then, and a redraw meanwhile doesn't start another.
  placeEdge(row) {
    if (!this.edge) {
      this.edge = this.el('i', 'ocs__board-edge');
      this.edge.setAttribute('aria-hidden', 'true');
    }
    const from = this.edgeRow;
    this.edgeRow = row;
    this.board.classList.toggle('ocs__board--edge', Boolean(row));
    if (row === from) return;
    const travels = Boolean(row && from && from.parentNode === this.board && this.motion?.Motion);
    if (travels) this.motion.Motion.transition(() => this.moveEdge(), { types: ['ocs-edge'] });
    else this.moveEdge();
  }

  moveEdge() {
    const row = this.edgeRow;
    if (row && this.edge.parentNode !== row) row.insertBefore(this.edge, row.firstChild);
    if (!row) this.edge.remove();
  }

  el(tag, className, text = null) {
    const node = this.layer.ownerDocument.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = String(text);
    return node;
  }
}
