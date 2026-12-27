// The hub opened for the tests that change classes and assignments: the real page, views and vr-source.js, with a
// stand-in for vr-backend behind fetch. It adds what dialogs and messages need to the stand-in page.
import { CalendarView } from '../js/calendar-view.js';
import { make } from '../js/dom.js';
import { createSampleSource } from '../js/sample-source.js';
import { StudentToday } from '../js/student-view.js';
import { StudentsView } from '../js/students-view.js';
import { TeacherToday } from '../js/teacher-today.js';
import { createVrSource } from '../js/vr-source.js';
import { document, fakeEvent, named, rest, window } from './helpers.mjs';
import { realMap } from './progress-fixtures.mjs';
import { details, open, root, STUDENT, TEACHER, visit, words, work } from './stand-ins.mjs';

const Element = Object.getPrototypeOf(document.createElement('div'));
for (const [name, value] of Object.entries({ min: '', max: '', maxLength: -1, rows: 2, onfocus: null })) {
  Object.defineProperty(Element, name, { value, writable: true, configurable: true });
}
Element.focus = function focus() {
  document.activeElement = this;
  this.onfocus?.(fakeEvent('focus'));
};
Element.showPopover = function showPopover() { this.popoverOpen = true; };
Element.hidePopover = function hidePopover() { this.popoverOpen = false; };
Element.showModal = function showModal() { this.open = true; };
Element.close = function close() {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(fakeEvent('close'));
};

// A message leaves by itself after 8 seconds. The tests don't wait for that before they end.
const wait = globalThis.setTimeout;
globalThis.setTimeout = (work, ms, ...more) => {
  const timer = wait(work, ms, ...more);
  if (ms >= 8000) timer.unref();
  return timer;
};

export { document, rest, STUDENT, TEACHER, words };

// The sample's classes are this teacher's own.
const OWNER = { ...TEACHER, uid: 'sample-teacher' };
export const views = { StudentToday, TeacherToday, StudentsView, CalendarView };
export const MAP = realMap();
export const ADVENTURES = MAP.modules.map((module) => ({
  url: `/preview${module.adventure}`, title: module.title, mission_ids: module.missions.map(({ id }) => id),
}));

export const refusal = (status, message) => Object.assign(new Error(message), { status });

/** The adventures as Jekyll draws them. */
function catalogOf(adventures) {
  return make('div', {}, make('div', { className: 'ocs__grid' }, ...adventures.map(({ url, title }) => {
    const link = make('a', {}, title);
    link.setAttribute('href', url);
    return make('article', { className: 'ocs__grid-cell' }, make('h3', {}, link));
  })));
}

/** vr-backend with classes that remember: its routes, answered by the sample's own rows. */
export function rememberingBackend({ now = new Date() } = {}) {
  const sample = createSampleSource({ role: 'teacher', map: MAP, now });
  const routes = [
    ['GET', '/api/vr/missions', () => sample.catalog()],
    ['GET', '/api/admin/accounts', () => sample.accounts()],
    ['GET', '/api/section', () => sample.sections()],
    ['GET', '/api/vr/classes', () => sample.classes()],
    ['POST', '/api/vr/classes', (body) => sample.addClass(body.name)],
    ['PUT', '/api/vr/classes/:id', (body, id) => sample.renameClass(id, body.name)],
    ['DELETE', '/api/vr/classes/:id', (body, id) => sample.deleteClass(id)],
    ['GET', '/api/vr/classes/:id/results', (body, id) => sample.classResults(id)],
    ['POST', '/api/vr/classes/:id/learners', (body, id) => sample.addLearners(id, body.uids)],
    ['DELETE', '/api/vr/classes/:id/learners/:uid', (body, id, uid) => sample.removeLearner(id, decodeURIComponent(uid))],
    ['POST', '/api/vr/classes/:id/assignments', (body, id) => sample.addAssignment(id, body)],
    ['PUT', '/api/vr/assignments/:id', (body, id) => sample.editAssignment(id, body)],
    ['DELETE', '/api/vr/assignments/:id', (body, id) => sample.deleteAssignment(id)],
    ['GET', '/api/learners/:uid/progress', (body, uid) => sample.progress(decodeURIComponent(uid))],
  ].map(([method, path, answer]) => ({ method, pattern: new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`), answer }));
  return (method, path, body) => {
    const route = routes.find((one) => one.method === method && one.pattern.test(path));
    if (!route) return refusal(404, `no route ${method} ${path}`);
    return route.answer(body, ...route.pattern.exec(path).slice(1));
  };
}

/** Ways to use a hub that is open. */
export function waysToUse(calls = [], bodies = []) {
  const nameOf = (element) => element.getAttribute('aria-label') ?? element.textContent;
  const dialog = () => root.querySelector('dialog');
  return {
    calls,
    changes: () => calls.filter((call) => !call.startsWith('GET')),
    /** What the last request with this method sent. */
    lastBodyOf: (method) => bodies[calls.findLastIndex((call) => call.startsWith(method))],
    text: () => root.textContent,
    work: () => work().querySelector('.vr-hub__view').textContent,
    details: () => details().textContent,
    menu: () => root.querySelectorAll('.ocs__hub-card').map((card) => card.textContent),
    toast: () => root.querySelector('.ocs__toasts')?.querySelector('.ocs__banner-text')?.textContent ?? '',
    alert: () => root.querySelector('.ocs__toasts')?.querySelector('[role="alert"]').querySelector('.ocs__banner-text')?.textContent ?? '',
    dialog,
    field: (name) => dialog().querySelector(`[id="vr-hub-field-${name}"]`),
    search: (label) => root.querySelector(`[id="admin-search-${label}"]`),
    go: visit,
    has: (name) => named(root, 'button', name).length > 0,
    async press(name, { within = root, wait = true } = {}) {
      const [found] = named(within, 'button', name);
      if (!found) throw new Error(`no button "${name}": ${within.querySelectorAll('button').map(nameOf).join(', ')}`);
      if (!found.disabled) { found.focus(); found.click(); }
      if (wait) await rest(12);
      return found;
    },
    async submit({ wait = true } = {}) {
      dialog().querySelector('form').dispatchEvent(fakeEvent('submit'));
      if (wait) await rest(12);
    },
    choose(uid) { dialog().querySelectorAll('.ocs__menu-item').find((row) => row.textContent.includes(uid)).click(); },
    /** The red answer to a question in place of the buttons, such as "Remove 3", or undefined without a question. */
    yes: () => dialog()?.querySelectorAll('button').find((button) => button.type === 'button' && button.className.includes('alert-red')),
    pickClass: async (name) => { root.querySelectorAll('.ocs__hub-card').find((card) => card.textContent.startsWith(name)).click(); await rest(12); },
  };
}

/**
 * Opens the hub at `hash`. `answer(method, path, body)` is what vr-backend says: a value, an Error to refuse with
 * (status 0 is no answer at all), or text that isn't JSON.
 * `who()` is what `/api/id` says, when that isn't the page's `person`.
 * `calls` has every request as "METHOD /path".
 */
export async function openHub({ hash = '', answer = rememberingBackend(), person = OWNER, who = null, adventures = ADVENTURES, wide = true } = {}) {
  const calls = [];
  const bodies = [];
  const page = Object.assign(waysToUse(calls, bodies), { person }); // `person` is who the cookie belongs to
  const fetch = async (url, { method, body, headers = {} }) => {
    const path = url.replace('https://vr.test', '');
    const sent = body === undefined ? undefined : JSON.parse(body);
    calls.push(`${method} ${path}`);
    bodies.push(sent);
    let said;
    try {
      if (path === '/api/id' && !page.person) throw refusal(401, 'Authentication required.');
      const expected = headers['X-VR-Person'];
      if (expected !== undefined && decodeURIComponent(expected) !== page.person?.uid) {
        calls.pop(); // refused before anything is read or done
        bodies.pop();
        throw Object.assign(refusal(409, 'Somebody else is signed in now.'), { changed_person: true });
      }
      said = path === '/api/id' ? (who?.() ?? page.person) : await answer(method, path, sent);
    } catch (error) {
      said = error;
    }
    if (said?.status === 0) throw new TypeError('Failed to fetch'); // no answer came
    // Text is an answer that isn't the server's, such as a Wi-Fi sign-in page.
    const reply = (status, value) => ({ ok: status < 400, status, text: async () => (typeof value === 'string' ? value : JSON.stringify(value)) });
    return said instanceof Error ? reply(said.status, { message: said.message, changed_person: said.changed_person }) : reply(200, said ?? {});
  };
  window.confirm = () => true;
  const catalog = catalogOf(adventures);
  await open(createVrSource({ baseUrl: 'https://vr.test', fetchOptions: {}, words, fetch }), { hash, views, map: MAP, adventures, catalog, wide });
  await rest(12);
  return page;
}

/** Opens sample mode, as the page does: no request. */
export async function openSample({ hash = '', role = 'teacher', now = new Date() } = {}) {
  window.confirm = () => true;
  await open(createSampleSource({ role, map: MAP, now }), {
    hash, views, map: MAP, adventures: ADVENTURES, catalog: catalogOf(ADVENTURES), sample: role,
  });
  await rest(12);
  return waysToUse();
}
