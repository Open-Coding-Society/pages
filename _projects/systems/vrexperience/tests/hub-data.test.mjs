// js/hub-data.js: each answer asked for once, again when it is old, and nothing about anybody left after a sign-out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CalendarView } from '../js/calendar-view.js';
import { HubData, NotInClassError, SignedOutError } from '../js/hub-data.js';
import { StudentToday } from '../js/student-view.js';
import { StudentsView } from '../js/students-view.js';
import { TeacherToday } from '../js/teacher-today.js';
import { rest } from './helpers.mjs';
import { open, root, standInSource, STUDENT, visit } from './stand-ins.mjs';

const refusal = (status) => Object.assign(new Error(`answered ${status}`), { status });
const rowsOf = (...uids) => ({ rows: uids.map((uid) => ({ uid })) });
const TEACHER = { uid: 'teach', is_teacher: true };

/** A source that answers when the test says so: calls[n].resolve(answer) or .reject(error). */
function slowSource() {
  const calls = [];
  const ask = (name) => (...about) => new Promise((resolve, reject) => { calls.push({ name, about, resolve, reject }); });
  const source = Object.fromEntries(['me', 'catalog', 'mine', 'classes', 'classResults', 'progress', 'signOut'].map((name) => [name, ask(name)]));
  return { source, calls, names: () => calls.map((call) => call.name) };
}

/** A HubData with somebody signed in, its later requests, and how often it said they were signed out. */
async function signedIn(person = TEACHER) {
  const { source, calls } = slowSource();
  const seen = { signedOut: 0, emptied: null };
  const data = new HubData({ source, onSignedOut: () => { seen.signedOut += 1; seen.emptied = data.person === null && data.classId === null; } });
  const loading = data.load();
  calls[0].resolve(person);
  await loading;
  calls.length = 0;
  return { data, calls, seen, names: () => calls.map((call) => call.name) };
}

test('load finds out who is signed in', async () => {
  const { data } = await signedIn();
  assert.equal(data.person, TEACHER);
  assert.equal(await data.load(), TEACHER);
});

test('an answer is asked for once, and again when a fresh one is wanted', async () => {
  const { data, calls } = await signedIn();
  const first = data.mine();
  assert.equal(data.mine(), first, 'the same promise');
  calls[0].resolve('one');
  assert.equal(await first, 'one');
  const again = data.mine({ fresh: true });
  assert.equal(calls.length, 2);
  calls[1].resolve('two');
  assert.equal(await again, 'two');
  assert.equal(await data.mine(), 'two');
});

test('results take a class, the chosen class, and fresh as the last argument', async () => {
  const { data, calls } = await signedIn();
  await assert.rejects(data.results(), /No class/);
  await assert.rejects(data.results('nonsense'), /No class/);
  assert.equal(calls.length, 0);
  data.classId = '3'; // as an address has it
  assert.equal(data.classId, 3);
  const chosen = data.results();
  assert.equal(data.results(3), chosen);
  assert.equal(data.results('3'), chosen);
  data.results({ fresh: true });
  data.results(5, { fresh: true });
  assert.deepEqual(calls.map((call) => call.about), [[3], [3], [5]]);
});

test("a failed answer isn't kept, and doesn't sign anybody out", async () => {
  const { data, calls, seen } = await signedIn();
  const failed = data.classes();
  calls[0].reject(refusal(500));
  await assert.rejects(failed, { status: 500 });
  const again = data.classes();
  calls[1].resolve('classes');
  assert.equal(await again, 'classes');
  assert.equal(seen.signedOut, 0);
  assert.equal(data.person, TEACHER);
});

test('an old failure does not throw away the newer answer', async () => {
  const { data, calls } = await signedIn();
  const old = data.classes();
  const newer = data.classes({ fresh: true });
  calls[1].resolve('newer');
  await newer;
  calls[0].reject(refusal(0));
  await assert.rejects(old, { status: 0 });
  assert.equal(await data.classes(), 'newer');
  assert.equal(calls.length, 2);
});

test('an answer for class 3 that arrives after class 5 was chosen stays class 3', async () => {
  const { data, calls } = await signedIn();
  data.classId = 3;
  const three = data.results();
  data.classId = 5;
  const five = data.results();
  calls[1].resolve('five');
  calls[0].resolve('three');
  assert.equal(await three, 'three');
  assert.equal(await five, 'five');
  assert.equal(data.classId, 5);
  assert.equal(await data.results(), 'five');
});

test('a uid outside the chosen class makes no request', async () => {
  const { data, calls, names } = await signedIn();
  await assert.rejects(data.progress('zed'), NotInClassError); // no class is chosen
  assert.deepEqual(names(), []);
  data.classId = 3;
  const asked = data.progress('zed');
  calls[0].resolve(rowsOf('ana', 'ben'));
  await assert.rejects(asked, (error) => error instanceof NotInClassError && error.uid === 'zed');
  await assert.rejects(data.progress('Ana'), NotInClassError); // ids are exact
  assert.deepEqual(names(), ['classResults']);
});

test('somebody in the class, and your own progress, are asked for once', async () => {
  const { data, calls, names } = await signedIn();
  data.classId = 3;
  const [first, second] = [data.progress('ana'), data.progress('ana')];
  calls[0].resolve(rowsOf('ana'));
  await rest();
  assert.deepEqual(names(), ['classResults', 'progress']);
  calls[1].resolve('progress of ana');
  assert.deepEqual(await Promise.all([first, second]), ['progress of ana', 'progress of ana']);
  data.progress('teach');
  assert.deepEqual(names(), ['classResults', 'progress', 'progress'], 'your own needs no class');
});

test('a class chosen while the rows were loading is the one that counts', async () => {
  const { data, calls, names } = await signedIn();
  data.classId = 3;
  const asked = data.progress('ana');
  data.classId = 5;
  calls[0].resolve(rowsOf('ana'));
  await rest();
  calls[1].resolve(rowsOf('ben'));
  await assert.rejects(asked, NotInClassError);
  assert.deepEqual(names(), ['classResults', 'classResults']);
});

test('a 401 in the middle empties everything', async () => {
  const { data, calls, seen } = await signedIn();
  data.classId = 3;
  const kept = data.classes();
  calls[0].resolve('classes');
  await kept;
  const [refused, onItsWay] = [data.results(), data.catalog()];
  calls[1].reject(refusal(401));
  await assert.rejects(refused, SignedOutError);
  assert.deepEqual([data.person, data.classId, seen.signedOut, seen.emptied], [null, null, 1, true]);
  calls[2].resolve('late');
  await assert.rejects(onItsWay, SignedOutError);
  const before = calls.length;
  data.classes();
  assert.equal(calls.length, before + 1, 'the kept answer is gone');
});

test('two 401s at once say it once', async () => {
  const { data, calls, seen } = await signedIn();
  const both = [data.mine(), data.catalog()];
  calls.forEach((call) => call.reject(refusal(401)));
  await Promise.all(both.map((answer) => assert.rejects(answer, SignedOutError)));
  assert.equal(seen.signedOut, 1);
});

test('signing out empties the page at once, also when the server cannot be told', async () => {
  const { data, calls, seen } = await signedIn();
  const loading = data.mine();
  const out = data.signOut();
  assert.deepEqual([data.person, seen.signedOut, seen.emptied], [null, 1, true]);
  calls[0].resolve('late');
  await assert.rejects(loading, SignedOutError);
  calls[1].reject(refusal(0));
  await assert.rejects(out, { status: 0 });
  const again = data.signOut();
  calls[2].resolve();
  await again;
  assert.equal(seen.signedOut, 1);
});

test('a learner whose class was loading at the sign-out is never asked for', async () => {
  const { data, calls, names } = await signedIn();
  data.classId = 3;
  const asked = data.progress('ana');
  data.signOut();
  calls[0].resolve(rowsOf('ana'));
  await assert.rejects(asked, SignedOutError);
  assert.deepEqual(names(), ['classResults', 'signOut']);
});

test("somebody else signing in right after gets nothing of the last person's", async () => {
  const { data, calls, seen } = await signedIn({ uid: 'ana' });
  const old = [data.mine(), data.catalog()];
  data.signOut();
  const loading = data.load();
  calls[3].resolve({ uid: 'ben' });
  await loading;
  calls[0].resolve('work of ana');
  calls[1].reject(refusal(401)); // must not sign Ben out
  await Promise.all(old.map((answer) => assert.rejects(answer, SignedOutError)));
  assert.equal(data.person.uid, 'ben');
  const own = data.mine();
  calls[4].resolve('work of ben');
  assert.equal(await own, 'work of ben');
  assert.equal(seen.signedOut, 1);
  data.signOut();
  assert.equal(seen.signedOut, 2, 'once for each sign-in');
});

test('nobody signed in: load says so and onSignedOut stays quiet', async () => {
  const { source, calls } = slowSource();
  let signedOut = 0;
  const data = new HubData({ source, onSignedOut: () => { signedOut += 1; } });
  const [loading, early] = [data.load(), data.catalog()];
  calls[0].reject(refusal(401));
  await assert.rejects(loading, (error) => error instanceof SignedOutError && error.status === 401);
  // They sign in. The mission list asked for before that is refused only now.
  const again = data.load();
  calls[1].reject(refusal(401));
  await assert.rejects(early, SignedOutError);
  calls[2].resolve({ uid: 'ana' });
  assert.equal((await again).uid, 'ana');
  assert.deepEqual([data.person.uid, signedOut], ['ana', 0]);
});

test('another person found by a fresh load takes the place of the last one', async () => {
  const { data, calls, seen } = await signedIn({ uid: 'ana' });
  const mine = data.mine();
  calls[0].resolve('work of ana');
  await mine;
  const loading = data.load({ fresh: true });
  calls[1].resolve({ uid: 'ben' });
  await loading;
  assert.deepEqual([data.person.uid, seen.signedOut], ['ben', 1]);
  data.mine();
  assert.equal(calls.length, 3, "Ana's work is gone");
});

test('a source with no signOut, like the sample, can still be left', async () => {
  let signedOut = 0;
  const data = new HubData({ source: { me: async () => ({ uid: 'x' }) }, onSignedOut: () => { signedOut += 1; } });
  await data.load();
  await data.signOut();
  assert.deepEqual([data.person, signedOut], [null, 1]);
});

test('a 403 about the account itself ends the sign-in and says why. From another route it is an ordinary error', async () => {
  const { source, calls } = slowSource();
  const reasons = [];
  const data = new HubData({ source, onSignedOut: (reason) => { reasons.push(reason?.status); } });
  const loading = data.load();
  calls[0].resolve(TEACHER);
  await loading;
  const failed = data.classes();
  calls[1].reject(refusal(403));
  await assert.rejects(failed, { status: 403 });
  assert.equal(data.person, TEACHER);
  const checked = data.load({ fresh: true });
  calls[2].reject(refusal(403));
  await assert.rejects(checked, { status: 403 });
  assert.deepEqual([data.person, reasons], [null, [403]]);
});

test('while it is asked who this is, other requests wait, and are dropped when it is somebody else', async () => {
  for (const [uid, sent] of [['teach', ['me', 'mine']], ['ben', ['me']]]) {
    const { data, calls, names } = await signedIn();
    data.load({ fresh: true }).catch(() => {});
    const mine = data.mine();
    const dropped = uid === 'ben' ? assert.rejects(mine, SignedOutError) : null;
    assert.deepEqual(names(), ['me']);
    calls[0].resolve({ ...TEACHER, uid });
    await rest();
    assert.deepEqual(names(), sent);
    await dropped;
  }
});

test("while the server is asked who it is, nobody's work is asked for, so it never shows under another name", async () => {
  const mine = [];
  const source = standInSource(STUDENT, { mine: async () => { mine.push(source.person.uid); return { assignments: [] }; } });
  const hold = {};
  await open(source, { hash: '#adventures', views: { StudentToday, StudentsView, TeacherToday, CalendarView } });
  source.me = () => new Promise((resolve) => { hold.answer = () => resolve(source.person); });
  source.person = { ...STUDENT, uid: 'bob', name: 'Bob Other' };
  await visit('#today');
  assert.deepEqual(mine, []);
  assert.match(root.querySelector('.vr-hub__account').textContent, /Ana Sample/);
  hold.answer();
  await rest();
  assert.deepEqual(mine, ['bob']);
  assert.match(root.querySelector('.vr-hub__account').textContent, /Bob Other/);
});

// --- asked again ---------------------------------------------------------------------------------------------------------

/** Somebody with the classes, class 3, class 5 and Ana's progress kept. */
async function kept() {
  const hub = await signedIn();
  const { data, calls } = hub;
  const answer = async (asked, value) => { await rest(1); calls.at(-1).resolve(value); await asked; };
  await answer(data.classes(), 'classes');
  await answer(data.results(5), 'five');
  data.classId = 3;
  await answer(data.results(), rowsOf('ana'));
  await answer(data.progress('ana'), 'ana 1');
  calls.length = 0;
  return hub;
}

test('a refresh asks for what the page shows, and changes the answers only when all of them are here', async () => {
  const { data, calls, names } = await kept();
  const refreshed = data.refresh({ uid: 'ana' });
  assert.deepEqual(calls.map(({ name, about }) => [name, ...about]), [['classes'], ['classResults', 3], ['progress', 'ana']]);
  calls[2].resolve('ana 2');
  await rest();
  assert.equal(await data.progress('ana'), 'ana 1');
  const unchanged = await data.results();
  calls[0].resolve('classes');
  calls[1].resolve(rowsOf('ana'));
  assert.equal(await refreshed, true);
  assert.equal(await data.progress('ana'), 'ana 2');
  assert.equal(await data.results(), unchanged, 'an answer that is the same stays the same object');
  assert.equal(names().length, 3);
});

test('the time of the answer is not news, and an answer that is young or on its way is not asked for again', async () => {
  const { data, calls } = await signedIn();
  const first = data.mine();
  assert.equal(await data.refresh(), false);
  calls[0].resolve({ server_time: '10:00', assignments: [] });
  await first;
  assert.equal(await data.refresh({ olderThan: 60_000 }), false);
  assert.equal(calls.length, 1);
  const again = data.refresh();
  calls[1].resolve({ server_time: '10:05', assignments: [] });
  assert.equal(await again, false);
});

test('a refresh that fails keeps everything, one 401 ends the sign-in, and a class that is gone is news', async () => {
  const { data, calls, seen } = await kept();
  const failed = data.refresh();
  calls[0].resolve('new classes');
  calls[1].reject(refusal(500));
  assert.equal(await failed, false);
  assert.equal(await data.classes(), 'classes');
  const gone = data.refresh();
  calls[2].resolve('new classes');
  calls[3].reject(refusal(404));
  assert.equal(await gone, true);
  assert.equal(await data.classes(), 'new classes');
  const ended = data.refresh();
  calls[4].reject(refusal(401));
  assert.equal(await ended, false);
  assert.deepEqual([data.person, seen.signedOut], [null, 1]);
});

test('a refresh changes nothing when the server could not say who is here, and works again when it can', async () => {
  const { data, calls } = await signedIn();
  const first = data.classes();
  calls.shift().resolve({ classes: ['mine'] });
  await first;
  const check = data.load({ fresh: true }).catch(() => null);
  const refreshed = data.refresh();
  calls.shift().reject(refusal(0));
  await check;
  assert.equal(await refreshed, false);
  assert.equal(calls.length, 0, 'the next answer could be for somebody else');
  assert.equal(await data.refresh(), false, 'nor later, until somebody is known');
  const known = data.load({ fresh: true });
  const after = data.refresh();
  calls.shift().resolve({ ...TEACHER });
  await known;
  await rest();
  calls.shift().resolve({ classes: ['new'] });
  assert.equal(await after, true);
});

test('after a check that got no answer, what was never asked for waits until it is known who is here', async () => {
  const { data, calls, names } = await signedIn();
  const check = data.load({ fresh: true }).catch(() => null);
  calls.shift().reject(refusal(0));
  await check;
  const [mine, classes] = [data.mine(), data.classes()];
  await rest();
  assert.deepEqual(names(), ['me'], 'asked once more, by both together');
  calls.shift().reject(refusal(0));
  await assert.rejects(mine, { status: 0 });
  await assert.rejects(classes, { status: 0 });
  assert.equal(calls.length, 0, 'the work could be somebody else\'s');
  const again = data.mine();
  await rest();
  calls.shift().resolve({ ...TEACHER });
  await rest();
  assert.deepEqual(names(), ['mine']);
  calls.shift().resolve({ assignments: [] });
  assert.deepEqual(await again, { assignments: [] });
});

test('and when it is somebody else by then, the first one gets nothing', async () => {
  const { data, calls, names, seen } = await signedIn();
  const check = data.load({ fresh: true }).catch(() => null);
  calls.shift().reject(refusal(0));
  await check;
  const mine = data.mine();
  await rest();
  calls.shift().resolve({ uid: 'ben', is_teacher: false });
  await assert.rejects(mine, SignedOutError);
  assert.deepEqual(names(), []);
  assert.equal(seen.signedOut, 1);
});
