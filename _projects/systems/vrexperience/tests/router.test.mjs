// Moving in the hub: what its addresses stand for, what the browser and the site's tracker get of them, and when a move or
// a return to the page asks the server again.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { placeFor, readAddress, sameAccount, startClass, tabFor, TABS, visitorDown, writeAddress } from '../js/hub-router.js';
import { StudentToday } from '../js/student-view.js';
import { document, rest, same, window } from './helpers.mjs';
import { CLASSES, current, log, open, press, root, standInSource, STUDENT, TEACHER, text, work } from './stand-ins.mjs';

const at = (tab, classId = null, uid = null) => ({ tab, classId, uid });

test('each address in the contract reads as its params, and is written back the same', () => {
  const addresses = {
    '#today': at('today'),
    '#students': at('students'),
    '#classes/3': at('students', 3),
    '#classes/3/ana': at('students', 3, 'ana'),
    '#calendar': at('calendar'),
    '#adventures': at('adventures'),
  };
  for (const [address, params] of Object.entries(addresses)) {
    assert.deepEqual(readAddress(address), params, address);
    assert.equal(writeAddress(params), address);
  }
});

test('a uid with any characters in it survives the trip', () => {
  for (const uid of ['a/b', '50%', 'jo smith', '#today', 'ñandú', '../x', '<img src=x onerror=alert(1)>', '?a=b&c']) {
    const address = writeAddress(at('students', 12, uid));
    assert.deepEqual(readAddress(address), at('students', 12, uid));
    assert.equal(address.split('/').length, 3, `${uid} adds no part to the address`);
  }
});

test('the old class list address and a slash at the end still work', () => {
  assert.deepEqual(readAddress('#classes'), at('students'));
  assert.deepEqual(readAddress('#classes/3/'), at('students', 3));
});

test('anything else is not an address of the hub', () => {
  const odd = [
    '', '#', null, undefined, '#Today', '#nowhere', '#constructor', '#__proto__', '#today/3', '#students/3', '#classes/',
    '#classes/abc', '#classes/0', '#classes/-1', '#classes/1e3', '#classes/3.5', '#classes/03', '#classes/ 3', '#classes/9999999999',
    '#classes/3/%', '#classes/3/%E0%A4%A', '#classes/3/%20', '#classes/3/ana/more', '#classes//ana', '/classes/3',
  ];
  for (const address of odd) assert.equal(readAddress(address), null, String(address));
});

test('an address a visitor has no view for leads somewhere they do', () => {
  assert.deepEqual(placeFor('#classes/3/ana', 'teacher'), at('students', 3, 'ana'));
  for (const address of ['', '#nowhere', '#students', '#classes/3', '#classes/3/ana']) {
    assert.deepEqual(placeFor(address, 'student'), at('today'), address);
  }
  assert.deepEqual(placeFor('#calendar', 'student'), at('calendar'));
  assert.deepEqual(placeFor('#calendar', 'guest'), at('today'));
  assert.deepEqual(placeFor('', 'teacher'), at('today'));
});

test('signed out, an unknown address is Adventures and no address keeps a learner id', () => {
  assert.deepEqual(placeFor('', 'out'), at('adventures'));
  assert.deepEqual(placeFor('#nowhere', 'out'), at('adventures'));
  assert.deepEqual(placeFor('#calendar', 'out'), at('calendar'));
  assert.deepEqual(placeFor('#classes/3/ana', 'out'), at('students', 3));
  assert.equal(tabFor(at('students', 3), 'out'), 'today');
  assert.equal(tabFor(at('adventures'), 'out'), 'adventures');
});

test('every tab a visitor has is an address', () => {
  for (const tabs of Object.values(TABS)) for (const tab of tabs) assert.deepEqual(readAddress(`#${tab}`), at(tab));
});

test('while the server is down, somebody keeps the tab they came for, without a learner in the address', () => {
  assert.deepEqual(placeFor('', visitorDown('')), at('today'));
  assert.deepEqual(placeFor('#calendar', visitorDown('#calendar')), at('calendar'));
  assert.equal(visitorDown('#classes/3/ana'), 'down_teacher');
  assert.deepEqual(placeFor('#classes/3/ana', 'down_teacher'), at('students', 3));
  assert.deepEqual(placeFor('#students', 'down'), at('today'));
});

test('somebody starts on their own class, else the newest with students, else the first', () => {
  const one = (id, owner, learners) => ({ id, owner: owner && { uid: owner }, learners });
  const start = (...classes) => startClass(classes, 'tess').id;
  assert.equal(start(one(1, null, 0), one(2, 'tom', 9), one(3, 'tess', 0), one(4, 'tess', 5)), 3);
  assert.equal(start(one(1, null, 0), one(2, 'tom', 9), one(3, 'tom', 4), one(4, 'tom', 0)), 3);
  assert.equal(start(one(1, null, 0), one(2, 'tom', 0)), 1);
});

test('an account is the same one only while its role is', () => {
  assert.ok(sameAccount(TEACHER, { ...TEACHER, name: 'Tess New' }));
  for (const change of [{ uid: 'tom' }, { role: 'User' }, { is_teacher: false }, { is_admin: true }, { limited: true }]) {
    assert.ok(!sameAccount(TEACHER, { ...TEACHER, ...change }), JSON.stringify(change));
  }
});

test('an Admin starts on their own class, and an address or an earlier choice goes first', async () => {
  const classes = [{ id: 1, name: 'Test', owner: null, learners: 0 }, { id: 2, name: 'Tom', owner: { uid: 'tom', name: 'Tom' }, learners: 9 },
    { id: 3, name: 'Mine', owner: { uid: 'tess', name: 'Tess Sample' }, learners: 2 }];
  await open(standInSource({ ...TEACHER, is_admin: true }, { classes: async () => ({ classes }) }));
  assert.equal(log.shown.at(-1)[1].classId, 3);
  await go('#classes/2');
  assert.equal(log.shown.at(-1)[1].classId, 2);
  await go('#today');
  assert.equal(log.shown.at(-1)[1].classId, 2);
});

// --- the browser's history -----------------------------------------------------------------------------------------------

const go = async (hash) => { window.location.hash = hash; window.dispatchEvent({ type: 'hashchange' }); await rest(); };

/** A history that keeps its steps, as a browser's tab does. Pressing a link the page leaves alone adds one. */
function realHistory() {
  const kept = { steps: [window.location.hash], at: 0 };
  const here = (hash) => { window.location.hash = hash; };
  const push = (hash) => { kept.steps.splice(kept.at += 1, Infinity, hash); here(hash); };
  window.history = { pushState: (_state, _title, hash) => push(hash), replaceState: (_state, _title, hash) => { kept.steps[kept.at] = hash; here(hash); } };
  const step = async (by) => { kept.at += by; await go(kept.steps[kept.at]); };
  const link = async (hash, how = {}) => {
    const target = document.createElement('a');
    target.setAttribute('href', hash);
    root.append(target);
    const event = { type: 'click', target, preventDefault() { this.defaultPrevented = true; }, ...how };
    root.dispatchEvent(Object.assign(event, { target }));
    target.remove();
    if (event.defaultPrevented || how.ctrlKey) return rest();
    push(hash);
    return go(hash);
  };
  return { kept, link, back: () => step(-1), forward: () => step(1), ids: () => kept.steps.filter((hash) => readAddress(hash)?.uid) };
}

test('Back leads from a student to the class, and only the student on screen is in the history', async () => {
  await open(standInSource(TEACHER), { hash: '#classes/3' });
  const { kept, link, back, ids } = realHistory();
  await link('#classes/3/ana');
  await link('#classes/3/ben');
  assert.deepEqual(kept.steps, ['#classes/3', '#classes/3/ben']);
  await back();
  assert.equal(window.location.hash, '#classes/3');
  await link('#classes/3/ana');
  await link('#calendar');
  assert.equal(current(), 'Calendar');
  assert.deepEqual(kept.steps, ['#classes/3', '#calendar']);
  await link('#classes/3/ana');
  await press(text.back);
  assert.deepEqual(ids(), []);
});

test('a link that opens somewhere else, or leads out of the hub, is left to the browser', async () => {
  await open(standInSource(TEACHER), { hash: '#classes/3/ana' });
  const { kept, link } = realHistory();
  await link('#classes/3/ben', { ctrlKey: true });
  assert.deepEqual(kept.steps, ['#classes/3/ana']);
  await link('#top');
  assert.deepEqual(kept.steps.slice(0, 1), ['#classes/3/ana']);
});

test('after signing out neither Back nor Forward has a student in it', async () => {
  for (const goesBack of [false, true]) {
    root.replaceChildren();
    window.listeners = []; // the first hub is gone
    await open(standInSource(TEACHER), { hash: '#classes/3' });
    const { link, back, ids } = realHistory();
    await link('#classes/3/ana');
    if (goesBack) await back(); // the student is ahead now
    assert.deepEqual(ids(), ['#classes/3/ana']);
    await press(text.not_you);
    assert.deepEqual(ids(), []);
    assert.equal(window.location.hash, '#today');
  }
});

// --- the site's tracker --------------------------------------------------------------------------------------------------

test('the tracker never gets a student id, on the real page or in the sample', async () => {
  const [tracker, page] = ['../../../../assets/js/ocs-analytics-tracker.js', '../pages/hub.md'].map((file) => readFileSync(new URL(file, import.meta.url), 'utf8'));
  const [, script] = /<script type="module">([\s\S]*?)<\/script>/.exec(page);
  const before = script.slice(0, script.indexOf('const root ='));
  assert.equal(tracker.match(/location\.(href|hash)|document\.URL/g).length, 1, 'it reads the address once, when it starts');
  for (const search of ['', '?sample=teacher']) {
    const [sent, heard] = [[], new Map()];
    const location = { origin: 'https://pages.example', pathname: '/vrexperience/', search, hash: '#classes/3/ada-github' };
    location.href = `${location.origin}${location.pathname}${search}${location.hash}`;
    const listen = { addEventListener: (type, run) => heard.set(type, [...heard.get(type) ?? [], run]) };
    const fire = (type) => (heard.get(type) ?? []).forEach((run) => run({ target: { closest: () => null, textContent: '' } }));
    const around = { location, javaURI: 'https://spring.example', ...listen };
    const context = {
      window: around, location, navigator: { userAgent: 'x' }, performance: {}, console, setInterval: () => {},
      document: { title: 'OCS VR', referrer: '', readyState: 'interactive', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], ...listen },
      fetch: async (_url, { body }) => { sent.push(body); return { ok: true }; },
    };
    runInNewContext(tracker, context);
    runInNewContext(before, context);
    for (const uid of ['ada-github', 'ben-github']) {
      location.hash = `#classes/3/${uid}`;
      location.href = `${location.origin}${location.pathname}${location.hash}`;
      fire('click');
      fire('visibilitychange');
      fire('beforeunload');
      await rest(1);
    }
    assert.equal(sent.length, 2);
    sent.forEach((body) => assert.doesNotMatch(body, /github|classes/));
    assert.equal(JSON.parse(sent[0]).pageUrl, 'https://pages.example/vrexperience/');
  }
  runInNewContext(before, { window: { location: {} } }); // a site without the tracker
});

// --- asking again -------------------------------------------------------------------------------------------------------

const comesBack = async () => { document.dispatchEvent({ type: 'visibilitychange' }); await rest(); };
const counted = (answers) => {
  const counts = {};
  const source = standInSource(null, Object.fromEntries(Object.entries(answers).map(([name, answer]) => [name, async (...about) => {
    counts[name] = (counts[name] ?? 0) + 1;
    return structuredClone(answer(...about));
  }])));
  return { source, counts };
};
const MISSION = { id: 1, class_name: 'Period 2', mission_id: 'a.one', title: 'Add a switch', note: '', min_score: 0, due_at: null, status: 'todo', overdue: false, score: null, best_score: null, played_at: null };

test('a mission that was finished in the game shows when the student comes back to the page', async () => {
  let line = MISSION;
  const { source, counts } = counted({ mine: () => ({ server_time: String(Math.random()), assignments: [line] }), progress: () => ({ modules: [] }) });
  source.person = STUDENT;
  await open(source, { views: { StudentToday } });
  assert.match(work().textContent, /Not started/);
  const drawn = work().querySelector('h2');
  await comesBack();
  assert.equal(counts.mine, 2);
  same(work().querySelector('h2'), drawn, 'the same answers draw nothing');
  line = { ...MISSION, status: 'done', score: 100, best_score: 100 };
  await comesBack();
  assert.doesNotMatch(work().textContent, /Not started/);
  same(document.activeElement, document.body, 'and no focus is put where there was none');
});

test('a teacher who made their first class on another page sees it when they come back', async () => {
  let classes = [];
  const { source } = counted({ classes: () => ({ classes }) });
  source.person = TEACHER;
  await open(source);
  assert.equal(root.querySelectorAll('.ocs__hub-card').length, 0);
  classes = CLASSES;
  window.dispatchEvent({ type: 'pageshow', persisted: true });
  await rest();
  assert.equal(root.querySelectorAll('.ocs__hub-card').length, 2);
  assert.equal(log.shown.at(-1)[1].classId, 3);
});

test('a move asks again only when the answers are over a minute old, keeps the old view meanwhile, and keeps the focus', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  let learners = 2;
  let slow = null;
  const { source, counts } = counted({ classes: () => ({ classes: CLASSES.map((one) => ({ ...one, learners })) }) });
  source.person = TEACHER;
  await open(source);
  now += 59_000;
  await go('#calendar');
  assert.equal(counts.classes, 1);
  now += 2000;
  learners = 7;
  const quick = source.classes;
  source.classes = async () => { await new Promise((resolve) => { slow = resolve; }); return quick(); };
  const card = root.querySelector('.ocs__hub-card');
  card.focus();
  await go('#today');
  assert.match(work().textContent, /TeacherToday for Tess/);
  assert.match(card.textContent, /2 students/);
  await go('#calendar');
  slow();
  await rest();
  assert.equal(counts.classes, 2, 'one at a time');
  same(root.querySelector('.ocs__hub-card'), card);
  same(document.activeElement, card);
  assert.match(card.textContent, /7 students/);
});

test('new answers wait while a dialog or the class menu of a phone is open', async () => {
  let learners = 2;
  const { source } = counted({ classes: () => ({ classes: CLASSES.map((one) => ({ ...one, learners })) }) });
  source.person = TEACHER;
  await open(source, { wide: false });
  const [dialog, drawn] = [document.createElement('dialog'), log.shown.length];
  root.append(dialog);
  dialog.open = true;
  learners = 7;
  await comesBack();
  assert.equal(log.shown.length, drawn);
  dialog.open = false;
  await press('Period 2 (change or edit)');
  await comesBack();
  assert.equal(log.shown.length, drawn);
  assert.equal(root.querySelector('.vr-hub__panes').dataset.pane, 'list');
  root.querySelector('.ocs__hub-card').click();
  await rest();
  assert.match(root.querySelector('.ocs__hub-card').textContent, /7 students/);
});

test('what waited for the class menu of a phone is drawn when Escape closes it', async () => {
  let learners = 2;
  const { source } = counted({ classes: () => ({ classes: CLASSES.map((one) => ({ ...one, learners })) }) });
  source.person = TEACHER;
  await open(source, { wide: false });
  await press('Period 2 (change or edit)');
  learners = 7;
  await comesBack();
  root.querySelector('.vr-hub__list').dispatchEvent({ type: 'keydown', key: 'Escape' });
  await rest();
  assert.match(root.querySelector('.ocs__hub-card').textContent, /7 students/);
});

test('somebody who comes back twice while a slow server answers sees what happened in between', async () => {
  let learners = 2;
  const { source } = counted({ classes: () => ({ classes: CLASSES.map((one) => ({ ...one, learners })) }) });
  source.person = TEACHER;
  await open(source);
  const [quick, waiting] = [source.classes, []];
  source.classes = async () => { const old = await quick(); await new Promise((resolve) => { waiting.push(resolve); }); return old; };
  await comesBack();
  learners = 7;
  await comesBack();
  waiting.shift()();
  await rest();
  waiting.shift()?.();
  await rest();
  assert.match(root.querySelector('.ocs__hub-card').textContent, /7 students/);
});

test('a move does not take back what somebody who came back asked for', async () => {
  let learners = 2;
  const { source } = counted({ classes: () => ({ classes: CLASSES.map((one) => ({ ...one, learners })) }) });
  source.person = TEACHER;
  await open(source);
  const [quick, waiting] = [source.classes, []];
  source.classes = async () => { const old = await quick(); await new Promise((resolve) => { waiting.push(resolve); }); return old; };
  await comesBack();
  learners = 7;
  await comesBack();
  await go('#calendar');
  for (let turn = 0; turn < 3; turn += 1) { waiting.shift()?.(); await rest(); }
  assert.match(root.querySelector('.ocs__hub-card').textContent, /7 students/);
});

test('new answers leave the page where it was', async () => {
  let learners = 2;
  const { source } = counted({ classes: () => ({ classes: CLASSES.map((one) => ({ ...one, learners })) }) });
  source.person = TEACHER;
  await open(source);
  const [before, went] = [window.scrollTo, []];
  Object.assign(window, { scrollX: 0, scrollY: 480, scrollTo: (...place) => went.push(place) });
  try {
    learners = 7;
    await comesBack();
  } finally {
    Object.assign(window, { scrollX: 0, scrollY: 0, scrollTo: before });
  }
  assert.deepEqual(went.at(-1), [0, 480]);
});

test('the sample and somebody who is signed out ask for nothing again', async () => {
  const { source, counts } = counted({ classes: () => ({ classes: CLASSES }) });
  source.person = TEACHER;
  await open(source, { sample: 'teacher', SignIn: undefined });
  await comesBack();
  assert.equal(counts.classes, 1);
  window.listeners = [];
  root.replaceChildren();
  const out = standInSource(null);
  await open(out);
  await comesBack();
  assert.deepEqual(out.calls, ['me']);
});
