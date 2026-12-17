// CardScanner: a teacher reads the room's paper answer cards for the question the class call is on.
// It finds the class's call and follows its quiz. Each card that has a student gets a row with a key
// per answer; a tap picks the letter the teacher sees, and where the browser has BarcodeDetector the
// camera fills them in from the cards' codes (a tap fixes one). Send counts them as the students'
// answers. Students' names show as text, and the camera starts only on the teacher's tap.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as kit from '../../../../assets/js/motion/index.js';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallsApi } from '../js/calls-api.js';
import { CardScanner } from '../js/card-scanner.js';
import { flush } from './fake-mesh.mjs';
import { CONFIG, answer, readRegistry, scriptedFetch } from './helpers.mjs';
import { ManualTimers } from './stage-helpers.mjs';

const WORDS = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/quiz.yml', import.meta.url))], { encoding: 'utf8', env: { ...process.env, LANG: 'en_US.UTF-8' } }));
const C = WORDS.cards;
const NOW = '2026-12-17T18:00:00Z';
const CALL = { id: 41, title: 'AP CSA', contextType: 'COURSE', count: 12, oneOnOne: false };
const HOLDERS = [{ card: 1, uid: 'callstudent1', name: 'Ada' }, { card: 2, uid: 'callstudent2', name: 'Grace' }, { card: 7, uid: 'callstudent3', name: 'Alan' }];
const quiz = (over = {}) => ({ pollMs: 1500, serverTime: NOW, state: 'question', title: 'Arrays warm-up', count: 3, index: 1,
  question: { text: 'Pick one', choices: ['a', 'b', 'c'], seconds: 20 }, endsAt: NOW, open: true, mine: {}, etag: '"quiz-1-4-1-x"', ...over });

function spring({ live = [CALL], view = quiz(), cardAnswers = null } = {}) {
  const state = { live, view };
  const route = (method, path, call) => {
    if (method === 'GET' && path === '/api/calls/live?course=CSA') return answer(200, state.live);
    if (method === 'GET' && path === '/api/calls/41/quiz') {
      if (call.init.headers?.['If-None-Match'] === state.view.etag) return answer(304);
      return answer(200, state.view);
    }
    if (method === 'POST' && path === '/api/calls/41/quiz/card-answers') {
      return cardAnswers ? cardAnswers(call) : answer(200, { counted: call.body.answers.length, unassigned: [], already: [] });
    }
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
  return { route, state };
}

// A browser with BarcodeDetector and a camera: what the detector finds is up to the test.
function camera() {
  const found = [];
  const stopped = [];
  const asked = [];
  class BarcodeDetector {
    static async getSupportedFormats() { return ['qr_code', 'ean_13']; }
    constructor(options) { this.options = options; }
    async detect() { return found.splice(0); }
  }
  const mediaDevices = {
    async getUserMedia(constraints) {
      asked.push(constraints);
      return { getTracks: () => [{ stop: () => stopped.push('track') }] };
    },
  };
  return { BarcodeDetector, mediaDevices, found, stopped, asked };
}

const corners = (angle) => {
  const turn = (angle * Math.PI) / 180;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: 100 + 50 * (x * Math.cos(turn) - y * Math.sin(turn)), y: 100 + 50 * (x * Math.sin(turn) + y * Math.cos(turn)) }));
};

async function open({ routes = spring(), holders = HOLDERS, browser = {} } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const scripted = scriptedFetch(CONFIG.javaURI, routes.route);
  const timers = new ManualTimers(NOW);
  const scanner = new CardScanner(slot, {
    api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }),
    words: C, quiz: WORDS, course: 'CSA', motion: kit, registry: { reasons: readRegistry().reasons }, holders,
    timers, random: () => 0, document, browser,
  });
  scanner.start();
  await flush(10);
  return { scanner, slot, document, timers, calls: scripted.calls, state: routes.state };
}

const hook = (root, name) => root.querySelector(`[data-quiz="${name}"]`);
const row = (root, card) => root.querySelector(`[data-card="${card}"]`);
const keysOf = (element) => element.querySelectorAll('[data-call="card-key"]');
const sends = (env) => env.calls.filter((call) => call.method === 'POST');
async function press(element) {
  assert.ok(element, 'the control is on the page');
  element.click();
  await flush(10);
}

test('during a question each card with a student gets a row with a key per answer', async () => {
  const env = await open();
  assert.ok(env.slot.textContent.includes('Question 2 of 3'));
  assert.equal(row(env.slot, 1).querySelector('.ocs__file-name').textContent, 'Card 1');
  assert.equal(row(env.slot, 1).querySelector('.ocs__file-meta').textContent, 'Ada');
  assert.deepEqual(keysOf(row(env.slot, 7)).map((key) => key.textContent), ['A', 'B', 'C'], 'as many keys as the question has answers');
  assert.equal(keysOf(row(env.slot, 7))[1].getAttribute('aria-label'), 'Card 7’s answer: B');
  assert.equal(hook(env.slot, 'send').disabled, true, 'nothing to send yet');
});

test('a card\'s keys are small letter buttons that keep its line on a phone, the tapped one filled', async () => {
  // Pad keys (4rem, a shape and a lettered box each) ran four to a row past a 390px screen and left
  // the card's number no room. The cards carry letters, not shapes.
  const env = await open();
  const keys = keysOf(row(env.slot, 1));
  assert.ok(keys.every((key) => key.tagName === 'BUTTON' && key.classList.contains('ocs__btn') && key.classList.contains('medium')));
  assert.ok(keys.every((key) => key.querySelector('i') === null && key.querySelector('span') === null));
  assert.equal(keys[0].parentNode.className, 'ocs__links', 'one row of keys in the line\'s actions');
  await press(keys[1]);
  assert.deepEqual(keys.map((key) => key.classList.contains('fill')), [false, true, false], 'a key per answer, the tapped one filled');
  assert.ok(keys[1].classList.contains('accent'));
  await press(keys[1]);
  assert.ok(keys.every((key) => !key.classList.contains('fill') && key.getAttribute('aria-pressed') === 'false'));
});

test('tapping the letters each card shows and pressing Send counts them as the students\' answers', async () => {
  const env = await open();
  await press(keysOf(row(env.slot, 1))[1]);
  await press(keysOf(row(env.slot, 7))[0]);
  assert.equal(keysOf(row(env.slot, 1))[1].getAttribute('aria-pressed'), 'true');
  assert.equal(hook(env.slot, 'send').textContent.trim(), 'Send 2 answers');
  await press(hook(env.slot, 'send'));
  assert.deepEqual(sends(env).map((call) => call.body), [{ index: 1, answers: [{ card: 1, choice: 1 }, { card: 7, choice: 0 }] }]);
  assert.ok(hook(env.slot, 'result').textContent.includes('2 counted.'));
  assert.ok(keysOf(row(env.slot, 1)).every((key) => key.getAttribute('aria-pressed') === 'false'), 'the rows clear for the next read');
});

test('a second tap on the same card changes its letter; tapping it again takes it back', async () => {
  const env = await open();
  await press(keysOf(row(env.slot, 2))[0]);
  await press(keysOf(row(env.slot, 2))[2]);
  assert.deepEqual(keysOf(row(env.slot, 2)).map((key) => key.getAttribute('aria-pressed')), ['false', 'false', 'true']);
  await press(keysOf(row(env.slot, 2))[2]);
  assert.equal(hook(env.slot, 'send').disabled, true);
});

test('Spring says which cards have no student and which students already answered', async () => {
  const env = await open({ routes: spring({ cardAnswers: () => answer(200, { counted: 1, unassigned: [7], already: [2] }) }) });
  await press(keysOf(row(env.slot, 1))[0]);
  await press(hook(env.slot, 'send'));
  const result = hook(env.slot, 'result').textContent;
  assert.ok(result.includes('1 counted.'));
  assert.ok(result.includes('No student has card 7.'));
  assert.ok(result.includes('Already answered: card 2.'));
});

test('a question that is over says so, and keeps what was tapped', async () => {
  const env = await open({ routes: spring({ cardAnswers: () => answer(409, { reason: 'QUIZ_CLOSED' }) }) });
  await press(keysOf(row(env.slot, 1))[0]);
  await press(hook(env.slot, 'send'));
  assert.ok(hook(env.slot, 'result').textContent.includes(C.closed));
  assert.equal(keysOf(row(env.slot, 1))[0].getAttribute('aria-pressed'), 'true');
});

test('with no question or no class call the reader says what to do, and follows the quiz on its own', async () => {
  const routes = spring({ view: quiz({ state: 'revealed', etag: '"quiz-1-5-0-x"' }) });
  const env = await open({ routes });
  assert.ok(env.slot.textContent.includes(C.no_question));
  assert.equal(env.slot.querySelectorAll('[data-card]').length, 0);
  routes.state.view = quiz({ index: 2, etag: '"quiz-1-6-1-x"' });
  await env.timers.advance(3000);
  assert.ok(env.slot.textContent.includes('Question 3 of 3'));
  const nocall = await open({ routes: spring({ live: [] }) });
  assert.ok(nocall.slot.textContent.includes('Start a question in CSA’s call, then read the cards here.'));
});

test('a new question clears the letters tapped for the last one', async () => {
  const routes = spring();
  const env = await open({ routes });
  await press(keysOf(row(env.slot, 1))[0]);
  routes.state.view = quiz({ index: 2, etag: '"quiz-1-6-1-x"' });
  await env.timers.advance(3000);
  assert.ok(keysOf(row(env.slot, 1)).every((key) => key.getAttribute('aria-pressed') === 'false'));
});

test('without BarcodeDetector there is no camera button, only the taps', async () => {
  const env = await open();
  assert.equal(hook(env.slot, 'scan'), null);
});

test('with BarcodeDetector the camera starts on a tap and fills in each card it reads by the edge held up', async () => {
  const browser = camera();
  const env = await open({ browser });
  assert.equal(browser.asked.length, 0, 'no camera before the tap');
  await press(hook(env.slot, 'scan'));
  assert.deepEqual(browser.asked, [{ video: { facingMode: 'environment' }, audio: false }]);
  browser.found.push({ rawValue: 'OCS1:CSA:2', cornerPoints: corners(-90) }, { rawValue: 'OCS1:CSP:1', cornerPoints: corners(0) }, { rawValue: 'OCS1:CSA:9', cornerPoints: corners(0) });
  await env.timers.advance(500);
  assert.deepEqual(keysOf(row(env.slot, 2)).map((key) => key.getAttribute('aria-pressed')), ['false', 'true', 'false'], 'card 2 held up by B');
  assert.ok(keysOf(row(env.slot, 1)).every((key) => key.getAttribute('aria-pressed') === 'false'), 'another class\'s card is ignored');
  browser.found.push({ rawValue: 'OCS1:CSA:7', cornerPoints: corners(90) });
  await env.timers.advance(500);
  assert.ok(keysOf(row(env.slot, 7)).every((key) => key.getAttribute('aria-pressed') === 'false'), 'D isn\'t an answer to a three-answer question');
  assert.equal(hook(env.slot, 'send').textContent.trim(), 'Send 1 answer');
  await press(hook(env.slot, 'scan'));
  assert.deepEqual(browser.stopped, ['track'], 'Stop the camera lets go of it');
});

test('students\' names show as text, never as markup', async () => {
  const env = await open({ holders: [{ card: 3, uid: 'x', name: '<img src=x onerror=alert(1)>' }] });
  assert.equal(env.slot.querySelectorAll('img').length, 0);
  assert.equal(row(env.slot, 3).querySelector('.ocs__file-meta').textContent, '<img src=x onerror=alert(1)>');
});

test('destroy stops following the quiz and lets go of the camera', async () => {
  const browser = camera();
  const env = await open({ browser });
  await press(hook(env.slot, 'scan'));
  env.scanner.destroy();
  assert.equal(env.timers.waiting, 0);
  assert.deepEqual(browser.stopped, ['track']);
});
