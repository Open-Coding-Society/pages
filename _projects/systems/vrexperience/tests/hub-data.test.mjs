// js/hub-data.js: each answer asked for once, nothing about anybody left after a sign-out, and the races between them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rest } from './helpers.mjs';
import { HubData, NotInClassError, SignedOutError } from '../js/hub-data.js';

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
