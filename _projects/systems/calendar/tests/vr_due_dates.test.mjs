// OCS VR due dates on /calendar: asked for only with the VR hub's mark, shown only to the person they belong to,
// on the reader's own day, and never able to be edited or to hold up the OCS calendar. The people and classes here are invented.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { filterVrDueDates, localDay, VrDueDates } from '../js/VrDueDates.js';

const MARK = 'vr-hub-signed-in';
const SERVER = 'https://vr-backend.opencodingsociety.com';
const SPRING = 'https://spring.opencodingsociety.com';
const HUB = '/pages/vrexperience/#calendar';
const ATTACK = '<img src=x onerror=alert(1)>';
const NO_FILTERS = { query: '', source: 'all', type: '', group: '', start: '', end: '' };

const real = { fetch: globalThis.fetch, warn: console.warn, TZ: process.env.TZ };
let stored;
let sent;
let listeners;

beforeEach(() => {
  stored = new Map([[MARK, '1']]);
  sent = [];
  listeners = {};
  globalThis.window = { addEventListener: (type, listener) => { listeners[type] = listener; } };
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, removeItem: (key) => stored.delete(key) };
  globalThis.location = { hostname: 'pages.opencodingsociety.com' };
  console.warn = () => {};
  process.env.TZ = 'America/Los_Angeles';
});

afterEach(() => {
  globalThis.fetch = real.fetch;
  console.warn = real.warn;
  delete globalThis.window;
  delete globalThis.localStorage;
  delete globalThis.location;
  if (real.TZ === undefined) delete process.env.TZ;
  else process.env.TZ = real.TZ;
});

/** Both servers, with these answers by path; a number is an answer with that status. Ana is signed in to OCS. */
function serve(given) {
  const answers = { '/api/person/get': { id: 41, uid: 'ana' }, ...given };
  globalThis.fetch = async (url, options) => {
    sent.push({ url, options });
    const answer = answers[new URL(url).pathname] ?? 404;
    return typeof answer === 'number' ? new Response('{}', { status: answer }) : Response.json(answer);
  };
}

/** An open calendar page: `dates` loads the VR dates, `shown()` lists the events they put on the calendar. */
function openPage(options) {
  const dates = new VrDueDates({ fetchOptions: { method: 'GET', credentials: 'include' }, javaURI: SPRING, hubUrl: HUB, ...options });
  const sources = [];
  const calendar = {
    options: {},
    setOption(name, value) { this.options[name] = value; },
    addEventSource: (source) => sources.push(source),
    getEventSourceById: (id) => {
      const at = sources.findIndex((source) => source.id === id);
      return at < 0 ? null : { remove: () => sources.splice(at, 1) };
    },
  };
  dates.watch(() => dates.drawOn(calendar, NO_FILTERS, 'my-groups'));
  return { dates, calendar, shown: () => sources.flatMap(({ events }) => events) };
}

async function load(options) {
  const { dates, shown } = openPage(options);
  await dates.reload();
  return shown();
}

/** Lets every answer that is already there arrive. */
const settle = () => new Promise((resolve) => { setTimeout(resolve, 20); });

const paths = () => sent.map(({ url }) => new URL(url).pathname);
const askedVr = () => sent.some(({ url }) => url.startsWith(SERVER));
const student = { uid: 'ana', is_teacher: false, is_admin: false };

// 11:59 PM on January 15 in San Diego.
const DUE = '2027-01-16T07:59:00Z';
const mine = (fields) => ({
  id: 1, title: 'Add a switch', class_name: 'Period 3', note: '', due_at: DUE, status: 'todo', overdue: false, ...fields,
});

test('without the hub\'s mark nothing is sent', async () => {
  serve({ '/api/id': student });
  for (const value of [undefined, '0', 'ana']) {
    if (value === undefined) stored.delete(MARK);
    else stored.set(MARK, value);
    assert.deepEqual(await load(), []);
  }
  assert.deepEqual(sent, []);
});

test('a browser that blocks site data sends nothing and still gets an answer', async () => {
  serve({ '/api/id': student });
  globalThis.localStorage = { getItem() { throw new Error('blocked'); } };
  assert.deepEqual(await load(), []);
  assert.deepEqual(sent, []);
});

test('a student sees their own assignments, with the server\'s overdue and done in words', async () => {
  serve({
    '/api/id': student,
    '/api/vr/assignments': { assignments: [
      mine(),
      mine({ id: 2, title: 'Set up a PC', status: 'started', overdue: true }),
      mine({ id: 3, title: 'Build a PC', status: 'done' }),
      mine({ id: 4, title: 'Fix a cable', status: 'late' }),
    ] },
  });
  const events = await load();
  assert.deepEqual(events.map(({ title }) => title), [
    'VR: Add a switch',
    'VR overdue: Set up a PC',
    'VR done: Build a PC',
    'VR done: Fix a cable',
  ]);
  assert.deepEqual(paths(), ['/api/person/get', '/api/id', '/api/vr/assignments']);
  for (const { url, options } of sent) {
    assert.ok(url.startsWith(url.endsWith('/api/person/get') ? `${SPRING}/` : `${SERVER}/`));
    assert.equal(options.method, 'GET');
    assert.equal(options.credentials, 'include');
    assert.equal(options.cache, 'no-store');
  }
});

test('past due is the server\'s word, not this computer\'s clock', async () => {
  serve({ '/api/id': student, '/api/vr/assignments': { assignments: [mine({ due_at: '2020-01-01T00:00:00Z' })] } });
  assert.equal((await load())[0].title, 'VR: Add a switch');
});

const result = (assignmentId, status, overdue = false) => ({ assignment_id: assignmentId, status, overdue });

test('a teacher sees the assignments of their own classes, also when they are an Admin', async () => {
  const teacher = { uid: 'kim', name: 'Kim' };
  serve({
    '/api/person/get': { id: 42, uid: 'kim' },
    '/api/id': { uid: 'kim', is_teacher: false, is_admin: true },
    '/api/vr/classes': { classes: [
      { id: 7, name: 'Period 3', owner: teacher, assignments: 3 },
      { id: 8, name: 'Period 4', owner: { uid: 'lee', name: 'Lee' }, assignments: 1 },
      { id: 9, name: 'Period 5', owner: null, assignments: 1 },
      { id: 10, name: 'Period 6', owner: teacher, assignments: 0 },
    ] },
    '/api/vr/classes/7/results': {
      class: { id: 7, name: 'Period 3' },
      assignments: [
        { id: 1, title: 'Add a switch', due_at: DUE },
        { id: 2, title: 'Set up a PC', due_at: DUE },
        { id: 3, title: 'Build a PC', due_at: DUE },
      ],
      rows: [
        { uid: 'ana', active: true, results: [result(1, 'todo', true), result(2, 'done'), result(3, 'done')] },
        { uid: 'ben', active: true, results: [result(1, 'done'), result(2, 'late'), result(3, 'todo')] },
        { uid: 'old', active: false, results: [result(1, 'todo', true), result(2, 'todo', true)] },
      ],
    },
  });
  assert.deepEqual((await load()).map(({ title }) => title), [
    'VR overdue for 1: Add a switch',
    'VR done: Set up a PC',
    'VR: Build a PC',
  ]);
  assert.deepEqual(paths(), ['/api/person/get', '/api/id', '/api/vr/classes', '/api/vr/classes/7/results']);
});

test('a teacher with work in two classes reads which class it is', async () => {
  const [owner, answer] = [{ uid: 'kim', name: 'Kim' }, (id, name) => ({ class: { id, name }, assignments: [{ id, title: 'Add a switch', due_at: DUE }], rows: [] })];
  serve({
    '/api/person/get': { id: 42, uid: 'kim' },
    '/api/id': { uid: 'kim', is_teacher: true },
    '/api/vr/classes': { classes: [{ id: 7, name: 'Period 3', owner, assignments: 1 }, { id: 8, name: 'Period 4', owner, assignments: 1 }] },
    '/api/vr/classes/7/results': answer(7, 'Period 3'),
    '/api/vr/classes/8/results': answer(8, 'Period 4'),
  });
  assert.deepEqual((await load()).map(({ title }) => title), ['VR: Add a switch (Period 3)', 'VR: Add a switch (Period 4)']);
});

test('on a phone the month gets its full height, only for somebody with VR dates', async () => {
  const heights = [];
  for (const [isPhone, assignments] of [[true, [mine()]], [false, [mine()]], [true, []]]) {
    window.matchMedia = () => ({ matches: isPhone });
    serve({ '/api/id': student, '/api/vr/assignments': { assignments } });
    const { dates, calendar } = openPage();
    await dates.reload();
    heights.push(calendar.options.contentHeight);
  }
  delete window.matchMedia;
  assert.deepEqual(heights, ['auto', undefined, undefined]);
});

test('an assignment is on the reader\'s own day', () => {
  for (const [zone, day] of [
    ['America/Los_Angeles', '2027-01-15'], ['America/New_York', '2027-01-16'], ['UTC', '2027-01-16'], ['Asia/Tokyo', '2027-01-16'],
  ]) {
    process.env.TZ = zone;
    assert.equal(localDay(DUE), day, zone);
  }
  process.env.TZ = 'America/Los_Angeles';
  assert.equal(localDay('2027-07-16T06:59:00Z'), '2027-07-15', 'in summer time too');
});

test('an assignment with no due date is left out', async () => {
  serve({
    '/api/id': student,
    '/api/vr/assignments': { assignments: [mine({ due_at: null }), mine({ id: 2, due_at: 'soon' }), mine({ id: 3 })] },
  });
  assert.deepEqual((await load()).map(({ id, start }) => [id, start]), [['vr-3', '2027-01-15']]);
});

test('a 401 or 403 removes the mark and shows nothing', async () => {
  for (const answers of [{ '/api/id': 401 }, { '/api/id': student, '/api/vr/assignments': 403 }]) {
    stored.set(MARK, '1');
    serve(answers);
    assert.deepEqual(await load(), []);
    assert.equal(stored.has(MARK), false);
  }
});

test('any other failure shows nothing and keeps the mark', async () => {
  const failures = [
    () => serve({ '/api/id': 500 }),
    () => serve({ '/api/id': student, '/api/vr/assignments': {} }),
    () => { globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); }; },
    () => { globalThis.fetch = async () => new Response('<html>Wi-Fi sign-in</html>'); },
  ];
  for (const fail of failures) {
    fail();
    assert.deepEqual(await load(), []);
    assert.equal(stored.get(MARK), '1');
  }
});

test('a server that never answers is given up on', async () => {
  // Node doesn't wait for the time limit's own timer, so this one keeps the test running.
  const keepRunning = setTimeout(() => {}, 5000);
  serve({ '/api/id': student });
  const answer = globalThis.fetch;
  globalThis.fetch = (url, options) => (url.startsWith(SPRING) ? answer(url, options) : new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(options.signal.reason));
  }));
  assert.deepEqual(await load({ timeLimit: 20 }), []);
  clearTimeout(keepRunning);
});

test('localhost asks the local vr-backend', async () => {
  globalThis.location.hostname = 'localhost';
  serve({ '/api/id': student, '/api/vr/assignments': { assignments: [] } });
  await load({ javaURI: 'http://localhost:8585' });
  assert.deepEqual(sent.map(({ url }) => new URL(url).port), ['8585', '8587', '8587']);
});

test('an event is a link to the hub that can\'t be dragged, and its text stays text', async () => {
  serve({
    '/api/id': student,
    '/api/vr/assignments': { assignments: [mine({ title: ATTACK, note: ATTACK })] },
  });
  const [event] = await load();
  assert.deepEqual(event, {
    id: 'vr-1',
    title: `VR: ${ATTACK}`, // FullCalendar writes a title as text
    start: '2027-01-15',
    allDay: true,
    editable: false,
    url: HUB,
    backgroundColor: 'var(--bg-2)',
    borderColor: 'var(--pref-accent-color)',
    textColor: 'var(--text)',
    extendedProps: { isVrDueDate: true },
  });
});

test('the filters: search and dates apply, and a source, type or group leaves VR out', () => {
  const events = [{ title: 'VR: Add a switch (CS Pathway)', start: '2027-01-15' }, { title: 'VR: Build a PC (Period 3)', start: '2027-01-20' }];
  const shown = (filters, mode = 'my-groups') => filterVrDueDates(events, { ...NO_FILTERS, ...filters }, mode).length;
  assert.equal(shown({}), 2);
  assert.equal(shown({}, 'all'), 2);
  assert.equal(shown({}, 'group'), 0);
  assert.equal(shown({ query: 'switch' }), 1);
  assert.equal(shown({ start: '2027-01-15', end: '2027-01-15' }), 1);
  assert.equal(shown({ start: '2027-01-16' }), 1);
  for (const source of ['events', 'cs-pathway', 'issues', 'breaks']) assert.equal(shown({ source }), 0, source);
  assert.equal(shown({ type: 'event' }), 0);
  assert.equal(shown({ group: 'cs pathway' }), 0);
});

/* ── Whose dates they are ──────────────────────────────────────────────── */

const anaVr = { '/api/id': student, '/api/vr/assignments': { assignments: [mine()] } };
const ANA_DATES = ['VR: Add a switch'];
const titles = (events) => events.map(({ title }) => title);

test('somebody else\'s VR sign-in shows nothing and says nothing', async () => {
  const warned = [];
  console.warn = (...words) => warned.push(words);
  serve({ ...anaVr, '/api/person/get': { id: 43, uid: 'ben' } });
  assert.deepEqual(titles(await load()), []);
  assert.deepEqual(paths(), ['/api/person/get', '/api/id'], 'her assignments aren\'t even asked for');
  assert.deepEqual(warned, []);
  assert.equal(stored.get(MARK), '1');
});

test('with nobody signed in to OCS nothing shows and vr-backend isn\'t asked', async () => {
  for (const nobody of [401, 403, 404, 500, {}, { uid: null }, { uid: '  ' }]) {
    serve({ ...anaVr, '/api/person/get': nobody });
    assert.deepEqual(titles(await load()), [], JSON.stringify(nobody));
  }
  assert.equal(askedVr(), false);
});

test('two accounts without a user ID are not the same person', async () => {
  serve({ ...anaVr, '/api/person/get': { id: 44 }, '/api/id': { uid: '' } });
  assert.deepEqual(titles(await load()), []);
});

test('capitals and spaces around a user ID don\'t matter, the rest of it does', async () => {
  for (const [uid, dates] of [['Ana', ANA_DATES], [' ANA ', ANA_DATES], ['ana2', []], ['an', []]]) {
    serve({ ...anaVr, '/api/person/get': { id: 41, uid } });
    assert.deepEqual(titles(await load()), dates, uid);
  }
});

test('signing out of VR in another tab takes the dates away at once', async () => {
  for (const key of [MARK, null]) { // null: the whole storage was cleared
    stored.set(MARK, '1');
    serve(anaVr);
    const { dates, shown } = openPage();
    await dates.reload();
    assert.deepEqual(titles(shown()), ANA_DATES);
    stored.delete(MARK);
    sent = [];
    listeners.storage?.({ key });
    assert.deepEqual(titles(shown()), [], `key ${key}`);
    await settle();
    assert.deepEqual(titles(shown()), []);
    assert.deepEqual(sent, []);
  }
});

test('signing in to VR in another tab brings the dates, and other stored values change nothing', async () => {
  stored.delete(MARK);
  serve(anaVr);
  const { dates, shown } = openPage();
  await dates.reload();
  stored.set(MARK, '1');
  listeners.storage?.({ key: 'sitePreferences' });
  await settle();
  assert.deepEqual(sent, []);
  listeners.storage?.({ key: MARK });
  await settle();
  assert.deepEqual(titles(shown()), ANA_DATES);
});

test('a page brought back from the browser\'s memory empties at once and looks who is here', async () => {
  serve(anaVr);
  const { dates, shown } = openPage();
  await dates.reload();
  sent = [];
  listeners.pageshow?.({ persisted: false });
  assert.deepEqual(titles(shown()), ANA_DATES, 'an ordinary load is left alone');
  assert.deepEqual(sent, []);

  listeners.pageshow?.({ persisted: true });
  assert.deepEqual(titles(shown()), []);
  await settle();
  assert.deepEqual(titles(shown()), ANA_DATES, 'she is still here');

  serve({ ...anaVr, '/api/person/get': { id: 43, uid: 'ben' } });
  listeners.pageshow?.({ persisted: true });
  await settle();
  assert.deepEqual(titles(shown()), [], 'now it is Ben');
});

/** Holds back the answer to `path` until release() is called, even when the request was given up. */
function holdBack(path) {
  const answer = globalThis.fetch;
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  globalThis.fetch = async (url, options) => {
    const response = await answer(url, options);
    if (new URL(url).pathname === path) await held;
    return response;
  };
  return () => { release(); return settle(); };
}

test('an answer asked for before the sign-out never puts dates back', async () => {
  for (const path of ['/api/person/get', '/api/id', '/api/vr/assignments']) {
    stored.set(MARK, '1');
    serve(anaVr);
    const release = holdBack(path);
    const { dates, shown } = openPage();
    dates.reload();
    await settle();
    stored.delete(MARK);
    listeners.storage?.({ key: MARK });
    sent = [];
    await release();
    assert.deepEqual(titles(shown()), [], path);
    assert.deepEqual(sent, [], 'and asks for nothing more');
  }
});

test('a late 401 for the last person leaves the next person\'s mark and dates alone', async () => {
  serve({ '/api/id': 401 });
  const release = holdBack('/api/id');
  const { dates, shown } = openPage();
  dates.reload();
  await settle();
  serve(anaVr);
  listeners.storage?.({ key: MARK });
  await settle();
  await release();
  assert.equal(stored.get(MARK), '1');
  assert.deepEqual(titles(shown()), ANA_DATES);
});

test('loading again never shows a date twice', async () => {
  serve(anaVr);
  const { dates, shown } = openPage();
  await dates.reload();
  await Promise.all([dates.reload(), dates.reload()]);
  assert.deepEqual(titles(shown()), ANA_DATES);
});

/* ── The calendar page ─────────────────────────────────────────────────── */

// The page's script is inline in index.md, so these run the parts of it that meet a VR event.
const page = await readFile(new URL('../index.md', import.meta.url), 'utf8');

function block(opening) {
  const start = page.indexOf(opening);
  assert.notEqual(start, -1, `index.md has no ${opening}`);
  let depth = 0;
  for (let i = page.indexOf('{', start + opening.length - 1); i < page.length; i += 1) {
    if (page[i] === '{') depth += 1;
    if (page[i] === '}') depth -= 1;
    if (depth === 0) return page.slice(start, i + 1);
  }
  throw new Error(`index.md: ${opening} never closes`);
}

const vrEvent = { id: 'vr-1', title: 'VR: Add a switch (Period 3)', start: '2027-01-15', extendedProps: { isVrDueDate: true } };

test('the page draws VR dates beside the OCS events, and a click on one never reaches the event window', () => {
  let options;
  const ocsEvent = { id: 5, title: 'Quiz', extendedProps: {} };
  const drawn = [];
  const context = {
    document: { getElementById: () => ({}) },
    FullCalendar: { Calendar: class { constructor(element, given) { options = given; } render() {} changeView() {} } },
    calendar: undefined,
    currentEvent: 'none',
    isAddingNewEvent: 'unset',
    filterMode: 'my-groups',
    userGroups: [],
    vrDueDates: { drawOn: (calendar, filters, mode) => drawn.push([calendar === context.calendar, filters, mode]) },
    getCalendarEventFilterValues: () => NO_FILTERS,
  };
  const ocsEvents = [ocsEvent];
  runInNewContext(`(${block('function displayCalendar(events) {')})`, context)(ocsEvents);
  assert.deepEqual([...options.events], [ocsEvent], 'the OCS events are as they were');
  assert.deepEqual(drawn, [[true, NO_FILTERS, 'my-groups']], 'every new calendar gets the VR dates');
  assert.equal(options.editable, undefined, 'nothing on the page can be dragged');

  options.eventClick({ event: vrEvent });
  assert.equal(context.currentEvent, 'none', 'Edit, Save and Delete work on currentEvent');
  assert.equal(context.isAddingNewEvent, 'unset');
  assert.equal(options.eventContent({ event: vrEvent }), undefined, 'FullCalendar draws the title, as text');
});

test('each time the page reads the OCS events it looks again whose VR dates to show, and doesn\'t wait', async () => {
  const done = [];
  const nothing = () => {};
  const context = {
    console, allEvents: [], schoolHolidays: [], javaAuthenticated: true,
    request: async () => [], getBreaks: async () => [], requestIssues: async () => [], requestComments: async () => [],
    buildIssueThreads: () => [], buildIssueCountMap: () => ({}), filterEvents: () => [],
    hideAuthBanner: nothing, handleFetchError: nothing, renderIssueViews: nothing, renderThreadsPanel: nothing,
    renderCsPathwayPanel: nothing, onIssuesRefreshedHook: null,
    displayCalendar: () => done.push('OCS calendar'),
    vrDueDates: { reload: () => { done.push('VR dates'); return new Promise(nothing); } }, // never answers
  };
  const handleRequest = runInNewContext(`(${block('function handleRequest() {')})`, context);
  await handleRequest();
  assert.deepEqual(done, ['OCS calendar', 'VR dates']);
});

test('when Spring says the OCS session is over, the page looks again whose VR dates to show', () => {
  let looked = 0;
  const context = { document: { getElementById: () => null }, vrDueDates: { reload: () => { looked += 1; } } };
  runInNewContext(`(${block('function showAuthBanner() {')})`, context)();
  assert.equal(looked, 1);
});

test('the page keeps VR dates out of its own list, and redraws them when they change', () => {
  const uses = page.split('\n').filter((line) => /\bvrDueDates\b/.test(line));
  assert.ok(!uses.some((line) => /\ballEvents\b/.test(line)));
  assert.match(page, /new VrDueDates\(\{ fetchOptions, javaURI, hubUrl: '\{\{site\.baseurl\}\}\/vrexperience\/#calendar' \}\)/);
  assert.match(page, /vrDueDates\.watch\(\(\) => vrDueDates\.drawOn\(calendar, getCalendarEventFilterValues\(\), filterMode\)\);\s*await handleRequest\(\);/);
  assert.doesNotMatch(page, /await vrDueDates/);
});
