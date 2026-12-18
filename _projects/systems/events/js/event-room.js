// The event's call room on its page (UI-DIRECTION 6.7; the page has it only where calls are on and
// the event names a room:). Before the window: "The room opens at 12:50 PM". From open_minutes before
// the start to the end: a live banner with Join, the call in this same tab, carrying the event's path
// so the call page offers "Back to the event". After the end: "This event has ended", with the team
// chat for the team's members. Signed out: "Sign in to join". Each banner is put on the page when its
// state is known, so the grammar's rise plays then, never on first paint; the one it replaces leaves.
// Spring decides who may join when the call page opens; this only shows the way.
import { EventTime } from './event-time.js';

const MINUTE = 60000;
// A room's state is checked again at its next edge, and at least hourly (a tab left open for days).
const MAX_WAIT = 60 * MINUTE;
// Messages' list of a person's groups: the team chat link is only for the team's members.
const GROUPS_OF = (id) => `/api/groups/person/${id}`;

/** EventRoomModel.window(page) and .state(window, now): the room's opening times as instants. */
export class EventRoomModel {
  /** {opens, starts, ends} in milliseconds: the room opens openMinutes before the start. */
  static window({ day, start, end, zone, openMinutes }) {
    const { start: starts, end: ends } = EventTime.window({ day, start, end, zone });
    return { opens: starts.getTime() - openMinutes * MINUTE, starts: starts.getTime(), ends: ends.getTime() };
  }

  /** 'before', 'open' or 'ended'. */
  static state(window, now) {
    if (now < window.opens) return 'before';
    return now < window.ends ? 'open' : 'ended';
  }

  /** The next instant the state changes, or null once it has ended. */
  static nextChange(window, now) {
    if (now < window.opens) return window.opens;
    return now < window.ends ? window.ends : null;
  }
}

/** EventRoom.mount(article, options) -> {ready, place(), window(), destroy()}. */
export class EventRoom {
  static mount(article, options) {
    return new EventRoom(article, options);
  }

  constructor(article, { texts, CallLink, baseurl = '', eventPath, javaURI, fetchOptions, motion, fetch = null, timers = globalThis, now = () => Date.now(), signedIn = null }) {
    this.article = article;
    this.section = article.querySelector('[data-event-room]');
    this.words = texts ?? {};
    this.CallLink = CallLink;
    this.baseurl = String(baseurl).replace(/\/+$/, '');
    this.eventPath = eventPath;
    this.javaURI = String(javaURI ?? '').replace(/\/+$/, '');
    this.fetchOptions = fetchOptions;
    this.motion = motion;
    this.send = fetch ?? ((url, init) => globalThis.fetch(url, init));
    this.timers = timers;
    this.now = now;
    this.signedIn = signedIn; // () => Promise<boolean> from the site header, or null to ask Spring
    this.timer = null;
    this.shown = null;
    this.person = undefined;
    this.member = null;
    this.ready = this.start();
  }

  /** The room's place, as Spring and CallLink name it: {contextType: 'GROUP'|'COURSE', contextKey}. */
  place() {
    const group = this.section?.dataset.roomGroup ?? '';
    const course = this.section?.dataset.roomCourse ?? '';
    if (/^[1-9]\d*$/.test(group)) return { contextType: 'GROUP', contextKey: group };
    if (/^[A-Za-z0-9]{1,32}$/.test(course)) return { contextType: 'COURSE', contextKey: course.toUpperCase() };
    throw new TypeError(`Events: the event room needs a group id or a class, not ${JSON.stringify({ group, course })}`);
  }

  /** The room's window from the page: {opens, starts, ends, zone}. */
  window() {
    const data = this.article.dataset;
    const openMinutes = Number.parseInt(this.section?.dataset.roomOpen ?? '', 10);
    return {
      ...EventRoomModel.window({ day: data.eventDay, start: data.eventStart, end: data.eventEnd, zone: data.eventZone, openMinutes: Number.isFinite(openMinutes) ? openMinutes : 10 }),
      zone: data.eventZone,
    };
  }

  // Finds out who is looking (a Spring answer, once), then draws; resolves with the person or null.
  async start() {
    let place;
    let window;
    try {
      place = this.place();
      window = this.window();
      this.join = this.joinUrl(place);
    } catch (error) {
      console.warn('Events: this event room can\'t be shown', error);
      return null;
    }
    this.placeOf = place;
    this.windowOf = window;
    try {
      this.person = await this.whoIsLooking();
    } catch (error) {
      this.unavailable();
      return null;
    }
    await this.draw();
    return this.person;
  }

  async whoIsLooking() {
    // A signed-out visitor makes no Spring request: the header already knows nobody is signed in.
    if (this.signedIn && !(await this.signedIn())) return null;
    const response = await this.send(`${this.javaURI}/api/person/get`, { ...this.fetchOptions, method: 'GET' });
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) throw new Error(`Events: Spring answered ${response.status} for who is signed in`);
    return response.json();
  }

  joinUrl(place) {
    const options = { event: this.eventPath };
    return place.contextType === 'GROUP'
      ? this.CallLink.forGroup(Number(place.contextKey), this.baseurl, options)
      : this.CallLink.forCourse(place.contextKey, this.baseurl, options);
  }

  // Draws the state for now and waits for its next edge.
  async draw() {
    const now = this.now();
    const state = EventRoomModel.state(this.windowOf, now);
    if (state === 'ended') await this.findMembership();
    if (state !== this.shown) this.show(this.banner(state, now));
    this.shown = state;
    this.wait(now);
  }

  wait(now) {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
    const next = EventRoomModel.nextChange(this.windowOf, now);
    if (next === null) return;
    this.timer = this.timers.setTimeout(() => { this.timer = null; this.draw(); }, Math.min(Math.max(0, next - now), MAX_WAIT));
  }

  // After the end, the team chat is offered only to the team's members (a course room has its own page).
  async findMembership() {
    if (this.member !== null || !this.person || this.placeOf.contextType !== 'GROUP') return;
    this.member = false;
    try {
      const response = await this.send(`${this.javaURI}${GROUPS_OF(Number(this.person.id))}`, { ...this.fetchOptions, method: 'GET' });
      const groups = response.ok ? await response.json() : [];
      this.member = Array.isArray(groups) && groups.some((group) => String(group?.id) === this.placeOf.contextKey);
    } catch (error) {
      console.warn('Events: the team chat link needs the viewer\'s groups', error);
    }
  }

  banner(state, now) {
    const document = this.section.ownerDocument;
    const banner = this.el(document, 'div', state === 'open' ? 'ocs__banner ocs__banner--live' : 'ocs__banner');
    banner.setAttribute('role', 'status');
    const text = this.el(document, 'p', 'ocs__banner-text');
    banner.appendChild(text);
    const { opens, ends, zone } = this.windowOf;
    if (state === 'before') {
      const sameDay = this.day(opens, zone) === this.day(now, zone);
      const words = sameDay ? this.words.opens : this.words.opens_on;
      text.appendChild(this.el(document, 'strong', '', this.fill(words, { time: this.time(opens, zone), date: this.date(opens, zone) })));
      return banner;
    }
    if (state === 'open') {
      text.append(this.el(document, 'strong', '', this.words.open), ` ${this.fill(this.words.open_until, { time: this.time(ends, zone) })}`);
      banner.appendChild(this.person
        ? this.link(document, this.words.join, this.join, 'ocs__btn accent fill ocs__banner-action')
        : this.link(document, this.words.sign_in, `${this.baseurl}/login`, 'ocs__btn ocs__banner-action'));
      return banner;
    }
    text.appendChild(this.el(document, 'strong', '', this.words.ended));
    const chat = this.member ? this.CallLink.toChat(this.placeOf, this.baseurl) : null;
    if (chat) banner.appendChild(this.link(document, this.words.records, chat, 'ocs__btn ocs__banner-action'));
    return banner;
  }

  // The new banner goes in as the old one leaves: the grammar rises it in (opacity under reduced motion).
  show(banner) {
    const old = this.section.querySelector('.ocs__banner, p.ocs__text');
    if (old && this.motion) this.motion.Motion.leave(old);
    else if (old) old.remove();
    this.section.appendChild(banner);
  }

  unavailable() {
    this.show(this.el(this.section.ownerDocument, 'p', 'ocs__text', this.words.unavailable));
  }

  destroy() {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
    this.section?.replaceChildren();
  }

  time(instant, zone) {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date(instant));
  }

  date(instant, zone) {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(instant));
  }

  day(instant, zone) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant));
  }

  fill(text, values) {
    return String(text ?? '').replace(/\{(\w+)\}/g, (place, name) => (Object.hasOwn(values, name) ? String(values[name]) : place));
  }

  link(document, text, href, className) {
    const anchor = this.el(document, 'a', className, text);
    anchor.setAttribute('href', href);
    return anchor;
  }

  el(document, tag, className, text = null) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = String(text);
    return node;
  }
}
