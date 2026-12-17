// StageClient: the stage's routes over CallsApi. A lineup save waits for a second without edits and
// keeps a second between saves, one at a time; a plain 429 waits five seconds (Retry-After when
// Spring sends one) and tries again; an action sends a waiting lineup first.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answer, scriptedFetch } from './helpers.mjs';
import { CallsApi, CallsApiError } from '../js/calls-api.js';
import { StageClient } from '../js/stage-client.js';
import { ManualTimers } from './stage-helpers.mjs';

const JAVA = 'https://spring.example';
function client(route) {
  const { fetch, calls } = scriptedFetch(JAVA, route);
  const api = new CallsApi({ javaURI: JAVA, fetchOptions: { credentials: 'include', headers: { 'X-Origin': 'client' } }, fetch });
  const timers = new ManualTimers();
  return { stage: new StageClient({ api, callId: 41, timers }), calls, timers };
}

const ok = (stage = null) => answer(200, { canRun: true, stage });
const entry = (label, minutes = 3) => ({ label, identity: null, minutes, topic: null });

test('reads the stage and runs an action on the call\'s own routes', async () => {
  const { stage, calls } = client(() => ok());
  assert.deepEqual(await stage.get(), { canRun: true, stage: null });
  await stage.act('next');
  assert.deepEqual(calls.map((call) => [call.method, call.path]), [['GET', '/api/calls/41/stage'], ['POST', '/api/calls/41/stage/next']]);
  assert.throws(() => stage.act('dance'), TypeError, 'only the five actions Spring knows');
});

test('quick edits become one save, a second after the last one', async () => {
  const { stage, calls, timers } = client((method, path, call) => ok({ v: 1, lineup: call.body }));
  const first = stage.save([entry('Team Comet')]);
  await timers.advance(300);
  const second = stage.save([entry('Team Comet'), entry('Team Nova')]);
  await timers.advance(900);
  assert.equal(calls.length, 0, 'still waiting: the last edit was 900ms ago');
  await timers.advance(100);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'PUT');
  assert.equal(calls[0].path, '/api/calls/41/stage/lineup');
  assert.deepEqual(calls[0].body.map((item) => item.label), ['Team Comet', 'Team Nova']);
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, b, 'both edits wait for the save that carried them');
});

test('saves keep a second apart and never overlap', async () => {
  let release = null;
  const { stage, calls, timers } = client(() => new Promise((resolve) => { release = () => resolve(ok()); }));
  stage.save([entry('Team Comet')]);
  await timers.advance(1000);
  assert.equal(calls.length, 1);
  stage.save([entry('Team Nova')]);
  await timers.advance(3000);
  assert.equal(calls.length, 1, 'the first save is still on its way, so the second waits');
  release();
  await timers.advance(0);
  assert.equal(calls.length, 2, 'it goes once the first has answered');
  assert.deepEqual(calls[1].body.map((item) => item.label), ['Team Nova']);
});

test('a plain 429 waits five seconds and tries the newest lineup again', async () => {
  let refusals = 1;
  const { stage, calls, timers } = client((method, path, call) => {
    if (refusals > 0) {
      refusals -= 1;
      return answer(429, { reason: 'SLOW_DOWN' });
    }
    return ok({ v: 2, lineup: call.body });
  });
  const saved = stage.save([entry('Team Comet')]);
  await timers.advance(1000);
  assert.equal(calls.length, 1);
  await timers.advance(4900);
  assert.equal(calls.length, 1, 'still backing off');
  await timers.advance(100);
  assert.equal(calls.length, 2);
  assert.equal((await saved).stage.v, 2);
});

test('a 429 with Retry-After waits as long as Spring asks', async () => {
  let refused = false;
  const { stage, calls, timers } = client(() => {
    if (!refused) {
      refused = true;
      return answer(429, { reason: 'SLOW_DOWN' }, { 'Retry-After': '12' });
    }
    return ok();
  });
  stage.save([entry('Team Comet')]);
  await timers.advance(1000);
  await timers.advance(11_000);
  assert.equal(calls.length, 1);
  await timers.advance(1000);
  assert.equal(calls.length, 2);
});

test('a refused lineup is refused to everyone waiting on it, with Spring\'s reason', async () => {
  const { stage, calls, timers } = client(() => answer(400, { reason: 'LINEUP_TOO_LONG' }));
  const saved = stage.save([entry('Team Comet')]);
  const failure = assert.rejects(saved, (error) => error instanceof CallsApiError && error.reason === 'LINEUP_TOO_LONG');
  await timers.advance(1000);
  await failure;
  await timers.advance(10_000);
  assert.equal(calls.length, 1, 'a refusal isn\'t tried again');
});

test('an action sends a waiting lineup first, so Start runs the lineup on screen', async () => {
  const { stage, calls, timers } = client(() => ok());
  stage.save([entry('Team Comet')]);
  const started = stage.act('start');
  await timers.advance(0);
  await started;
  assert.deepEqual(calls.map((call) => `${call.method} ${call.path}`), ['PUT /api/calls/41/stage/lineup', 'POST /api/calls/41/stage/start']);
});

test('destroy drops a save that hasn\'t gone', async () => {
  const { stage, calls, timers } = client(() => ok());
  const saved = stage.save([entry('Team Comet')]);
  stage.destroy();
  await timers.advance(5000);
  assert.equal(calls.length, 0);
  assert.equal(await saved, null);
});

test('a save sends the lineup the way Spring takes it: ids, labels, people, minutes and pages checked', async () => {
  const { stage, calls, timers } = client(() => answer(200, { canRun: true, stage: null }));
  stage.save([
    { id: 'a1', label: '  Team Comet  ', identity: 'ada', minutes: 99, topic: '/capstone/comet/' },
    { id: 'not an id!', label: '', identity: 'bad identity', minutes: 'soon', topic: 'https://evil.example/' },
  ]);
  await timers.advance(1000);
  assert.deepEqual(calls[0].body, [
    { id: 'a1', label: 'Team Comet', identity: 'ada', minutes: 60, topic: '/capstone/comet/' },
    { id: null, label: null, identity: null, minutes: 5, topic: null },
  ]);
});
