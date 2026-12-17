// The Night at the Museum passport (/events/passport/?event=<slug>; UI-DIRECTION 6.11): a visitor's
// stamp card for one event's booths. The booths come in the page (rendered from front matter at
// build time); stamps live only in this browser's localStorage under ocs-passport:<slug>, so there
// is no account and no server call. A booth's printed QR opens #booth=<n>; the number can be typed.
// A stamp rises in (the grammar's ocs__enter) with Haptics.success(); the last one plays the
// full-card moment once: one Land on its cell, Haptics.success() and "You visited every booth".
import { EventTime } from './event-time.js';

const BOOTH_HASH = /^#booth=(\d{1,3})$/;
const LAND_MS = 1500;

/** PassportModel: the stamps of one event, as stored. */
export class PassportModel {
  static key(slug) {
    return `ocs-passport:${slug}`;
  }

  /** [{booth, at}] from storage, each booth once; anything else in the value is dropped. */
  static read(storage, slug) {
    let stored;
    try {
      stored = JSON.parse(storage.getItem(PassportModel.key(slug)) ?? '[]');
    } catch {
      return [];
    }
    const seen = new Set();
    return (Array.isArray(stored) ? stored : []).filter((stamp) => {
      const ok = Number.isSafeInteger(stamp?.booth) && stamp.booth > 0 && Number.isFinite(stamp?.at) && !seen.has(stamp.booth);
      if (ok) seen.add(stamp.booth);
      return ok;
    }).map(({ booth, at }) => ({ booth, at }));
  }

  /** The stamps with booth added at `at`, unless it is already stamped. */
  static stamp(stamps, booth, at) {
    return stamps.some((stamp) => stamp.booth === booth) ? stamps : [...stamps, { booth, at }];
  }

  static boothFromHash(hash) {
    const match = BOOTH_HASH.exec(String(hash ?? ''));
    return match ? Number(match[1]) : null;
  }

  static complete(event, stamps) {
    const stamped = new Set(stamps.map((stamp) => stamp.booth));
    return event.booths.length > 0 && event.booths.every((booth) => stamped.has(booth.n));
  }
}

/** Passport.start(root, {data, storage, motion, location, history, events, timers, now, baseurl}). events is
 * the window, whose hashchange is a booth's code opened in this same tab. */
export class Passport {
  static start(root, options) {
    const passport = new Passport(root, options);
    passport.open();
    return passport;
  }

  constructor(root, { data, storage, motion, location, history, events = null, timers = globalThis, now = () => Date.now(), baseurl = '' }) {
    this.root = root;
    this.document = root.ownerDocument;
    this.words = data?.texts ?? {};
    this.events = Array.isArray(data?.events) ? data.events : [];
    this.storage = storage;
    this.motion = motion;
    this.location = location;
    this.history = history;
    this.timers = timers;
    this.now = now;
    this.baseurl = String(baseurl).replace(/\/+$/, '');
    this.parts = {};
    this.eventTarget = events;
    this.onHash = () => this.scanned();
  }

  page() {
    return `${this.baseurl}/events/passport/`;
  }

  open() {
    const slug = new URLSearchParams(this.location.search ?? '').get('event');
    this.event = this.events.find((event) => event.slug === slug) ?? (this.events.length === 1 ? this.events[0] : null);
    if (!this.event) {
      this.chooser();
      return;
    }
    this.stamps = PassportModel.read(this.storage, this.event.slug);
    this.ended = this.now() >= EventTime.window({ day: this.event.day, start: this.event.start_time, end: this.event.end_time, zone: this.event.timezone }).end.getTime();
    this.build();
    this.scanned();
    this.eventTarget?.addEventListener('hashchange', this.onHash);
  }

  // A booth's code (#booth=<n>), when the page opens and when a code opened in this same tab changes
  // only the hash (no reload). The address then keeps the event, not the booth, so a reload doesn't
  // stamp again; replaceState fires no hashchange.
  scanned() {
    const booth = PassportModel.boothFromHash(this.location.hash);
    if (booth === null) return;
    this.history?.replaceState(null, '', `${this.page()}?event=${encodeURIComponent(this.event.slug)}`);
    if (!this.ended) this.collect(booth);
  }

  destroy() {
    this.eventTarget?.removeEventListener('hashchange', this.onHash);
  }

  // No event named: the events with booths, or a line saying there are none.
  chooser() {
    const heading = this.el('h2', '', this.words.title);
    if (!this.events.length) {
      this.root.replaceChildren(heading, this.el('p', 'ocs__text', this.words.none));
      return;
    }
    const list = this.el('p', 'ocs__links');
    this.events.forEach((event) => {
      const link = this.el('a', 'ocs__btn', event.title);
      link.setAttribute('href', `${this.page()}?event=${encodeURIComponent(event.slug)}`);
      list.appendChild(link);
    });
    this.root.replaceChildren(heading, this.el('p', 'ocs__lead', this.words.choose), list);
  }

  build() {
    const event = this.event;
    const readout = this.el('dl', 'ocs__readout');
    const item = (label, value) => {
      const wrap = this.el('div', 'ocs__readout-item');
      const dd = this.el('dd', '', value);
      wrap.append(this.el('dt', '', label), dd);
      readout.appendChild(wrap);
      return dd;
    };
    item(this.words.booths, String(event.booths.length));
    this.parts.count = item(this.words.stamps, String(this.stamps.length));
    this.parts.progress = this.el('progress', 'ocs__progress');
    this.parts.progress.setAttribute('max', String(event.booths.length));
    // The status line holds one banner at a time. A plain wrapper, hidden while it says nothing, so
    // an empty one leaves no gap in the card's stack (an ocs__stack's display would beat [hidden]).
    this.parts.status = this.el('div', '');
    this.parts.status.setAttribute('aria-live', 'polite');
    this.parts.status.setAttribute('data-passport-status', '');
    this.parts.status.hidden = true;
    // One row per booth (the grammar's entity list, which drops the theme's bullets and indent): a
    // gallery's square tiles fill a phone one at a time.
    this.parts.grid = this.el('ul', 'ocs__entity-list');
    this.parts.grid.setAttribute('data-passport-stamps', '');
    this.parts.empty = this.el('p', 'ocs__text', this.words.empty);
    this.parts.empty.setAttribute('data-passport-empty', '');
    const back = this.el('a', 'ocs__btn', this.words.event_link);
    back.setAttribute('href', `${this.baseurl}${event.url}`);
    // One ocs__stack spaces the card's parts; the title with its time, and the count with its bar,
    // stay together.
    const group = (...nodes) => {
      const wrap = this.el('div', '');
      wrap.append(...nodes);
      return wrap;
    };
    const card = this.el('div', 'ocs__stack');
    card.append(group(this.el('h2', '', event.title), this.el('p', 'ocs__text', event.when)), group(readout, this.parts.progress), this.parts.status, this.parts.grid, this.parts.empty);
    if (!this.ended) card.appendChild(this.form());
    card.appendChild(group(this.el('p', 'ocs__text', this.words.kept), this.links(back)));
    this.root.replaceChildren(card);
    if (this.ended) this.say('ocs__banner', this.words.ended);
    else if (PassportModel.complete(event, this.stamps)) this.say('ocs__banner ocs__banner--live', this.words.complete);
    this.draw();
  }

  // The typed fallback: the booth's number from its card.
  form() {
    const form = this.el('form', 'ocs__stack');
    const field = this.el('div', 'ocs__field');
    const label = this.el('label', 'ocs__label', this.words.type_label);
    label.setAttribute('for', 'passport-booth');
    const input = this.el('input', 'ocs__input');
    Object.entries({ id: 'passport-booth', type: 'text', inputmode: 'numeric', autocomplete: 'off', 'aria-describedby': 'passport-booth-hint' })
      .forEach(([name, value]) => input.setAttribute(name, value));
    const hint = this.el('small', '', this.words.type_hint);
    hint.id = 'passport-booth-hint';
    field.append(label, input, hint);
    const button = this.el('button', 'ocs__btn accent fill large', this.words.type_button);
    button.setAttribute('type', 'submit');
    form.append(field, this.links(button));
    let clearFailure = null;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const booth = /^\s*\d{1,3}\s*$/.test(input.value) ? Number(input.value) : null;
      // A number that isn't a booth is this field's error alone; the banner is for scanned codes.
      if (booth !== null && this.event.booths.some((each) => each.n === booth)) {
        this.collect(booth);
        input.value = '';
        clearFailure?.();
        clearFailure = null;
        field.removeAttribute('data-state');
        return;
      }
      clearFailure = this.motion?.Feedback.failed(field, { message: this.words.no_booth, field: input }) ?? null;
    });
    this.parts.field = field;
    return form;
  }

  // Stamps a booth of this event; says so when the number isn't one. Returns whether it is a booth.
  collect(n) {
    const booth = this.event.booths.find((each) => each.n === n);
    if (!booth) {
      this.say('ocs__banner ocs__banner--warn', this.words.unknown);
      return false;
    }
    const wasComplete = PassportModel.complete(this.event, this.stamps);
    const before = this.stamps.length;
    this.stamps = PassportModel.stamp(this.stamps, n, this.now());
    if (this.stamps.length === before) {
      // Already stamped: a warning goes, and a full card keeps saying so.
      if (wasComplete) this.say('ocs__banner ocs__banner--live', this.words.complete);
      else this.quiet();
      return true;
    }
    this.quiet();
    this.storage.setItem(PassportModel.key(this.event.slug), JSON.stringify(this.stamps));
    const complete = PassportModel.complete(this.event, this.stamps);
    const celebrate = complete && !wasComplete && this.storage.getItem(`${PassportModel.key(this.event.slug)}:done`) !== '1';
    this.draw({ fresh: n, land: celebrate });
    this.motion?.Flap.set(this.parts.count, String(this.stamps.length), { label: `${this.words.stamps} ${this.stamps.length}` });
    this.motion?.Haptics.success();
    if (complete) this.say('ocs__banner ocs__banner--live', this.words.complete);
    if (celebrate) this.storage.setItem(`${PassportModel.key(this.event.slug)}:done`, '1');
    return true;
  }

  // The rows, one per booth: the stamp (the team's initials in the accent) or an empty seat, beside
  // the team's name and the time it was stamped. The fresh stamp rises in; the last of a full card
  // lands once and its tint settles away.
  draw({ fresh = null, land = false } = {}) {
    const stamped = new Map(this.stamps.map((stamp) => [stamp.booth, stamp.at]));
    const zone = this.event.timezone;
    const cells = this.event.booths.map((booth) => {
      const at = stamped.get(booth.n);
      const cell = this.el('li', '');
      const avatar = this.el('abbr', at === undefined ? 'ocs__avatar ocs__avatar--empty' : 'ocs__avatar', at === undefined ? '?' : Passport.initials(booth.team));
      avatar.setAttribute('title', booth.team);
      const text = this.el('div', '');
      text.appendChild(this.el('strong', '', booth.team));
      const row = this.el('div', 'ocs__keypoint');
      row.append(avatar, text);
      cell.appendChild(row);
      if (at === undefined) {
        cell.setAttribute('aria-label', this.fill(this.words.not_yet, { team: booth.team }));
      } else {
        const time = this.el('time', '', this.time(at, zone));
        time.setAttribute('datetime', new Date(at).toISOString());
        text.append(this.el('br', ''), time);
        cell.setAttribute('data-stamped', '');
        cell.setAttribute('aria-label', this.fill(this.words.stamped, { team: booth.team, time: this.time(at, zone) }));
      }
      if (booth.n === fresh) {
        avatar.classList.add('ocs__enter');
        if (land) {
          cell.setAttribute('data-fresh', 'landing');
          this.timers.setTimeout(() => cell.removeAttribute('data-fresh'), LAND_MS);
        }
      }
      return cell;
    });
    this.parts.grid.replaceChildren(...cells);
    this.parts.progress.setAttribute('value', String(this.stamps.length));
    this.parts.progress.textContent = `${this.stamps.length}/${this.event.booths.length}`;
    this.parts.empty.hidden = this.stamps.length > 0;
  }

  say(className, text) {
    const banner = this.el('div', className);
    banner.setAttribute('role', 'status');
    banner.appendChild(this.el('p', 'ocs__banner-text', text));
    this.parts.status.replaceChildren(banner);
    this.parts.status.hidden = false;
  }

  // Clears the status line and the room it took.
  quiet() {
    this.parts.status.replaceChildren();
    this.parts.status.hidden = true;
  }

  links(...children) {
    const row = this.el('p', 'ocs__links');
    row.append(...children);
    return row;
  }

  time(at, zone) {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date(at));
  }

  fill(text, values) {
    return String(text ?? '').replace(/\{(\w+)\}/g, (place, name) => (Object.hasOwn(values, name) ? String(values[name]) : place));
  }

  static initials(team) {
    const words = String(team).match(/[\p{L}\p{N}]+/gu) ?? [];
    return (words.length > 1 ? words.slice(0, 2).map((word) => word[0]) : [...(words[0] ?? '?')].slice(0, 2)).join('').toUpperCase();
  }

  el(tag, className, text = null) {
    const node = this.document.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = String(text);
    return node;
  }
}
