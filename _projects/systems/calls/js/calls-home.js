// Calls home: /calls/ with no room in the link. Three bands, then the tools: the calls live now that
// you may join (how many are in each, never who), the rooms you can start (your class's and your
// groups'), the rooms coming up on the events calendar for your groups, every system's tools your
// role and the school's settings allow (data/calls_home), and the Sounds and vibration card.
import { CallDom } from './call-dom.js';
import { CallLink } from './call-link.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallSettings } from './call-settings.js';
import { CallsApiError } from './calls-api.js';
import { SoundAndVibration } from './sound-and-vibration.js';

// Spring's class groups (courses.class-groups): their room is the course's call.
const CLASS_GROUPS = Object.freeze(['CSSE', 'CSP', 'CSA', 'CSH']);
// Groups that exist only for a page's chat (the lessons chat, a course's announcements, an old
// week's chat), which Messages also keeps out of Find a group: no one starts a call in them.
const CHAT_ONLY = /^(?:lessons|[A-Za-z0-9]+-announcements|[A-Za-z0-9]+-week-\d+)$/i;
const MODERATOR_ROLES = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);

const roleNames = (person) => (Array.isArray(person?.roles) ? person.roles : []).map((role) => (typeof role === 'string' ? role : role?.name)).filter(Boolean);

/** const home = new CallsHome({root, strings, api, registry, ...}); await home.start(); home.destroy(). */
export class CallsHome {
  static LIVE_EVERY_MS = 30000;

  constructor({ root, strings, api, baseurl = '', registry, upcomingUrl = null, fetch, motion = null, now = () => new Date() }) {
    this.root = root;
    this.strings = strings;
    this.t = strings.text;
    this.api = api;
    this.baseurl = String(baseurl ?? '').replace(/\/+$/, '');
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry ?? {});
    this.upcomingUrl = upcomingUrl;
    this.fetch = fetch;
    this.motion = motion;
    this.now = now;
    this.poller = null;
    this.sounds = null;
    this.destroyed = false;
  }

  async start() {
    let me;
    try {
      me = await this.api.me();
    } catch (error) {
      if (this.destroyed) return;
      const signedOut = error instanceof CallsApiError && (error.status === 401 || error.status === 403);
      this.root.replaceChildren(this.page(
        CallDom.callout(signedOut ? this.t.home_signed_out : this.t.unavailable),
        CallDom.links(signedOut ? CallDom.link(this.t.sign_in, `${this.baseurl}/login`) : CallDom.link(this.t.try_again, '?')),
      ));
      return;
    }
    const roles = roleNames(me);
    const [settings, groups] = await Promise.all([CallSettings.load(this.api), this.groupsOf(me)]);
    if (this.destroyed) return;
    this.live = this.band('live', this.t.live_now);
    const start = this.band('start', this.t.start_call);
    const upcoming = this.upcomingUrl ? this.band('upcoming', this.t.upcoming) : null;
    const tools = this.band('tools', this.t.tools_band);
    const sounds = CallDom.el('section', 'ocs__stack', { attrs: { 'data-call': 'sounds' } });
    this.root.replaceChildren(this.page(...[this.live, start, upcoming, tools, sounds].filter(Boolean)));
    this.drawStart(start, groups);
    this.drawTools(tools, { roles, settings });
    if (this.motion?.SoundCues) this.sounds = SoundAndVibration.mount(sounds, { strings: this.strings, motion: this.motion });
    else sounds.remove();
    await Promise.all([this.watchLive(), upcoming ? this.drawUpcoming(upcoming, groups) : null]);
  }

  destroy() {
    this.destroyed = true;
    this.poller?.stop();
    this.poller = null;
    this.sounds?.destroy();
    this.sounds = null;
  }

  page(...nodes) {
    const page = CallDom.el('section', 'ocs__stack', { attrs: { 'data-call': 'home' } });
    page.append(CallDom.el('h2', 'ocs__section-title ocs__section-title--page', { text: this.t.home_title }), ...nodes);
    return page;
  }

  // A band: a card with its title, then its own content.
  band(name, title) {
    const band = CallDom.el('section', 'ocs__card ocs__stack', { attrs: { 'data-call': name } });
    band.appendChild(CallDom.el('h3', 'ocs__section-title', { text: title }));
    band.body = CallDom.el('div', 'ocs__stack');
    band.appendChild(band.body);
    return band;
  }

  async groupsOf(me) {
    try {
      const groups = await this.api.groupsOf(me.id);
      return Array.isArray(groups) ? groups.filter((group) => Number.isSafeInteger(group?.id) && typeof group.name === 'string') : [];
    } catch (error) {
      console.warn('Calls: Calls home could not read your groups', error);
      return [];
    }
  }

  // Live now, read again every 30 s by the kit's Poller (it pauses in a hidden tab and backs off
  // when Spring is busy); without the kit, once.
  async watchLive() {
    const read = () => this.readLive();
    if (typeof this.motion?.Poller === 'function') {
      this.poller = new this.motion.Poller(read, { intervalMs: CallsHome.LIVE_EVERY_MS, jitterMs: 3000 });
      this.poller.start();
      return;
    }
    await read().catch(() => {});
  }

  async readLive() {
    try {
      const calls = await this.api.live();
      if (!this.destroyed) this.drawLive(Array.isArray(calls) ? calls : []);
      return { status: 200 };
    } catch (error) {
      if (!this.destroyed) this.live.body.replaceChildren(CallDom.banner(this.t.live_failed, { tone: 'warn', hook: 'live-failed' }));
      throw error;
    }
  }

  drawLive(calls) {
    if (!calls.length) {
      this.live.body.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.t.no_live }));
      return;
    }
    const board = CallDom.el('ol', 'ocs__board', { attrs: { 'aria-label': this.t.live_now } });
    calls.filter((call) => Number.isSafeInteger(call?.id) && call.id > 0).forEach((call) => {
      const row = CallDom.el('li', 'ocs__board-row');
      const title = call.contextType === 'DM' || call.oneOnOne ? this.t.dm_title : (call.title || this.t.page_title);
      row.append(
        CallDom.el('b', 'ocs__board-time', { text: CallModel.format(this.t.people_count, { count: Number(call.count) || 0 }) }),
        CallDom.el('a', 'ocs__board-what', { text: title, attrs: { href: CallLink.forCall(call.id, this.baseurl) } }),
        CallDom.el('em', 'ocs__board-where', { text: this.kindWords(call.contextType) }),
        CallDom.el('b', 'ocs__status-pill ocs__status-pill--good ocs__status-pill--live ocs__board-end', { text: this.t.live }),
      );
      board.appendChild(row);
    });
    this.live.body.replaceChildren(board);
  }

  kindWords(contextType) {
    return { GROUP: this.t.group_call, COURSE: this.t.class_call, DM: this.t.dm_title }[contextType] ?? '';
  }

  // Your class's room is its course call; your other groups' rooms are their group calls.
  drawStart(band, groups) {
    const rooms = groups.filter((group) => !CHAT_ONLY.test(group.name.trim()));
    if (!rooms.length) {
      band.body.replaceChildren(
        CallDom.el('p', 'ocs__text', { text: this.t.no_groups }),
        CallDom.links(CallDom.link(this.t.to_profile, `${this.baseurl}/profile`, 'ocs__btn small')),
      );
      return;
    }
    const grid = CallDom.el('div', 'ocs__hub-grid');
    const classes = rooms.filter((group) => CLASS_GROUPS.includes(group.name.trim().toUpperCase()));
    const teams = rooms.filter((group) => !classes.includes(group));
    classes.forEach((group) => grid.appendChild(this.hubCard(group.name, this.t.class_call, CallLink.forCourse(group.name.trim().toUpperCase(), this.baseurl))));
    teams.forEach((group) => grid.appendChild(this.hubCard(group.name, this.t.group_call, CallLink.forGroup(group.id, this.baseurl))));
    band.body.replaceChildren(grid);
  }

  hubCard(title, body, href = null) {
    const card = CallDom.el('a', 'ocs__hub-card', href ? { attrs: { href } } : {});
    card.append(CallDom.el('strong', 'ocs__hub-card-title', { text: title }), CallDom.el('p', '', { text: body }));
    return card;
  }

  // Upcoming rooms: /events/upcoming.json's events whose room is one of your groups or your class.
  async drawUpcoming(band, groups) {
    let events = [];
    try {
      const response = await this.fetch(this.upcomingUrl, { credentials: 'same-origin' });
      events = response.ok ? JSON.parse(await response.text()) : [];
    } catch (error) {
      console.warn('Calls: Calls home could not read the upcoming events', error);
    }
    if (this.destroyed) return;
    const ids = new Set(groups.map((group) => group.id));
    const courses = new Set(groups.map((group) => group.name.trim().toUpperCase()).filter((name) => CLASS_GROUPS.includes(name)));
    // The site rebuilds only on a push, so an event can be past by the time someone looks.
    const today = CallsHome.day(this.now());
    const mine = (Array.isArray(events) ? events : []).filter((event) => String(event?.date ?? '') >= today && CallsHome.roomOf(event, ids, courses));
    if (!mine.length) {
      band.body.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.t.no_upcoming }));
      return;
    }
    const board = CallDom.el('ol', 'ocs__board', { attrs: { 'aria-label': this.t.upcoming } });
    mine.slice(0, 6).forEach((event) => board.appendChild(this.upcomingRow(event, CallsHome.roomOf(event, ids, courses))));
    band.body.replaceChildren(board);
  }

  // The room link for an event, or null when it isn't yours or isn't a valid room.
  static roomOf(event, ids, courses) {
    if (typeof event?.url !== 'string' || !CallLink.isEventPath(event.url) || typeof event.title !== 'string') return null;
    const room = event.room ?? {};
    if (Number.isSafeInteger(room.group_id) && ids.has(room.group_id)) return { group: room.group_id };
    if (typeof room.course === 'string' && courses.has(room.course.toUpperCase())) return { course: room.course.toUpperCase() };
    return null;
  }

  // A row: when (a date-only event has no time and no now edge), what (its event page), the room.
  upcomingRow(event, room) {
    const row = CallDom.el('li', 'ocs__board-row');
    const timed = typeof event.start_time === 'string' && /^\d{2}:\d{2}$/.test(event.start_time);
    const datetime = timed ? `${event.date}T${event.start_time}` : String(event.date ?? '');
    const when = CallDom.el('time', 'ocs__board-time', { text: CallsHome.whenWords(event.date, timed ? event.start_time : null), attrs: { datetime } });
    const link = room.group ? CallLink.forGroup(room.group, this.baseurl, { event: event.url }) : CallLink.forCourse(room.course, this.baseurl, { event: event.url });
    row.append(
      when,
      CallDom.el('a', 'ocs__board-what', { text: event.title, attrs: { href: `${this.baseurl}${event.url}` } }),
      CallDom.el('em', 'ocs__board-where', { text: room.group ? this.t.group_call : this.t.class_call }),
      CallDom.link(this.t.open_room, link, 'ocs__btn small ocs__board-end', 'open-room'),
    );
    return row;
  }

  /** This browser's date as YYYY-MM-DD, the way events write theirs. */
  static day(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  // "Fri, Dec 18, 9:30 AM", or the date alone.
  static whenWords(date, time) {
    const parsed = new Date(`${date}T${time ?? '12:00'}:00`);
    if (Number.isNaN(parsed.getTime())) return String(date ?? '');
    const options = { weekday: 'short', month: 'short', day: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) };
    return new Intl.DateTimeFormat('en-US', options).format(parsed);
  }

  // Tools: every system's Calls home cards this person may use; one that needs Galène shows off
  // (no link) under mesh, saying why. Calls home's own card is left out here.
  drawTools(band, { roles, settings }) {
    const who = {
      canModerate: roles.some((role) => MODERATOR_ROLES.includes(role)),
      roles,
      media: settings.media,
      settings,
      purpose: null,
      contextType: null,
    };
    const own = (card) => typeof card.url === 'string' && card.url.replace(/\/+$/, '') === '/calls';
    const usable = this.registry.for('calls_home', who).filter((card) => !own(card));
    const off = this.registry.galeneOnly('calls_home', who).filter((card) => !own(card));
    const cards = [...usable.map((card) => [card, true]), ...off.map((card) => [card, false])].sort(([a], [b]) => CallRegistry.order(a, b));
    if (!cards.length) {
      band.remove();
      return;
    }
    const grid = CallDom.el('div', 'ocs__hub-grid');
    cards.forEach(([card, on]) => {
      const title = card.text?.title ?? card.id;
      const element = on && typeof card.url === 'string' && card.url.startsWith('/')
        ? this.hubCard(title, card.text?.body ?? '', `${this.baseurl}${card.url}`)
        : this.hubCard(title, this.t.needs_galene);
      if (!on) element.setAttribute('aria-disabled', 'true');
      grid.appendChild(element);
    });
    band.body.replaceChildren(grid);
  }
}
