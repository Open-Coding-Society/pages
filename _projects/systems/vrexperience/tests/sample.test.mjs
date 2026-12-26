// Sample mode: invented people, the server's own shapes, one story in every answer, and no request or storage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { createSampleSource } from '../js/sample-source.js';
import { HubData } from '../js/hub-data.js';
import { SourceError } from '../js/source-error.js';

const MAP = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/progress_map.yml', import.meta.url))], { encoding: 'utf8' }));
// A Friday in the winter break, every weekday of a week in term, the last minute of a month, a leap day, and summer.
const DAYS = [[2026, 11, 25], [2027, 0, 4], [2027, 0, 5], [2027, 0, 6], [2027, 0, 7], [2027, 0, 8], [2027, 0, 9], [2027, 0, 10], [2028, 1, 29], [2027, 6, 1], [2030, 9, 31]];
const NOWS = [...DAYS.map(([year, month, day]) => new Date(year, month, day, 14, 30)), new Date(2026, 9, 31, 23, 59, 59, 999), new Date(2027, 2, 14, 0, 0, 1)];
const NOW = NOWS[0];
const teacher = (now = NOW, map = MAP) => createSampleSource({ role: 'teacher', map, now });
const student = (now = NOW, map = MAP) => createSampleSource({ role: 'student', map, now });

// The keys vr-backend sends, written down from ~/CSP/OCSVR/vr-backend-assignments.
const KEYS = {
  // model/user.py User.read() without the password, with sections and personas, and what api/user.py _ID adds
  me: ['id', 'uid', 'name', 'email', 'sid', 'role', 'pfp', 'class', 'grade_data', 'ap_exam', 'school', 'game_profile', 'active',
    'last_verified', 'verification_state', 'sections', 'personas', 'is_admin', 'is_teacher', 'limited'],
  mission: ['id', 'title', 'description', 'module', 'module_title', 'chapter', 'topic', 'difficulty'], // model/dataconfigs/vr_missions.json
  mine: ['server_time', 'assignments'], // model/vr_assignment.py learner_assignments
  myAssignment: ['id', 'class_name', 'mission_id', 'title', 'note', 'min_score', 'due_at', 'status', 'overdue', 'score', 'best_score', 'played_at'],
  class: ['id', 'name', 'owner', 'learners', 'assignments'], // model/vr_assignment.py VRClass.read_line
  person: ['uid', 'name'], // model/vr_assignment.py person
  results: ['class', 'assignments', 'rows'], // model/vr_assignment.py class_results
  resultsClass: ['id', 'name'],
  assignment: ['id', 'mission_id', 'title', 'note', 'min_score', 'due_at', 'whole_class', 'learners', 'created_at'], // VRAssignment.read
  row: ['uid', 'name', 'active', 'results'],
  result: ['assignment_id', 'status', 'overdue', 'score', 'best_score', 'runs', 'played_at', 'saved_at'], // model/vr_assignment.py result_of
  progress: ['learner_id', 'name', 'summary', 'modules', 'recent_sessions'], // model/training.py progress
  summary: ['modules_completed', 'sessions_started', 'sessions_completed', 'attempts', 'duration_s'],
  module: ['module', 'completed', 'sessions_started', 'sessions_completed', 'best_score', 'last_score', 'attempts', 'best_duration_s', 'last_completed_at'],
  session: ['session_id', 'learner_id', 'module', 'status', 'attempts', 'duration_s', 'score', 'device', 'started_at', 'completed_at', 'played_at', 'mode'], // TrainingSession.read
};
const same = (thing, name) => assert.deepEqual(Object.keys(thing).sort(), [...KEYS[name]].sort(), name);
const allSame = (things, name) => { assert.ok(things.length, `there is a ${name}`); things.forEach((thing) => same(thing, name)); };

/** Everything the teacher can see: [{ results, progress: {uid: progress} }] for each class. */
async function everything(source) {
  const { classes } = await source.classes();
  return Promise.all(classes.map(async (line) => {
    const results = await source.classResults(line.id);
    const progress = Object.fromEntries(await Promise.all(results.rows.map(async ({ uid }) => [uid, await source.progress(uid)])));
    return { line, results, progress };
  }));
}

test("every answer has exactly the server's keys", async () => {
  const [one, two] = [teacher(), student()];
  same(await one.me(), 'me');
  same(await two.me(), 'me');
  const catalog = await one.catalog();
  assert.deepEqual(Object.keys(catalog), ['missions']);
  allSame(catalog.missions, 'mission');
  same(await two.mine(), 'mine');
  allSame((await two.mine()).assignments, 'myAssignment');
  const classes = await one.classes();
  assert.deepEqual(Object.keys(classes), ['classes']);
  allSame(classes.classes, 'class');
  allSame(classes.classes.map((line) => line.owner), 'person');
  const all = await everything(one);
  for (const { results } of all) {
    same(results, 'results');
    same(results.class, 'resultsClass');
  }
  allSame(all.flatMap(({ results }) => results.assignments), 'assignment');
  allSame(all.flatMap(({ results }) => results.rows), 'row');
  allSame(all.flatMap(({ results }) => results.rows.flatMap((row) => row.results)), 'result');
  const progress = all.flatMap((one) => Object.values(one.progress));
  allSame(progress, 'progress');
  allSame(progress.map((learner) => learner.summary), 'summary');
  allSame(progress.flatMap((learner) => learner.modules), 'module');
  allSame(progress.flatMap((learner) => learner.recent_sessions), 'session');
});

test('every time is written as the server writes it', async () => {
  const times = [];
  const collect = (value, key = '') => {
    if (value && typeof value === 'object') Object.entries(value).forEach(([name, inner]) => collect(inner, name));
    else if (/_at$|_time$/.test(key) && value !== null) times.push(value);
  };
  collect([await student().mine(), await everything(teacher())]);
  assert.ok(times.length > 100);
  times.forEach((time) => assert.match(time, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/));
});

test('no request, no storage and no timer', async () => {
  const forbidden = ['fetch', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'indexedDB', 'setTimeout', 'setInterval'];
  const kept = new Map(forbidden.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const name of forbidden) {
    Object.defineProperty(globalThis, name, { configurable: true, get() { throw new Error(`sample mode used ${name}`); } });
  }
  try {
    const data = new HubData({ source: teacher() });
    await data.load();
    await data.catalog();
    await data.mine();
    for (const { id } of (await data.classes()).classes) {
      data.classId = id;
      for (const { uid } of (await data.results()).rows) await data.progress(uid);
    }
    const own = new HubData({ source: student() });
    await own.load();
    await own.mine();
    await own.progress(own.person.uid);
  } finally {
    kept.forEach((was, name) => (was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name]));
  }
});

test('the answers agree with each other, on any day', async () => {
  for (const now of NOWS) {
    const one = teacher(now);
    const all = await everything(one);
    for (const { line, results, progress } of all) {
      assert.deepEqual([line.learners, line.assignments], [results.rows.length, results.assignments.length]);
      for (const row of results.rows) {
        const has = results.assignments.filter((assignment) => assignment.whole_class || assignment.learners.includes(row.uid));
        assert.deepEqual(row.results.map((result) => result.assignment_id), has.map((assignment) => assignment.id));
        const learner = progress[row.uid];
        assert.deepEqual([learner.learner_id, learner.name], [row.uid, row.name]);
        row.results.forEach((result, index) => {
          const module = learner.modules.find((line) => line.module === has[index].mission_id);
          assert.ok(result.runs <= (module?.sessions_completed ?? 0));
          assert.ok((module?.best_score ?? -1) >= (result.best_score ?? -1));
          assert.ok((result.best_score ?? 100) >= (result.score ?? 0));
          if (result.status === 'started') assert.ok(module.sessions_started > 0);
          assert.equal(result.score === null, result.runs === 0);
        });
        const sum = (field) => learner.modules.reduce((total, module) => total + module[field], 0);
        assert.deepEqual([learner.summary.sessions_started, learner.summary.sessions_completed, learner.summary.attempts],
          [sum('sessions_started'), sum('sessions_completed'), sum('attempts')]);
        assert.equal(learner.recent_sessions.length, learner.summary.sessions_started);
        learner.recent_sessions.forEach((session) => assert.ok(new Date(session.completed_at ?? session.started_at) < now, 'nothing was played later than now'));
      }
    }
    // The student's own page and what their teacher sees.
    const two = student(now);
    const { uid } = await two.me();
    const rows = all.flatMap(({ line, results }) => results.rows.filter((row) => row.uid === uid)
      .flatMap((row) => row.results.map(({ assignment_id: id, runs, saved_at: savedAt, ...result }) => {
        const { whole_class: whole, learners, created_at: createdAt, ...assignment } = results.assignments.find((one) => one.id === id);
        return { ...assignment, class_name: line.name, ...result };
      })));
    const mine = (await two.mine()).assignments;
    const byId = (a, b) => a.id - b.id;
    assert.deepEqual([...mine].sort(byId), rows.sort(byId));
    const due = mine.map((assignment) => assignment.due_at ?? '~'); // the soonest first, then those with none
    assert.deepEqual(due, [...due].sort());
    assert.deepEqual(await two.progress(uid), await one.progress(uid));
  }
});

test('every state is there on any day, for the student too', async () => {
  for (const now of NOWS) {
    const all = await everything(teacher(now));
    const assignments = all.flatMap(({ results }) => results.assignments);
    const results = all.flatMap((one) => one.results.rows.flatMap((row) => row.results));
    const mine = (await student(now).mine()).assignments;
    for (const [who, list] of [['teacher', results], ['student', mine]]) {
      for (const status of ['todo', 'started', 'below', 'done', 'late']) {
        assert.ok(list.some((one) => one.status === status && !one.overdue), `${who}: ${status} on ${now}`);
      }
      assert.ok(list.some((one) => one.overdue), `${who}: overdue`);
    }
    for (const status of ['todo', 'started', 'below']) assert.ok(results.some((one) => one.overdue && one.status === status), `overdue and ${status}`);
    for (const list of [assignments, mine]) {
      assert.ok(list.some((one) => one.due_at === null));
      const days = list.filter((one) => one.due_at).map((one) => new Date(one.due_at));
      const coming = days.filter((day) => day > now);
      assert.ok(coming.some((day) => day.getDay() === 0), `a Sunday after ${now}`);
      assert.ok(coming.some((day) => coming.some((other) => other !== day && other.toDateString() === day.toDateString())), 'two on one day');
    }
    const rows = all.flatMap((one) => one.results.rows);
    assert.ok(rows.some((row) => !row.active));
    assert.ok(rows.some((row) => row.active && row.results.length === 0), 'somebody with nothing assigned');
    assert.deepEqual(all.map(({ results: { rows: { length } } }) => length > 0), [true, true, false]);
    const people = new Set(rows.map((row) => row.uid)).size;
    assert.ok(people >= 8 && people <= 12);
  }
});

test('something is due in the next school break', async () => {
  const dueOn = async (now) => (await student(now).mine()).assignments.map((one) => new Date(one.due_at ?? 0).toLocaleDateString('en-CA'));
  assert.ok((await dueOn(new Date(2026, 8, 1, 9))).some((day) => day >= '2026-11-23' && day <= '2026-11-27'));
  assert.ok((await dueOn(NOW)).some((day) => day >= '2026-12-27' && day <= '2027-01-01'));
  assert.ok((await dueOn(new Date(2027, 0, 5, 9))).some((day) => day >= '2027-02-15' && day <= '2027-02-19'));
});

test('the stars have none, one, two and three to show, and a run from before the assignment counts for them', async () => {
  const all = await everything(teacher());
  const modules = all.flatMap((one) => Object.values(one.progress).flatMap((learner) => learner.modules));
  const stars = (line) => (line.completed ? 1 + Number(line.best_score >= MAP.stars.two) + Number(line.best_score >= MAP.stars.three) : 0);
  assert.deepEqual([...new Set(modules.map(stars))].sort(), [0, 1, 2, 3]);
  const own = await student().progress((await student().me()).uid);
  assert.deepEqual([...new Set(own.modules.map(stars))].sort(), [0, 1, 2, 3]);
  const earlier = (await student().mine()).assignments.filter((assignment) => (
    assignment.best_score < own.modules.find((line) => line.module === assignment.mission_id)?.best_score && assignment.best_score !== null
  ));
  assert.ok(earlier.length, "a best score the assignment doesn't count");
  const one = Object.values(all[0].progress);
  assert.ok(one.some((learner) => learner.modules.length === 0), 'somebody who has never played');
});

test('the missions are the ones of the map, and every one played is in it', async () => {
  const { missions } = await teacher().catalog();
  const listed = MAP.modules.flatMap((module) => module.missions);
  assert.deepEqual(missions.map(({ id, title }) => [id, title]), listed.map(({ id, title }) => [id, title]));
  const titles = new Map(listed.map(({ id, title }) => [id, title]));
  assert.equal(missions.find((mission) => mission.id === 'setup_pc.go_online').topic, '4.1 The Internet', "a mission's own topic wins");
  for (const { results, progress } of await everything(teacher())) {
    results.assignments.forEach((assignment) => assert.equal(assignment.title, titles.get(assignment.mission_id)));
    Object.values(progress).forEach((learner) => learner.modules.forEach((line) => assert.ok(titles.has(line.module), line.module)));
  }
});

test('it still works without a map, and with a mission the map has lost', async () => {
  for (const map of [undefined, null, {}, { modules: null }]) {
    const source = teacher(NOW, map);
    const ids = new Set((await source.catalog()).missions.map((mission) => mission.id));
    allSame((await source.catalog()).missions, 'mission');
    for (const { results } of await everything(source)) results.assignments.forEach((assignment) => assert.ok(ids.has(assignment.mission_id)));
  }
  const less = { ...MAP, modules: MAP.modules.filter((module) => module.id !== 'setup_pc') };
  const [first] = (await teacher(NOW, less).classResults(1)).assignments;
  assert.equal(first.title, first.mission_id, 'shown by its id, as the server does');
});

test('it refuses what the server refuses, and any other role', async () => {
  for (const role of [undefined, '', 'admin', 'Teacher', 'constructor']) assert.throws(() => createSampleSource({ role, map: MAP }), RangeError);
  const refused = (promise, status) => assert.rejects(promise, (error) => error instanceof SourceError && error.status === status);
  await refused(student().classes(), 403);
  await refused(student().classResults(1), 403);
  await refused(student().progress('sample-ben'), 403);
  await refused(teacher().classResults(99), 404);
  await refused(teacher().progress('nobody'), 404);
  assert.deepEqual((await teacher().mine()).assignments, []);
  assert.equal((await teacher().me()).is_teacher, true);
  assert.equal((await student().me()).is_teacher, false);
  assert.equal(teacher().kind, 'sample');
});

test('a view that changes an answer does not change what another one gets', async () => {
  const source = teacher();
  const before = JSON.stringify(await source.classResults(1));
  const answer = await source.classResults(1);
  answer.rows.length = 0;
  answer.assignments[0].title = 'changed';
  (await source.catalog()).missions[0].title = 'changed';
  assert.equal(JSON.stringify(await source.classResults(1)), before);
});
