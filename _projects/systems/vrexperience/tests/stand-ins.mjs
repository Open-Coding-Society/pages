// What the hub's page tests share: a source and views that follow the contract, and the page itself opened with them.
import assert from 'node:assert/strict';
import { beforeEach } from 'node:test';
import { make } from '../js/dom.js';
import { HubData } from '../js/hub-data.js';
import { startHub } from '../js/hub-page.js';
import { document, named, rest, window, words as readWords } from './helpers.mjs';

export const words = readWords();
export const { shell: text, errors } = words;
export const TEACHER = { uid: 'tess', name: 'Tess Sample', role: 'Teacher', is_teacher: true, is_admin: false, limited: false };
export const STUDENT = { uid: 'ana', name: 'Ana Sample', role: 'User', is_teacher: false, is_admin: false, limited: false };
export const GUEST = { uid: 'g1', name: 'Guest One', role: 'Guest', is_teacher: false, is_admin: false, limited: true };
export const CLASSES = [
  { id: 3, name: 'Period 2', owner: { uid: 'tess', name: 'Tess Sample' }, learners: 2, assignments: 1 },
  { id: 4, name: 'Period 5', owner: { uid: 'tom', name: 'Tom Sample' }, learners: 9, assignments: 0 },
];
export const refused = (status, message = 'refused') => Object.assign(new Error(message), { status });

/** vr-backend with one browser's OCS cookie: `person` is who the cookie belongs to. */
export function standInSource(person, answers = {}) {
  const source = {
    kind: 'vr', person, calls: [],
    me: async () => {
      source.calls.push('me');
      if (!source.person) throw refused(401);
      return source.person;
    },
    classes: async () => { source.calls.push('classes'); return { classes: CLASSES }; },
    classResults: async (id) => ({ class: CLASSES.find((one) => one.id === id), assignments: [], rows: [{ uid: 'ana', name: 'Ana Sample', active: true, results: [] }] }),
    progress: async () => ({ modules: [] }),
    mine: async () => ({ assignments: [] }),
    ...answers,
  };
  return source;
}

/** A view that writes down what it was asked, and shows a name so a test can look for what was left behind. */
function standInView(kind, log) {
  return class {
    constructor(options) {
      this.options = options;
      this.element = make('div', {});
      log.views[kind] = this;
    }

    async show(params) {
      log.shown.push([kind, params]);
      if (log.fail) throw log.fail;
      const { data, showDetails } = this.options;
      this.element.replaceChildren(
        make('p', {}, `${kind} for ${data.person.name}`),
        make('button', { type: 'button', onclick: () => this.open('Ana Sample') }, 'Open Ana'),
        make('a', { href: '#calendar' }, 'See the calendar'),
      );
      if (params.uid) {
        const { rows } = await data.results();
        showDetails(this.summary ??= make('div', {}, make('button', { type: 'button' }, 'Next')), rows[0].name);
      } else showDetails(null);
    }

    open(title) { this.options.showDetails(make('div', {}, `About ${title}`), title); }

    clear() { this.element.replaceChildren(); log.cleared.push(kind); }
  };
}

export const stored = new Map();
export const kept = new Map(); // what this tab keeps, also when the page loads again
export let log;
export let root;
export let moved;
export let reloads; // what was on the page each time it was loaded again
let opened; // the source and the options, for the page that comes after a reload
export let minutes; // what runs once a minute, for a test to run

beforeEach(() => {
  stored.clear();
  kept.clear();
  reloads = [];
  log = { shown: [], cleared: [], views: {}, fail: null };
  moved = [];
  minutes = [];
  globalThis.setInterval = (run, ms) => { if (ms === 60_000) minutes.push(run); };
  window.listeners = [];
  document.listeners = [];
  window.localStorage = {
    getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: (key) => stored.delete(key),
  };
  window.sessionStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  window.location = { hash: '', reload };
  window.scrollTo = () => {}; // the table keeps the page's place
  const move = (how) => (_state, _title, hash) => { moved.push([how, hash]); window.location.hash = hash; };
  window.history = { pushState: move('push'), replaceState: move('replace') };
  root = make('div', { className: 'vr-hub' });
  document.body.replaceChildren(root);
  document.activeElement = document.body;
});

/** The whole page again, at the same address, a moment after it was asked for. */
function reload() {
  reloads.push(root.textContent);
  Promise.resolve().then(() => {
    root.replaceChildren();
    window.listeners = [];
    document.listeners = [];
    return open(opened.source, { ...opened.options, hash: window.location.hash });
  });
}

export async function open(source, options = {}) {
  opened = { source, options };
  return start(source, options);
}

async function start(source, { hash = '', wide = true, sample = null, ...more } = {}) {
  window.location.hash = hash;
  const catalog = make('div', {}, make('ul', { className: 'post-list' }, make('li', {}, make('a', { className: 'post-link' }, 'Build a network'))));
  root.append(catalog);
  const hub = await startHub({
    root, catalog, source, HubData, words, map: null, adventures: [], sample,
    views: Object.fromEntries(['StudentToday', 'TeacherToday', 'StudentsView', 'CalendarView'].map((kind) => [kind, standInView(kind, log)])),
    baseurl: '/preview', address: '/preview/vrexperience/', ...more,
  });
  work().offsetWidth = wide ? 700 : 0; // the stylesheet's part: a pane that is hidden has no width
  return hub;
}

/** What the browser tells the page, such as that it is in sight again. */
export const fires = async (target, type, more = {}) => { target.dispatchEvent({ type, ...more }); await rest(16); };
export const comesBack = () => fires(document, 'visibilitychange');
/** They sign out on OCS's own page, in another tab, and come back to this one. */
export const signsOut = (source) => { source.person = null; return comesBack(); };
/** Nobody's name, class, dialog or address is left, and the way to sign in is there. */
export function nothingLeft() {
  assert.doesNotMatch(root.textContent, /Sample|Period/);
  assert.equal(window.location.hash, '#today');
  assert.equal(root.querySelectorAll('dialog').length + root.querySelectorAll('.ocs__toasts').length, 0);
  assert.deepEqual(logins(), ['/preview/login']);
  assert.equal(stored.size + kept.size, 0);
}
export const logins = () => root.querySelectorAll('a').map(({ href }) => href).filter((href) => href.includes('login'));

export const work = () => root.querySelector('.vr-hub__work');
export const details = () => root.querySelector('.vr-hub__details');
export const pane = () => root.querySelector('.vr-hub__panes').dataset.pane;
export const tabs = () => root.querySelectorAll('.ocs__tabs-btn').map((tab) => tab.textContent);
export const current = () => root.querySelector('[aria-current="page"]')?.textContent;
export const status = () => root.querySelector('.vr-hub__status').textContent;
export const press = async (name, tag = 'button') => { const [found] = named(root, tag, name); assert.ok(found, `there is a ${tag} "${name}"`); found.focus(); found.click(); await rest(); return found; };
/** What a click on a link to an address does in a browser. */
export const visit = async (hash) => { window.location.hash = hash; window.dispatchEvent({ type: 'hashchange' }); await rest(16); };
