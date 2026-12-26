// js/vr-source.js: the requests it sends to vr-backend, and what it makes of every kind of answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
    assert.deepEqual(request.headers, { ...fetchOptions.headers, 'X-OCS-Account': '1' });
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
  assert.ok(requests.every(({ headers, credentials }) => headers['X-OCS-Account'] === '1' && !('Authorization' in headers) && credentials === 'include'));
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
  }
});

test('it has no way to sign in or out: that is the OCS account, on its own page', () => {
  const { vr } = source(() => reply(200, {}));
  assert.deepEqual(['signIn', 'signOut'].filter((name) => name in vr), []);
  assert.doesNotMatch(readFileSync(new URL('../js/vr-source.js', import.meta.url), 'utf8'), /Bearer|Authorization|\/authenticate/);
});

test('a server that never answers is given up on, and says so', async (t) => {
  const limits = [];
  t.mock.method(AbortSignal, 'timeout', (ms) => { limits.push(ms); return AbortSignal.abort(new Error('too long')); });
  const hanging = (_url, { signal }) => new Promise((_resolve, reject) => { if (signal.aborted) reject(signal.reason); });
  const source = createVrSource({ baseUrl: 'http://vr.test', fetchOptions, words: words(), fetch: hanging });
  await assert.rejects(source.me(), (error) => error.status === 0 && error.message === words().sign_in.problems.no_answer);
  assert.deepEqual(limits, [20000]);
});
