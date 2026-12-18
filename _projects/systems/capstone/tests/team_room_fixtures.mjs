// Shared stand-ins for the Team Room's tests: the team chat's records, each section's words (read
// from its real file), a motion kit that records what it was asked to do, and a section context.
import { readdirSync, readFileSync } from 'node:fs';

import { RecordMarkers } from '../../messages/js/record-markers.js';
import { TeamRecords } from '../js/team-records.js';

export const GROUP_ID = 7;
export const NOW = new Date('2026-12-16T20:00:00Z'); // Wednesday, 12:00 PM in Los Angeles
export const ZONE = Object.freeze({ locale: 'en-US', timeZone: 'America/Los_Angeles' });

export const roles = (...names) => names.map(name => ({ name }));
export const student = { id: 1, uid: 'ana', name: 'Ana Student', roles: roles('ROLE_USER', 'ROLE_STUDENT') };
export const mentor = { id: 3, uid: 'pat', name: 'Pat Mentor', roles: roles('ROLE_USER', 'ROLE_MENTOR') };
export const teacher = { id: 8, uid: 'mort', name: 'Mr. Mortensen', roles: roles('ROLE_USER', 'ROLE_TEACHER') };
export const team = {
  id: GROUP_ID,
  name: 'OCS Comm and Cap',
  members: [{ id: 1, name: 'Ana Student' }, { id: 2, name: 'Ben Student' }, { id: 3, name: 'Pat Mentor', mentor: true }],
};
export const teamWithoutMentor = { ...team, members: team.members.filter(member => !member.mentor) };

export const msg = (id, date, message, author = 'Sam Student') => ({ id, author, author_uid: 'sam', message, date, edited: false, image: null });
export const started = (room, purpose = '') => `[[call:started|${room}|GROUP|${GROUP_ID}${purpose ? `|${purpose}` : ''}]]`;
export const ended = (room, from, to, people = 'Sam%20Student:ROLE_STUDENT', more = 0, purpose = '') =>
  `[[call:ended|${room}|GROUP|${GROUP_ID}|${from}|${to}|${people}|${more}${purpose ? `|${purpose}` : ''}]]`;

/** The seeded chat: a call on Monday with minutes, then a question on Tuesday. */
export const CHAT = Object.freeze([
  msg(1, '2026-12-14T17:00:00Z', 'hello team'),
  msg(2, '2026-12-14T18:00:00Z', started(41), 'Spring'),
  msg(3, '2026-12-14T18:20:00Z', '[[agenda]] Fix the login page'),
  msg(4, '2026-12-14T18:42:00Z', ended(41, '2026-12-14T18:00:00Z', '2026-12-14T18:42:00Z',
    'Sam%20Student:ROLE_STUDENT,Morgan%20Mentor:ROLE_MENTOR', 2), 'Spring'),
  msg(5, '2026-12-14T18:45:00Z', '[[minutes]]\nWins: the demo ran\nBlockers: none', 'Morgan Mentor'),
  msg(6, '2026-12-15T17:00:00Z', '[[ask]] How do we deploy?'),
]);

export const recordsOf = (messages = CHAT) => TeamRecords.fromMessages(messages, { groupId: GROUP_ID, RecordMarkers });

// A section file's fields, read the way Jekyll reads these simple files (two levels, quoted strings).
export function readSection(name) {
  const entry = {};
  let nested = null;
  readFileSync(new URL(`../data/team_room_sections/${name}.yml`, import.meta.url), 'utf8').split('\n').forEach(line => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    const top = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (top) {
      nested = top[2] === '' ? top[1] : null;
      entry[top[1]] = nested ? {} : (/^-?\d+$/.test(top[2]) ? Number(top[2]) : /^(true|false)$/.test(top[2]) ? top[2] === 'true' : top[2].replace(/^"(.*)"$/, '$1'));
      return;
    }
    const inner = /^\s+([a-z_]+):\s*(.*)$/.exec(line);
    if (inner && nested) entry[nested][inner[1]] = inner[2].replace(/^"(.*)"$/, '$1');
  });
  return entry;
}

export const sectionNames = () => readdirSync(new URL('../data/team_room_sections/', import.meta.url))
  .filter(name => name.endsWith('.yml')).map(name => name.replace(/\.yml$/, '')).sort();

/** The motion kit's shape, recording each call; Flap.set writes the text so a test can read it. */
export function fakeMotion({ reduced = false } = {}) {
  const calls = { flap: [], pending: [], done: [], moved: [] };
  const Motion = {
    get reduced() { return reduced; },
    move(parent, node, before = null) {
      calls.moved.push(node);
      parent.insertBefore(node, before);
    },
    leave(element) { element.remove(); },
  };
  const Flap = {
    set(element, text) {
      calls.flap.push(String(text));
      element.setAttribute('aria-label', String(text));
      element.textContent = String(text);
    },
  };
  const Feedback = {
    pending(button, label) {
      calls.pending.push(label);
      button.disabled = true;
      return () => { button.disabled = false; };
    },
    done(button, label) { calls.done.push(label); },
  };
  return { Motion, Flap, Feedback, Toasts: { show() {}, clear() {} }, calls };
}

export function fakeStorage(values = {}) {
  const store = new Map(Object.entries(values));
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key),
    store,
  };
}

/** A section's context, as TeamRoom builds it; overrides win. */
export function sectionContext(id, overrides = {}) {
  const texts = {};
  sectionNames().forEach(name => { texts[name] = readSection(name).text ?? {}; });
  const state = { hidden: false };
  return {
    entry: { id },
    texts: texts[id] ?? {},
    textsFor: name => texts[name] ?? {},
    group: team,
    viewer: student,
    groupName: team.name,
    baseurl: '',
    api: { request: async () => ({ ok: false, status: 404, data: null }) },
    RecordMarkers,
    callLink: null,
    calendarUrl: '/calendar',
    upcomingUrl: null,
    motion: fakeMotion(),
    storage: fakeStorage(),
    now: () => NOW,
    ...ZONE,
    IntersectionObserver: null,
    hide(hidden) { state.hidden = Boolean(hidden); },
    get hidden() { return state.hidden; },
    refresh: async () => {},
    ...overrides,
  };
}

/** The text a node shows, with runs of space made one. */
export const shown = node => node.textContent.replace(/\s+/g, ' ').trim();

/** setTimeout and clearTimeout on a clock the test moves with tick(ms). */
export function fakeTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map();
  return {
    setTimeout(callback, ms = 0) {
      const id = nextId++;
      pending.set(id, { at: now + ms, callback });
      return id;
    },
    clearTimeout(id) { pending.delete(id); },
    tick(ms) {
      const until = now + ms;
      for (;;) {
        const due = [...pending.entries()].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].callback();
      }
      now = until;
    },
    get pending() { return pending.size; },
  };
}

/**
 * An IntersectionObserver the test drives: show(targets, ratio) tells every observer watching them
 * that they are in view (ratio > 0) or out of it (0), as the browser's callback would.
 */
export function fakeIntersections() {
  const observers = [];
  class FakeIntersectionObserver {
    constructor(callback, options = {}) {
      this.callback = callback;
      this.options = options;
      this.targets = new Set();
      observers.push(this);
    }

    observe(target) { this.targets.add(target); }

    unobserve(target) { this.targets.delete(target); }

    disconnect() {
      this.targets.clear();
      this.disconnected = true;
    }
  }
  const show = (targets, ratio = 1) => {
    observers.filter(observer => !observer.disconnected).forEach(observer => {
      const entries = targets.filter(target => observer.targets.has(target))
        .map(target => ({ target, isIntersecting: ratio > 0, intersectionRatio: ratio }));
      if (entries.length) observer.callback(entries, observer);
    });
  };
  return { IntersectionObserver: FakeIntersectionObserver, observers, show };
}
