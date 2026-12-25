// OCS VR due dates on /calendar: asked for only with the VR hub's mark, shown on the reader's own day,
// and never able to be edited or to hold up the OCS calendar. The people and classes here are invented.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { filterVrDueDates, loadVrDueDates, localDay } from '../js/VrDueDates.js';

const MARK = 'vr-hub-signed-in';
const SERVER = 'https://vr-backend.opencodingsociety.com';
const HUB = '/pages/vrexperience/#calendar';
const ATTACK = '<img src=x onerror=alert(1)>';
const NO_FILTERS = { query: '', source: 'all', type: '', group: '', start: '', end: '' };

const real = { fetch: globalThis.fetch, warn: console.warn, TZ: process.env.TZ };
let stored;
let sent;

beforeEach(() => {
  stored = new Map([[MARK, '1']]);
  sent = [];
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, removeItem: (key) => stored.delete(key) };
  globalThis.location = { hostname: 'pages.opencodingsociety.com' };
  console.warn = () => {};
  process.env.TZ = 'America/Los_Angeles';
});

afterEach(() => {
  globalThis.fetch = real.fetch;
  console.warn = real.warn;
  delete globalThis.localStorage;
  delete globalThis.location;
  if (real.TZ === undefined) delete process.env.TZ;
  else process.env.TZ = real.TZ;
});

/** vr-backend with these answers by path; a number is an answer with that status. */
function serve(answers) {
  globalThis.fetch = async (url, options) => {
    sent.push({ url, options });
    const answer = answers[new URL(url).pathname] ?? 404;
    return typeof answer === 'number' ? new Response('{}', { status: answer }) : Response.json(answer);
  };
}

const load = (options) => loadVrDueDates({ fetchOptions: { method: 'GET', credentials: 'include' }, hubUrl: HUB, ...options });
const paths = () => sent.map(({ url }) => new URL(url).pathname);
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
    'VR: Add a switch (Period 3)',
    'VR overdue: Set up a PC (Period 3)',
    'VR done: Build a PC (Period 3)',
    'VR done: Fix a cable (Period 3)',
  ]);
  assert.deepEqual(paths(), ['/api/id', '/api/vr/assignments']);
  for (const { url, options } of sent) {
    assert.ok(url.startsWith(`${SERVER}/`));
    assert.equal(options.method, 'GET');
    assert.equal(options.credentials, 'include');
    assert.equal(options.cache, 'no-store');
  }
});

test('past due is the server\'s word, not this computer\'s clock', async () => {
  serve({ '/api/id': student, '/api/vr/assignments': { assignments: [mine({ due_at: '2020-01-01T00:00:00Z' })] } });
  assert.equal((await load())[0].title, 'VR: Add a switch (Period 3)');
});

const result = (assignmentId, status, overdue = false) => ({ assignment_id: assignmentId, status, overdue });

test('a teacher sees the assignments of their own classes, also when they are an Admin', async () => {
  const teacher = { uid: 'kim', name: 'Kim' };
  serve({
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
    'VR overdue for 1: Add a switch (Period 3)',
    'VR done: Set up a PC (Period 3)',
    'VR: Build a PC (Period 3)',
  ]);
  assert.deepEqual(paths(), ['/api/id', '/api/vr/classes', '/api/vr/classes/7/results']);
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
  globalThis.fetch = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  });
  assert.deepEqual(await load({ timeLimit: 20 }), []);
  clearTimeout(keepRunning);
});

test('localhost asks the local vr-backend', async () => {
  globalThis.location.hostname = 'localhost';
  serve({ '/api/id': student, '/api/vr/assignments': { assignments: [] } });
  await load();
  assert.ok(sent.every(({ url }) => url.startsWith('http://localhost:8587/api/')));
});

test('an event is a link to the hub that can\'t be dragged, and its text stays text', async () => {
  serve({
    '/api/id': student,
    '/api/vr/assignments': { assignments: [mine({ class_name: ATTACK, note: ATTACK })] },
  });
  const [event] = await load();
  assert.deepEqual(event, {
    id: 'vr-1',
    title: `VR: Add a switch (${ATTACK})`, // FullCalendar writes a title as text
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
  const context = {
    document: { getElementById: () => ({}) },
    FullCalendar: { Calendar: class { constructor(element, given) { options = given; } render() {} changeView() {} } },
    calendar: undefined,
    currentEvent: 'none',
    isAddingNewEvent: 'unset',
    filterMode: 'my-groups',
    userGroups: [],
    vrDueDates: [vrEvent],
    filterVrDueDates,
    getCalendarEventFilterValues: () => NO_FILTERS,
  };
  const ocsEvents = [ocsEvent];
  runInNewContext(`(${block('function displayCalendar(events) {')})`, context)(ocsEvents);
  assert.deepEqual([...options.events], [ocsEvent, vrEvent]);
  assert.deepEqual(ocsEvents, [ocsEvent], 'the OCS list itself is left alone');
  assert.equal(options.editable, undefined, 'nothing on the page can be dragged');

  options.eventClick({ event: vrEvent });
  assert.equal(context.currentEvent, 'none', 'Edit, Save and Delete work on currentEvent');
  assert.equal(context.isAddingNewEvent, 'unset');
  assert.equal(options.eventContent({ event: vrEvent }), undefined, 'FullCalendar draws the title, as text');
});

test('the page keeps VR dates out of its own list and doesn\'t wait for them', () => {
  const uses = page.split('\n').filter((line) => /\bvrDueDates\b/.test(line));
  assert.equal(uses.length, 3, 'declared, set and drawn, and used nowhere else');
  assert.ok(!uses.some((line) => /\ballEvents\s*[.=(]/.test(line)));
  assert.match(page, /await handleRequest\(\);\s*openAddEventFromDocLink\(\);\s*\/\/[^\n]*\n\s*loadVrDueDates\(/, 'the OCS calendar is drawn first');
  assert.doesNotMatch(page, /await loadVrDueDates/);
});
