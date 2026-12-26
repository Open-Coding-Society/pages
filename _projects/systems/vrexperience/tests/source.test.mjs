// js/vr-source.js: the requests it sends to vr-backend, and what it makes of every kind of answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { words } from './helpers.mjs';
import { SourceError } from '../js/source-error.js';
import { createVrSource } from '../js/vr-source.js';

const WORDS = words();
const SAY = WORDS.sign_in.problems;
// As assets/js/api/config.js exports it.
const fetchOptions = { method: 'GET', mode: 'cors', cache: 'default', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Origin': 'client' } };
const reply = (status, text) => ({ ok: status < 400, status, text: async () => (typeof text === 'string' ? text : JSON.stringify(text)) });

/** A source whose fetch gives `answer(url, options)`, and every request it made. */
function source(answer) {
  const requests = [];
  const fetch = async (url, options) => {
    requests.push({ url, ...options });
    return answer(url, options);
  };
  return { vr: createVrSource({ baseUrl: 'https://vr.example', fetchOptions, words: WORDS, fetch }), requests };
}

const refused = (promise, status, message) => assert.rejects(promise, (error) => {
  assert.ok(error instanceof SourceError);
  assert.equal(error.status, status);
  assert.equal(error.message, message);
  return true;
});

test('every method reads its own route and gives the JSON back unchanged', async () => {
  const { vr, requests } = source((url) => reply(200, { from: url }));
  const calls = [
    [vr.me(), '/api/id'], [vr.catalog(), '/api/vr/missions'], [vr.mine(), '/api/vr/assignments'],
    [vr.classes(), '/api/vr/classes'], [vr.classResults(3), '/api/vr/classes/3/results'], [vr.progress('ana'), '/api/learners/ana/progress'],
  ];
  for (const [answer, path] of calls) assert.deepEqual(await answer, { from: `https://vr.example${path}` });
  for (const request of requests) {
    assert.equal(request.method, 'GET');
    assert.equal(request.credentials, 'include');
    assert.equal(request.cache, 'no-store', 'names and scores stay out of the browser cache');
    assert.equal('body' in request, false);
  }
  assert.equal(vr.kind, 'vr');
});

test('a uid is encoded, so it cannot change the route', async () => {
  const { vr, requests } = source(() => reply(200, {}));
  await vr.progress('a/b ?c#d&é');
  assert.equal(requests[0].url, 'https://vr.example/api/learners/a%2Fb%20%3Fc%23d%26%C3%A9/progress');
});

test('every change goes to the route vr-backend has, with ids made safe for an address', async () => {
  const { vr, requests } = source(() => reply(200, {}));
  await vr.addClass('Period 1');
  await vr.renameClass(3, 'Period 2');
  await vr.addLearners(3, ['hop']);
  await vr.removeLearner(3, 'a/b');
  await vr.addAssignment(3, { mission_id: 'build_network.switch' });
  await vr.editAssignment(8, { due_at: null });
  await vr.deleteAssignment(8);
  await vr.deleteClass(3);
  await vr.accounts();
  await vr.sections();
  assert.deepEqual(requests.map(({ method, url, body }) => [method, url.replace('https://vr.example', ''), body && JSON.parse(body)]), [
    ['POST', '/api/vr/classes', { name: 'Period 1' }],
    ['PUT', '/api/vr/classes/3', { name: 'Period 2' }],
    ['POST', '/api/vr/classes/3/learners', { uids: ['hop'] }],
    ['DELETE', '/api/vr/classes/3/learners/a%2Fb', undefined],
    ['POST', '/api/vr/classes/3/assignments', { mission_id: 'build_network.switch' }],
    ['PUT', '/api/vr/assignments/8', { due_at: null }],
    ['DELETE', '/api/vr/assignments/8', undefined],
    ['DELETE', '/api/vr/classes/3', undefined],
    ['GET', '/api/admin/accounts', undefined],
    ['GET', '/api/section', undefined],
  ]);
});

test("an error says what the server said, or else the hub's words", async () => {
  await refused(source(() => reply(404, { message: 'No class with that id' })).vr.classResults(9), 404, 'No class with that id');
  for (const body of ['<html>502 Bad Gateway</html>', '', 'null', '[]', { message: '' }, { message: { a: 1 } }]) {
    await refused(source(() => reply(502, body)).vr.classes(), 502, SAY.refused.replace('{status}', '502'));
  }
});

test('no answer is status 0, also when the connection drops while the answer is read', async () => {
  await refused(source(() => { throw new TypeError('Failed to fetch'); }).vr.me(), 0, SAY.no_answer);
  await refused(source(() => ({ ok: true, status: 200, text: async () => { throw new TypeError('network error'); } })).vr.me(), 0, SAY.no_answer);
});

test("a 200 that isn't JSON, such as a Wi-Fi sign-in page, is an error and not an answer", async () => {
  for (const body of ['<html>Accept the terms</html>', '', '"text"', 'null']) {
    await refused(source(() => reply(200, body)).vr.mine(), 200, SAY.unreadable);
    await refused(source(() => reply(200, body)).vr.signIn('ana', 'pw'), 200, SAY.unreadable);
  }
});

test('signing in posts the user ID and password', async () => {
  const { vr, requests } = source(() => reply(200, { message: 'ok', user: { uid: 'ana' } }));
  assert.equal((await vr.signIn('ana', 'p" w')).user.uid, 'ana');
  assert.equal(requests[0].url, 'https://vr.example/api/authenticate');
  assert.equal(requests[0].method, 'POST');
  assert.deepEqual(JSON.parse(requests[0].body), { uid: 'ana', password: 'p" w' });
});

test('nothing is logged, not even when a sign-in fails', async () => {
  const kept = { ...console };
  const logged = [];
  for (const name of ['log', 'info', 'warn', 'error', 'debug']) console[name] = (...text) => logged.push(text);
  try {
    await assert.rejects(source(() => reply(401, { message: 'Invalid user id or password' })).vr.signIn('ana', 'secret'), (error) => {
      assert.doesNotMatch(JSON.stringify([error.message, error.cause ?? null]), /secret/);
      return true;
    });
    await source(() => reply(200, { user: 'x' })).vr.signIn('ana', 'secret');
  } finally {
    Object.assign(console, kept);
  }
  assert.deepEqual(logged, []);
});

const NOBODY = reply(401, { message: 'Authentication required. No session or token found.' });
/** A server that says yes to a sign-out, and then this about who is still there. */
const afterwards = (who) => source((_url, { method }) => (method === 'DELETE' ? reply(200, 'Token invalidated successfully') : who));

test('signing out takes a text answer, counts a 401 as done, and reports anything else', async () => {
  const { vr, requests } = afterwards(NOBODY);
  assert.equal(await vr.signOut(), undefined);
  assert.deepEqual(requests.map(({ method, url }) => [method, url]), [
    ['DELETE', 'https://vr.example/api/authenticate'], ['GET', 'https://vr.example/api/id'],
  ]);
  assert.equal(await source(() => reply(401, { message: 'Token has expired!' })).vr.signOut(), undefined);
  await refused(source(() => reply(500, { message: 'Failed to invalidate token' })).vr.signOut(), 500, 'Failed to invalidate token');
  await refused(source(() => { throw new TypeError('Failed to fetch'); }).vr.signOut(), 0, SAY.no_answer);
});

test('a sign-out is done only when the server no longer knows anybody in this browser', async () => {
  await refused(afterwards(reply(200, { uid: 'tess' })).vr.signOut(), 200, SAY.still_signed_in);
  await refused(afterwards(reply(200, '<html>Accept the terms</html>')).vr.signOut(), 200, SAY.unreadable);
  await refused(afterwards(reply(502, '')).vr.signOut(), 502, SAY.refused.replace('{status}', '502'));
  await refused(afterwards(reply(403, { message: 'This account has expired.' })).vr.signOut(), 403, 'This account has expired.');
});

test('only the sign-out goes on when its tab is closed', async () => {
  const { vr, requests } = afterwards(NOBODY);
  await vr.signOut();
  await vr.me().catch(() => {});
  assert.deepEqual(requests.map(({ keepalive }) => Boolean(keepalive)), [true, false, false]);
});

test('a sign-in right after a sign-out waits for it, so the new cookie is not the one taken away', async () => {
  for (const [end, checks] of [[reply(200, 'done'), ['GET']], [reply(500, 'broken'), []]]) {
    let finish;
    const { vr, requests } = source((url, { method }) => (method === 'DELETE' ? new Promise((resolve) => { finish = () => resolve(end); }) : reply(200, {})));
    const out = vr.signOut().catch(() => {});
    const into = vr.signIn('ben', 'pw');
    const who = vr.me();
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    assert.deepEqual(requests.map((request) => request.method), ['DELETE']);
    finish();
    await Promise.all([out, into, who]);
    assert.deepEqual(requests.map((request) => request.method), ['DELETE', ...checks, 'POST', 'GET']);
  }
});

test('a server that never answers is given up on, and says so', async (t) => {
  const limits = [];
  t.mock.method(AbortSignal, 'timeout', (ms) => { limits.push(ms); return AbortSignal.abort(new Error('too long')); });
  const hanging = (_url, { signal }) => new Promise((_resolve, reject) => { if (signal.aborted) reject(signal.reason); });
  const source = createVrSource({ baseUrl: 'http://vr.test', fetchOptions: {}, words: words(), fetch: hanging });
  await assert.rejects(source.me(), (error) => error.status === 0 && error.message === words().sign_in.problems.no_answer);
  assert.deepEqual(limits, [20000]);
});
